// E4 del plan del puente (docs/plan-puente-final.md): cada intento con su número. La referencia «<id>-<n>» viaja en el disparo y en lo que devuelve «tomar»;
// solo el intento vigente cambia el estado o el resultado, y lo que entregue tarde uno viejo se guarda aparte. Claude es de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { crearR2 } from './r2-memoria.mjs';
import { oficina } from './claudes-ayudas.mjs';
import { partirRef, refDe } from '../../tareas/trabajo-externo.mjs';

const O = { skip: SALTAR };

test('LA REFERENCIA: «id-n» se parte en id y número; el id pelado no trae número y nada raro pasa por intento', () => {
  assert.deepEqual(partirRef('mbx12ab9-2'), { id: 'mbx12ab9', n: 2 }); assert.deepEqual(partirRef(' mbx12ab9 '), { id: 'mbx12ab9', n: null });
  for (const raro of ['abc-0', 'abc-', 'abc-2x', 'abc--2', 'abc-12345', '-2', 'a b-2']) assert.equal(partirRef(raro).n, null, raro);
  assert.deepEqual(partirRef(undefined), { id: '', n: null });
  assert.equal(refDe({ id: 'abc1' }), 'abc1-1', 'una tarea vieja, sin el campo, es su primer intento'); assert.equal(refDe({ id: 'abc1', intento: 3 }), 'abc1-3');
  assert.deepEqual(partirRef(refDe({ id: 'abc1', intento: 3 })), { id: 'abc1', n: 3 });
});

test('EL DISPARO lleva la referencia y con ella se toma, se lee, se anota, se deja un archivo y se entrega; el id pelado sigue valiendo en el primer intento', O, async () => {
  const o = await oficina({ env: { MEDIA: crearR2() } }), yo = await o.conectar(); await o.momento(); const t = await o.tarea(), ref = `${t.id}-1`;
  await o.minuto(); assert.equal(o.disparos[0].texto, `tarea ${ref} · agente gfx`);
  const p = await yo({ accion: 'tomar', tarea: ref }); assert.equal(p.mal, false, p.t); assert.ok(p.t.startsWith(`TRABAJO ${ref} · `), p.t.slice(0, 80)); assert.ok(p.t.includes(`En «tarea» pon siempre ${ref}, tal cual.`));
  assert.ok((await yo({ accion: 'leer', tarea: ref })).t.startsWith(`TRABAJO ${ref} · `)); assert.ok((await yo({ accion: 'leer', tarea: t.id })).t.startsWith(`TRABAJO ${ref} · `), 'pelado, en el primer intento');
  assert.equal((await yo({ accion: 'anotar', tarea: ref, texto: 'Voy' })).mal, false); assert.equal((await yo({ accion: 'anotar', tarea: t.id, texto: 'Sigo' })).mal, false);
  assert.equal((await yo({ accion: 'archivo', tarea: ref, nombre: 'a.txt', contenido: 'hola' })).mal, false); assert.equal((await yo({ accion: 'preguntar', tarea: ref, texto: '¿Qué logo?' })).mal, false, 'a /api/tareas va el id, no la referencia');
  let x = await o.ver(t.id); assert.equal(x.state, 'next'); assert.deepEqual(x.notas.map((n) => n.texto).filter((s) => ['Voy', 'Sigo'].includes(s)), ['Voy', 'Sigo']); assert.equal(x.entregables.length, 1);
  const q = (await o.ver((x.bloqueadaPor || [])[0])); await o.m.admin('POST', `/api/tareas/${q.id}/estado`, { a: 'done' }); await o.minuto();
  assert.equal(o.disparos.at(-1).texto, `tarea ${t.id}-2 · agente gfx`, 'el intento nuevo sale con su número');
  assert.equal((await yo({ accion: 'tomar', tarea: `${t.id}-2` })).mal, false); const e = await yo({ accion: 'entregar', tarea: `${t.id}-2`, resultado: 'Listo.' }); assert.equal(e.mal, false, e.t);
  x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.equal(x.result, 'Listo.'); assert.equal(x.intento, 2);
});
