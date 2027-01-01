// Entrega R (rendimiento, 1 ene 2027): lo que la oficina deja de cargar sin cambiar lo que hace. Cada prueba cuenta lecturas de la lista entera o compara la salida con la de antes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR, crearD1 } from './d1-memoria.mjs';
import * as TAREAS from '../worker/modulos/tareas.js';
import { cargarTareas } from '../worker/lib/tareas/sesion.js';
import { titulosRecientes } from '../worker/lib/agentes/chat.js';
import { instalarZona } from '../worker/lib/zona.js';

/** Una D1 que cuenta cuántas veces se leyó la lista ENTERA de tareas (la carga de la sesión: con o sin `ligera`). */
function contando(d1) {
  const c = { enteras: 0, sql: [] };
  const envolver = (st, sql) => ({ bind: (...a) => envolver(st.bind(...a), sql), first: () => { c.sql.push(sql); return st.first(); }, run: () => st.run(),
    all: () => { c.sql.push(sql); if (/from filas where coleccion = \? order by orden, id/.test(sql)) c.enteras++; return st.all(); } });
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
  for (let i = 0; i < 40; i++) poner(d1, { id: 't' + String(i).padStart(2, '0'), state: estados[i % 6], agent: i % 3 ? 'piper' : 'elead', title: `Tarea «${i}»`, result: 'x'.repeat(3000), ...(i % 7 === 0 ? { archived: true } : {}) }, 1000 + (i % 5 === 0 ? 0 : i)); // varias con el mismo orden: desempata el id
  poner(d1, { id: 'sin-titulo', state: 'next', agent: 'piper', title: undefined }, 5000);
  for (const ag of ['piper', 'elead', 'nadie']) {
    const antes = (await cargarTareas(d1)).filter((t) => t.agent === ag).slice(-6).map((t) => `- [${t.state}] ${t.title}`).join('\n');
    const a = contando(d1);
    assert.equal(await titulosRecientes(a.db, ag), antes, ag);
    assert.equal(a.c.enteras, 0);
  }
});
