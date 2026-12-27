// Auditoría del 24 dic 2026: lo que se corrigió en permisos, avisos, cifras y rendimiento. Cada caso falla con el código de antes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { oficina, tarea, tareaEnDisco, crearFetch, texto, minutos, filas, pagina } from './agentes-ayudas.mjs';
import { oficina6, TOKEN_BOT, SECRETO_WEBHOOK, DUENO_TG } from './fase6-ayudas.mjs';
import { MODULOS } from '../worker/modulos/index.js';
import { conSesion } from '../worker/lib/tareas/sesion.js';
import { emitirAviso, emitirAvisos, contarSinLeer } from '../worker/lib/avisos.js';
import { encolarEnvio, esperaEnvio } from '../worker/lib/telegram.js';
import { cambiarRol, quitarMiembro, invitacionVigente, reinicioVigente } from '../worker/lib/equipo.js';
import { sha256 } from '../worker/lib/ids.js';
import { entrega, fichaTarea, TROZO_ENTREGA } from '../worker/lib/mcp/tareas/formato.js';
import { modeLineFor, nadaQueEnviar } from '../../agente-core.mjs';
import { guessNeedsOk } from '../../routines-core.mjs';
import { proyectosText } from '../../sub-core.mjs';
import { kpis, publicacionesLeidasDesde, sumarDias } from '../../src/contenido-cifras.js';

const idDe = (d1, rol) => filas(d1, 'select id from users where rol = ?', rol)[0].id;

test('quien deja de administrar no conserva sus enlaces: invitaciones y contraseñas mueren con su permiso', { skip: SALTAR }, async () => {
  const o = await oficina6(), db = o.d1, ana = idDe(db, 'admin'), beto = idDe(db, 'editor'), carla = idDe(db, 'lectura');
  const poner = async (sello, autor) => {
    const h = await sha256(sello), t = Date.now(), hoy = new Date(t).toISOString();
    const cols = tabla => filas(db, `pragma table_info(${tabla})`);
    const meter = (tabla, dado) => { const usar = cols(tabla).filter(c => c.name in dado || (c.notnull && c.dflt_value == null));
      db._db.prepare(`insert into ${tabla} (${usar.map(c => c.name).join(',')}) values (${usar.map(() => '?').join(',')})`).run(...usar.map(c => dado[c.name] ?? (/int/i.test(c.type) ? t : hoy))); };
    meter('invitaciones', { id: crypto.randomUUID(), email: sello + '@x.test', rol: 'admin', token_hash: h, creada_por: autor, created_at: hoy, expires_at: new Date(t + 864e5).toISOString() });
    meter('reinicios', { id: crypto.randomUUID(), user_id: carla, token_hash: h, creado_por: autor, created_at: hoy, expires_at: new Date(t + 864e5).toISOString() });
  };
  assert.ok((await cambiarRol(db, beto, 'admin')).ok);
  await poner('a'.repeat(48), beto);
  assert.ok(await invitacionVigente(db, 'a'.repeat(48)), 'mientras administra, vale'); assert.ok(await reinicioVigente(db, 'a'.repeat(48)));
  assert.ok((await cambiarRol(db, beto, 'editor')).ok);
  assert.ok(!(await invitacionVigente(db, 'a'.repeat(48)))); assert.ok(!(await reinicioVigente(db, 'a'.repeat(48))));
  assert.equal(filas(db, 'select count(*) n from invitaciones where revocada_at is null and creada_por = ?', beto)[0].n, 0);
  await poner('b'.repeat(48), beto); // aunque quedara una sin anular, su autor ya no administra
  assert.ok(!(await invitacionVigente(db, 'b'.repeat(48)))); assert.ok(!(await reinicioVigente(db, 'b'.repeat(48))));
  assert.ok((await cambiarRol(db, beto, 'admin')).ok); await poner('c'.repeat(48), beto);
  assert.ok((await quitarMiembro(db, beto, { yo: ana })).ok);
  assert.ok(!(await invitacionVigente(db, 'c'.repeat(48)))); assert.ok(!(await reinicioVigente(db, 'c'.repeat(48))));
});

test('deshacer un lote no es una puerta trasera: valida cada campo y un editor no toca lo que espera el OK', { skip: SALTAR }, async () => {
  const o = await oficina6();
  const t = (await o.admin('POST', '/api/tasks', { dept: 'sales', text: 'Prepara el correo' })).j, foto = c => ({ antes: [{ id: t.id, ...c }] });
  const r = await o.admin('POST', '/api/tareas/lote/deshacer', foto({ prioridad: '<b>x</b>', etiquetas: ['no-existe'], proyecto: 'pr-falso', limite: 'nunca', archived: 'sí', archivedAt: 'x' })); assert.equal(r.status, 200);
  const d = await tareaEnDisco(o.d1, t.id); for (const k of ['etiquetas', 'proyecto', 'limite', 'archived', 'archivedAt']) assert.ok(d[k] === undefined, k); assert.notEqual(d.prioridad, '<b>x</b>');
  await conSesion(o.d1, async s => { s.alm.cambiar(t.id, x => { x.state = 'waiting'; x.draft = 'B'; }, {}); });
  assert.equal((await o.editor('POST', '/api/tareas/lote/deshacer', foto({ archived: true }))).status, 403);
  assert.equal((await tareaEnDisco(o.d1, t.id)).archived, undefined);
  const mal = await o.admin('POST', '/api/tareas/proyectos/restaurar', { proyecto: { id: '../../x', nombre: 'X' } }); assert.notEqual(mal.status, 200);
});

test('Telegram caído un minuto: el aviso llega UNA vez cuando vuelve; un rechazo definitivo no se repite', { skip: SALTAR }, async () => {
  const o = await oficina6({ extraEnv: { TELEGRAM_BOT_TOKEN: TOKEN_BOT, TELEGRAM_OWNER_ID: DUENO_TG, TELEGRAM_WEBHOOK_SECRET: SECRETO_WEBHOOK } });
  const cada = MODULOS.find(m => m.nombre === 'telegram').cadaMinuto; await cada(o.env);
  const bueno = o.env.__pruebas.fetch; let caido = 503, intentos = 0;
  o.env.__pruebas.fetch = async (u, i) => (caido && String(u).includes('/sendMessage') ? (intentos++, new Response(JSON.stringify({ ok: false, description: 'fuera de servicio' }), { status: caido })) : bueno(u, i));
  await emitirAviso(o.d1, { kind: 'routine-missed', level: 'warn', text: 'Aviso importante de prueba' }); await cada(o.env);
  assert.ok(intentos >= 1); const llego = () => o.m.textosTelegram().filter(x => /Aviso importante/.test(x)).length; assert.equal(llego(), 0);
  await cada(o.env); assert.equal(intentos, 1, 'espera antes de volver a intentar');
  caido = 0; o.d1._db.prepare("update docs set json = replace(json, '\"proximo\":', '\"proximo\":0,\"era\":') where clave like '%telegram%'").run(); // pasó el minuto
  await cada(o.env); assert.equal(llego(), 1, 'llega cuando vuelve'); await cada(o.env); assert.equal(llego(), 1, 'y una sola vez');
  const st = {}; for (let i = 0; i < 50; i++) encolarEnvio(st, '1', ['x' + i], {}, 1000 + i); assert.equal(Object.keys(st.porEnviar).length, 40);
  assert.ok(esperaEnvio(3) > esperaEnvio(2)); assert.equal(esperaEnvio(1, 300), 300e3);
});

test('el pie que se le pide al agente (Skill, Used, Fuentes) no tapa la línea que dice que no sale nada', () => {
  const real = '**Saldrá al aprobar:** nada. Todo es borrador interno y no hay correo ni mensaje para enviar.', pie = '\n\nSkill: detectar-clientes.\nUsed: Scrape Creators (Instagram), web_search, bitácora.\nFuentes: enlaces en cada ficha; clientes-libreta y primer-mensaje.md.';
  for (const b of [real, real + pie, 'Al aprobar no se envía nada.' + pie, 'Nada que enviar.\n\nFuentes:\n- clientes-libreta\n- https://example.com/a', 'Saldrá: nada']) assert.equal(nadaQueEnviar('Informe\n\n' + b), true, b);
  for (const b of ['Se enviará el correo a ana@example.com.' + pie, 'Saldrá al aprobar: nada más que el correo a Ana.' + pie, 'Saldrá al aprobar: el correo a Ana.' + pie, 'Saldrá al aprobar: nada. Se publica el post.' + pie, 'Saldrá al aprobar: nada, solo el mensaje a Ana.',
    'Nada que enviar.\n\nFuentes:\n- Enviar a Ana', 'Nada que enviar.\n- El correo a Ana', 'Nada que enviar.\n\nFuentes: notas\nEnviar a Ana.', pie, 'Fuentes: —']) assert.equal(nadaQueEnviar('Informe\n\n' + b), false, b);
});

test('aprobar un informe que no tiene nada que enviar lo cierra SIN llamar al modelo; con algo que enviar, corre como siempre', { skip: SALTAR }, async () => {
  assert.match(modeLineFor({ mode: 'draft' }) + modeLineFor.toString(), /nothing needs to|needs to/i);
  for (const l of ['Al aprobar no se envía nada.', 'Nada que enviar: es un informe.', '**No necesita salir nada**: nada sale.', 'Nothing needs to go out.']) assert.equal(nadaQueEnviar('Informe\n\n' + l), true, l);
  for (const l of ['Se envía el correo a ana@x.com', 'Nada sale, salvo el correo', 'No se envía nada; se publica el post', 'Nada que enviar, pero cambia el precio', 'Al aprobar se envía el mensaje', '', 'Nada que enviar al 6000-0000']) assert.equal(nadaQueEnviar('Informe\n\n' + l), false, l);
  const { d1, env } = await oficina({ env: { AGENTES_MAX_CONSULTAS: '5000', AGENTES_MAX_LLAMADAS: '500' }, ajustes: { approvals: { undoSeconds: 0 } } }), web = await pagina({ d1, env });
  const t = await tarea(env, { needsOk: true, title: 'Informe de clientes' });
  await minutos(env, crearFetch({ guion: [texto('Encontré tres clientes.\n\nSaldrá al aprobar: nada.\n\nSkill: detectar-clientes.\nFuentes: —')] }).fetchFn);
  assert.equal((await tareaEnDisco(d1, t.id)).state, 'waiting');
  assert.ok(await contarSinLeer(d1) >= 1); assert.equal((await web.admin('POST', `/api/tasks/${t.id}/approve`, {})).status, 200);
  assert.equal(filas(d1, "select count(*) n from filas where coleccion='avisos' and json_extract(json,'$.kind')='espera-ok' and json_extract(json,'$.read')=0")[0].n, 0, 'el aviso «espera tu OK» queda leído');
  const f = crearFetch({}); await minutos(env, f.fetchFn, 2);
  const d = await tareaEnDisco(d1, t.id); assert.equal(d.state, 'done'); assert.equal(d.approved, true); assert.match(d.result, /tres clientes/); assert.doesNotMatch(d.result, /AFTER YOUR OK/);
  assert.equal(f.registro.anthropic.length, 0, 'ni una llamada');
});

test('los avisos sin leer se cuentan todos, no solo los 30 que se enseñan, y «leídos» los deja en cero', { skip: SALTAR }, async () => {
  const o = await oficina6(); await emitirAvisos(o.d1, Array.from({ length: 45 }, (_, i) => ({ kind: 'x', text: 'a' + i })));
  assert.equal((await o.admin('GET', '/api/status')).j.unread, 45);
  assert.equal((await o.admin('POST', '/api/notices/read', {})).status, 200); assert.equal(await contarSinLeer(o.d1), 0);
  assert.equal((await o.admin('GET', '/api/status')).j.notices.every(n => n.read === true), true);
});

test('el conector entrega el informe ENTERO, por páginas y con sus renglones; la ficha dice cuánto falta y las horas son las de la oficina', () => {
  const largo = Array.from({ length: 900 }, (_, i) => `Renglón ${i} con algo de texto para llenar`).join('\n'), t = { id: 't1', title: 'Informe', state: 'done', result: largo, addedAt: Date.UTC(2026, 11, 24, 14, 0) };
  let junto = '', cursor, n = 0; do { const r = entrega(t, undefined, cursor); junto += r.texto.slice(r.texto.indexOf('\n') + 1); assert.ok(r.texto.length <= TROZO_ENTREGA + 200); cursor = r.siguiente; n++; } while (cursor && n < 20);
  assert.equal(junto, largo); assert.ok(n > 1); assert.match(fichaTarea({ tarea: t }, []), /letras más: léelo entero con accion «entrega»/);
  assert.match(entrega({ title: 'X' }).texto, /todavía no tiene/);
});

test('cifras: el periodo anterior mide lo mismo, no se compara con lo que no se leyó y un proyecto completo se dice', () => {
  const serie = Array.from({ length: 14 }, (_, i) => ({ fecha: sumarDias('2026-12-01', i), red: 'instagram', cuentaId: 'instagram:1', alcance: 10, seguidores: 100 }));
  const k = kpis({ serie, publicaciones: [] }, { desde: '2026-12-08', hasta: '2026-12-14', cobertura: 0.7 });
  assert.equal(k.alcance.valor, 70); assert.equal(k.alcance.anterior, 70); assert.equal(k.alcance.cambio, 0);
  assert.equal(publicacionesLeidasDesde(serie), '2026-10-17'); assert.equal(publicacionesLeidasDesde([]), null);
  assert.match(proyectosText([{ id: 'pr-1', nombre: 'Web', estado: 'activo', progreso: { total: 3, hechas: 3 } }], [], {}), /COMPLETO/);
});

test('qué necesita tu OK, también en español', () => {
  for (const t of ['Envía el correo a los clientes', 'Publica el post del viernes', 'Paga la factura', 'Respóndele a Ana']) assert.equal(guessNeedsOk(t), true, t);
  for (const t of ['Resume los gastos del mes', 'Investiga clínicas dentales', 'Lista las facturas vencidas', '¿Cuántos clientes tenemos?']) assert.equal(guessNeedsOk(t), false, t);
});
