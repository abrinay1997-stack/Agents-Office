// Auditoría de E6 y E7 del plan del puente (1 ene 2027): lo que un auditor consiguió romper, de punta a punta en el Worker. Cada prueba es un fallo que se EJECUTÓ antes de arreglarlo.
// Lo puro está en tests/cierre.test.mjs y tests/reparto.test.mjs. Claude es de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { oficina, poner, avisos, aprobar, equipo, repartida, hace } from './claudes-ayudas.mjs';
import * as API from './agentes-ayudas.mjs';
import { leerContexto } from '../worker/lib/tareas/contexto.js';
import { cargarTareas, conSesion } from '../worker/lib/tareas/sesion.js';
import { ciclo } from '../../tareas/dependencias.mjs';
import { TRAS_EL_SI } from '../../tareas/cierre.mjs';

const O = { skip: SALTAR };
const alDia = (o, id) => o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',?) where id = ?").bind(o.m.ahora(), id).run();
const callar = async (o, ...hilos) => { await o.minuto(50 * 60_000); await o.minuto(80 * 60_000); for (const h of hilos) await h.renovar(); };
const apiOficina = async () => { const { d1, env } = await API.oficina({ env: { AGENTES_MAX_CONSULTAS: '5000', AGENTES_MAX_LLAMADAS: '500' }, conector: false }), C = await leerContexto(d1);
  return { d1, env, C, lider: C.lider('marketing'), suyos: C.agents.filter((a) => a.department === 'marketing' && !a.lead) }; };
const enMarcha = (d1, id, agente) => conSesion(d1, {}, async (s) => { s.alm.cambiar(id, (t) => { Object.assign(t, { state: 'doing', startedAt: Date.now(), tomadaPor: 'agente:' + agente }); }, { por: 'oficina' }); });

test('E6 · LO DEVUELTO CON «ENVÍASELA»: lo rehecho que anuncia un envío espera el OK de siempre y, con el sí, vuelve a su hilo UNA vez (antes: «hecha y aprobada» sin que saliera nada)', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea({ needsOk: false, title: 'Propuesta para Ana', text: 'Haz la propuesta' });
  await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Propuesta lista: US$ 50.' });
  let x = await o.ver(t.id); assert.deepEqual([x.state, x.revisar, !!x.needsOk], ['waiting', true, false], 'la primera: léela y ciérrala');
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/reject`, { feedback: 'Ponle el logo y envíasela a ana@x.com' })).status, 200); await o.minuto(); await o.minuto();
  await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Asunto: Propuesta\nPara: ana@x.com\nHola Ana, aquí va, con logo.\nAl aprobar: se envía este correo a ana@x.com.' });
  x = await o.ver(t.id); assert.deepEqual([x.state, x.revisar, x.needsOk, x.preview.to], ['waiting', undefined, true, ['ana@x.com']], 'ya no es «revisar»: es un permiso');
  const antes = o.disparos.length; await alDia(o, t.id); await aprobar(o, t.id); for (let k = 0; k < 3; k++) await o.minuto();
  x = await o.ver(t.id); assert.equal(o.disparos.length - antes, 1, 'el sí abre UN hilo, con permiso'); assert.notEqual(x.state, 'done'); assert.ok(x.okClaude && !x.approved);
  const r = await yo({ accion: 'tomar', tarea: t.id }); assert.match(r.t, /TIENES EL SÍ DEL DUEÑO/);
});

test('E6 · «PASAR A UNA PERSONA» dicho TARDE por un hilo callado: la tarea deja de ser una fallida, y al marcarla hecha la persona queda hecha SIN error', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar({ forma: 'ronda', cuenta: 'Claude 1' }); const t = await o.tarea({ needsOk: false }); await o.minuto();
  await yo({ accion: 'tomar', tarea: t.id }); await callar(o, yo); let x = await o.ver(t.id); assert.deepEqual([x.state, x.error], ['done', true]);
  assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'PASAR A UNA PERSONA: hay que llamar al banco.\nAdelanté el resumen.' })).mal, false);
  x = await o.ver(t.id); assert.deepEqual([x.state, x.person, x.error, x.doneAt, x.lastError], ['next', 'Tú', false, undefined, undefined]);
  assert.equal((await o.m.admin('POST', `/api/tareas/${t.id}/estado`, { a: 'done' })).status, 200); x = await o.ver(t.id); assert.deepEqual([x.state, x.error], ['done', false]);
});

test('E6 · LA ENTREGA TARDÍA de un hilo que llevaba el sí conserva el borrador aprobado: borrador + AFTER YOUR OK + reporte, y queda aprobada', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar({ forma: 'ronda', cuenta: 'Claude 1' }); const t = await o.tarea({ needsOk: false }), B = 'BORRADOR-APROBADO para ana@x.com. Al aprobar: se envía el correo a ana@x.com.';
  await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: B, pide_ok: true }); await aprobar(o, t.id);
  assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ/); await callar(o, yo);
  let x = await o.ver(t.id); assert.deepEqual([x.state, x.error, !!x.quizaSalio, x.draft], ['done', true, true, B]);
  assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'Enviado a Ana.' })).mal, false);
  x = await o.ver(t.id); assert.deepEqual([x.state, x.error, x.approved, x.result, x.draft, x.quizaSalio], ['done', false, true, B + TRAS_EL_SI + 'Enviado a Ana.', B, undefined]);
});

test('E7 · POR API: si la parte cierra ANTES de que termine la corrida del que espera, la madre vuelve a la cola y sigue con lo que hizo la parte (antes: cerrada con «repartí y espero»)', O, async () => {
  const { d1, env, lider, suyos: [uno] } = await apiOficina(), j = await API.tarea(env, { dept: 'marketing', agent: lider.id, title: 'Campaña', text: 'Haz la campaña' });
  const f = API.crearFetch({ guion: [API.usar(['mcp__tareas__pasar_parte', { a: uno.id, texto: 'Prepara la pieza 1', esperar: true }]), API.texto('Repartí una parte y espero.\nFuentes: —'), API.texto('CAMPAÑA CON LA PIEZA.\nFuentes: —')] });
  let n = 0; const fetchFn = async (u, i) => { // justo antes de la respuesta final del líder, la parte ya cerró
    if (String(u).includes('anthropic') && ++n === 2) {
      const p = (await cargarTareas(d1)).find((x) => x.deTarea === j.id);
      await conSesion(d1, {}, async (s) => { s.alm.cambiar(p.id, (t) => { Object.assign(t, { state: 'done', doneAt: Date.now(), result: 'PIEZA-UNO-LISTA' }); }, { por: 'oficina' }); });
    }
    return f.fetchFn(u, i); };
  await API.minutos(env, fetchFn, 1); let m = await API.tareaEnDisco(d1, j.id);
  assert.deepEqual([m.state, m.partial, !!m.pidioBloqueo.parada], ['next', 'Repartí una parte y espero.\nFuentes: —', true], 'no se cierra: vuelve a la cola con lo que lleva');
  await API.minutos(env, fetchFn, 3); m = await API.tareaEnDisco(d1, j.id);
  assert.deepEqual([m.state, m.error, m.result], ['done', false, 'CAMPAÑA CON LA PIEZA.\nFuentes: —']); assert.equal(f.registro.anthropic.length, 3, 'una vuelta más, y solo una');
  assert.match(JSON.stringify(f.registro.anthropic.at(-1).cuerpo), /PIEZA-UNO-LISTA/, 'al volver ve lo que hizo la parte');
});

test('E7 · POR API, CON EL SÍ NO SE ESPERA: en la corrida aprobada «pasar_parte» con esperar no reparte ni bloquea, y se lo dice al agente', O, async () => {
  const { d1, env, lider, suyos: [uno] } = await apiOficina(), j = await API.tarea(env, { dept: 'marketing', agent: lider.id, title: 'Campaña', text: 'Envía la campaña', needsOk: true });
  await API.minutos(env, API.crearFetch({ guion: [API.texto('Borrador: correo a ana@x.com. Al aprobar se envía el correo a ana@x.com.\nFuentes: —')] }).fetchFn);
  const p = await API.pagina({ d1, env }); assert.equal((await p.admin('POST', `/api/tasks/${j.id}/approve`, {})).status, 200);
  await d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(j.id).run();
  const g = API.crearFetch({ guion: [API.usar(['mcp__tareas__pasar_parte', { a: uno.id, texto: 'Prepara la pieza 1', esperar: true }]), API.texto('Enviado a Ana.\nFuentes: —')] }); await API.minutos(env, g.fetchFn, 1);
  const m = await API.tareaEnDisco(d1, j.id), dicho = JSON.stringify(g.registro.anthropic.at(-1).cuerpo.messages);
  assert.match(dicho, /No pasé nada: ya tienes el sí/); assert.doesNotMatch(dicho, /Tu tarea espera/);
  assert.deepEqual([m.state, m.approved, m.bloqueadaPor, m.pidioBloqueo], ['done', true, undefined, undefined]); assert.equal((await cargarTareas(d1)).filter((x) => x.deTarea === j.id).length, 0);
});

test('E7 · ESPERAR NO CIERRA UN CÍRCULO, por las rutas de verdad: la parte que ya espera a la madre no entra en lo que la madre espera', O, async () => {
  const { d1, env, lider, suyos: [uno, dos] } = await apiOficina(), p = await API.pagina({ d1, env }), j = await API.tarea(env, { dept: 'marketing', agent: lider.id, title: 'Campaña', text: 'Haz la campaña' });
  await enMarcha(d1, j.id, lider.id); const pasa = (a, texto, esperar) => p.admin('POST', `/api/tareas/${j.id}/pasar`, { por: 'agente', agente: lider.id, a, texto, esperar });
  const P = (await pasa(uno.id, 'Prepara la pieza 1')).j.tarea.id; await enMarcha(d1, P, uno.id);
  assert.equal((await p.admin('POST', `/api/tareas/${P}/bloqueo`, { por: 'agente', agente: uno.id, porque: 'Necesito el guion de la campaña', tarea: j.id })).status, 200);
  const r = await pasa(dos.id, 'Prepara la pieza 2', true); assert.equal(r.status, 200); assert.deepEqual(r.j.espera, [r.j.tarea.id]);
  const l = await cargarTareas(d1), m = l.find((x) => x.id === j.id); assert.deepEqual(m.bloqueadaPor, [r.j.tarea.id]); assert.equal(ciclo(l, j.id, m.bloqueadaPor), null);
});

test('E7 · LA MISMA PARTE FALLIDA, por el conector: se vuelve a pasar UNA vez y la segunda se rechaza; la que detuvo el dueño no se reabre; la ya entregada no nace otra vez', O, async () => {
  const o = await oficina(), E = await equipo(o), [uno, dos] = E.suyos, j = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: 'x', needsOk: false }); let vueltas = 0, dicho = '';
  for (let k = 0; k < 6; k++) {
    await o.minuto(); if ((await E.L({ accion: 'tomar', tarea: j.id })).mal) break;
    const r = await E.L({ accion: 'pasar', tarea: j.id, a: uno.id, texto: 'Prepara la pieza 1', esperar: true }); if (r.mal) { dicho = r.t; break; }
    vueltas++; const [p] = await E.partes(j.id); await poner(o, p.id, { state: 'done', doneAt: o.m.ahora(), error: true, result: 'No pude.' });
  }
  assert.equal(vueltas, 2, 'la primera y UN reintento'); assert.match(dicho, /ya se reintentó y volvió a fallar/); assert.equal((await E.partes(j.id)).length, 1);
  // la que detuvo el dueño
  assert.equal((await E.L({ accion: 'pasar', tarea: j.id, a: dos.id, texto: 'Haz la pieza 2' })).mal, false); const p2 = (await E.partes(j.id)).find((x) => x.agent === dos.id);
  await E.de(dos)({ accion: 'tomar', tarea: p2.id }); assert.equal((await o.m.admin('POST', `/api/tasks/${p2.id}/stop`, {})).status, 200);
  const d = await E.L({ accion: 'pasar', tarea: j.id, a: dos.id, texto: 'Haz la pieza 2' }); assert.equal(d.mal, true); assert.match(d.t, /El dueño detuvo esa parte/); assert.equal((await o.ver(p2.id)).stopped, true);
  // la ya entregada (la respuesta de «pasar» se perdió y el hilo repite la llamada)
  const tres = E.suyos[2]; await E.L({ accion: 'pasar', tarea: j.id, a: tres.id, texto: 'Haz la pieza 3' }); const p3 = (await E.partes(j.id)).find((x) => x.agent === tres.id); await hace(E, tres, p3, 'PIEZA 3');
  const otra = await E.L({ accion: 'pasar', tarea: j.id, a: tres.id, texto: 'Haz la pieza 3' }); assert.equal(otra.mal, false); assert.match(otra.t, /ya la entregó/); assert.equal((await E.partes(j.id)).length, 3, 'ni una copia');
});

test('E7 · EL DUEÑO ARCHIVA UNA PARTE ABIERTA: el líder que la esperaba despierta UNA vez (antes, nunca) y se le dice que la quitaron', O, async () => {
  const o = await oficina(), E = await equipo(o), { j, p } = await repartida(o, E); await hace(E, E.suyos[0], p[0], 'A'); await hace(E, E.suyos[2], p[2], 'C'); await o.minuto(); assert.equal(o.disparos.length, 1);
  assert.equal((await o.m.admin('POST', `/api/tasks/${p[1].id}/archive`, {})).status, 200); for (let k = 0; k < 5; k++) await o.minuto();
  assert.equal(o.disparos.length, 2, 'despierta, y una sola vez'); const t = await E.L({ accion: 'tomar', tarea: j.id }); assert.equal(t.mal, false); assert.match(t.t, /«Prepara la pieza 2»: EL DUEÑO LA QUITÓ sin terminar/);
});

test('E7 · PARTE TARDÍA sin decir lo que no pasó: corregir una parte después de que el líder cerrara CON ella avisa «cambió después», no «cerró sin ella»', O, async () => {
  const o = await oficina(), E = await equipo(o), { j, p } = await repartida(o, E); for (const i of [0, 1, 2]) await hace(E, E.suyos[i], p[i], 'OK' + i);
  await o.minuto(); await E.L({ accion: 'tomar', tarea: j.id }); await E.L({ accion: 'entregar', tarea: j.id, resultado: 'Con las tres.' }); assert.equal(avisos(o, 'parte-tardia').length, 0);
  assert.equal((await o.m.admin('POST', `/api/tasks/${p[0].id}/revise`, { feedback: 'más corto' })).status, 200); await o.minuto(); const q = E.de(E.suyos[0]);
  await q({ accion: 'tomar', tarea: p[0].id }); await q({ accion: 'entregar', tarea: p[0].id, resultado: 'Corto.' });
  if ((await o.ver(p[0].id)).state === 'waiting') { await alDia(o, p[0].id); await aprobar(o, p[0].id); await o.minuto(); if ((await o.ver(p[0].id)).state !== 'done') { await q({ accion: 'tomar', tarea: p[0].id }); await q({ accion: 'entregar', tarea: p[0].id, resultado: 'Corto.' }); } }
  assert.equal((await o.ver(p[0].id)).state, 'done'); const a = avisos(o, 'parte-tardia'); assert.equal(a.length, 1); assert.match(a[0].text, /cambió después de que «Campaña» cerrara/); assert.doesNotMatch(a[0].text, /sin ella/);
});

test('E7 · RESERVA, un solo intento: lo que entrega la reserva y se aprueba vuelve a la cuenta principal (el sí despierta a alguien); y con «pudo haber salido» la reserva no lo toma ni con el sí nuevo', O, async () => {
  { // la reserva entrega pidiendo el OK; el dueño aprueba: UN disparo, a la principal
    const o = await oficina(), yo = await o.conectar(), res = await o.conectar('Claude 2'), R = (a) => res({ agente: 'gfx', ...a }); await o.momento({ cuenta: 'Claude 1 | Claude 2' });
    const t = await o.tarea({ needsOk: false }); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await callar(o, yo, res); await o.m.admin('POST', `/api/tasks/${t.id}/repeat`, {}); await o.minuto();
    assert.equal((await R({ accion: 'tomar', tarea: t.id })).mal, false); await R({ accion: 'entregar', tarea: t.id, resultado: 'Borrador para ana@x.com. Al aprobar: se envía el correo a ana@x.com.', pide_ok: true });
    assert.equal((await o.ver(t.id)).conReserva, undefined, 'la marca se fue con su intento'); const antes = o.disparos.length; await alDia(o, t.id); await aprobar(o, t.id); for (let k = 0; k < 4; k++) await o.minuto();
    assert.equal(o.disparos.length - antes, 1, 'el sí despierta a la principal, una vez'); assert.match((await R({ accion: 'pendientes' })).t, /no tiene trabajos pendientes/);
  }
  { // callada → reintentar (para la reserva) → la principal la retoma, recibe el sí y pregunta (pudo haber salido) → sí nuevo → la reserva NO
    const o = await oficina(), yo = await o.conectar(), res = await o.conectar('Claude 2'), R = (a) => res({ agente: 'gfx', ...a }); await o.guardar({ forma: 'ronda', cuenta: 'Claude 1 | Claude 2' });
    const t = await o.tarea({ needsOk: false }); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await callar(o, yo, res); await o.m.admin('POST', `/api/tasks/${t.id}/repeat`, {}); await o.minuto();
    assert.ok((await o.ver(t.id)).conReserva); assert.equal((await yo({ accion: 'tomar', tarea: t.id })).mal, false); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Para ana@x.com. Al aprobar: se envía a ana@x.com.', pide_ok: true });
    await alDia(o, t.id); await aprobar(o, t.id); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ/); assert.equal((await yo({ accion: 'preguntar', tarea: t.id, texto: '¿Con copia a Luis?' })).mal, false);
    let x = await o.ver(t.id); assert.ok(x.quizaSalio); assert.equal(x.conReserva, undefined); await o.m.admin('POST', `/api/tareas/${x.pidioBloqueo.tarea}/estado`, { a: 'done' }); await o.minuto(); await o.minuto();
    x = await o.ver(t.id); assert.equal(x.state, 'waiting'); await alDia(o, t.id); await aprobar(o, t.id); x = await o.ver(t.id); assert.ok(x.okClaude && !x.conReserva);
    const r = await R({ accion: 'tomar', tarea: t.id }); assert.equal(r.mal, true, 'la reserva no toma lo que lleva un sí tras «pudo haber salido»'); assert.doesNotMatch(r.t, /TIENES EL SÍ/);
    assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ/, 'vuelve a su cuenta');
  }
});

test('E7 · RESERVA: una ficha de antes cuyo nombre de conexión ya llevaba «|» sigue funcionando entera', O, async () => {
  const o = await oficina(), yo = await o.conectar('Claude | Ana'); await o.m.d1.prepare("insert into agente_claude (agente,forma,cuenta,pide_si,actualizado) values ('gfx','ronda','Claude | Ana',1,0)").run();
  const r = await yo({ accion: 'pendientes' }); assert.equal(r.mal, false); assert.doesNotMatch(r.t, /son de la conexión/);
});

test('E7 · «PEDIRME EL SÍ» APAGADO (como está hoy, a falta de que el dueño decida): repartir y esperar gasta el permiso y, cerradas las partes, pide un sí; no abre otro hilo solo', O, async () => {
  const o = await oficina(), E = await equipo(o, { pideSi: false }), { j, p } = await repartida(o, E); for (const i of [0, 1, 2]) await hace(E, E.suyos[i], p[i], 'OK' + i); for (let k = 0; k < 3; k++) await o.minuto();
  const m = await o.ver(j.id); assert.deepEqual([m.state, m.quizaSalio?.motivo], ['waiting', 'espera']); assert.equal(o.disparos.length, 1);
});
