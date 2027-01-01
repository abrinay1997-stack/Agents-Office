// E2 del plan del puente (docs/plan-puente-final.md): guardar entero o nada. El lote de D1 es atómico ante un error, no ante un UPDATE de 0 filas: por eso la primera
// sentencia es una GUARDIA que falla si alguna versión ya no coincide. Y las reglas entre tareas («un trabajo a la vez», «5 partes») se exigen dentro del mismo lote.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR, crearD1, conLatencia } from './d1-memoria.mjs';
import { abrirSesion, conSesion, cargarTareas } from '../worker/lib/tareas/sesion.js';
import { crearTarea } from '../../tareas/modelo.mjs';
import { leerContexto } from '../worker/lib/tareas/contexto.js';
import * as X from '../worker/lib/agentes/claudes.js';
import { TRABAJO } from '../../tareas/trabajo-externo.mjs';
import { oficina } from './claudes-ayudas.mjs';

const O = { skip: SALTAR };
const sembrar = async (d1, n, pre = 't') => { await conSesion(d1, async (s) => { const l = s.alm.load(); for (let i = 0; i < n; i++) l.push(crearTarea({ dept: 'marketing', person: 'Tú', title: 'Tarea ' + i }, { id: pre + String(i).padStart(4, '0') })); s.alm.save(l, { por: 'dueno' }); }); };
const ver = async (d1, id) => (await cargarTareas(d1)).find((t) => t.id === id);
const lineas = (d1, tipo) => d1._db.prepare('select json from tarea_bitacora order by n').all().map((f) => JSON.parse(f.json)).filter((l) => l.tipo === tipo);
/** Una D1 que, justo antes del PRIMER lote, deja que «otro» haga `fn` (lo que el simulador síncrono nunca intercala solo). */
const conIntruso = (d1, fn) => { let hecho = false; return { ...d1, batch: async (l) => { if (!hecho) { hecho = true; fn(d1._db); } return d1.batch(l); } }; };
const subirVersion = (id) => (db) => db.prepare("update filas set json = json_set(json,'$.version', coalesce(json_extract(json,'$.version'),1) + 1, '$.title', 'de otro') where coleccion = 'tareas' and id = ?").run(id);
const trabajo = async (s) => { // toca dos tareas, crea una y deja un comentario: si se guarda a medias y se repite, todo sale doble
  const l = s.alm.load(), a = l.find((t) => t.id === 't0000'), b = l.find((t) => t.id === 't0001');
  a.comments = [...(a.comments || []), { by: 'Tú', text: 'hola', at: 5 }]; if (b) b.prioridad = 'alta';
  l.push(crearTarea({ dept: 'marketing', person: 'Tú', title: 'La nueva' })); s.alm.save(l, { por: 'dueno' });
};

test('CHOQUE A MITAD: si otra petición cambió la segunda tarea, no entra NADA del lote; al repetir queda 1 comentario y 1 tarea nueva', O, async () => {
  const d1 = crearD1(); await sembrar(d1, 2);
  await conSesion(conIntruso(d1, subirVersion('t0001')), trabajo);
  const todas = await cargarTareas(d1);
  assert.equal(todas.find((t) => t.id === 't0000').comments.length, 1, 'el comentario, una vez');
  assert.equal(todas.filter((t) => t.title === 'La nueva').length, 1, 'la tarea nueva, una vez');
  assert.equal(lineas(d1, 'comentario').length, 1, 'y una sola línea en la bitácora');
  assert.equal(todas.find((t) => t.id === 't0001').prioridad, 'alta'); assert.equal(todas.find((t) => t.id === 't0001').title, 'de otro', 'lo del otro no se pisa');
});

test('BORRADA EN MEDIO: la tarea que otro borró hace chocar el lote entero, sin dejar media escritura', O, async () => {
  const d1 = crearD1(); await sembrar(d1, 2);
  await conSesion(conIntruso(d1, (db) => db.prepare("delete from filas where coleccion = 'tareas' and id = 't0001'").run()), trabajo);
  const todas = await cargarTareas(d1);
  assert.equal(todas.find((t) => t.id === 't0000').comments.length, 1); assert.equal(todas.filter((t) => t.title === 'La nueva').length, 1); assert.equal(lineas(d1, 'comentario').length, 1);
});

test('120 TAREAS en un guardado: entran todas; si UNA cambió por fuera, ninguna', O, async () => {
  const d1 = crearD1(); await sembrar(d1, 120);
  const tocar = async (s) => { const l = s.alm.load(); for (const t of l) t.prioridad = 'alta'; s.alm.save(l, { por: 'dueno' }); };
  const s1 = await abrirSesion(d1); await tocar(s1); await s1.terminar();
  assert.equal((await cargarTareas(d1)).filter((t) => t.prioridad === 'alta').length, 120);
  const s2 = await abrirSesion(conIntruso(d1, subirVersion('t0077'))); const l = s2.alm.load(); for (const t of l) t.prioridad = 'baja'; s2.alm.save(l, { por: 'dueno' });
  await assert.rejects(s2.terminar(), (e) => e.conflicto === true);
  assert.equal((await cargarTareas(d1)).filter((t) => t.prioridad === 'baja').length, 0, 'ni una de las 120 entró');
});

test('UN CHECK AJENO no es un choque: el error de otra sentencia del lote sale tal cual y no se repite la petición', O, async () => {
  const d1 = crearD1(); await sembrar(d1, 1); let vueltas = 0;
  await assert.rejects(conSesion(d1, async (s) => {
    vueltas++; s.alm.cambiar('t0000', (t) => { t.prioridad = 'alta'; }, { por: 'dueno' });
    s.extra.push(d1.prepare("insert into filas (coleccion, id, json, orden, actualizado) values ('otra','x','{no es json',0,'')"));
  }), (e) => !e.conflicto && /CHECK/i.test(e.message));
  assert.equal(vueltas, 1); assert.notEqual((await ver(d1, 't0000')).prioridad, 'alta', 'y nada quedó escrito');
});

test('EXIGIR: una regla entre tareas va en el mismo lote; si ya no se cumple al guardar, es un choque y no entra nada', O, async () => {
  const d1 = crearD1(); await sembrar(d1, 2);
  const s = await abrirSesion(d1); s.alm.cambiar('t0000', (t) => { t.prioridad = 'alta'; }, { por: 'dueno' });
  s.exigir("select 1 from filas where coleccion = 'tareas' and id = ? and json_extract(json,'$.title') = 'de otro'", ['t0001']); // «que nadie haya tocado el título de la otra»: se cumple
  await s.terminar(); assert.equal((await ver(d1, 't0000')).prioridad, 'alta');
  const s2 = await abrirSesion(conIntruso(d1, (db) => db.prepare("update filas set json = json_set(json,'$.title','de otro') where id = 't0001'").run())); // cambia el título SIN subir la versión: solo la regla lo ve
  s2.alm.cambiar('t0000', (t) => { t.prioridad = 'baja'; }, { por: 'dueno' });
  s2.exigir("select 1 from filas where coleccion = 'tareas' and id = ? and json_extract(json,'$.title') = 'de otro'", ['t0001']);
  await assert.rejects(s2.terminar(), (e) => e.conflicto === true); assert.equal((await ver(d1, 't0000')).prioridad, 'alta');
});

test('GUARDAR DOS VECES en una sesión: lo segundo parte de lo primero; una sesión que solo lee no escribe nada', O, async () => {
  const d1 = crearD1(); await sembrar(d1, 2); let lotes = 0; const cuenta = { ...d1, batch: (l) => { lotes++; return d1.batch(l); } };
  const s = await abrirSesion(cuenta);
  s.alm.cambiar('t0000', (t) => { t.prioridad = 'alta'; }, { por: 'dueno' }); await s.commit();
  s.alm.cambiar('t0000', (t) => { t.prioridad = 'baja'; }, { por: 'dueno' }); s.alm.cambiar('t0001', (t) => { t.etiquetas = ['x']; }, { por: 'dueno' }); await s.terminar();
  const a = await ver(d1, 't0000'); assert.equal(a.prioridad, 'baja'); assert.equal(a.version, 3); assert.deepEqual((await ver(d1, 't0001')).etiquetas, ['x']); assert.equal(lotes, 2);
  const lee = await abrirSesion(cuenta); lee.alm.load(); await lee.terminar(); assert.equal(lotes, 2, 'leer no abre un lote');
});

/* ---------- «un trabajo a la vez» y «5 partes», con dos llamadas de verdad a la vez ---------- */
const AHORA = Date.UTC(2031, 0, 1, 12, 5);
test('DOS «tomar» A LA VEZ de trabajos distintos del mismo agente: gana uno, 20 de 20', O, async () => {
  for (let i = 0; i < 20; i++) {
    const o = await oficina(); await o.momento(); const a = await o.tarea({ needsOk: false }), b = await o.tarea({ title: 'Otro', needsOk: false });
    const C = await leerContexto(o.m.d1), ficha = (await X.leerFichas(o.m.d1)).get('gfx'), db = conLatencia(o.m.d1, { semilla: 7 + i }), conexion = { id: 'cx1', nombre: 'Claude 1' };
    const r = await Promise.all([a, b].map((t) => X.tomar({ db, C, id: t.id, agente: 'gfx', ficha, conexion, ahora: AHORA })));
    assert.equal(r.filter((x) => x.tarea).length, 1, `vuelta ${i}: ${JSON.stringify(r.map((x) => x.error || 'tomada'))}`);
    assert.match(r.find((x) => x.error).error, /ya tiene un trabajo en marcha/);
    assert.equal((await cargarTareas(o.m.d1)).filter((t) => t.agent === 'gfx' && t.state === 'doing').length, 1);
  }
});

test('LA SEXTA PARTE se rechaza aunque lleguen ocho a la vez', O, async () => {
  const o = await oficina(); const C = await leerContexto(o.m.d1), lider = C.lider('marketing'), otro = C.agents.find((x) => x.department === 'marketing' && !x.lead);
  const origen = await o.tarea({ agent: lider.id, needsOk: false }), db = conLatencia(o.m.d1, { semilla: 3 });
  const r = await Promise.all(Array.from({ length: 8 }, (_, i) => X.pasar({ db, C, de: lider, a: otro.id, texto: 'Prepara la parte ' + i, origen, ahora: AHORA })));
  assert.equal(r.filter((x) => x.tarea).length, TRABAJO.PARTES, JSON.stringify(r.map((x) => x.error || 'ok')));
  assert.equal((await cargarTareas(o.m.d1)).filter((t) => t.deTarea === origen.id).length, TRABAJO.PARTES);
});

test('EL RELOJ: en el mismo minuto da por callado un trabajo y aparta el siguiente del mismo agente (lo que la propia sesión cierra no cuenta como «en marcha»)', O, async () => {
  const o = await oficina(); await o.momento(); const a = await o.tarea({ needsOk: false });
  await o.minuto(); assert.equal(o.disparos.length, 1); const b = await o.tarea({ title: 'Otro', needsOk: false });
  await o.minuto(TRABAJO.SIN_TOMAR_MS + 60_000 * 60 * 24);
  const l = await cargarTareas(o.m.d1); assert.equal(l.find((t) => t.id === a.id).state, 'done'); assert.equal(l.find((t) => t.id === b.id).state, 'doing'); assert.equal(o.disparos.length, 2);
});
