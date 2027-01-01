// E2 del plan del puente: lo que pasa AL TERMINAR una tarea ocurre la cierre quien la cierre —el dueño en la página, un agente por API o un agente con su propia IA—,
// y entra en el MISMO lote que el cierre. Antes solo pasaba si cerraba una ruta de la página, y nunca al fallar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { cargarTareas, conSesion, abrirSesion } from '../worker/lib/tareas/sesion.js';
import { idRepetida } from '../../tareas/efectos.mjs';
import { TRABAJO } from '../../tareas/trabajo-externo.mjs';
import { oficina } from './claudes-ayudas.mjs';
import * as A from './agentes-ayudas.mjs';

const O = { skip: SALTAR };
const REP = { repetir: { cada: 'semana', modo: 'alcompletar' } };
const avisos = (db, kind) => db.prepare("select json from filas where coleccion = 'avisos'").all().map((f) => JSON.parse(f.json)).filter((a) => a.kind === kind);
const bitacora = (db, id, tipo) => db.prepare('select json from tarea_bitacora where tarea = ? order by n').all(id).map((f) => JSON.parse(f.json)).filter((l) => l.tipo === tipo);
const hijas = async (d1, id) => (await cargarTareas(d1)).filter((t) => t.repeatOf === id);

test('CIERRA EL DUEÑO EN LA PÁGINA: nace UNA repetida, con un id que todas las rutas admiten; reabrir y cerrar otra vez no crea otra', O, async () => {
  const o = await oficina(), { m } = o, t = await o.tarea({ agent: undefined, person: 'Tú', title: 'Revisar la caja', text: '', ...REP });
  const hecha = () => m.admin('POST', `/api/tareas/${t.id}/estado`, { a: 'done' });
  assert.equal((await hecha()).status, 200);
  let h = await hijas(m.d1, t.id); assert.equal(h.length, 1); assert.equal(h[0].id, idRepetida(t.id)); assert.equal((await o.ver(t.id)).siguiente, h[0].id);
  for (const r of [['GET', `/api/tareas/${h[0].id}`], ['GET', `/api/tareas/${h[0].id}/bitacora`], ['POST', `/api/tareas/${h[0].id}/nota`, { texto: 'vale' }], ['POST', `/api/tareas/${h[0].id}/organizar`, { prioridad: 'alta' }]]) assert.equal((await m.admin(...r)).status, 200, r[1]);
  assert.equal((await m.admin('POST', `/api/tareas/${t.id}/estado`, { a: 'next' })).status, 200); assert.equal((await hecha()).status, 200);
  assert.equal((await hijas(m.d1, t.id)).length, 1, 'la misma, no dos');
});

test('CIERRA UN AGENTE CON SU PROPIA IA: también nace la repetida y sigue la que lo esperaba; si se calla, UN aviso de que otra lo espera', O, async () => {
  const o = await oficina(), yo = await o.conectar(), { m } = o; await o.momento();
  const t = await o.tarea({ needsOk: false, ...REP }), b = await o.tarea({ title: 'Publicar el diseño', needsOk: false, bloqueadaPor: [t.id] });
  await o.minuto(); assert.equal((await yo({ accion: 'tomar', tarea: t.id })).mal, false); assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'Listo.' })).mal, false);
  const h = await hijas(m.d1, t.id); assert.equal(h.length, 1, 'la repetida nació al entregar'); assert.equal(h[0].id, idRepetida(t.id)); assert.equal(h[0].agent, 'gfx');
  assert.equal(bitacora(m.db, b.id, 'desbloqueada').length, 1); assert.equal(avisos(m.db, 'desbloqueada').length, 1);
  await o.minuto(); assert.equal((await o.ver(b.id)).state, 'doing', 'y la que esperaba sale sola');
  const c = await o.tarea({ title: 'Mandar a imprenta', needsOk: false, bloqueadaPor: [b.id] });
  await o.minuto(TRABAJO.SIN_TOMAR_MS + 864e5); await o.minuto(); await o.minuto(); // nadie tomó b: se da por callada
  const x = await o.ver(b.id); assert.equal(x.state, 'done'); assert.ok(x.error);
  const av = avisos(m.db, 'dep-fallo'); assert.equal(av.length, 1, 'un aviso, no uno por minuto'); assert.match(av[0].text, /«Publicar el diseño» falló, y la espera «Mandar a imprenta»/);
  assert.equal((await o.ver(c.id)).state, 'next'); assert.equal(bitacora(m.db, c.id, 'desbloqueada').length, 0, 'lo que falló no suelta a nadie');
});

test('CIERRA UN AGENTE POR API: la repetida nace igual, y un fallo que otra espera avisa una vez', O, async () => {
  const { d1, env } = await A.oficina({ conector: false, env: { AGENTES_MAX_CONSULTAS: '5000', AGENTES_MAX_LLAMADAS: '500' } }), { fetchFn } = A.crearFetch({ guion: [A.texto('Contestado.\nFuentes: ninguna.')] });
  const t = await A.tarea(env, REP); await A.minutos(env, fetchFn, 3);
  assert.equal((await A.tareaEnDisco(d1, t.id)).state, 'done'); const h = await hijas(d1, t.id); assert.equal(h.length, 1); assert.equal(h[0].id, idRepetida(t.id));
  const mala = A.crearFetch({ fallaAnthropic: { estado: 400, mensaje: 'no' } }), f = await A.tarea(env, { title: 'La que falla' }); await A.tarea(env, { title: 'La que espera', bloqueadaPor: [f.id] });
  await A.minutos(env, mala.fetchFn, 4);
  const x = await A.tareaEnDisco(d1, f.id); assert.equal(x.state, 'done'); assert.ok(x.error, JSON.stringify(x).slice(0, 300));
  assert.equal(avisos(d1._db, 'dep-fallo').length, 1);
});

test('UN EFECTO QUE FALLA no tumba el guardado: la tarea queda cerrada y se avisa', O, async () => {
  const o = await oficina(), { m } = o, t = await o.tarea({ agent: undefined, person: 'Tú', title: 'Caja', text: '', ...REP });
  const roto = { nombreAgente: (id) => id, get aprobaciones() { throw new Error('contexto roto'); } }; // la fábrica de tareas lo lee para repetir: revienta ahí
  await conSesion(m.d1, { contexto: roto }, async (s) => { s.alm.cambiar(t.id, (x) => { x.state = 'done'; x.doneAt = 5; }, { por: 'dueno' }); });
  assert.equal((await o.ver(t.id)).state, 'done'); assert.equal((await hijas(m.d1, t.id)).length, 0); assert.match(avisos(m.db, 'efecto-fallo')[0].text, /«Caja» quedó guardada.*contexto roto/);
});

test('TODO EN UN LOTE: el cierre, la repetida y la bitácora entran juntos (si el lote choca, no queda la madre cerrada sin su hija)', O, async () => {
  const o = await oficina(), { m } = o, t = await o.tarea({ agent: undefined, person: 'Tú', title: 'Caja', text: '', ...REP }); let lotes = 0;
  const s = await abrirSesion({ ...m.d1, batch: (l) => { lotes++; return m.d1.batch(l); } });
  s.alm.cambiar(t.id, (x) => { x.state = 'done'; x.doneAt = 5; }, { por: 'dueno' }); await s.terminar();
  assert.equal(lotes, 1); assert.equal((await hijas(m.d1, t.id)).length, 1);
});

/* ---------- auditoría de E2 (1 ene 2027): «caducada» no se queda pegada ---------- */
const caducar = async (o, id) => { await o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',1) where id = ?").bind(id).run(); await o.minuto(); assert.equal((await o.ver(id)).expired, true); };
const ok = async (o, id) => { await o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',?) where id = ?").bind(o.m.ahora(), id).run(); assert.equal((await o.m.admin('POST', `/api/tasks/${id}/approve`, {})).status, 200);
  await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(id).run(); await o.minuto(); };
test('CADUCADA, CORREGIDA Y TERMINADA BIEN: ya no cuenta como caducada: nace la repetida y sigue la que la esperaba, sin avisos falsos', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(REP), b = await o.tarea({ title: 'Después', needsOk: false, bloqueadaPor: [t.id] });
  await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'v1', pide_ok: true }); await caducar(o, t.id);
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/revise`, { feedback: 'en azul' })).status, 200); await o.minuto(); assert.ok(!(await o.ver(t.id)).expired, 'al reabrirla deja de estar caducada');
  await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'v2', pide_ok: true }); await ok(o, t.id);
  await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'enviado v2' });
  const x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.ok(!x.error && !x.expired); assert.equal((await hijas(o.m.d1, t.id)).length, 1, 'nace la repetida');
  const n = avisos(o.m.db, 'dep-fallo').length; for (let k = 0; k < 3; k++) await o.minuto();
  assert.notEqual((await o.ver(b.id)).state, 'next', 'la que esperaba arrancó'); assert.equal(avisos(o.m.db, 'dep-fallo').length, n, 'ningún «caducó» más');
});

test('CADUCADA Y PASADA A UNA PERSONA que la cierra: tampoco queda caducada', O, async () => {
  const o = await oficina(); await o.momento(); const t = await o.tarea();
  await o.m.d1.prepare("update filas set json = json_set(json,'$.state','done','$.expired',json('true'),'$.doneAt',1,'$.result','x') where id = ?").bind(t.id).run();
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/person`, { person: 'Tú' })).status, 200); assert.ok(!(await o.ver(t.id)).expired);
  assert.equal((await o.m.admin('POST', `/api/tareas/${t.id}/estado`, { a: 'done' })).status, 200); const x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.ok(!x.expired);
});

test('EL AVISO DICE «REINTÉNTALA» Y REINTENTARLA SIRVE: una caducada se reabre (la misma), y al terminar bien sigue la que la esperaba', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar({ forma: 'ronda', cuenta: 'Claude 1' }); const t = await o.tarea(), b = await o.tarea({ title: 'Después', needsOk: false, bloqueadaPor: [t.id] });
  await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'v1', pide_ok: true }); await caducar(o, t.id);
  assert.match(avisos(o.m.db, 'dep-fallo')[0].text, /caducó sin tu visto bueno.*Reinténtala/);
  const r = await o.m.admin('POST', `/api/tasks/${t.id}/repeat`); assert.equal(r.j.id, t.id, 'la MISMA tarea'); assert.equal(r.j.reabierta, true); assert.equal(r.j.state, 'next'); assert.ok(!r.j.expired);
  await o.minuto(); assert.equal((await o.ver(t.id)).state, 'waiting', 'sigue pidiendo el OK, como cualquier trabajo que lo pide'); await ok(o, t.id);
  assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/); assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'v2 bueno' })).mal, false); assert.equal((await o.ver(t.id)).state, 'done');
  assert.match((await yo({ accion: 'pendientes' })).t, new RegExp(b.id), 'la que esperaba ya se puede tomar');
});
