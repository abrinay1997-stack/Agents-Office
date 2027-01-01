// Entrega R (rendimiento, 1 ene 2027): lo que la oficina deja de cargar sin cambiar lo que hace. Cada prueba cuenta lecturas de la lista entera o compara la salida con la de antes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR, crearD1 } from './d1-memoria.mjs';
import * as TAREAS from '../worker/modulos/tareas.js';
import { cargarTareas } from '../worker/lib/tareas/sesion.js';
import { titulosRecientes } from '../worker/lib/agentes/chat.js';
import { instalarZona } from '../worker/lib/zona.js';
import { oficina, tarea, tareaEnDisco, crearFetch, usar, texto } from './agentes-ayudas.mjs';
import { avanzar, crearCorrida } from '../worker/lib/agentes/ejecutor.js';
import { crearPresupuesto } from '../worker/lib/contenido/presupuesto.js';

/** Una D1 que cuenta cuántas veces se leyó la lista ENTERA de tareas (la carga de la sesión: con o sin `ligera`). */
function contando(d1) {
  const c = { enteras: 0, sql: [] };
  const envolver = (st, sql, args = []) => ({ bind: (...a) => envolver(st.bind(...a), sql, a), first: () => { c.sql.push(sql); return st.first(); }, run: () => st.run(),
    all: () => { c.sql.push(sql); if (/from filas where coleccion = \? order by orden, id/.test(sql) && args[0] === 'tareas') c.enteras++; return st.all(); } });
  return { db: { ...d1, prepare: (sql) => envolver(d1.prepare(sql), sql) }, c };
}
const poner = (d1, t, orden = Date.now()) => d1._db.prepare('insert into filas (coleccion, id, json, orden, actualizado) values (?,?,?,?,?)').run('tareas', t.id, JSON.stringify({ version: 1, addedAt: orden, title: t.id, text: t.id, ...t }), orden, new Date(orden).toISOString());

test('R1 · la cola: una tarea de una persona en «next» no hace cargar la lista; una de agente con archived:false sí arranca', { skip: SALTAR }, async () => {
  instalarZona('America/Panama');
  const d1 = crearD1();
  poner(d1, { id: 'mia1', state: 'next', person: 'Tú' }, 1);
  poner(d1, { id: 'suya1', state: 'next', person: 'Ana', dept: 'sales' }, 2);
  const a = contando(d1);
  assert.deepEqual(await TAREAS.tomarSiguiente(a.db, { max: 3 }), []);
  assert.equal(a.c.enteras, 0, 'lo de las personas nunca arranca: no se carga nada');
  poner(d1, { id: 'agen1', state: 'next', agent: 'piper', dept: 'sales', archived: false }, 3); // restaurada: queda archived:false (tasks-api.js → archive)
  const b = contando(d1);
  const tomadas = await TAREAS.tomarSiguiente(b.db, { max: 3 });
  assert.deepEqual(tomadas.map((t) => [t.id, t.state, t.tomadaPor]), [['agen1', 'doing', 'agente:piper']]);
  assert.equal(b.c.enteras, 1);
  const hoy = await cargarTareas(d1);
  assert.deepEqual(hoy.map((t) => t.state), ['next', 'next', 'doing']);
});

test('R4 · el chat con un agente: los seis títulos recientes salen por SQL, iguales y en el mismo orden que filtrando la lista entera', { skip: SALTAR }, async () => {
  const d1 = crearD1();
  const estados = ['done', 'next', 'doing', 'waiting', 'scheduled', 'idea'];
  for (let i = 0; i < 40; i++) { // varias con el mismo orden: desempata el id
    poner(d1, { id: 't' + String(i).padStart(2, '0'), state: estados[i % 6], agent: i % 3 ? 'piper' : 'elead', title: `Tarea «${i}»`, result: 'x'.repeat(3000), ...(i % 7 === 0 ? { archived: true } : {}) }, 1000 + (i % 5 === 0 ? 0 : i));
  }
  poner(d1, { id: 'sin-titulo', state: 'next', agent: 'piper', title: undefined }, 5000);
  for (const ag of ['piper', 'elead', 'nadie']) {
    const antes = (await cargarTareas(d1)).filter((t) => t.agent === ag).slice(-6).map((t) => `- [${t.state}] ${t.title}`).join('\n');
    const a = contando(d1);
    assert.equal(await titulosRecientes(a.db, ag), antes, ag);
    assert.equal(a.c.enteras, 0);
  }
});

test('R5 · el reloj de cada minuto: sus preguntas sobre las tareas van por los índices parciales (0405), no recorriendo todas; y contestan lo mismo', { skip: SALTAR }, async () => {
  const { oficina, minutos } = await import('./agentes-ayudas.mjs');
  const o = await oficina();
  const estados = [...Array(20).fill('done'), 'next', 'doing', 'waiting', 'scheduled'];
  const extra = (i) => ({ ...(i % 24 === 22 ? { waitingAt: Date.now() } : {}), ...(i % 24 === 23 ? { dueAt: Date.now() + 864e5 } : {}), ...(i === 22 ? { approving: { by: 'Tú', at: 1, sendAt: Date.now() + 6e4 } } : {}) });
  for (let i = 0; i < 480; i++) poner(o.d1, { id: 'p' + String(i).padStart(3, '0'), state: estados[i % estados.length], person: 'Ana', ...extra(i) }, 1000 + i);
  const a = contando(o.d1);
  await TAREAS.cadaMinuto({ ...o.env, DB: a.db }, Date.now() - (new Date().getMinutes() % 10 === 0 ? 60_000 : 0)); // un minuto que no es el décimo (cada 10 se miran las fechas límite)
  assert.equal(a.c.enteras, 0, 'el reloj de las tareas, sin nada que mover, no carga la lista');
  await minutos({ ...o.env, DB: a.db }, async () => { throw new Error('el reloj no debe llamar a nadie aquí'); });
  const deTareas = [...new Set(a.c.sql)].filter((s) => /coleccion = 'tareas'/.test(s) && /json_(extract|type)\(json,'\$\.(state|approving)'\)/.test(s) && !/\$\.externo/.test(s)); // la de `externo` es de claudes.js (otra entrega)
  assert.ok(deTareas.length >= 4, 'la cola, lo programado, lo que está en marcha y lo que espera: ' + deTareas.length);
  for (const s of deTareas) {
    const plan = o.d1._db.prepare('explain query plan ' + s).all().map((x) => x.detail).join(' ; ');
    assert.ok(/filas_tareas_(estado|aprobando)/.test(plan) && !/filas_orden|SCAN filas/.test(plan), `${s}\n→ ${plan}`);
  }
  assert.equal(a.c.enteras, 0, 'un minuto sin nada que hacer no carga la lista');
  // lo mismo que contestaban antes de reescribirlas
  const T = "from filas where coleccion = 'tareas'", ids = (sql) => o.d1._db.prepare(sql).all().map((r) => r.id).sort();
  const esperan = deTareas.find((s) => /approving/.test(s)), enMarcha = deTareas.find((s) => /= 'doing' order by/.test(s));
  assert.deepEqual(ids(esperan.replace(/select json/g, 'select id')), ids(`select id ${T} and (json_extract(json,'$.state') = 'waiting' or json_extract(json,'$.approving') is not null)`));
  assert.deepEqual(o.d1._db.prepare(enMarcha.replace('select json', 'select id')).all().map((r) => r.id), o.d1._db.prepare(`select id ${T} and json_extract(json,'$.state') = 'doing' order by orden, id`).all().map((r) => r.id), 'mismo orden');
});

test('R3 · la lista ligera dice si una archivada falló (el panel lo rotula «con error») y sigue sin traer su trabajo, en la nube y en la local', { skip: SALTAR }, async () => {
  const { lightTasks } = await import('../../tareas/ligera.mjs');
  const vieja = { id: 'arch1', state: 'done', agent: 'piper', title: 'Cobro', archived: true, archivedAt: 7, error: true, result: 'y'.repeat(5000), text: 'largo' };
  assert.deepEqual(lightTasks([vieja])[0], { id: 'arch1', archived: true, archivedAt: 7, agent: 'piper', state: 'done', title: 'Cobro', error: true });
  const d1 = crearD1(); poner(d1, vieja, 1); poner(d1, { id: 'arch2', state: 'done', agent: 'piper', archived: true, result: 'z' }, 2);
  const [a, b] = await cargarTareas(d1, { ligera: true });
  assert.ok(a.error && !('result' in a) && !('text' in a)); assert.ok(!b.error && !('result' in b));
});

test('R3 · la ejecución archivada de una rutina lleva `routine` y `due` en la lista ligera: con ellos el calendario sabe que SÍ corrió (sin ellos decía «no corrió»)', { skip: SALTAR }, async () => {
  const { lightTasks } = await import('../../tareas/ligera.mjs');
  const corrida = { id: 'run1', state: 'done', agent: 'piper', title: 'Revisar cobros', text: 'Revisar cobros', routine: 'cobros', due: 1700000000000, when: 'Cada día', result: 'ok', archived: true, archivedAt: 9 };
  const local = lightTasks([corrida])[0];
  assert.deepEqual([local.routine, local.due, 'result' in local, 'text' in local], ['cobros', 1700000000000, false, false]);
  const d1 = crearD1(); poner(d1, corrida, 1);
  const [nube] = await cargarTareas(d1, { ligera: true });
  assert.deepEqual([nube.routine, nube.due, 'result' in nube, 'text' in nube], ['cobros', 1700000000000, false, false]);
});

test('R9 · un paso de una corrida lee SU tarea, no la lista: la entera se carga solo en el paso 0, que es quien la usa', { skip: SALTAR }, async () => {
  const { d1, env } = await oficina(), t = await tarea(env);
  const f = crearFetch({ guion: [...Array.from({ length: 17 }, () => usar(['mcp__gmail__search_threads', { query: 'x' }])), texto('Listo.\nFuentes: hilo.')], herramientasMcp: { search_threads: { salida: 'hilo' } } });
  d1._db.prepare("update filas set json = json_set(json,'$.state','doing','$.tomadaPor','agente:elead','$.startedAt',1) where id = ?").run(t.id);
  assert.ok(await crearCorrida(d1, await tareaEnDisco(d1, t.id), { modo: 'routine' }, Date.now()));
  const P = { CONTENIDO_MAX_LLAMADAS: '500', CONTENIDO_MAX_CONSULTAS: '5000' };
  const paso = async () => { const a = contando(d1); const r = await avanzar({ env: { ...env, DB: a.db }, db: a.db, presupuesto: crearPresupuesto(P), modulos: [TAREAS], fetchFn: f.fetchFn }, t.id); return { r, enteras: a.c.enteras }; };
  const cero = await paso(); assert.equal(cero.r.estado, 'pausada', JSON.stringify(cero.r)); assert.equal(cero.enteras, 1, 'el paso 0 la lee una vez, para armar el pedido');
  const uno = await paso(); assert.equal(uno.r.estado, 'pausada', JSON.stringify(uno.r)); assert.equal(uno.enteras, 0, 'un paso de en medio no carga la lista (antes: 8 MB con 1.000 tareas, para mirar una)');
  const fin = await paso(); assert.equal(fin.r.estado, 'hecha', JSON.stringify(fin.r));
  const dos = contando(d1); assert.equal((await avanzar({ env, db: dos.db, presupuesto: crearPresupuesto({}), modulos: [TAREAS], fetchFn: f.fetchFn }, t.id)).estado, 'sin-corrida'); assert.equal(dos.c.enteras, 0);
  assert.equal((await tareaEnDisco(d1, t.id)).state, 'done');
});
