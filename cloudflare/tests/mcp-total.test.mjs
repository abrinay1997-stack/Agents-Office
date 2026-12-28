// «Acceso total» (28 dic 2026, pedido por el dueño): una conexión a la que un administrador se lo dio usa la oficina entera. Aquí se vigila lo que NO puede fallar:
//  · que solo lo dé una persona con su sesión, que se quite al instante, y que los otros tres alcances sigan sin aprobar, publicar ni gastar;
//  · que toda ruta que escribe esté clasificada, que la identidad y los secretos estén vetados y que una IA no se dé permisos a sí misma;
//  · que «con tu sí» no haga NADA en la primera llamada, valga una vez y vuelva a preguntar si la cifra sube; y que «no» sea no.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { mundo } from './mcp-ayudas.mjs';
import { ESCRIBEN } from './rutas-escriben.mjs';
import { clasificar, decidir, CATALOGO, FUNCIONES_VETADAS } from '../worker/lib/mcp/total/reglas.js';
import { rutaLimpia, subio, comoTexto } from '../worker/lib/mcp/total/puente.js';
import { direccionPublica, subirArchivo } from '../worker/lib/mcp/total/archivos.js';
import { usarFetchDePrueba } from '../worker/lib/anuncios-nube.js';
import { crearMetaStand, TOKEN_STAND, CUENTA_STAND } from '../../tests/meta-stand.mjs';
import { PERMISOS_LECTURA, PERMISOS_ANUNCIOS } from '../../contenido/meta.mjs';
import { prepararMeta } from './ayuda-meta.mjs';
import { guardarDoc } from '../worker/lib/almacen.js';
import { podar } from '../worker/lib/mantenimiento.js';

const TODO = { publicar: 'libre', anuncios: 'libre', generar: 'libre', borrar: 'libre', ajustes: 'libre' };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const texto = (r) => r.j.result.content[0].text, mal = (r) => r.j.result.isError;
async function oficina({ ia } = {}) {
  const m = await mundo(); const tok = (await m.conectar({ alcance: 'total', nombre: 'Claude' })).tokens.access_token;
  if (ia) await permisos(m, ia);
  const usar = (metodo, ruta, cuerpo, extra = {}) => m.llamar(tok, 'oficina_total', { accion: 'llamar', metodo, ruta, ...(cuerpo ? { cuerpo } : {}), ...extra });
  const tarea = async (x = {}) => { const r = await m.admin('POST', '/api/tasks', { dept: 'marketing', text: 'Escribe un saludo para clientes', needsOk: true, idea: true, ...x }); return r.j.task?.id || r.j.id; };
  const ver = async (id) => { const f = m.db.prepare("select json from filas where coleccion = 'tareas' and id = ?").get(id); return f ? JSON.parse(f.json) : null; };
  return { m, tok, usar, tarea, ver };
}
const permisos = (m, ia) => m.admin('POST', '/api/settings', { changes: Object.fromEntries(Object.entries(ia).map(([k, v]) => [`ia.${k}`, v])) });

/* ---------- las reglas (puras) ---------- */
test('REGLAS: toda ruta de la oficina que escribe está vetada o clasificada (una nueva hace fallar esta prueba)', () => {
  const sueltas = [];
  for (const r of ESCRIBEN) if (['POST', 'PUT', 'PATCH'].every((m) => clasificar(m, r, {}).sinClasificar)) sueltas.push(r);
  assert.deepEqual(sueltas, [], 'rutas que escriben y que lib/mcp/total/reglas.js no conoce (mientras tanto preguntan siempre)');
});
test('REGLAS: la identidad, los secretos y la llave del conector están vetados con cualquier método, también para leer', () => {
  const vetadas = ['/api/yo', '/api/yo/contrasena', '/api/yo/sesiones/cerrar', '/api/equipo', '/api/equipo/invitaciones', '/api/acceso', '/api/salir', '/api/invitacion/aceptar', '/api/conectar-claude', '/api/conectar-claude/cortar-todas',
    '/api/conectar-claude/' + 'a'.repeat(32) + '/total', '/api/restablecer', '/api/restablecer/confirmar', '/api/migrar/docs', '/api/conectores/gmail/token', '/api/conectores/gmail/oauth', '/api/conectores/oauth/vuelta',
    '/api/settings/telegram', '/api/vinculo-telegram/codigo', '/api/chat/canales', '/api/chat/canales/x/mensajes', '/api/notas-personales', '/api/notificaciones/config', '/api/hook/x', '/api/telegram/x', '/api/live', '/api/anuncios/conversiones/webhook'];
  for (const r of vetadas) for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) assert.ok(clasificar(m, r, {}).veto, `${m} ${r}`);
  assert.equal(clasificar('POST', '/api/chat', { agent: 'x' }).veto, undefined, 'hablar con un agente sí');
});
test('REGLAS: una IA no se da permisos, no mete secretos ni toca los interruptores del acceso', () => {
  assert.ok(clasificar('POST', '/api/settings', { changes: { 'ia.publicar': 'libre' } }).veto);
  assert.ok(clasificar('POST', '/api/settings', { changes: { name: 'X', 'ia.borrar': 'libre' } }).veto);
  assert.deepEqual(clasificar('POST', '/api/settings', { changes: { 'limites.gastosIaDia': 80 } }).clases, ['ajustes']);
  for (const id of FUNCIONES_VETADAS) assert.ok(clasificar('POST', '/api/funciones', { id, activo: true }).veto, id);
  for (const k of ['token', 'secreto']) assert.ok(clasificar('POST', '/api/conectores', { nombre: 'x', url: 'https://x.com', [k]: 'abc' }).veto, k);
});
test('REGLAS: cada cosa en su clase, también cuando lo dice el cuerpo', () => {
  const c = (...a) => clasificar(...a).clases.sort();
  assert.deepEqual(c('POST', '/api/tasks/a/approve', {}), ['publicar']);
  assert.deepEqual(c('POST', '/api/tasks', { dept: 'emails', text: 'x' }), []);
  assert.deepEqual(c('POST', '/api/tasks', { dept: 'emails', text: 'x', needsOk: false }), ['publicar']);
  assert.deepEqual(c('POST', '/api/agentes/a/ejecutar', { texto: 'x', aprobada: true }), ['publicar']);
  assert.deepEqual(c('PATCH', '/api/contenido/piezas/p', { estado: 'aprobada' }), ['publicar']);
  assert.deepEqual(c('POST', '/api/tareas/lote', { ids: ['a'], accion: 'borrar' }), ['borrar']);
  assert.deepEqual(c('POST', '/api/contenido/bandeja/x/enviar', { texto: 'hola' }), ['publicar']);
  assert.deepEqual(c('POST', '/api/anuncios/accion', { tipo: 'pausar', id: '1' }), []);
  assert.deepEqual(c('POST', '/api/anuncios/accion', { tipo: 'activar', id: '1' }), ['anuncios']);
  assert.deepEqual(c('POST', '/api/anuncios/accion', { id: '1' }), ['anuncios'], 'sin tipo, lo más estricto');
  assert.deepEqual(c('POST', '/api/anuncios/accion', { tipo: 'archivar', id: '1' }), ['borrar']);
  assert.deepEqual(c('POST', '/api/media/jobs', {}), ['generar']);
  assert.deepEqual(c('DELETE', '/api/conectores/gmail'), ['borrar']);
  assert.deepEqual(c('POST', '/api/sub/ops', { msg: 'x' }), ['anuncios', 'borrar', 'generar', 'publicar']);
  assert.equal(clasificar('POST', '/api/media/trash/purge', {}).siempre, true); assert.equal(clasificar('POST', '/api/brain/upload', { replace: true }).siempre, true);
  assert.equal(clasificar('POST', '/api/algo-nuevo', {}).siempre, true, 'lo desconocido pregunta siempre');
});
test('REGLAS: rige lo más estricto, y «siempre» no lo quita «sin preguntarme»', () => {
  assert.deepEqual(decidir({ clases: ['publicar', 'borrar'] }, { ...TODO, borrar: 'no' }), { no: 'borrar' });
  assert.deepEqual(decidir({ clases: ['publicar', 'borrar'] }, { ...TODO, borrar: 'confirmar' }), { confirmar: true });
  assert.deepEqual(decidir({ clases: ['publicar'] }, TODO), { confirmar: false }); assert.deepEqual(decidir({ clases: [], siempre: true }, TODO), { confirmar: true });
});
test('CATÁLOGO: cada ruta que se anuncia está permitida y clasificada', () => {
  for (const linea of Object.values(CATALOGO).flat()) for (const x of linea.matchAll(/\b(GET|POST|PUT|PATCH|DELETE)(?: y (POST|PUT))? (\/api\/(?:<[^>]*>|[^\s·<])+)/g)) {
    const ruta = x[3].replace(/<[^>]*>/g, 'g0123456789ab');
    for (const m of [x[1], x[2]].filter(Boolean)) { const c = clasificar(m, ruta, {}); assert.ok(!c.veto && !c.sinClasificar, `${m} ${ruta}: ${c.veto || 'sin clasificar'}`); }
  }
});
test('RUTAS: solo caminos limpios de la oficina', () => {
  for (const r of ['/api/tasks/../yo', '//evil.com/api/x', 'https://x.com/api/tasks', '/api//yo', '/api/x%2f..%2fyo', '/api/ x', '/api/a\\b', '/media/x', '/mcp', '']) assert.equal(rutaLimpia(r), null, r);
  assert.deepEqual(rutaLimpia('/api/yo/'), { ruta: '/api/yo', completa: '/api/yo' }); assert.equal(rutaLimpia('/api/media?q=a').completa, '/api/media?q=a');
});
test('CIFRAS: subir vuelve a preguntar; igual o menos, no; una cifra nueva cuenta como subida', () => {
  assert.equal(subio({ dia: 10 }, { dia: 10 }), false); assert.equal(subio({ dia: 10 }, { dia: 8 }), false); assert.equal(subio({ dia: 10 }, { dia: 10.5 }), true);
  assert.equal(subio(null, { usd: 1 }), true); assert.equal(subio({ dia: 1 }, { dia: NaN }), true); assert.equal(subio({}, {}), false);
});
test('RESPUESTAS: el testigo del segundo paso no sale, y lo largo va por páginas sin perder nada', () => {
  const r = comoTexto({ status: 200, texto: '', j: { confirmar: { token: 'SECRETO', texto: 'US$5' } } }); assert.doesNotMatch(r.texto, /SECRETO/); assert.match(r.texto, /US\$5/);
  const j = { filas: Array.from({ length: 3000 }, (_, i) => ({ id: 'fila-' + i })) }; let cur, todo = '', n = 0;
  do { const p = comoTexto({ status: 200, texto: '', j }, cur); todo += p.texto.replace(/\n\[van \d+ de \d+ letras\]$/, ''); cur = p.siguiente; assert.ok(p.texto.length < 20_000); } while (cur && ++n < 50);
  assert.deepEqual(JSON.parse(todo), j);
});
test('ARCHIVOS: solo se baja de sitios públicos por https, también después de una redirección', async () => {
  for (const u of ['http://x.com/a.png', 'https://127.0.0.1/a.png', 'https://[::1]/a', 'https://localhost/a', 'https://10.0.0.1/a', 'https://a.internal/x',
    'https://u:p@x.com/a', 'https://x.com:8443/a', 'https://oficina.test/a', 'ftp://x.com/a', 'https://2130706433/a']) assert.ok(direccionPublica(u, 'oficina.test').error, u);
  assert.ok(direccionPublica('https://cdn.ejemplo.com/a.png').url);
  const vistos = []; const r = await subirArchivo({ env: {}, db: null }, { url: 'https://ok.com/a.png' }, { fetchFn: async (u) => { vistos.push(u); return new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/meta' } }); } });
  assert.equal(r.esError, true); assert.equal(vistos.length, 1, 'no siguió la redirección a la red interna');
});

/* ---------- de punta a punta ---------- */
test('DARLO Y QUITARLO: solo un administrador con su sesión; vale al instante; quitarlo devuelve el alcance de antes; los otros alcances ni lo ven', { skip: SALTAR }, async () => {
  const m = await mundo(); const tok = (await m.conectar({ alcance: 'oficina' })).tokens.access_token;
  const nombres = async () => (await m.rpc(tok, 'tools/list')).j.result.tools.map((t) => t.name);
  assert.ok(!(await nombres()).includes('oficina_total')); assert.equal(mal(await m.llamar(tok, 'oficina_total', { accion: 'catalogo' })), true);
  const id = (await m.admin('GET', '/api/conectar-claude')).j.conexiones[0].id;
  assert.equal((await m.editor('POST', `/api/conectar-claude/${id}/total`, { activo: true })).status, 403); assert.equal((await m.admin('POST', `/api/conectar-claude/${id}/total`, { activo: 'si' })).status, 422);
  assert.equal((await m.admin('POST', `/api/conectar-claude/${'0'.repeat(32)}/total`, { activo: true })).status, 404);
  assert.equal((await m.admin('POST', `/api/conectar-claude/${id}/total`, { activo: true })).j.conexiones[0].alcance, 'total');
  assert.ok((await nombres()).includes('oficina_total'));
  const auto = await m.llamar(tok, 'oficina_total', { accion: 'llamar', metodo: 'POST', ruta: `/api/conectar-claude/${id}/total`, cuerpo: { activo: true }, confirmado: true }); assert.equal(mal(auto), true, 'una IA no se lo da');
  const q = await m.admin('POST', `/api/conectar-claude/${id}/total`, { activo: false }); assert.equal(q.j.conexiones[0].alcance, 'oficina');
  assert.ok(!(await nombres()).includes('oficina_total')); assert.equal(mal(await m.llamar(tok, 'oficina_total', { accion: 'llamar', metodo: 'GET', ruta: '/api/tasks' })), true);
});
test('AL CONECTAR se puede elegir, sobrevive a la renovación y, sin la migración, cae al alcance menor', { skip: SALTAR }, async () => {
  const m = await mundo(); const c = await m.conectar({ alcance: 'total' });
  const r = await m.token({ grant_type: 'refresh_token', refresh_token: c.tokens.refresh_token, client_id: c.cli }); assert.equal(r.status, 200);
  assert.equal(mal(await m.llamar(r.j.access_token, 'oficina_total', { accion: 'catalogo' })), false);
  m.db.exec('drop table mcp_total'); assert.equal(mal(await m.llamar(r.j.access_token, 'oficina_total', { accion: 'catalogo' })), true);
  assert.equal((await m.admin('GET', '/api/conectar-claude')).j.conexiones[0].alcance, 'gasto');
});
test('CON TU SÍ (de fábrica): la primera llamada no hace nada, la segunda igual con confirmado sí, y una sola vez', { skip: SALTAR }, async () => {
  const o = await oficina(), id = await o.tarea(); assert.ok(id);
  const a = await o.usar('DELETE', `/api/tasks/${id}`, undefined, { confirmado: true }); assert.match(texto(a), /TODAVÍA NO SE HIZO/, 'un «confirmado» sin haberlo enseñado no vale'); assert.ok(await o.ver(id));
  const otro = await o.tarea({ text: 'Otra tarea distinta' }); assert.match(texto(await o.usar('DELETE', `/api/tasks/${otro}`, undefined, { confirmado: true })), /TODAVÍA/, 'el sí de una no vale para otra');
  const b = await o.usar('DELETE', `/api/tasks/${id}`, undefined, { confirmado: true }); assert.equal(mal(b), false, texto(b)); assert.equal(await o.ver(id), null);
  assert.match(texto(await o.usar('DELETE', `/api/tasks/${id}`, undefined, { confirmado: true })), /TODAVÍA/, 'un solo uso');
  o.m.avanzar(31 * 60e3); assert.match(texto(await o.usar('DELETE', `/api/tasks/${otro}`, undefined, { confirmado: true })), /TODAVÍA/, 'vence a los 30 minutos'); assert.ok(await o.ver(otro));
});
test('SIN PREGUNTAR y NO: lo que diga Ajustes → IA conectada', { skip: SALTAR }, async () => {
  const o = await oficina({ ia: { borrar: 'libre' } }), id = await o.tarea();
  assert.equal(mal(await o.usar('DELETE', `/api/tasks/${id}`)), false); assert.equal(await o.ver(id), null);
  await permisos(o.m, { borrar: 'no' }); const id2 = await o.tarea({ text: 'Segunda' });
  const r = await o.usar('DELETE', `/api/tasks/${id2}`, undefined, { confirmado: true }); assert.equal(mal(r), true); assert.match(texto(r), /IA conectada/); assert.ok(await o.ver(id2));
});
test('AJUSTES: cambia un límite con el sí del dueño; sus propios permisos, nunca', { skip: SALTAR }, async () => {
  const o = await oficina(), c = { changes: { 'limites.gastosIaDia': 77 } };
  await o.usar('POST', '/api/settings', c); const r = await o.usar('POST', '/api/settings', c, { confirmado: true }); assert.equal(mal(r), false, texto(r));
  assert.equal((await o.m.admin('GET', '/api/settings')).j.values['limites.gastosIaDia'], 77);
  const n = await o.usar('POST', '/api/settings', { changes: { 'ia.publicar': 'libre' } }, { confirmado: true }); assert.equal(mal(n), true);
  assert.notEqual((await o.m.admin('GET', '/api/settings')).j.values['ia.publicar'], 'libre');
});
test('LEER: cualquier parte de la oficina, sin gastar el tope de cambios; lo de cada persona, no', { skip: SALTAR }, async () => {
  const o = await oficina(); await o.m.admin('POST', '/api/settings', { changes: { 'limites.cambiosIaMinuto': 1 } });
  for (const r of ['/api/tasks', '/api/settings', '/api/contenido', '/api/media', '/api/costs', '/api/conectores']) { const x = await o.usar('GET', r); assert.equal(mal(x), false, r + ': ' + texto(x)); }
  for (const r of ['/api/yo', '/api/chat/canales', '/api/notas-personales', '/api/equipo']) assert.equal(mal(await o.usar('GET', r)), true, r);
  assert.equal(mal(await o.usar('POST', '/api/tasks', { dept: 'marketing', text: 'una', idea: true })), false);
  const x = await o.usar('POST', '/api/tasks', { dept: 'marketing', text: 'dos', idea: true }); assert.equal(mal(x), true); assert.match(texto(x), /tope de 1 por minuto/);
});
test('TARJETAS DE GASTO: solo las de su propia conexión', { skip: SALTAR }, async () => {
  const o = await oficina({ ia: TODO }), t = o.m.ahora();
  o.m.db.prepare("insert into mcp_solicitudes (id, familia, user_id, conexion, herramienta, args, resumen, cifra_usd, topes, hash, estado, creada_at, vence_at)"
    + " values ('g0123456789ab', 'otra', ?, 'Otra', 'generar_imagen', '{}', 'x', 1, '{}', 'h', 'espera', ?, ?)").run(o.m.db.prepare('select id from users limit 1').get().id, t, t + 1e7);
  const r = await o.usar('POST', '/api/conectar-claude/solicitudes/g0123456789ab/aprobar', {}); assert.equal(mal(r), true); assert.match(texto(r), /no la abrió esta conexión/);
});
test('HACER EL TRABAJO DE UN AGENTE: recibe sus instrucciones y entrega en su nombre; si pide el OK, espera; si no, queda hecha con su nota', { skip: SALTAR }, async () => {
  const o = await oficina(), agente = (await o.m.admin('GET', '/api/agents')).j.agents.find((a) => a.department === 'marketing');
  const p = texto(await o.m.llamar(o.tok, 'trabajo_de_agente', { accion: 'preparar', agente: agente.id, texto: 'Envía un correo de bienvenida al cliente' }));
  assert.match(p, new RegExp(agente.name)); assert.match(p, /INSTRUCCIONES DEL AGENTE/); assert.match(p, /correo de bienvenida/);
  const id = /TAREA (\S+)/.exec(p)[1]; assert.equal((await o.ver(id)).state, 'idea', 'no la toma el agente mientras tanto');
  const e = await o.m.llamar(o.tok, 'trabajo_de_agente', { accion: 'entregar', tarea: id, resultado: '# Bienvenida\n\nHola.' }); assert.equal(mal(e), false, texto(e));
  let t = await o.ver(id); assert.equal(t.state, 'waiting'); assert.match(t.draft, /Hola/); assert.equal(t.agent, agente.id); assert.equal(t.hechaPor, 'Claude');
  const id2 = await o.tarea({ needsOk: false, text: 'Resume la semana', agent: agente.id }), e2 = await o.m.llamar(o.tok, 'trabajo_de_agente', { accion: 'entregar', tarea: id2, resultado: 'Semana tranquila.' }); assert.equal(mal(e2), false, texto(e2));
  t = await o.ver(id2); assert.equal(t.state, 'done'); assert.ok(t.note); assert.match(o.m.db.prepare('select texto from notas where nombre = ?').get(t.note).texto, /Semana tranquila/);
  assert.equal(mal(await o.m.llamar(o.tok, 'trabajo_de_agente', { accion: 'entregar', tarea: id2, resultado: 'otra vez' })), true, 'una hecha no se pisa');
});
test('ANUNCIOS (Meta de mentira): enseña la cifra sin gastar ni soltar el testigo; con el sí enciende; pausar no pregunta; el tope del dueño manda aunque vaya «sin preguntarme»', { skip: SALTAR }, async (t) => {
  const g = crearMetaStand({ permisos: [...PERMISOS_LECTURA, ...PERMISOS_ANUNCIOS] }), ids = await prepararMeta(g); usarFetchDePrueba(g.fetchFn); t.after(() => usarFetchDePrueba(null));
  const m = await mundo({ extraEnv: { META_ACCESS_TOKEN: TOKEN_STAND, META_GRAPH_HOST: 'https://graph.test' } }); // secrets-ok: de mentira
  await guardarDoc(m.d1, 'config-local', { anuncios: { cuenta: CUENTA_STAND, topeDiario: 30, topeMensual: 300, topeCampana: 150 }, contenido: { modo: 'simulacro' } });
  assert.equal((await m.admin('POST', '/api/anuncios/sincronizar', {})).status, 202);
  const tok = (await m.conectar({ alcance: 'total' })).tokens.access_token, estado = (id) => g.st.campanas[id].status;
  const accion = (cuerpo, extra = {}) => m.llamar(tok, 'oficina_total', { accion: 'llamar', metodo: 'POST', ruta: '/api/anuncios/accion', cuerpo, ...extra });
  const a = await accion({ tipo: 'activar', id: ids.combo }); assert.match(texto(a), /TODAVÍA NO SE HIZO/); assert.match(texto(a), /US\$/, 'dice la cifra'); assert.equal(estado(ids.combo), 'PAUSED');
  for (const f of (await m.d1.prepare("select token from anuncios_tokens").all().catch(() => ({ results: [] }))).results) assert.ok(!texto(a).includes(f.token), 'el testigo no sale');
  const b = await accion({ tipo: 'activar', id: ids.combo }, { confirmado: true }); assert.equal(mal(b), false, texto(b)); assert.equal(estado(ids.combo), 'ACTIVE');
  assert.equal(mal(await accion({ tipo: 'pausar', id: ids.combo })), false); assert.equal(estado(ids.combo), 'PAUSED', 'pausar no pregunta');
  await permisos(m, TODO); const c = await accion({ tipo: 'activar', id: ids.grande }); assert.equal(mal(c), true, 'pasa del tope: ' + texto(c)); assert.equal(estado(ids.grande), 'PAUSED');
  await permisos(m, { anuncios: 'no' }); assert.equal(mal(await accion({ tipo: 'activar', id: ids.combo }, { confirmado: true })), true); assert.equal(estado(ids.combo), 'PAUSED');
});
test('CONTENIDO: aprobar una pieza pide el sí y luego la aprueba de verdad; editar no pregunta', { skip: SALTAR }, async () => {
  const o = await oficina(), dia = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  const c = await o.usar('POST', '/api/contenido/piezas', { titulo: 'Afiche', texto: 'Hola', redes: ['facebook'], fecha: dia, hora: '10:00', estado: 'revision' }); assert.equal(mal(c), false, texto(c));
  const id = JSON.parse(texto(c)).pieza.id, estado = async () => (await o.m.admin('GET', '/api/contenido')).j.piezas.find((p) => p.id === id).estado;
  assert.match(texto(await o.usar('POST', `/api/contenido/piezas/${id}/aprobar`, {})), /TODAVÍA/); assert.notEqual(await estado(), 'aprobada');
  const r = await o.usar('POST', `/api/contenido/piezas/${id}/aprobar`, {}, { confirmado: true }); assert.equal(mal(r), false, texto(r)); assert.equal(await estado(), 'aprobada');
});
test('AUDITORÍA: queda la ruta, la clase y si llevaba el sí; nunca el cuerpo', { skip: SALTAR }, async () => {
  const o = await oficina(); await o.usar('POST', '/api/settings', { changes: { name: 'NOMBRE-CENTINELA' } });
  const filas = o.m.db.prepare("select detalle from auditoria where tipo = 'mcp'").all().map((f) => f.detalle); assert.ok(filas.some((d) => /"evento":"total"/.test(d) && /\/api\/settings/.test(d) && /pregunta/.test(d)));
  assert.ok(!filas.some((d) => /CENTINELA/.test(d)));
});
test('ARCHIVO: sube en base64 y luego lo mira como imagen de verdad', { skip: SALTAR }, async () => {
  const objetos = new Map(), MEDIA = { put: async (k, v) => { objetos.set(k, Buffer.from(v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? v : await new Response(v).arrayBuffer())); return {}; }, head: async (k) => (objetos.has(k) ? { size: objetos.get(k).length } : null),
    get: async (k) => (objetos.has(k) ? { size: objetos.get(k).length, body: objetos.get(k), arrayBuffer: async () => { const b = objetos.get(k); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } } : null), delete: async (k) => objetos.delete(k) };
  const m = await mundo({ extraEnv: { MEDIA } }), tok = (await m.conectar({ alcance: 'total' })).tokens.access_token;
  const s = await m.llamar(tok, 'archivo_del_estudio', { accion: 'subir', datos: PNG, nombre: 'punto.png' }); assert.equal(mal(s), false, texto(s));
  const id = /«([^»]+)»/.exec(texto(s))[1], v = await m.llamar(tok, 'archivo_del_estudio', { accion: 'ver', id }); assert.equal(mal(v), false, texto(v));
  assert.equal(v.j.result.content[1].type, 'image'); assert.equal(v.j.result.content[1].mimeType, 'image/png'); assert.equal(v.j.result.content[1].data, PNG);
});
test('PODA: el «Acceso total» de una conexión que ya no existe se borra; el de una viva se queda', { skip: SALTAR }, async () => {
  const o = await oficina(), uid = o.m.db.prepare('select id from users limit 1').get().id, cuantas = () => o.m.db.prepare('select familia from mcp_total').all().map((f) => f.familia);
  const viva = cuantas(); assert.equal(viva.length, 1);
  o.m.db.prepare("insert into mcp_total (familia, user_id, at) values ('huerfana', ?, 1)").run(uid);
  const b = await podar(o.m.d1 || o.m.env.DB, Date.now() + 2 * 864e5); assert.equal(b.mcp_total, 1); assert.deepEqual(cuantas(), viva);
});
