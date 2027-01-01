// E1 del plan del puente (docs/plan-puente-final.md): el sí se gasta cuando se suelta un intento que PODÍA actuar, y nadie lo relanza sin un sí nuevo. Claude es de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR, crearD1, conLatencia } from './d1-memoria.mjs';

const O = { skip: SALTAR };

test('EL DOBLE DE D1: un lote es una transacción (si una sentencia falla no entra ninguna) y con latencia nadie se cuela en medio', O, async () => {
  const d1 = crearD1(), fila = (id, j = '{}') => d1.prepare("insert into filas (coleccion, id, json, orden, actualizado) values ('x',?,?,0,'')").bind(id, j);
  await assert.rejects(d1.batch([fila('a'), fila('b', '{no es json')]));
  assert.equal(d1._db.prepare("select count(*) n from filas where coleccion = 'x'").get().n, 0, 'la primera tampoco entró');
  const lento = conLatencia(d1, { max: 4 }), f2 = (id) => lento.prepare("insert into filas (coleccion, id, json, orden, actualizado) values ('x',?,'{}',0,'')").bind(id);
  const cuenta = lento.prepare("select count(*) n from filas where coleccion = 'x'");
  const vistos = []; let sigue = true; const mira = (async () => { while (sigue) vistos.push((await cuenta.first()).n); })();
  for (let i = 0; i < 5; i++) await lento.batch([f2('p' + i), f2('q' + i), f2('r' + i)]);
  sigue = false; await mira;
  assert.ok(vistos.every((n) => n % 3 === 0), 'nunca se ve un lote a medias: ' + vistos.join(','));
});

/* ---------- el sí se gasta cuando se suelta un intento que PODÍA actuar ---------- */
import { oficina } from './claudes-ayudas.mjs';

const CORREO = { title: 'Correo', text: 'Envía el correo a Ana con el diseño.' };
const aprobar = async (o, id) => { const r = await o.m.admin('POST', `/api/tasks/${id}/approve`, {}); assert.equal(r.status, 200, JSON.stringify(r.j)); await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(id).run(); await o.minuto(); };
const intentos = (o, id) => o.m.db.prepare('select json from tarea_bitacora where tarea = ? order by n').all(id).map((f) => JSON.parse(f.json)).filter((l) => l.tipo === 'intento');
/** Relanza por una puerta. El reloj de la prueba va años por delante del de verdad (el que usan las rutas): sin esto, lo que queda esperando caducaría en el minuto siguiente. */
const puerta = async (o, quien, ruta, cuerpo = {}) => { const r = await o.m[quien]('POST', ruta, cuerpo); await o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',?) where coleccion = 'tareas' and json_extract(json,'$.state') = 'waiting'").bind(o.m.ahora()).run(); return r; };
const callar = async (o, yo) => { await o.minuto(50 * 60_000); await o.minuto(80 * 60_000); await yo?.renovar(); };
/** Una tarea que envía, con el sí dado y tomada por su hilo (que por tanto PODÍA actuar). */
async function conSi(extra = {}) {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea({ ...CORREO, ...extra });
  await o.minuto(); await aprobar(o, t.id); assert.equal(o.disparos.length, 1); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/);
  return { o, yo, t };
}
const PUERTAS = { // [quién, ruta, cuerpo]: las tres formas de relanzar, también con cuenta de editor
  'run (admin)': ['admin', (id) => `/api/tasks/${id}/run`, {}], 'repeat (editor)': ['editor', (id) => `/api/tasks/${id}/repeat`, {}],
  'estado → next (editor)': ['editor', (id) => `/api/tareas/${id}/estado`, { a: 'next' }], 'estado → next (admin)': ['admin', (id) => `/api/tareas/${id}/estado`, { a: 'next' }],
};

for (const [nombre, [quien, ruta, cuerpo]] of Object.entries(PUERTAS)) test(`CALLADO CON EL SÍ · ${nombre}: no relanza; espera un sí nuevo, y ese sí da exactamente UN disparo`, O, async () => {
  const { o, yo, t } = await conSi(); await callar(o, yo);
  let x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.equal(x.error, true); assert.ok(!x.okClaude, 'el sí se gastó'); assert.equal(x.quizaSalio.motivo, 'callado'); assert.equal(x.intento, 1);
  const L = intentos(o, t.id); assert.equal(L.length, 1, 'UNA línea de bitácora'); assert.deepEqual([L[0].n, L[0].cuenta, L[0].motivo, L[0].podia], [1, 'Claude 1', 'callado', true]); assert.match(L[0].url, /claude\.ai/); assert.ok(L[0].min >= 0);
  const r = await puerta(o, quien, ruta(t.id), cuerpo); assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.esperaSi, true); assert.equal(r.j.state, 'waiting'); assert.equal(r.j.id || r.j.tarea?.id, t.id, 'es la MISMA tarea');
  for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(o.disparos.length, 1, 'cero disparos sin el sí nuevo');
  x = await o.ver(t.id); assert.equal(x.state, 'waiting'); assert.equal(x.previa, true); assert.match(x.ask, /otro hilo pudo haberlo enviado: compruébalo antes de dar el sí/); assert.match(x.draft, /Envía el correo a Ana con el diseño\./); assert.ok(!x.stopped && !x.error);
  assert.equal((await o.m.editor('POST', `/api/tasks/${t.id}/approve`, {})).status, 403, 'el sí sigue siendo de un administrador');
  await aprobar(o, t.id); assert.equal(o.disparos.length, 2); x = await o.ver(t.id); assert.ok(x.okClaude); assert.ok(!x.quizaSalio, 'el sí nuevo borra la duda'); assert.equal(x.intento, 2);
  for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(o.disparos.length, 2, 'exactamente uno');
  assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Enviado.' }); assert.equal((await o.ver(t.id)).state, 'done');
});

test('EL BORRADOR APROBADO se conserva idéntico: el resultado bueno no se pisa con el motivo y el sí nuevo es sobre el MISMO borrador', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id });
  await yo({ accion: 'entregar', tarea: t.id, resultado: 'Hola Ana: aquí va el diseño.', pide_ok: true }); await aprobar(o, t.id);
  assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /EL BORRADOR APROBADO ===\nHaz exactamente esto\.\nHola Ana: aquí va el diseño\./); await callar(o, yo);
  let x = await o.ver(t.id); assert.equal(x.error, true); assert.equal(x.result, 'Hola Ana: aquí va el diseño.', 'vigilar no pisa el resultado bueno'); assert.match(x.lastError, /no me ha contestado/); assert.ok(x.quizaSalio);
  assert.equal((await puerta(o, 'admin', `/api/tasks/${t.id}/run`, {})).j.esperaSi, true);
  x = await o.ver(t.id); assert.equal(x.state, 'waiting'); assert.equal(x.draft, 'Hola Ana: aquí va el diseño.'); assert.ok(!x.previa, 'no es un permiso para empezar: es el borrador'); assert.match(x.ask, /compruébalo antes de dar el sí/);
  await o.minuto(); assert.equal((await o.ver(t.id)).draft, 'Hola Ana: aquí va el diseño.', 'el reloj tampoco lo pisa');
  await aprobar(o, t.id); assert.equal(o.disparos.length, 3); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /EL BORRADOR APROBADO ===\nHaz exactamente esto\.\nHola Ana: aquí va el diseño\./);
});

test('DETENER con el sí dado lo gasta; sin permiso, «run» limpia «detenida» y el hilo nuevo puede entregar', O, async () => {
  const { o, yo, t } = await conSi(); assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/stop`, {})).status, 200);
  let x = await o.ver(t.id); assert.equal(x.stopped, true); assert.equal(x.quizaSalio.motivo, 'detenido'); assert.ok(!x.okClaude); assert.match(x.result, /Detenida por ti/); assert.equal(intentos(o, t.id).at(-1).motivo, 'detenido');
  assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'tarde' })).mal, true, 'lo que entregue un detenido no cuenta');
  assert.equal((await puerta(o, 'admin', `/api/tasks/${t.id}/run`, {})).j.esperaSi, true); await o.minuto(); assert.equal(o.disparos.length, 1); x = await o.ver(t.id); assert.equal(x.state, 'waiting'); assert.ok(!x.stopped);
  const u = await o.tarea({ title: 'Diseño 2' }); await o.minuto(); assert.equal(o.disparos.length, 2); await yo({ accion: 'tomar', tarea: u.id }); await o.m.admin('POST', `/api/tasks/${u.id}/stop`, {});
  assert.ok(!(await o.ver(u.id)).quizaSalio, 'no podía enviar nada'); const r = await o.m.admin('POST', `/api/tasks/${u.id}/run`, {}); assert.equal(r.j.state, 'next'); assert.ok(!r.j.esperaSi);
  x = await o.ver(u.id); assert.ok(!x.stopped && !x.error && !x.doneAt && !x.result, '«run» la reabre limpia');
  await o.minuto(); assert.equal(o.disparos.length, 3); await yo({ accion: 'tomar', tarea: u.id }); assert.equal((await yo({ accion: 'entregar', tarea: u.id, resultado: 'Hecho' })).mal, false); assert.equal((await o.ver(u.id)).state, 'done');
});

test('«PEDIRME EL SÍ» APAGADO: el hilo podía actuar; si se calla, ni el interruptor lo relanza sin un sí', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento({ pideSi: false }); const t = await o.tarea(CORREO); await o.minuto(); assert.equal(o.disparos.length, 1);
  assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /te deja actuar sin preguntarle/); assert.equal((await o.ver(t.id)).externo.podia, true); await callar(o, yo);
  assert.equal((await o.ver(t.id)).quizaSalio.motivo, 'callado'); assert.equal((await puerta(o, 'admin', `/api/tasks/${t.id}/repeat`, {})).j.esperaSi, true);
  for (let k = 0; k < 2; k++) await o.minuto(); assert.equal(o.disparos.length, 1); await aprobar(o, t.id); assert.equal(o.disparos.length, 2);
});

test('PREGUNTAR con el sí lo gasta: al contestar no vuelve solo, espera un sí nuevo', O, async () => {
  const { o, yo, t } = await conSi(); assert.equal((await yo({ accion: 'preguntar', tarea: t.id, texto: '¿A qué correo de Ana?' })).mal, false);
  let x = await o.ver(t.id); assert.equal(x.state, 'next'); assert.equal(x.quizaSalio.motivo, 'pregunta'); assert.ok(!x.okClaude); assert.equal(intentos(o, t.id).at(-1).motivo, 'pregunta');
  const dep = x.bloqueadaPor[0]; await o.m.admin('POST', `/api/tasks/${dep}/comment`, { text: 'Al de la oficina.' }); await o.m.admin('POST', `/api/tareas/${dep}/estado`, { a: 'done' });
  await o.minuto(); assert.equal(o.disparos.length, 1); x = await o.ver(t.id); assert.equal(x.state, 'waiting'); assert.match(x.ask, /compruébalo/);
  await aprobar(o, t.id); assert.equal(o.disparos.length, 2); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /Respuesta: Al de la oficina\./);
});

for (const estado of [401, 403, 404, 429]) test(`UN DISPARO RECHAZADO (${estado}) no gasta el sí: vuelve a la cola con él`, O, async () => {
  const o = await oficina({ responde: () => new Response('{}', { status: estado, headers: { 'retry-after': '60' } }) }), yo = await o.conectar(); await o.momento(); const t = await o.tarea(CORREO);
  await o.minuto(); await aprobar(o, t.id); assert.equal(o.disparos.length, 1);
  const x = await o.ver(t.id); assert.equal(x.state, 'next'); assert.ok(x.okClaude, 'el sí sigue'); assert.ok(!x.quizaSalio); assert.deepEqual(intentos(o, t.id).map((l) => [l.motivo, l.podia]), [['rechazo', false]]);
  o.responde = () => new Response(JSON.stringify({ claude_code_session_url: 'https://claude.ai/code/s2' }), { status: 200 }); await o.momento(); await o.minuto(2 * 60_000);
  assert.equal(o.disparos.length, 2); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/);
});

test('ENTREGA TARDÍA de un callado que tuvo permiso: se cierra como hecha, con o sin «pide_ok», y nunca vuelve a esperar ni a disparar', O, async () => {
  const { o, yo, t } = await conSi(); await callar(o, yo); await puerta(o, 'admin', `/api/tasks/${t.id}/run`, {}); assert.equal((await o.ver(t.id)).state, 'waiting');
  const e = await yo({ accion: 'entregar', tarea: t.id, resultado: 'Enviado a Ana a las 10:02.', pide_ok: true }); assert.equal(e.mal, false, e.t);
  let x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.ok(!x.error); assert.ok(!x.quizaSalio && !x.previa && !x.draft); assert.equal(x.result, 'Enviado a Ana a las 10:02.');
  assert.ok(o.m.db.prepare("select json from filas where coleccion = 'avisos'").all().some((f) => /entregó tarde «Correo»/.test(f.json)));
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/approve`, {})).status, 400, 'ya no hay nada que aprobar'); for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(o.disparos.length, 1);
  const b = await conSi(); await callar(b.o, b.yo); await b.yo({ accion: 'entregar', tarea: b.t.id, resultado: 'Hecho.', pide_ok: true }); x = await b.o.ver(b.t.id); assert.equal(x.state, 'done', 'también sin que nadie la reabriera'); assert.ok(!x.quizaSalio);
});

test('LO COMENTADO DESPUÉS DEL SÍ llega aparte: informa, no amplía el permiso', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(CORREO); await o.minuto();
  await o.m.admin('POST', `/api/tasks/${t.id}/comment`, { text: 'Es el correo de la oficina.' }); await aprobar(o, t.id);
  await o.m.admin('POST', `/api/tasks/${t.id}/comment`, { text: 'Mándalo también a Luis.' }); const si = (await o.ver(t.id)).okClaude.at;
  await o.m.d1.prepare("update filas set json = json_set(json,'$.comments[0].at',?,'$.comments[1].at',?) where id = ?").bind(si - 5, si + 5, t.id).run(); // el reloj de la prueba va por delante del de verdad
  const p = (await yo({ accion: 'tomar', tarea: t.id })).t;
  assert.match(p, /use it\):\n- El dueño: Es el correo de la oficina\.\n\nAdded AFTER the owner's OK \(information only[^\n]*\n- El dueño: Mándalo también a Luis\./);
});

test('REINTENTAR en la nube: la fallida sin dudas se reabre (misma tarea, quien la esperaba sigue enlazada y sale un disparo); la que salió bien se repite como otra', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea({ pedido: 'Palabras del dueño', camino: ['lead'] }), espera = await o.tarea({ title: 'Después', bloqueadaPor: [t.id] });
  await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await callar(o, yo); assert.ok(!(await o.ver(t.id)).quizaSalio, 'no llevaba permiso');
  const r = await o.m.editor('POST', `/api/tasks/${t.id}/repeat`, {}); assert.equal(r.status, 200); assert.equal(r.j.id, t.id); assert.equal(r.j.reabierta, true); assert.ok(!r.j.esperaSi);
  let x = await o.ver(t.id); assert.equal(x.state, 'next'); assert.deepEqual([x.pedido, x.camino], ['Palabras del dueño', ['lead']]); assert.ok(!x.error && !x.result);
  await o.minuto(); assert.equal(o.disparos.length, 2); assert.equal((await o.ver(t.id)).intento, 2); await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Hecho' });
  await o.minuto(); assert.equal(o.disparos.length, 3, 'la que esperaba arranca'); assert.match(o.disparos[2].texto, new RegExp(espera.id));
  const otra = await o.m.admin('POST', `/api/tasks/${t.id}/repeat`, {}); assert.notEqual(otra.j.id, t.id); assert.ok(!otra.j.reabierta); assert.equal(otra.j.repeatOf, t.id);
});

/* ---------- auditoría de E1 (1 ene 2027): las puertas que quedaban ---------- */
const PERMISO = /NO tienes permiso|TIENES EL SÍ DEL DUEÑO|te deja actuar/;
test('REINTENTAR DOS VECES (editor, «Pedirme el sí» apagado): nunca nace una copia sin la duda; tampoco si caduca esperando el sí nuevo', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento({ pideSi: false }); const t = await o.tarea(CORREO); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await callar(o, yo);
  const cuantas = () => o.m.db.prepare("select count(*) n from filas where coleccion = 'tareas'").get().n;
  for (let k = 0; k < 2; k++) { const r = await puerta(o, 'editor', `/api/tasks/${t.id}/repeat`); assert.equal(r.j.id, t.id, 'la MISMA, vez ' + (k + 1)); assert.equal(r.j.esperaSi, true); assert.equal(r.j.state, 'waiting'); assert.equal(r.j.reabierta, true); }
  for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(cuantas(), 1); assert.equal(o.disparos.length, 1, 'cero disparos sin el sí nuevo');
  assert.equal(avisosDe(o, 'espera-ok').filter((a) => /otro hilo pudo/.test(a.text)).length, 1, 'la segunda pulsación no avisa otra vez');
  await o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',1) where id = ?").bind(t.id).run(); await o.minuto(); // caduca esperando ese sí
  let x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.equal(x.expired, true); assert.ok(x.quizaSalio && !x.error);
  const r = await puerta(o, 'editor', `/api/tasks/${t.id}/repeat`); assert.equal(r.j.id, t.id); assert.equal(r.j.esperaSi, true);
  for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(cuantas(), 1); assert.equal(o.disparos.length, 1);
  x = await o.ver(t.id); assert.equal(x.state, 'waiting'); assert.ok(!x.expired); await aprobar(o, t.id); assert.equal(o.disparos.length, 2, 'el sí nuevo da exactamente uno');
});
const avisosDe = (o, kind) => o.m.db.prepare("select json from filas where coleccion = 'avisos'").all().map((f) => JSON.parse(f.json)).filter((a) => a.kind === kind);

test('UN HILO EN VUELO AL PUBLICAR (sin «podia» apuntado) que llevaba el sí: al callarse lo gasta y un editor no lo relanza', O, async () => {
  const { o, yo, t } = await conSi();
  await o.m.d1.prepare("update filas set json = json_remove(json,'$.externo.podia','$.intento') where id = ?").bind(t.id).run(); await callar(o, yo);
  const x = await o.ver(t.id); assert.ok(x.quizaSalio, 'pudo haberlo enviado'); assert.ok(!x.okClaude);
  const r = await puerta(o, 'editor', `/api/tasks/${t.id}/repeat`); assert.equal(r.j.esperaSi, true); for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(o.disparos.length, 1);
});

test('ENTREGA TARDÍA de un trabajo REHECHO sin permiso: el borrador corregido pide el OK (la duda era de un intento anterior)', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id });
  await yo({ accion: 'entregar', tarea: t.id, resultado: 'Borrador v1', pide_ok: true }); await aprobar(o, t.id); await yo({ accion: 'tomar', tarea: t.id }); await callar(o, yo);
  await puerta(o, 'admin', `/api/tasks/${t.id}/run`); assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/reject`, { feedback: 'No lo mandes así: cambia el precio' })).status, 200); await o.minuto();
  assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /NO tienes permiso/); await callar(o, yo); assert.equal((await o.ver(t.id)).externo.podia, false);
  const e = await yo({ accion: 'entregar', tarea: t.id, resultado: 'Borrador v2 con el precio nuevo. Falta enviarlo.', pide_ok: true }); assert.match(e.t, /Espera el sí del dueño/);
  const x = await o.ver(t.id); assert.equal(x.state, 'waiting'); assert.equal(x.draft, 'Borrador v2 con el precio nuevo. Falta enviarlo.'); assert.equal(avisosDe(o, 'claude-listo').length, 0, 'nadie dice «ya no espera tu sí»');
  await o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',?) where id = ?").bind(o.m.ahora(), t.id).run(); const antes = o.disparos.length;
  await aprobar(o, t.id); assert.equal(o.disparos.length, antes + 1, 'con el OK, el corregido sale'); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /EL BORRADOR APROBADO ===\nHaz exactamente esto\.\nBorrador v2/);
});

test('REINTENTAR una fallida ARCHIVADA: vuelve a verse y corre; y nace con sus reintentos automáticos enteros', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await callar(o, yo);
  await o.m.admin('POST', `/api/tasks/${t.id}/archive`, { archived: true });
  await o.m.d1.prepare("update filas set json = json_set(json,'$.attempts',2,'$.timeoutMul',2,'$.lastErrorKind','transient') where id = ?").bind(t.id).run();
  const r = await o.m.admin('POST', `/api/tasks/${t.id}/repeat`); assert.equal(r.j.id, t.id); assert.ok(!r.j.archived && !r.j.attempts && !r.j.timeoutMul && !r.j.lastErrorKind);
  await o.minuto(); assert.equal(o.disparos.length, 2, 'arranca');
});

test('CORREGIR una DETENIDA: el hilo nuevo la puede tomar y entregar (ya no lleva «detenida»)', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id });
  await o.m.admin('POST', `/api/tasks/${t.id}/stop`); assert.equal((await o.ver(t.id)).stopped, true);
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/revise`, { feedback: 'hazlo en azul' })).status, 200); await o.minuto(); assert.equal(o.disparos.length, 2); assert.ok(!(await o.ver(t.id)).stopped);
  const p = await yo({ accion: 'tomar', tarea: t.id }); assert.equal(p.mal, false, p.t); assert.match(p.t, /hazlo en azul/);
  assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'En azul.' })).mal, false); assert.equal((await o.ver(t.id)).result, 'En azul.');
});

test('EL PERMISO SE FIJA AL TOMAR: si el dueño apaga «Pedirme el sí» con el hilo trabajando, «leer» sigue diciendo lo que se apuntó', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea({ title: 'Diseño', text: 'Diseña la tarjeta' }); await o.minuto();
  assert.equal((await yo({ accion: 'tomar', tarea: t.id })).t.match(PERMISO)[0], 'NO tienes permiso'); await o.guardar({ pideSi: false });
  assert.equal((await yo({ accion: 'leer', tarea: t.id })).t.match(PERMISO)[0], 'NO tienes permiso'); await callar(o, yo); assert.ok(!(await o.ver(t.id)).quizaSalio);
  const u = await o.tarea({ title: 'Otro', text: 'Diseña otra tarjeta' }); await o.minuto(); assert.equal((await yo({ accion: 'tomar', tarea: u.id })).t.match(PERMISO)[0], 'te deja actuar', 'el siguiente sí nace con el interruptor nuevo');
});
