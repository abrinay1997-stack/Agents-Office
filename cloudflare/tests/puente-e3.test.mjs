// E3 del plan del puente (docs/plan-puente-final.md): alarmas honestas. Un hilo que trabaja callado no parece muerto, un trabajo que nadie viene a buscar avisa (una vez por agente y día),
// la clave de idempotencia solo se suelta si la herramienta dice que no hizo nada, y el permiso «trabajar» no ve los ajustes de la oficina. Claude es de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR, crearD1 } from './d1-memoria.mjs';
import { oficina } from './claudes-ayudas.mjs';
import { conIdempotencia, PREFIJO_IDEM } from '../worker/lib/mcp/capa1/idempotencia.js';
import { guardarDoc, leerDoc } from '../worker/lib/almacen.js';
import { explicarCola, planear, sinEntrar } from '../../tareas/cola.mjs';
import { LIMITES_DE_FABRICA } from '../../limites-campos.mjs';

const O = { skip: SALTAR }, MIN = 60_000, H = 3600e3, RONDA = { forma: 'ronda', cuenta: 'Claude 1' };
const version = (o, id) => o.m.db.prepare("select json_extract(json,'$.version') v from filas where coleccion = 'tareas' and id = ?").get(id).v;
const avisos = (o, re) => o.m.db.prepare("select json from filas where coleccion = 'avisos'").all().map((f) => JSON.parse(f.json)).filter((a) => re.test(a.key || ''));
const desde = (o, id, ms) => o.m.d1.prepare("update filas set json = json_set(json,'$.addedAt',?) where coleccion = 'tareas' and id = ?").bind(ms, id).run();

/* ---------- «visto» ---------- */
test('VISTO: toda llamada válida del hilo que tiene el trabajo lo renueva, como mucho cada 5 minutos; quien no lo tiene no lo toca', O, async () => {
  const o = await oficina(), yo = await o.conectar(), otro = await o.conectar('Claude 2'); await o.guardar(RONDA); const t = await o.tarea();
  await yo({ accion: 'tomar', tarea: t.id }); const t0 = (await o.ver(t.id)).externo.visto; assert.equal(t0, o.m.ahora());
  o.m.avanzar(2 * MIN); let v = version(o, t.id); assert.ok(!(await yo({ accion: 'leer', tarea: t.id })).mal); assert.equal((await o.ver(t.id)).externo.visto, t0, 'a los 2 minutos no se escribe'); assert.equal(version(o, t.id), v);
  o.m.avanzar(8 * MIN); assert.ok(!(await yo({ accion: 'leer', tarea: t.id })).mal); assert.equal((await o.ver(t.id)).externo.visto, o.m.ahora(), '«leer» también cuenta como señal de vida');
  v = version(o, t.id); await yo({ accion: 'leer', tarea: t.id }); await yo({ accion: 'leer', tarea: t.id, pagina: 1 }); assert.equal(version(o, t.id), v, 'dos llamadas seguidas escriben una vez');
  o.m.avanzar(6 * MIN); assert.ok(!(await yo({ accion: 'comprobante', tarea: t.id, texto: 'Correo enviado a Ana hoy.' })).mal); assert.equal((await o.ver(t.id)).externo.visto, o.m.ahora(), 'dejar un comprobante también');
  o.m.avanzar(6 * MIN); const antes = (await o.ver(t.id)).externo.visto; assert.ok((await otro({ accion: 'leer', tarea: t.id })).mal); assert.equal((await o.ver(t.id)).externo.visto, antes, 'otra conexión no renueva nada');
});

test('VISTO: un hilo que lee y deja cosas sin anotar no se da por callado', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea(); await yo({ accion: 'tomar', tarea: t.id });
  for (let k = 0; k < 5; k++) { await o.minuto(50 * MIN); await yo.renovar(); assert.ok(!(await yo({ accion: 'leer', tarea: t.id })).mal, 'vuelta ' + k); }
  const x = await o.ver(t.id); assert.equal(x.state, 'doing', 'tras 250 minutos leyendo (el plazo es 120)'); assert.ok(!x.error);
});

/* ---------- «nadie viene a buscarlo» ---------- */
test('NADIE VIENE: un trabajo que lleva más de N horas esperando a una IA que no entra da UN aviso por agente y día, con la causa; al día siguiente, otro', O, async () => {
  const N = LIMITES_DE_FABRICA.esperaSinEntrar; assert.equal(N, 6);
  const o = await oficina(); await o.conectar(); await o.guardar(RONDA); const t = await o.tarea(), u = await o.tarea({ title: 'Otro' }); await desde(o, t.id, o.m.ahora()); await desde(o, u.id, o.m.ahora());
  await o.minuto((N - 1) * H); assert.equal(avisos(o, /^claude-no-entra-/).length, 0, 'antes de N horas, nada');
  await o.minuto(2 * H); let A = avisos(o, /^claude-no-entra-/); assert.equal(A.length, 1, 'uno por agente, no uno por trabajo'); assert.equal(A[0].level, 'warn'); assert.match(A[0].key, /^claude-no-entra-gfx-\d{4}-\d\d-\d\d$/);
  assert.match(A[0].text, /2 trabajos/); assert.match(A[0].text, /más de 6 horas/); assert.match(A[0].text, /no ha entrado/);
  for (let k = 0; k < 5; k++) await o.minuto(); assert.equal(avisos(o, /^claude-no-entra-/).length, 1, 'no se repite cada minuto');
  const hoy = new Date(o.m.ahora()); const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 23, 58).getTime();
  if (fin - o.m.ahora() > 7 * H) { await o.minuto(fin - o.m.ahora()); assert.equal(avisos(o, /^claude-no-entra-/).length, 1, 'ni a las 6 horas, el mismo día: nunca dos'); }
  await o.minuto(26 * H); A = avisos(o, /^claude-no-entra-/); assert.equal(new Set(A.map((a) => a.key)).size, A.length, 'una clave, un aviso'); assert.ok(A.length >= 2 && A.length <= 3, 'al día siguiente, otro: ' + A.length);
});

test('NADIE VIENE: dice el rechazo apuntado en la ficha; y si la IA está trabajando en otra cosa de ese agente, no es que no entre', O, async () => {
  const o = await oficina({ responde: () => new Response('{}', { status: 401 }) }), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await desde(o, t.id, o.m.ahora());
  await o.minuto(); assert.equal(o.disparos.length, 1); assert.equal((await o.ver(t.id)).state, 'next', 'rechazado: sigue en la cola');
  await o.minuto(7 * H); const A = avisos(o, /^claude-no-entra-/); assert.equal(A.length, 1); assert.match(A[0].text, /La última vez que lo llamé/); assert.equal(o.disparos.length, 1, 'y no lo vuelve a llamar solo');
  const p = await oficina(), yo2 = await p.conectar(); await p.guardar(RONDA); const a = await p.tarea(), b = await p.tarea({ title: 'La segunda' }); await desde(p, a.id, p.m.ahora()); await desde(p, b.id, p.m.ahora());
  await yo2({ accion: 'tomar', tarea: a.id });
  for (let k = 0; k < 9; k++) { await p.minuto(50 * MIN); await yo2.renovar(); await yo2({ accion: 'anotar', tarea: a.id, texto: 'sigo' }); }
  assert.equal(avisos(p, /^claude-no-entra-/).length, 0, 'la segunda espera a su agente, que está ocupado');
  await yo2({ accion: 'entregar', tarea: a.id, resultado: 'Listo.' }); await p.minuto(); assert.equal(avisos(p, /^claude-no-entra-/).length, 0, 'acaba de entregar: la IA sí entra, la cuenta empieza ahora');
  await p.minuto(7 * H); assert.equal(avisos(p, /^claude-no-entra-/).length, 1, 'y si desde ahí pasan N horas, avisa');
  void yo;
});

test('ESTADO: el ámbar de la cola por «espera a su Claude» usa el mismo N, y lo que espera a un bloqueo no cuenta desde antes de soltarse', () => {
  const ahora = 100 * H, t = (id, x = {}) => ({ id, state: 'next', agent: 'gfx', addedAt: ahora - 7 * H, ...x }), ext = new Set(['gfx']), ms = 6 * H;
  let ex = explicarCola([t('a')], { ahora, externos: ext, esperaSinEntrarMs: ms }); assert.equal(ex.razones.claude, 1); assert.equal(ex.sinEntrar, 1); assert.match(ex.texto, /1 lleva más de 6 horas esperando a una IA que no entra/);
  ex = explicarCola([t('a', { addedAt: ahora - 5 * H })], { ahora, externos: ext, esperaSinEntrarMs: ms }); assert.equal(ex.sinEntrar, 0); assert.doesNotMatch(ex.texto, /no entra/);
  ex = explicarCola([t('a')], { ahora, externos: ext }); assert.equal(ex.sinEntrar, 0, 'sin N (la oficina local) no hay alarma');
  assert.equal(explicarCola([t('a')], { ahora, esperaSinEntrarMs: ms }).sinEntrar, 0, 'un agente por API no espera a ninguna IA');
  const lista = [t('m', { state: 'done', doneAt: ahora - 1 * H, startedAt: ahora - 9 * H }), t('a', { bloqueadaPor: ['m'] })];
  assert.equal(explicarCola(lista, { ahora, externos: ext, esperaSinEntrarMs: ms }).sinEntrar, 0, 'se soltó hace una hora');
  const por = sinEntrar([t('a'), t('b'), t('c', { agent: 'otro' })], planear([t('a'), t('b'), t('c', { agent: 'otro' })], { ahora, externos: ext }).puestos, { ahora, ms });
  assert.deepEqual([...por.keys()], ['gfx']); assert.equal(por.get('gfx').length, 2);
});

test('ESTADO: la comprobación «Cola de trabajo» se pone en ámbar con el límite de Ajustes', O, async () => {
  const o = await oficina(); await o.guardar(RONDA); const t = await o.tarea(); const cola = async () => (await o.m.admin('GET', '/api/status')).j.checks.find((c) => c.id === 'cola');
  await desde(o, t.id, Date.now() - 5 * H); assert.equal((await cola()).state, 'ok', 'el reloj de la ruta es el de verdad');
  await desde(o, t.id, Date.now() - 7 * H); const c = await cola(); assert.equal(c.state, 'warn'); assert.match(c.detail, /esperando a una IA que no entra/);
  await guardarDoc(o.m.d1, 'ajustes', { agentes: { claudes: true }, limites: { esperaSinEntrar: 12 } }); assert.equal((await cola()).state, 'ok', 'con 12 horas en Ajustes, 7 no alarman');
});

/* ---------- idempotencia ---------- */
const idem = (db, fn, x = {}) => conIdempotencia(db, { conexionId: 'c1', herramienta: 'h', clave: 'clave-0001', ms: 1000, fn, ...x });
test('IDEMPOTENCIA: un error con efecto se recuerda y se devuelve CON esError; solo «sinEfecto» suelta la clave', O, async () => {
  const db = crearD1(); let n = 0;
  const a = await idem(db, async () => { n++; return { esError: true, texto: '502: Meta no contestó' }; }); assert.equal(a.esError, true);
  const b = await idem(db, async () => { n++; return { texto: 'otra vez' }; }); assert.equal(n, 1, 'no se repite'); assert.equal(b.esError, true, 'y sigue siendo un error'); assert.match(b.texto, /502: Meta no contestó/); assert.match(b.texto, /no se repitió/);
  const db2 = crearD1(); n = 0;
  const c = await idem(db2, async () => { n++; return { esError: true, sinEfecto: true, texto: 'Falta «resultado».' }; }); assert.equal(c.esError, true); assert.ok(!('sinEfecto' in c), 'la marca no sale de aquí');
  const d = await idem(db2, async () => { n++; return { texto: 'hecho' }; }); assert.equal(n, 2, 'tras una validación se puede repetir con la misma clave'); assert.equal(d.texto, 'hecho'); assert.ok(!d.esError);
  assert.match((await idem(db2, async () => { n++; return 'x'; })).texto, /hecho[\s\S]*no se repitió/); assert.equal(n, 2);
});

test('IDEMPOTENCIA: lo que LANZA un «no» suelta la clave, como siempre; un 5xx es dudoso (pudo hacer algo): se recuerda como error y no se repite solo', O, async () => {
  for (const e of [Object.assign(new Error('falta el título'), { status: 400 }), new Error('falta el `id`')]) {
    const db = crearD1(); let n = 0;
    await assert.rejects(idem(db, async () => { n++; throw e; })); assert.equal((await idem(db, async () => { n++; return 'ok'; })).texto, 'ok'); assert.equal(n, 2);
  }
  const db = crearD1(); let n = 0;
  await assert.rejects(idem(db, async () => { n++; throw Object.assign(new Error('502: Meta no contestó a tiempo'), { status: 502 }); }), /502/);
  const r = await idem(db, async () => { n++; return 'ok'; }); assert.equal(n, 1, 'no se repite sola'); assert.equal(r.esError, true); assert.match(r.texto, /falló por dentro/); assert.doesNotMatch(r.texto, /Meta/, 'el detalle interno no se guarda');
});

test('IDEMPOTENCIA: la misma clave con OTROS argumentos es un error claro; sin argumentos no se compara; una clave vieja (sin huella) vale como está', O, async () => {
  const db = crearD1(); let n = 0; const fn = async () => { n++; return 'hecho'; };
  await idem(db, fn, { args: { accion: 'anotar', texto: 'uno', clave_idempotencia: 'clave-0001' } });
  assert.match((await idem(db, fn, { args: { texto: 'uno', accion: 'anotar', clave_idempotencia: 'otra-cosa' } })).texto, /no se repitió/, 'el orden de los campos y la propia clave no cuentan');
  const otro = await idem(db, fn, { args: { accion: 'anotar', texto: 'dos' } }); assert.equal(otro.esError, true); assert.match(otro.texto, /ya se usó con otros datos/); assert.equal(n, 1);
  assert.match((await idem(db, fn)).texto, /no se repitió/, 'quien no pasa argumentos (capa 1) no compara');
  const db2 = crearD1(); await guardarDoc(db2, `${PREFIJO_IDEM}c1:h:clave-0001`, { estado: 'hecho', at: 1, texto: 'de antes' });
  const v = await idem(db2, fn, { args: { accion: 'lo que sea' } }); assert.match(v.texto, /de antes[\s\S]*no se repitió/); assert.ok(!v.esError); assert.equal(n, 1);
  const g = (await leerDoc(db, `${PREFIJO_IDEM}c1:h:clave-0001`)).valor; assert.equal(g.estado, 'hecho'); assert.ok(g.huella); assert.ok(!('esError' in g) || g.esError === false);
});

test('IDEMPOTENCIA EN mi_trabajo: una validación no gasta la clave; un error tras tomar el trabajo se recuerda como error; otros datos con la misma clave, error', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea(); await yo({ accion: 'tomar', tarea: t.id });
  const k = { clave_idempotencia: 'entrega-0001' };
  const sin = await yo({ accion: 'entregar', tarea: t.id, ...k }); assert.ok(sin.mal); assert.match(sin.t, /Falta «resultado»/);
  const bien = await yo({ accion: 'entregar', tarea: t.id, resultado: 'Aquí está.', ...k }); assert.ok(!bien.mal, bien.t); assert.equal((await o.ver(t.id)).state, 'done', 'la misma clave sirvió tras «Falta resultado»');
  const rep = await yo({ accion: 'entregar', tarea: t.id, resultado: 'Aquí está.', ...k }); assert.ok(!rep.mal); assert.match(rep.t, /no se repitió/);
  const otra = await yo({ accion: 'entregar', tarea: t.id, resultado: 'Otra cosa.', ...k }); assert.ok(otra.mal); assert.match(otra.t, /ya se usó con otros datos/); assert.equal((await o.ver(t.id)).result, 'Aquí está.');
  const ya = await yo({ accion: 'anotar', tarea: t.id, texto: 'tarde', clave_idempotencia: 'nota-00001' }); assert.ok(ya.mal); assert.match(ya.t, /no lo tiene este hilo/);
  const u = await o.tarea({ title: 'Dos' }); await yo({ accion: 'tomar', tarea: u.id });
  assert.ok(!(await yo({ accion: 'anotar', tarea: u.id, texto: 'tarde', clave_idempotencia: 'nota-00001' })).mal, '«no lo tiene este hilo» no hizo nada: la clave quedó libre');
  assert.equal((await o.ver(u.id)).notas.length, 1);
});

/* ---------- el permiso «trabajar» ---------- */
test('TRABAJAR: no ve ni llama ajustes, equipo, dimitri_chats ni conectores; todo lo demás, igual que antes', O, async () => {
  const o = await oficina(), FUERA = ['ajustes', 'equipo', 'dimitri_chats', 'conectores'];
  const lista = async (alcance) => { const c = await o.m.conectar({ alcance, nombre: 'Lista ' + alcance }); return { tok: c.tokens.access_token, n: (await o.m.rpc(c.tokens.access_token, 'tools/list', {})).j.result.tools.map((h) => h.name).sort() }; };
  const L = await lista('lectura'), T = await lista('trabajar');
  for (const f of FUERA) { assert.ok(L.n.includes(f), `lectura sigue viendo ${f}`); assert.ok(!T.n.includes(f), `trabajar no ve ${f}`); }
  assert.deepEqual(T.n, [...L.n.filter((x) => !FUERA.includes(x)), 'mi_trabajo'].sort(), 'lo demás no cambia');
  for (const f of FUERA) { const r = await o.m.llamar(T.tok, f, { accion: 'listar' }); assert.equal(r.j.result.isError, true, f); assert.match(r.j.result.content[0].text, /trabajos de sus agentes/); }
  assert.equal((await o.m.llamar(T.tok, 'como_funciona', {})).j.result.isError, false);
});

/* ---------- auditoría de E3 (1 ene 2027) ---------- */
test('NADIE VIENE: el tiempo que tardó el DUEÑO en dar el sí no es de la IA: aprobar tras 10 horas no acusa a nadie; 7 horas después sin entrar, sí', O, async () => {
  const aprobar = async (o, id) => { await o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',?) where id = ?").bind(o.m.ahora(), id).run(); assert.equal((await o.m.admin('POST', `/api/tasks/${id}/approve`, {})).status, 200);
    await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(id).run(); await o.minuto(); };
  const o = await oficina(), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea(); await desde(o, t.id, o.m.ahora());
  await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Borrador', pide_ok: true }); o.m.avanzar(10 * H);
  await aprobar(o, t.id); assert.equal((await o.ver(t.id)).state, 'next'); assert.equal(avisos(o, /^claude-no-entra-/).length, 0, 'borrador aprobado tarde');
  await o.minuto(7 * H); assert.equal(avisos(o, /^claude-no-entra-/).length, 1, 'desde el sí, sí cuenta');
  const b = await oficina(); await b.conectar(); await b.guardar(RONDA); const u = await b.tarea({ title: 'Correo', text: 'Envía el correo a Ana con el diseño.' }); await desde(b, u.id, b.m.ahora());
  await b.minuto(); assert.equal((await b.ver(u.id)).state, 'waiting'); b.m.avanzar(10 * H); await aprobar(b, u.id); assert.equal(avisos(b, /^claude-no-entra-/).length, 0, 'permiso para empezar dado tarde');
});

test('IDEMPOTENCIA EN mi_trabajo: un enlace, un comprobante o un archivo que no pasan la validación no gastan la clave', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea(); await yo({ accion: 'tomar', tarea: t.id });
  const k = { clave_idempotencia: 'enlace-0001' }, mal = await yo({ accion: 'enlace', tarea: t.id, url: 'ftp://x', ...k }); assert.ok(mal.mal); assert.match(mal.t, /https:\/\//);
  const bien = await yo({ accion: 'enlace', tarea: t.id, url: 'https://www.canva.com/design/x', ...k }); assert.ok(!bien.mal, bien.t); assert.match(bien.t, /Enlace guardado/);
  const a = { clave_idempotencia: 'archivo-001' }; assert.ok((await yo({ accion: 'archivo', tarea: t.id, nombre: 'sin-extension', ...a })).mal);
  const ok = await yo({ accion: 'archivo', tarea: t.id, nombre: 'nota.txt', ...a }); assert.ok(!ok.mal, ok.t); assert.match(ok.t, /Sube el archivo con esta orden/);
});
