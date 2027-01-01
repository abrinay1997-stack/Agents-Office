// E7 del plan del puente (docs/plan-puente-final.md), de punta a punta en el Worker: un líder reparte, espera a sus partes y despierta UNA vez con lo que falló a la vista;
// igual por el conector («pasar» de mi_trabajo) y por API («pasar_parte»), con UN solo reparto (tareas/reparto.mjs). Claude es de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR, conLatencia } from './d1-memoria.mjs';
import { oficina, URL_, TOKEN } from './claudes-ayudas.mjs';
import * as API from './agentes-ayudas.mjs';
import { leerContexto } from '../worker/lib/tareas/contexto.js';
import { cargarTareas, conSesion } from '../worker/lib/tareas/sesion.js';
import * as X from '../worker/lib/agentes/claudes.js';
import { TRABAJO } from '../../tareas/trabajo-externo.mjs';

const O = { skip: SALTAR }, PEDIDO = 'Quiero la campaña de enero con el logo NUEVO, tal cual.';
export const poner = (o, id, campos) => conSesion(o.m.d1, {}, async (s) => { s.alm.cambiar(id, (t) => { Object.assign(t, campos); }, { por: 'oficina' }); });
export const avisos = (o, clase) => o.m.db.prepare("select json from filas where coleccion = 'avisos'").all().map((f) => JSON.parse(f.json)).filter((a) => a.kind === clase);
const aprobar = async (o, id) => { const r = await o.m.admin('POST', `/api/tasks/${id}/approve`, {}); assert.equal(r.status, 200, JSON.stringify(r.j)); await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(id).run(); await o.minuto(); };
/** El líder de Marketing con su IA «al momento» (cada vez que despierta es UN disparo) y tres de los suyos en su ronda, todos por la misma conexión. */
export async function equipo(o, fichaLider = {}) {
  const C = await leerContexto(o.m.d1), lider = C.lider('marketing'), suyos = C.agents.filter((a) => a.department === 'marketing' && !a.lead).slice(0, 3);
  await o.guardar({ forma: 'momento', cuenta: 'Claude 1', direccion: URL_, token: TOKEN, ...fichaLider }, lider.id);
  for (const a of suyos) await o.guardar({ forma: 'ronda', cuenta: 'Claude 1' }, a.id);
  const yo = await o.conectar(), como = (id) => (a) => yo({ agente: id, ...a });
  return { C, lider, suyos, yo, L: como(lider.id), de: (a) => como(a.id), partes: async (id) => (await cargarTareas(o.m.d1)).filter((x) => x.deTarea === id) };
}
/** El líder toma «Campaña» y reparte tres partes; con la tercera, espera. → { j, p: [las tres partes] } */
export async function repartida(o, E, extra = {}) {
  const j = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: PEDIDO, needsOk: false, ...extra });
  await o.minuto(); const t = await E.L({ accion: 'tomar', tarea: j.id }); assert.equal(t.mal, false, t.t);
  for (const [i, a] of E.suyos.entries()) { const r = await E.L({ accion: 'pasar', tarea: j.id, a: a.id, texto: `Prepara la pieza ${i + 1}`, ...(i === 2 ? { esperar: true } : {}) }); assert.equal(r.mal, false, r.t); }
  const p = await E.partes(j.id); return { j, p: E.suyos.map((a) => p.find((x) => x.agent === a.id)) };
}
const hace = async (E, a, parte, resultado) => { const q = E.de(a); assert.equal((await q({ accion: 'tomar', tarea: parte.id })).mal, false); const r = await q({ accion: 'entregar', tarea: parte.id, resultado }); assert.equal(r.mal, false, r.t); };

test('POR EL CONECTOR: el líder reparte 3 partes y espera; despierta exactamente UNA vez, con todas cerradas y la fallida a la vista', O, async () => {
  const o = await oficina(), E = await equipo(o), { j, p } = await repartida(o, E, { prioridad: 'alta', limite: '2031-02-01' });
  assert.equal(o.disparos.length, 1); assert.equal(p.filter(Boolean).length, 3);
  for (const x of p) assert.deepEqual([x.prioridad, x.limite, x.pedido, x.agenteOrigen, x.camino], ['alta', '2031-02-01', PEDIDO, E.lider.id, [E.lider.id]], 'la parte hereda y el pedido viaja letra por letra');
  let m = await o.ver(j.id); assert.equal(m.state, 'next'); assert.deepEqual([...m.bloqueadaPor].sort(), p.map((x) => x.id).sort()); assert.equal(m.pidioBloqueo.tipo, 'partes'); assert.ok(!m.externo && !m.tomadaPor, 'el hilo soltó el trabajo');
  assert.equal((await E.L({ accion: 'anotar', tarea: j.id, texto: 'sigo aquí' })).mal, true, 'el hilo que lo soltó ya no escribe en él');
  await o.minuto(); await o.minuto(); assert.equal(o.disparos.length, 1, 'mientras haya partes abiertas, nadie la despierta');
  await hace(E, E.suyos[0], p[0], 'LISTO-UNO'); await o.minuto(); assert.equal(o.disparos.length, 1);
  await poner(o, p[1].id, { state: 'done', doneAt: o.m.ahora(), error: true, result: 'No pude: faltaba el logo.' }); await o.minuto(); assert.equal(o.disparos.length, 1, 'una parte fallida, con otra abierta, no despierta');
  const f = avisos(o, 'dep-fallo'); assert.equal(f.length, 1, 'UNA falla, UN aviso'); assert.match(f[0].text, /Era una parte de «Campaña»/);
  await hace(E, E.suyos[2], p[2], 'LISTO-TRES'); await o.minuto(); assert.equal(o.disparos.length, 2, 'cerradas todas, UN disparo');
  for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(o.disparos.length, 2, 'y ni uno más');
  const t = await E.L({ accion: 'tomar', tarea: j.id }); assert.equal(t.mal, false, t.t);
  assert.match(t.t, /«Prepara la pieza 2»: NO SE PUDO/); assert.match(t.t, /LISTO-UNO/); assert.match(t.t, /LISTO-TRES/); assert.match(t.t, /LO QUE HICIERON OTROS AGENTES/);
  assert.equal((await E.L({ accion: 'entregar', tarea: j.id, resultado: 'Campaña lista, sin la pieza 2.' })).mal, false); m = await o.ver(j.id); assert.equal(m.state, 'done'); assert.ok(!m.error);
  assert.equal(avisos(o, 'dep-fallo').length, 1);
});

test('LA MISMA PARTE no nace dos veces: repetida en serie devuelve la que hay, y dos iguales A LA VEZ dejan una', O, async () => {
  const o = await oficina(), E = await equipo(o), j = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: PEDIDO, needsOk: false });
  await o.minuto(); await E.L({ accion: 'tomar', tarea: j.id });
  const a = await E.L({ accion: 'pasar', tarea: j.id, a: E.suyos[0].id, texto: 'Prepara la imagen' }), b = await E.L({ accion: 'pasar', tarea: j.id, a: E.suyos[0].id, texto: '  prepara la IMAGEN ' });
  assert.match(a.t, /Pasado a/); assert.equal(b.mal, false, b.t); assert.match(b.t, /Esa parte ya la tiene/); assert.equal((await E.partes(j.id)).length, 1);
  const db = conLatencia(o.m.d1, { semilla: 7 }), origen = await o.ver(j.id);
  const r = await Promise.all(Array.from({ length: 6 }, () => X.pasar({ db, C: E.C, de: E.lider, a: E.suyos[1].id, texto: 'Escribe el texto', origen, ahora: o.m.ahora() })));
  assert.ok(r.every((x) => !x.error), JSON.stringify(r.map((x) => x.error))); assert.equal(new Set(r.map((x) => x.tarea.id)).size, 1, 'las seis contestan con la misma parte');
  assert.equal((await E.partes(j.id)).length, 2);
});

test('ESPERAR CON PERMISO gasta el sí: cerradas las partes no se abre otro hilo con permiso; hace falta un sí nuevo, y ese da UN disparo', O, async () => {
  const o = await oficina(), E = await equipo(o), j = await o.tarea({ agent: E.lider.id, title: 'Correo', text: 'Envía el correo a Ana con el diseño.' });
  await o.minuto(); await aprobar(o, j.id); assert.equal(o.disparos.length, 1); assert.match((await E.L({ accion: 'tomar', tarea: j.id })).t, /TIENES EL SÍ DEL DUEÑO/);
  const r = await E.L({ accion: 'pasar', tarea: j.id, a: E.suyos[0].id, texto: 'Prepara la imagen', esperar: true }); assert.equal(r.mal, false, r.t);
  let m = await o.ver(j.id); assert.equal(m.state, 'next'); assert.ok(!m.okClaude, 'el sí se gastó'); assert.equal(m.quizaSalio.motivo, 'espera');
  const [p] = await E.partes(j.id); await hace(E, E.suyos[0], p, 'LISTA'); for (let k = 0; k < 3; k++) await o.minuto();
  assert.equal(o.disparos.length, 1, 'cero disparos sin el sí nuevo'); m = await o.ver(j.id); assert.equal(m.state, 'waiting'); assert.match(m.ask, /compruébalo/);
  await o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',?) where id = ?").bind(o.m.ahora(), j.id).run();
  await aprobar(o, j.id); for (let k = 0; k < 2; k++) await o.minuto(); assert.equal(o.disparos.length, 2, 'exactamente uno');
});

test('CONSULTAR A QUIEN TE LO DIO, por el conector: una vez; el que consulta espera y despierta con la respuesta; la segunda consulta se rechaza', O, async () => {
  const o = await oficina(), E = await equipo(o), j = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: PEDIDO, needsOk: false });
  await o.minuto(); await E.L({ accion: 'tomar', tarea: j.id }); await E.L({ accion: 'pasar', tarea: j.id, a: E.suyos[0].id, texto: 'Prepara la imagen' }); await E.L({ accion: 'entregar', tarea: j.id, resultado: 'Repartido.' });
  const [p] = await E.partes(j.id), uno = E.de(E.suyos[0]); await uno({ accion: 'tomar', tarea: p.id });
  const c = await uno({ accion: 'pasar', tarea: p.id, a: E.lider.id, texto: '¿El logo va en azul?', esperar: true }); assert.equal(c.mal, false, c.t);
  const [q] = await E.partes(p.id); assert.equal(q.agent, E.lider.id); assert.deepEqual(q.camino, [E.lider.id, E.suyos[0].id]); assert.deepEqual((await o.ver(p.id)).bloqueadaPor, [q.id]); assert.ok((await o.ver(p.id)).consultado);
  await o.minuto(); assert.equal((await E.L({ accion: 'tomar', tarea: q.id })).mal, false); await E.L({ accion: 'entregar', tarea: q.id, resultado: 'Sí, en AZUL-OFICIAL.' });
  const otra = await uno({ accion: 'tomar', tarea: p.id }); assert.equal(otra.mal, false, otra.t); assert.match(otra.t, /AZUL-OFICIAL/);
  const dos = await uno({ accion: 'pasar', tarea: p.id, a: E.lider.id, texto: '¿Y el fondo?' }); assert.equal(dos.mal, true); assert.match(dos.t, /Ya le consultaste una vez/); assert.equal((await E.partes(p.id)).length, 1);
});

test('PARTE TARDÍA: la que se dio por callada y entrega cuando el líder ya cerró deja UN aviso; si el líder sigue abierto, su expediente la trae', O, async () => {
  const o = await oficina(), E = await equipo(o), { j, p } = await repartida(o, E);
  await hace(E, E.suyos[0], p[0], 'LISTO-UNO'); await hace(E, E.suyos[2], p[2], 'LISTO-TRES');
  const tarda = E.de(E.suyos[1]); assert.equal((await tarda({ accion: 'tomar', tarea: p[1].id })).mal, false);
  await o.minuto(TRABAJO.SIN_TOMAR_MS + 26 * 3600e3); await E.yo.renovar(); // el hilo de la parte 2 deja de contestar: la oficina la da por callada
  assert.equal((await o.ver(p[1].id)).error, true); await o.minuto(); assert.equal(o.disparos.length, 2, 'el líder despierta');
  const t = await E.L({ accion: 'tomar', tarea: j.id }); assert.match(t.t, /«Prepara la pieza 2»: NO SE PUDO/);
  assert.equal((await tarda({ accion: 'entregar', tarea: p[1].id, resultado: 'LISTO-DOS, tarde.' })).mal, false); assert.equal(avisos(o, 'parte-tardia').length, 0);
  assert.match((await E.L({ accion: 'leer', tarea: j.id })).t, /LISTO-DOS, tarde\./, 'con el líder todavía abierto, releer trae la parte');
  // y al revés: el líder cierra antes de que la parte llegue
  const o2 = await oficina(), E2 = await equipo(o2), R = await repartida(o2, E2); await hace(E2, E2.suyos[0], R.p[0], 'A'); await hace(E2, E2.suyos[2], R.p[2], 'C');
  const t2 = E2.de(E2.suyos[1]); await t2({ accion: 'tomar', tarea: R.p[1].id }); await o2.minuto(TRABAJO.SIN_TOMAR_MS + 26 * 3600e3); await E2.yo.renovar(); await o2.minuto();
  await E2.L({ accion: 'tomar', tarea: R.j.id }); await E2.L({ accion: 'entregar', tarea: R.j.id, resultado: 'Cerrado sin la 2.' }); assert.equal((await o2.ver(R.j.id)).state, 'done');
  assert.equal((await t2({ accion: 'entregar', tarea: R.p[1].id, resultado: 'B, tarde.' })).mal, false);
  const av = avisos(o2, 'parte-tardia'); assert.equal(av.length, 1); assert.match(av[0].text, /«Prepara la pieza 2» se entregó cuando «Campaña» ya había cerrado/);
});

test('POR API: «pasar_parte» con esperar para la corrida con lo que lleva; el líder sigue UNA vez, cerradas las partes, con la fallida a la vista y la misma jerarquía', O, async () => {
  const { d1, env } = await API.oficina({ env: { AGENTES_MAX_CONSULTAS: '5000', AGENTES_MAX_LLAMADAS: '500' }, conector: false }), C = await leerContexto(d1);
  const lider = C.lider('marketing'), [uno, dos] = C.agents.filter((a) => a.department === 'marketing' && !a.lead), ajeno = C.agents.find((a) => a.department === 'fin' && !a.lead);
  const j = await API.tarea(env, { dept: 'marketing', agent: lider.id, title: 'Campaña', text: PEDIDO, prioridad: 'alta' });
  const pasa = (a, texto, esperar) => API.usar(['mcp__tareas__pasar_parte', { a, texto, ...(esperar ? { esperar: true } : {}) }]);
  const f = API.crearFetch({ guion: [pasa(ajeno.id, 'Esto no va'), pasa(uno.id, 'Dime qué lleva la pieza 1'), pasa(uno.id, 'dime qué lleva la  PIEZA 1'), pasa(dos.id, 'Dime qué lleva la pieza 2', true), API.texto('Repartí dos partes y espero.\nFuentes: —')] });
  await API.minutos(env, f.fetchFn);
  let m = await API.tareaEnDisco(d1, j.id), p = (await cargarTareas(d1)).filter((x) => x.deTarea === j.id);
  assert.equal(p.length, 2, 'a otro departamento no pasa, y la repetida no nace dos veces'); assert.ok(p.every((x) => x.prioridad === 'alta' && x.pedido === PEDIDO && x.agenteOrigen === lider.id));
  const dichos = f.registro.anthropic.at(-1).cuerpo.messages.flatMap((x) => (Array.isArray(x.content) ? x.content : [])).filter((c) => c.type === 'tool_result').map((c) => JSON.stringify(c.content));
  assert.match(dichos[0], /Solo puedes pasarles trabajo a los agentes de tu departamento/); assert.match(dichos[2], /Esa parte ya la tenía/); assert.match(dichos[3], /espera a tus 2 partes abiertas/);
  assert.equal(m.state, 'next', 'se para con lo que lleva'); assert.match(m.partial, /Repartí dos partes/); assert.equal(m.pidioBloqueo.tipo, 'partes'); assert.deepEqual([...m.bloqueadaPor].sort(), p.map((x) => x.id).sort());
  // las partes: una sale bien y la otra falla; mientras tanto el líder no corre
  const g = API.crearFetch({ guion: [API.texto('LISTO-UNO\nFuentes: —')] }), falla = p.find((x) => x.agent === dos.id);
  await conSesion(d1, {}, async (s) => { s.alm.cambiar(falla.id, (t) => { Object.assign(t, { state: 'done', doneAt: Date.now(), error: true, result: 'No pude.' }); }, { por: 'oficina' }); });
  const sigue = (r) => r.anthropic.filter((x) => /You handed out parts of this task/.test(JSON.stringify(x.cuerpo))).length;
  await API.minutos(env, g.fetchFn); assert.equal((await API.tareaEnDisco(d1, p.find((x) => x.agent === uno.id).id)).state, 'done'); assert.equal(sigue(g.registro), 0, 'con una parte abierta no sigue');
  const h = API.crearFetch({ guion: [API.texto('Campaña lista, sin la pieza 2.\nFuentes: —')] }); await API.minutos(env, h.fetchFn, 3);
  assert.equal(sigue(h.registro), 1, 'sigue exactamente UNA vez'); const visto = JSON.stringify(h.registro.anthropic.find((x) => /You handed out parts/.test(JSON.stringify(x.cuerpo))).cuerpo);
  assert.match(visto, /«Dime qué lleva la pieza 2»: NO SE PUDO/); assert.match(visto, /LISTO-UNO/);
  m = await API.tareaEnDisco(d1, j.id); assert.equal(m.state, 'done'); assert.match(m.result, /sin la pieza 2/);
});
