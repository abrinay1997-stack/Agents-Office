// Las palabras llegan enteras o no entran (plan del puente, E5): nada se corta en silencio entre quien escribe y quien lo lee.
// En el tope y una letra por debajo, lo guardado es idéntico byte a byte; con una más se rechaza y se dice cuántas sobran.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { oficina } from './claudes-ayudas.mjs';
import { leerContexto } from '../worker/lib/tareas/contexto.js';
import { cargarTareas } from '../worker/lib/tareas/sesion.js';
import { armarEjecucion } from '../worker/lib/agentes/contexto.js';
import { TRABAJO } from '../../tareas/trabajo-externo.mjs';
const O = { skip: SALTAR };
const con = (n) => ('palabra '.repeat(Math.ceil(n / 8)).slice(0, n - 4) + ' FIN').padStart(n, 'x'); // n letras justas y una marca al final: si se corta, se nota

test('EL COMENTARIO: hasta su tope (el de las cajas de la página) entra entero y llega entero al agente; con una letra más se rechaza con «te sobra 1»', O, async () => {
  const o = await oficina(), { m } = o, t = await o.tarea(), T = TRABAJO.LETRAS_COMENTARIO;
  for (const n of [T - 1, T]) { const x = con(n), r = await m.admin('POST', `/api/tasks/${t.id}/comment`, { text: x }); assert.equal(r.status, 200); assert.equal(r.j.comments.at(-1).text, x); }
  const mal = await m.admin('POST', `/api/tasks/${t.id}/comment`, { text: con(T + 1) }); assert.equal(mal.status, 400); assert.equal(T, 2000); assert.match(mal.j.error, /pasa de 2000 letras: te sobra 1\b/);
  const l = await cargarTareas(m.d1), yo = l.find((x) => x.id === t.id); assert.equal(yo.comments.length, 2, 'lo rechazado no se guardó ni a medias');
  const C = await leerContexto(m.d1), e = await armarEjecucion({ db: m.d1, env: m.env, C, agente: C.agents.find((a) => a.id === 'gfx'), tarea: yo, tareas: l, modo: 'task' });
  assert.ok(e.usuario.includes(con(T)), 'el agente lo lee hasta la última letra');
});

test('LA PREGUNTA y LA NOTA: 600 entran enteras; con 601, «te sobra 1» y no se guarda nada', O, async () => {
  const o = await oficina(), { m } = o, t = await o.tarea(), T = TRABAJO.LETRAS_TEXTO;
  assert.equal((await m.admin('POST', `/api/tareas/${t.id}/nota`, { texto: con(T) })).status, 200); assert.equal((await o.ver(t.id)).notas.at(-1).texto, con(T));
  const n = await m.admin('POST', `/api/tareas/${t.id}/nota`, { texto: con(T + 1) }); assert.equal(n.status, 400); assert.match(n.j.error, /te sobra 1\b/); assert.equal((await o.ver(t.id)).notas.length, 1);
  const mal = await m.admin('POST', `/api/tareas/${t.id}/bloqueo`, { porque: con(T + 50) }); assert.equal(mal.status, 400); assert.match(mal.j.error, /La pregunta pasa de 600 letras: te sobran 50\b/); assert.ok(!(await o.ver(t.id)).pidioBloqueo);
  const ok = await m.admin('POST', `/api/tareas/${t.id}/bloqueo`, { porque: con(T) }); assert.equal(ok.status, 200);
  const x = await o.ver(t.id), para = await o.ver(ok.j.bloqueadaPor); assert.equal(x.pidioBloqueo.porque, con(T)); assert.ok(para.text.includes(con(T)), 'el dueño la lee entera');
});

test('LA CORRECCIÓN: 4.000 viaja entera hasta el hilo; con 4.001 se rechaza al pedirla (revise y devolver)', O, async () => {
  const o = await oficina(), { m } = o, yo = await o.conectar(), T = TRABAJO.LETRAS_CORRECCION; await o.momento();
  const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Borrador', pide_ok: true });
  const mal = await m.admin('POST', `/api/tasks/${t.id}/reject`, { feedback: con(T + 1) }); assert.equal(mal.status, 400); assert.match(mal.j.error, /La corrección pasa de 4000 letras: te sobra 1\b/); assert.equal((await o.ver(t.id)).state, 'waiting');
  assert.equal((await m.admin('POST', `/api/tasks/${t.id}/reject`, { feedback: con(T) })).status, 200); await o.minuto();
  assert.equal((await o.ver(t.id)).correccion, con(T)); let todo = (await yo({ accion: 'tomar', tarea: t.id })).t;
  for (let k = 2; /Página \d+ de \d+\. ANTES/.test(todo.slice(todo.lastIndexOf('(Página'))); k++) todo += (await yo({ accion: 'leer', tarea: t.id, pagina: k })).t;
  assert.ok(todo.replace(/\n\n\(Página[^\n]*\n\n/g, '').includes(con(T)) || todo.includes(con(T).slice(-200)), 'llega hasta la marca del final');
  await yo({ accion: 'entregar', tarea: t.id, resultado: 'Hecho' });
  const u = await o.tarea({ title: 'Otra', needsOk: false }); await o.minuto(); await yo({ accion: 'tomar', tarea: u.id }); await yo({ accion: 'entregar', tarea: u.id, resultado: 'Listo' });
  const r = await m.admin('POST', `/api/tasks/${u.id}/revise`, { feedback: con(T + 2) }); assert.equal(r.status, 400); assert.match(r.j.error, /te sobran 2\b/); assert.equal((await o.ver(u.id)).state, 'done');
});

test('lo ya guardado por encima del tope se sigue leyendo entero', O, async () => {
  const o = await oficina(), { m } = o, t = await o.tarea(), viejo = con(1990);
  await m.d1.prepare("update filas set json = json_set(json,'$.comments',json(?)) where id = ?").bind(JSON.stringify([{ at: 1, by: 'Tú', text: viejo }]), t.id).run();
  const l = await cargarTareas(m.d1), C = await leerContexto(m.d1), e = await armarEjecucion({ db: m.d1, env: m.env, C, agente: C.agents.find((a) => a.id === 'gfx'), tarea: l.find((x) => x.id === t.id), tareas: l, modo: 'task' });
  assert.ok(e.usuario.includes(viejo));
});

test('POR EL CONECTOR: la pregunta, el avance y lo que se pasa a otro, con una letra de más, se rechazan diciendo cuántas sobran; el trabajo sigue en sus manos', O, async () => {
  const o = await oficina(), yo = await o.conectar(), T = TRABAJO.LETRAS_TEXTO; await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id });
  for (const accion of ['preguntar', 'anotar', 'pasar']) { const r = await yo({ accion, tarea: t.id, texto: con(T + 1), a: 'x' }); assert.equal(r.mal, true, accion); assert.match(r.t, /«texto» pasa de 600 letras: te sobra 1\b/, r.t); }
  const x = await o.ver(t.id); assert.equal(x.state, 'doing'); assert.ok(!x.notas?.length && !x.pidioBloqueo, 'nada a medias');
  assert.equal((await yo({ accion: 'anotar', tarea: t.id, texto: con(T) })).mal, false); assert.equal((await o.ver(t.id)).notas.at(-1).texto, con(T));
});
