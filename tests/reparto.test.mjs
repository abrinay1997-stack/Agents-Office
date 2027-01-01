// E7 del plan del puente (docs/plan-puente-final.md): repartir un trabajo entre agentes, esperar a las partes y despertar UNA vez. Lo puro: tareas/reparto.mjs, dependencias.mjs y efectos.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { puedePasarA, partePara, repartir, recorrido } from '../tareas/reparto.mjs';
import { sueltaA, desbloqueadas, pendientes } from '../tareas/dependencias.mjs';
import { bloqueos } from '../tareas/estados.mjs';
import { planear } from '../tareas/cola.mjs';
import { alTerminar } from '../tareas/efectos.mjs';
import { expedienteLine } from '../tareas/expediente.mjs';
import { crearAlmacenMemoria } from '../tareas/almacen-memoria.mjs';
import { crearTarea } from '../tareas/modelo.mjs';
import { TRABAJO, soltarIntento, EXTERNO } from '../tareas/trabajo-externo.mjs';
import { TOOLS, crearLlamador } from '../tareas-tools.mjs';
import { reanudaLine } from '../agente-core.mjs';

const AHORA = new Date('2031-01-06T10:00').getTime();
const AGENTES = JSON.parse(fs.readFileSync(new URL('../office.agents.json', import.meta.url), 'utf8')).agents;
const LIDER = AGENTES.find((a) => a.department === 'marketing' && a.lead), SUYOS = AGENTES.filter((a) => a.department === 'marketing' && !a.lead), [UNO, DOS] = SUYOS;
const T = (id, c = {}) => ({ ...crearTarea({ dept: 'marketing', agent: LIDER.id, title: 'T ' + id, text: 'haz ' + id, ...c }, { id, ahora: AHORA }), ...(c.extra || {}) });
/** Una oficina mínima: el almacén de memoria y la fábrica de tareas, como las que usan la ruta y el conector. */
function oficina(tareas) {
  const alm = crearAlmacenMemoria({ tareas, ahora: () => AHORA }); let n = 0;
  const altaTarea = (campos, { por } = {}) => { const t = crearTarea(campos, { id: 'parte' + (++n), ahora: AHORA }), l = alm.load(); l.push(t); alm.save(l, { por }); return t; };
  const pasa = (o) => repartir({ alm, altaTarea, agentes: AGENTES, ahora: AHORA }, { origen: 'madre1', de: LIDER, ...o });
  return { alm, pasa, ver: (id) => alm.load().find((x) => x.id === id) };
}

test('LA JERARQUÍA: de las 870 parejas solo pasan las 48 (un líder a los suyos, los demás a su líder)', () => {
  let parejas = 0, pasan = 0;
  for (const de of AGENTES) for (const a of AGENTES) {
    if (de.id === a.id) continue; parejas++;
    const debe = de.department === a.department && (de.lead || a.lead), r = partePara(T('madre1', { agent: de.id }), { de, a: a.id, texto: 'x', agentes: AGENTES });
    assert.equal(puedePasarA(de, AGENTES).includes(a.id), !!debe, `${de.id} → ${a.id}`); assert.equal(!r.error, !!debe, `${de.id} → ${a.id}: ${r.error}`); if (debe) pasan++;
  }
  assert.equal(parejas, 870); assert.equal(pasan, 48);
  assert.deepEqual(puedePasarA(LIDER, { agents: AGENTES }), puedePasarA(LIDER, AGENTES), 'vale la lista o el contexto que la trae');
  assert.match(partePara(T('m'), { de: UNO, a: DOS.id, texto: 'x', agentes: AGENTES, lider: () => LIDER }).error, new RegExp(`Solo puedes pedírselo a tu líder: ${LIDER.name}`));
});

test('LA PARTE HEREDA prioridad, fecha límite, referencias, proyecto, disparador y el pedido letra por letra', () => {
  const PEDIDO = '  Quiero la campaña de ENERO,\ncon el logo nuevo.  ';
  const madre = T('madre1', { prioridad: 'alta', limite: '2031-02-01', refs: ['foto1.jpg'], proyecto: 'p1', trigger: 'form1', pedido: PEDIDO, camino: ['otro'] });
  const { campos } = partePara(madre, { de: LIDER, a: UNO.id, texto: 'Necesito la imagen.\nGrande.', agentes: AGENTES, adivinarOk: () => true });
  assert.deepEqual({ prioridad: campos.prioridad, limite: campos.limite, refs: campos.refs, proyecto: campos.proyecto, trigger: campos.trigger, pedido: campos.pedido }, { prioridad: 'alta', limite: '2031-02-01', refs: ['foto1.jpg'], proyecto: 'p1', trigger: 'form1', pedido: PEDIDO });
  assert.deepEqual([campos.agent, campos.dept, campos.title, campos.text, campos.deTarea, campos.agenteOrigen, campos.by], [UNO.id, 'marketing', 'Necesito la imagen.', 'Necesito la imagen.\nGrande.', 'madre1', LIDER.id, 'agente']);
  assert.deepEqual(campos.camino, ['otro', LIDER.id]); assert.deepEqual(recorrido(madre, LIDER), ['otro', LIDER.id]); assert.equal(campos.needsOk, true, 'lo que llegó de fuera pide el OK');
  const t = crearTarea(campos, { id: 'hija1', ahora: AHORA }); assert.equal(t.prioridad, 'alta'); assert.equal(t.limite, '2031-02-01'); assert.deepEqual(t.refs, ['foto1.jpg']); assert.equal(t.pedido, PEDIDO);
  const sin = partePara(T('madre1'), { de: LIDER, a: UNO.id, texto: 'x', agentes: AGENTES }).campos; assert.equal(sin.pedido, 'haz madre1', 'sin pedido guardado viajan sus palabras'); assert.equal(sin.needsOk, undefined);
  assert.equal(partePara(T('madre1'), { de: LIDER, a: UNO.id, texto: 'Envía el correo', agentes: AGENTES, adivinarOk: () => true }).campos.okDeducido, true, 'el OK adivinado se marca como adivinado, como siempre');
});

test('DUPLICADO EXACTO: el mismo origen, destino y texto con la parte abierta devuelve la que ya hay; 5 PARTES y 4 MANOS, como siempre', () => {
  const o = oficina([T('madre1', { extra: { state: 'doing' } })]);
  const a = o.pasa({ a: UNO.id, texto: 'Prepara   la imagen' }), b = o.pasa({ a: UNO.id, texto: ' prepara la IMAGEN ' });
  assert.equal(a.ya, false); assert.equal(b.ya, true); assert.equal(b.tarea.id, a.tarea.id); assert.equal(o.alm.load().length, 2);
  assert.equal(o.pasa({ a: DOS.id, texto: 'Prepara la imagen' }).ya, false, 'a otro agente es otra parte');
  // (cambiado a propósito tras la auditoría de E7: antes, cerrada la primera, la misma llamada creaba una COPIA y el trabajo se hacía dos veces si la respuesta de «pasar» se perdía)
  o.alm.cambiar(a.tarea.id, (x) => { x.state = 'done'; }); const c = o.pasa({ a: UNO.id, texto: 'Prepara la imagen' });
  assert.deepEqual([c.ya, c.hecha, c.tarea.id, c.espera], [true, true, a.tarea.id, []], 'cerrada BIEN la primera, pedirla otra vez con las mismas palabras devuelve la que ya entregó'); assert.equal(o.alm.load().length, 3);
  assert.equal(o.pasa({ a: UNO.id, texto: 'Prepara la imagen, ahora en vertical' }).ya, false, 'con otras palabras es otra parte');
  assert.equal(o.pasa({ a: UNO.id, texto: 'cuatro' }).error, undefined); assert.equal(o.pasa({ a: UNO.id, texto: 'cinco' }).error, undefined);
  const seis = o.pasa({ a: UNO.id, texto: 'seis' }); assert.match(seis.error, /Ya pasaste 5 partes/); assert.equal(o.alm.load().filter((x) => x.deTarea === 'madre1').length, TRABAJO.PARTES);
  assert.equal(o.pasa({ a: UNO.id, texto: 'cinco' }).ya, true, 'repetir una que ya está no choca con el tope');
  const lejos = T('madre1', { camino: ['a', 'b', 'c', 'd'] }); assert.match(partePara(lejos, { de: LIDER, a: UNO.id, texto: 'x', agentes: AGENTES }).error, /demasiadas manos/);
  assert.match(partePara(T('madre1', { camino: [UNO.id] }), { de: LIDER, a: UNO.id, texto: 'x', agentes: AGENTES }).error, /ya pasó por ese agente/);
  assert.equal(repartir({ alm: o.alm, altaTarea: () => assert.fail(), agentes: AGENTES }, { origen: 'no-esta', de: LIDER, a: UNO.id, texto: 'x' }).status, 404);
});

test('CONSULTAR A QUIEN TE LO DIO: una vez; la segunda se rechaza y a otro que ya lo tuvo, nunca', () => {
  const parte = T('madre1', { agent: UNO.id, camino: [LIDER.id], agenteOrigen: LIDER.id, deTarea: 'raiz', extra: { state: 'doing' } }), o = oficina([parte]);
  const pasa = (texto) => repartir({ alm: o.alm, altaTarea: (c) => { const t = crearTarea(c, { id: 'cons' + texto.length, ahora: AHORA }), l = o.alm.load(); l.push(t); o.alm.save(l); return t; }, agentes: AGENTES, ahora: AHORA }, { origen: 'madre1', de: UNO, a: LIDER.id, texto });
  const r = pasa('¿El logo va en azul?'); assert.equal(r.error, undefined); assert.equal(r.tarea.agent, LIDER.id); assert.deepEqual(r.tarea.camino, [LIDER.id, UNO.id]); assert.equal(r.tarea.deTarea, 'madre1');
  assert.ok(o.ver('madre1').consultado, 'queda apuntado en el trabajo de quien consultó');
  assert.equal(pasa('¿El logo va en azul?').ya, true, 'la misma pregunta otra vez devuelve la que ya hay');
  assert.match(pasa('¿Y el fondo?').error, /Ya le consultaste una vez/);
  // sin `agenteOrigen` (se lo dio el dueño por el chat del líder) no hay consulta: la regla contra vueltas de siempre
  assert.match(partePara(T('m', { agent: UNO.id, camino: [LIDER.id] }), { de: UNO, a: LIDER.id, texto: 'x', agentes: AGENTES }).error, /ya pasó por ese agente/);
});

test('ESPERAR es un indicador de «pasar»: la madre queda esperando a sus partes VIVAS y la cola no la arranca; una parte FALLIDA la suelta, una dependencia normal fallida no', () => {
  const o = oficina([T('madre1', { extra: { state: 'doing' } }), T('ajena1', { agent: UNO.id })]);
  const p1 = o.pasa({ a: UNO.id, texto: 'uno' }).tarea, p2 = o.pasa({ a: DOS.id, texto: 'dos' }).tarea; o.alm.cambiar(p1.id, (x) => { Object.assign(x, { state: 'done', doneAt: AHORA, result: 'LISTO-UNO' }); });
  assert.equal(o.ver('madre1').bloqueadaPor, undefined, 'sin «esperar» nadie espera');
  const r = o.pasa({ a: SUYOS[2].id, texto: 'tres', esperar: true }), p3 = r.tarea, m = o.ver('madre1');
  assert.deepEqual(r.espera.sort(), [p2.id, p3.id].sort(), 'solo las que siguen abiertas'); assert.deepEqual([...m.bloqueadaPor].sort(), [p2.id, p3.id].sort());
  assert.equal(m.pidioBloqueo.tipo, 'partes'); assert.equal(m.pidioBloqueo.at, AHORA); assert.equal(pendientes(o.alm.load(), m).length, 2);
  o.alm.cambiar('madre1', (x) => { soltarIntento(x, { motivo: 'espera', ahora: AHORA }); }); assert.equal(o.ver('madre1').state, 'next');
  assert.equal(planear(o.alm.load(), { ahora: AHORA }).puestos.madre1.why, 'bloqueada');
  // p2 FALLA: sigue esperando a p3, y se dice UNA vez
  o.alm.cambiar(p2.id, (x) => { Object.assign(x, { state: 'done', doneAt: AHORA, error: true, result: 'no pude' }); });
  let e = alTerminar(o.alm.load(), o.ver(p2.id), { a: 'done:error', ahora: AHORA, nombre: () => LIDER.name });
  assert.equal(e.desbloqueadas.length, 0); assert.equal(e.avisos.length, 1); assert.equal(e.avisos[0].kind, 'dep-fallo'); assert.match(e.avisos[0].text, /falló\. Era una parte de «T madre1»/); assert.doesNotMatch(e.avisos[0].text, /quítales el bloqueo/);
  assert.equal(planear(o.alm.load(), { ahora: AHORA }).puestos.madre1.why, 'bloqueada');
  // p3 termina: despierta, con lo que falló a la vista
  o.alm.cambiar(p3.id, (x) => { Object.assign(x, { state: 'done', doneAt: AHORA, result: 'LISTO-TRES' }); });
  e = alTerminar(o.alm.load(), o.ver(p3.id), { a: 'done', ahora: AHORA, nombre: () => LIDER.name });
  assert.deepEqual(e.desbloqueadas.map((t) => t.id), ['madre1']); assert.notEqual(planear(o.alm.load(), { ahora: AHORA }).puestos.madre1.why, 'bloqueada');
  assert.equal(bloqueos(o.ver('madre1'), (id) => o.ver(id)).length, 0); assert.equal(desbloqueadas(o.alm.load(), p2.id).length, 1, 'la fallida, cerradas las demás, también la suelta');
  const exp = expedienteLine(o.ver('madre1'), o.alm.load()); assert.match(exp, /«dos»: NO SE PUDO/); assert.match(exp, /LISTO-UNO/); assert.match(exp, /LISTO-TRES/);
  // una dependencia NORMAL que falla sigue sin soltar a nadie (E2)
  const dep = { ...T('dep1'), state: 'done', error: true }, b = { ...T('b1'), bloqueadaPor: ['dep1'] };
  assert.equal(sueltaA(dep, b), false); assert.equal(sueltaA({ ...dep, deTarea: 'b1' }, b), true); assert.equal(sueltaA({ ...dep, error: false, expired: true, deTarea: 'b1' }, b), true); assert.equal(sueltaA({ ...dep, state: 'next', deTarea: 'b1' }, b), false);
  assert.equal(desbloqueadas([dep, b], 'dep1').length, 0); assert.match(alTerminar([dep, b], dep, { a: 'done:error' }).avisos[0].text, /Reinténtala, o quítales el bloqueo/);
  // sin partes abiertas no hay nada que esperar: se dice y no se bloquea
  const solo = oficina([T('madre1', { extra: { state: 'doing' } })]), u = solo.pasa({ a: UNO.id, texto: 'uno' }); solo.alm.cambiar(u.tarea.id, (x) => { x.state = 'done'; });
  assert.deepEqual(solo.pasa({ a: UNO.id, texto: 'uno', esperar: true }).espera, [], 'la misma, ya entregada, no nace otra vez: no queda nada que esperar'); assert.equal(solo.ver('madre1').bloqueadaPor, undefined);
  assert.deepEqual(solo.pasa({ a: UNO.id, texto: 'uno, con el logo', esperar: true }).espera.length, 1, 'cerrada la primera, una nueva sí se espera');
});

test('ESPERAR con permiso para actuar gasta el sí, como preguntar: la madre no vuelve a abrir un hilo con permiso sin un sí nuevo', () => {
  const t = { ...T('madre1'), state: 'doing', okClaude: { de: 'x' }, externo: { estado: EXTERNO.TRABAJANDO, at: AHORA, podia: true } };
  soltarIntento(t, { motivo: 'espera', ahora: AHORA }); assert.equal(t.state, 'next'); assert.equal(t.okClaude, undefined); assert.equal(t.quizaSalio.motivo, 'espera');
  const s = { ...T('madre1'), state: 'doing', externo: { estado: EXTERNO.TRABAJANDO, at: AHORA, podia: false } }; soltarIntento(s, { motivo: 'espera', ahora: AHORA }); assert.equal(s.quizaSalio, undefined);
});

test('PARTE TARDÍA: si entrega cuando la madre ya cerró sin ella, un aviso; si la madre sigue abierta, nada (el expediente ya la trae)', () => {
  const madre = { ...T('madre1'), bloqueadaPor: ['p1'], state: 'done', doneAt: AHORA }, p = { ...T('p1', { agent: UNO.id, deTarea: 'madre1', agenteOrigen: LIDER.id }), state: 'done', doneAt: AHORA, result: 'tarde' };
  const r = alTerminar([madre, p], p, { a: 'done', ahora: AHORA }); assert.equal(r.avisos.length, 1); assert.equal(r.avisos[0].kind, 'parte-tardia'); assert.match(r.avisos[0].text, /«T p1».*«T madre1» ya había cerrado/); assert.equal(r.avisos[0].opts.key, 'parte-tardia-p1');
  assert.equal(alTerminar([{ ...madre, state: 'doing' }, p], p, { a: 'done' }).avisos.length, 0);
  assert.equal(alTerminar([{ ...madre, bloqueadaPor: [] }, p], p, { a: 'done' }).avisos.length, 0, 'quien no la esperó no pidió saberlo');
});

test('POR API: «pasar_parte» llama a la misma ruta, con quién pide; y al despertar se le dice que mire lo que falló', async () => {
  const d = TOOLS.find((x) => x.name === 'pasar_parte'); assert.ok(d); assert.deepEqual(d.inputSchema.required, ['a', 'texto']); assert.ok(d.inputSchema.properties.esperar);
  const vistas = [], office = async (ruta, cuerpo, metodo) => { vistas.push({ ruta, cuerpo, metodo }); return { ok: true, tarea: { id: 'p9', title: 'x' }, para: 'PIXEL', ya: false, espera: ['p9'] }; };
  const dicho = await crearLlamador({ office, agente: LIDER.id, tarea: 'madre1' })('pasar_parte', { a: UNO.id, texto: 'Haz la imagen', esperar: true });
  assert.deepEqual(vistas, [{ ruta: '/api/tareas/madre1/pasar', cuerpo: { a: UNO.id, texto: 'Haz la imagen', esperar: true, por: 'agente', agente: LIDER.id }, metodo: undefined }]);
  assert.match(dicho, /Pasado a PIXEL \(trabajo p9\)/); assert.match(dicho, /espera/i);
  assert.match(reanudaLine({ partial: 'llevo esto', pidioBloqueo: { porque: 'x', tipo: 'partes' } }), /NO SE PUDO/);
  assert.match(reanudaLine({ partial: 'llevo esto', pidioBloqueo: { porque: 'el precio' } }), /You paused this task earlier because: el precio\. That is resolved now/);
});

/* ---------- retomar con otra cuenta (la de reserva): lo decide el líder o el dueño, nunca si pudo haber salido algo ---------- */
import { relanzar, reabrir } from '../tareas/trabajo-externo.mjs';
import { cuentasDe, paraReserva, validarFicha } from '../claudes-core.mjs';

test('RESERVA · el líder vuelve a pasar la MISMA parte que falló: se reabre esa (no nace otra) marcada para la cuenta de reserva; si pudo haber salido algo, no', () => {
  const o = oficina([T('madre1', { extra: { state: 'doing' } })]), a = o.pasa({ a: UNO.id, texto: 'Prepara la imagen' });
  o.alm.cambiar(a.tarea.id, (x) => { Object.assign(x, { state: 'done', error: true, doneAt: AHORA, result: 'No pude.' }); });
  const b = o.pasa({ a: UNO.id, texto: ' prepara la IMAGEN ', esperar: true }); assert.equal(b.error, undefined); assert.equal(b.tarea.id, a.tarea.id, 'la misma parte'); assert.equal(b.reabierta, true); assert.equal(b.ya, false);
  const p = o.ver(a.tarea.id); assert.equal(p.state, 'next'); assert.ok(!p.error && !p.doneAt); assert.deepEqual(p.conReserva, { at: AHORA, por: 'agente:' + LIDER.id });
  assert.equal(o.alm.load().filter((x) => x.deTarea === 'madre1').length, 1); assert.deepEqual(b.espera, [p.id]); assert.deepEqual(o.ver('madre1').bloqueadaPor, [p.id], 'y con esperar, la madre la espera otra vez');
  assert.equal(paraReserva(p), true);
  o.alm.cambiar(p.id, (x) => { Object.assign(x, { state: 'done', error: true, quizaSalio: { at: AHORA, motivo: 'callado' } }); });
  const c = o.pasa({ a: UNO.id, texto: 'Prepara la imagen' }); assert.equal(c.status, 409); assert.match(c.error, /pudo haber enviado algo.*solo el dueño/); assert.equal(o.ver(p.id).state, 'done'); assert.equal(o.alm.load().length, 2, 'ni se reabre ni nace una copia sin la duda');
  o.alm.cambiar(p.id, (x) => { delete x.quizaSalio; delete x.error; }); const d = o.pasa({ a: UNO.id, texto: 'Prepara la imagen' }); assert.deepEqual([d.reabierta, d.hecha, d.tarea.id], [undefined, true, p.id], 'la que salió BIEN no se reabre: se devuelve la que ya entregó');
});

test('RESERVA · el dueño reintenta una CALLADA: queda marcada para la reserva; una detenida, una que falló por otra cosa o una con «pudo haber salido», no; reabrir borra la marca anterior', () => {
  const base = (c) => ({ id: 't1', agent: 'gfx', title: 'Diseño', text: 'Haz el diseño', state: 'done', error: true, doneAt: AHORA - 5, ...c });
  const callada = base({ externo: { forma: 'momento', estado: EXTERNO.CALLADO, cuenta: 'Claude 1' } }); assert.equal(relanzar(callada, { ahora: AHORA, nombre: 'GFX' }), false);
  assert.equal(callada.state, 'next'); assert.deepEqual(callada.conReserva, { at: AHORA, por: 'dueno' }); assert.equal(paraReserva(callada), true);
  const dudosa = base({ externo: { estado: EXTERNO.CALLADO }, quizaSalio: { at: 1, motivo: 'callado' } }); assert.equal(relanzar(dudosa, { ahora: AHORA, nombre: 'GFX' }), true);
  assert.ok(!dudosa.conReserva); assert.equal(paraReserva({ ...dudosa, conReserva: { at: 1, por: 'x' } }), false, 'con la duda abierta, ni aunque lleve la marca');
  for (const t of [base({ stopped: true }), base({}), base({ conReserva: { at: 1, por: 'dueno' } })]) { relanzar(t, { ahora: AHORA, nombre: 'GFX' }); assert.ok(!t.conReserva, JSON.stringify(t)); }
  const vieja = base({ conReserva: { at: 1, por: 'dueno' } }); reabrir(vieja, { ahora: AHORA }); assert.ok(!vieja.conReserva);
});

test('RESERVA · la ficha: «principal | reserva» en el campo de la cuenta que ya había; una sola cuenta es lo de siempre', () => {
  assert.deepEqual(cuentasDe('Claude 1'), { principal: 'Claude 1', reserva: '' }); assert.deepEqual(cuentasDe(' Claude 1 |  Grok 2 '), { principal: 'Claude 1', reserva: 'Grok 2' }); assert.deepEqual(cuentasDe(''), { principal: '', reserva: '' });
  assert.equal(validarFicha({ cuenta: 'Claude 1 | Grok 2' }).cambios.cuenta, 'Claude 1 | Grok 2'); assert.equal(validarFicha({ cuenta: 'Claude 1' }).cambios.cuenta, 'Claude 1');
  for (const mala of ['Claude 1 | claude 1', 'A | B | C', '| B', 'A |']) assert.match(validarFicha({ cuenta: mala }).error, /principal \| reserva/, mala);
});

/* ---------- auditoría de E6 y E7 (1 ene 2027): lo que un auditor consiguió romper ---------- */
import { ciclo, pidioParar } from '../tareas/dependencias.mjs';
import { visible } from '../tareas/estados.mjs';
import { lightTasks } from '../tareas/ligera.mjs';

test('LA MISMA PARTE FALLIDA se vuelve a pasar UNA vez: la segunda se rechaza (antes no contaba en el tope de 5 y se repetía sin fin); la que detuvo el dueño, ni una', () => {
  const o = oficina([T('madre1', { extra: { state: 'doing' } })]), a = o.pasa({ a: UNO.id, texto: 'Prepara la imagen' }), falla = (c = {}) => o.alm.cambiar(a.tarea.id, (x) => { Object.assign(x, { state: 'done', error: true, doneAt: AHORA, result: 'No pude.', ...c }); });
  falla(); assert.equal(o.pasa({ a: UNO.id, texto: 'Prepara la imagen' }).reabierta, true); assert.equal(o.ver(a.tarea.id).vueltas, 1);
  falla(); for (let k = 0; k < 12; k++) { const r = o.pasa({ a: UNO.id, texto: 'Prepara la imagen', esperar: true }); assert.equal(r.status, 409, 'vuelta ' + k); assert.match(r.error, /ya se reintentó y volvió a fallar.*cosa suya/); }
  assert.equal(o.ver(a.tarea.id).state, 'done'); assert.equal(o.ver('madre1').bloqueadaPor, undefined); assert.equal(o.alm.load().length, 2, 'ni se reabre ni nace otra');
  assert.equal(TRABAJO.VUELTAS, 1);
  const b = o.pasa({ a: DOS.id, texto: 'Prepara el texto' }); o.alm.cambiar(b.tarea.id, (x) => { Object.assign(x, { state: 'done', error: true, stopped: true, doneAt: AHORA }); });
  const r = o.pasa({ a: DOS.id, texto: 'Prepara el texto' }); assert.equal(r.status, 409); assert.match(r.error, /El dueño detuvo esa parte/); assert.equal(o.ver(b.tarea.id).stopped, true, 'lo que detiene el dueño no lo reabre un agente');
});

test('UN ENSAYO NO REPARTE: las partes correrían de verdad, sin la marca de ensayo', () => {
  const r = partePara({ ...T('madre1'), ensayo: true, routine: 'r1' }, { de: LIDER, a: UNO.id, texto: 'Genera un video', agentes: AGENTES }); assert.equal(r.status, 409); assert.match(r.error, /ENSAYO: no se reparte/); assert.equal(r.campos, undefined);
  const o = oficina([{ ...T('madre1'), state: 'doing', ensayo: true }]); assert.equal(o.pasa({ a: UNO.id, texto: 'x', esperar: true }).status, 409); assert.equal(o.alm.load().length, 1);
});

test('ESPERAR NO CIERRA UN CÍRCULO: a la parte que ya espera a este trabajo no se la espera (antes las dos quedaban en la cola para siempre)', () => {
  const o = oficina([T('madre1', { extra: { state: 'doing' } })]), p1 = o.pasa({ a: UNO.id, texto: 'uno' }).tarea;
  o.alm.cambiar(p1.id, (x) => { x.bloqueadaPor = ['madre1']; }); // quien hace la parte pidió esperar a la madre (pedir_bloqueo): todavía no hay círculo
  const r = o.pasa({ a: DOS.id, texto: 'dos', esperar: true }), m = o.ver('madre1');
  assert.deepEqual(r.espera, [r.tarea.id]); assert.deepEqual(m.bloqueadaPor, [r.tarea.id]); assert.equal(ciclo(o.alm.load(), 'madre1', m.bloqueadaPor), null);
  const solo = oficina([T('madre1', { extra: { state: 'doing' } })]), q = solo.pasa({ a: UNO.id, texto: 'uno' }).tarea; solo.alm.cambiar(q.id, (x) => { x.bloqueadaPor = ['madre1']; });
  assert.deepEqual(solo.pasa({ a: UNO.id, texto: 'uno', esperar: true }).espera, []); assert.equal(solo.ver('madre1').bloqueadaPor, undefined, 'si todas la esperan a ella, no espera a ninguna');
});

test('UNA PARTE ARCHIVADA SIN CERRAR suelta a quien la espera (nadie la iba a arrancar) y su expediente lo dice; una dependencia normal archivada, no; la lista ligera pinta lo mismo', () => {
  const madre = { ...T('madre1'), bloqueadaPor: ['p1', 'p2'] }, p1 = { ...T('p1', { agent: UNO.id, deTarea: 'madre1', agenteOrigen: LIDER.id }), state: 'done', result: 'LISTO' };
  const p2 = { ...T('p2', { agent: DOS.id, deTarea: 'madre1', agenteOrigen: LIDER.id }), state: 'next', archived: true, archivedAt: AHORA }, todas = [madre, p1, p2];
  assert.equal(sueltaA(p2, madre), true); assert.equal(sueltaA({ ...p2, archived: false }, madre), false); assert.equal(sueltaA({ ...p2, deTarea: 'otra' }, madre), false, 'lo que no es una parte suya sigue frenando');
  assert.equal(pendientes(todas, madre).length, 0); assert.notEqual(planear(todas, { ahora: AHORA }).puestos.madre1.why, 'bloqueada');
  assert.match(expedienteLine(madre, todas), /«T p2»: EL DUEÑO LA QUITÓ sin terminar/);
  const fallida = { ...p2, state: 'done', error: true }, por = (l) => new Map(l.map((x) => [x.id, x]));
  assert.equal(visible(madre, por(lightTasks([madre, p1, fallida]))), visible(madre, por([madre, p1, fallida])), 'la ligera conserva deTarea'); assert.notEqual(visible(madre, por(lightTasks([madre, p1, fallida]))), 'bloqueada');
});

test('PARAR EN ESTA CORRIDA: quien pidió esperar vuelve a la cola aunque lo que esperaba ya haya cerrado mientras corría; una petición que ya paró una corrida no para otra', () => {
  assert.equal(pidioParar({ pidioBloqueo: { at: 10 } }, 10), true); assert.equal(pidioParar({ pidioBloqueo: { at: 9 } }, 10), false, 'la de una corrida anterior');
  assert.equal(pidioParar({ pidioBloqueo: { at: 10, parada: 11 } }, 10), false); assert.equal(pidioParar({}, 0), false); assert.equal(pidioParar(null, 0), false);
  for (const f of ['../serve.mjs', '../cloudflare/worker/lib/agentes/ejecutor.js']) {
    const c = fs.readFileSync(new URL(f, import.meta.url), 'utf8'); assert.match(c, /pidioParar\(/, f); assert.doesNotMatch(c, /bloqueosPendientes/, f + ': no se mira «¿queda algo pendiente?»'); assert.match(c, /parada:/, f);
  }
});

test('PARTE TARDÍA, sin decir lo que no pasó: la que se corrigió DESPUÉS de que la madre cerrara con ella no «se entregó cuando ya había cerrado sin ella»', () => {
  const madre = { ...T('madre1'), bloqueadaPor: ['p1'], state: 'done', doneAt: AHORA }, p = { ...T('p1', { agent: UNO.id, deTarea: 'madre1', agenteOrigen: LIDER.id }), state: 'done', doneAt: AHORA, result: 'corto', revisions: 1 };
  const [a] = alTerminar([madre, p], p, { a: 'done', ahora: AHORA }).avisos; assert.equal(a.kind, 'parte-tardia'); assert.match(a.text, /«T p1» cambió después de que «T madre1» cerrara\./); assert.doesNotMatch(a.text, /sin ella/);
});

test('RESERVA · la marca vale para UN intento: si ese intento se suelta con «pudo haber salido», se va con él (ni el sí nuevo se la da a la reserva)', () => {
  const t = { ...T('t1'), state: 'doing', conReserva: { at: 1, por: 'dueno' }, okClaude: { de: 'x' }, externo: { estado: EXTERNO.TRABAJANDO, at: AHORA, podia: true } };
  soltarIntento(t, { motivo: 'pregunta', ahora: AHORA }); assert.ok(t.quizaSalio); assert.equal(t.conReserva, undefined);
  const s = { ...T('t1'), state: 'doing', conReserva: { at: 1, por: 'dueno' }, externo: { estado: EXTERNO.TRABAJANDO, at: AHORA, podia: false } }; soltarIntento(s, { motivo: 'pregunta', ahora: AHORA }); assert.ok(s.conReserva, 'sin permiso no hay duda: sigue para la reserva');
});

test('POR API · con el sí no se espera: «pasar_parte» con esperar en la corrida aprobada no llama a la oficina y lo dice (antes: «tu tarea espera» y quedaba hecha); y la parte ya entregada se dice', async () => {
  let n = 0; const office = async () => { n++; return { ok: true, tarea: { id: 'p9', title: 'x' }, para: 'PIXEL', ya: true, hecha: true, espera: [] }; };
  const si = crearLlamador({ office, agente: LIDER.id, tarea: 'madre1', modo: 'approve' });
  assert.match(await si('pasar_parte', { a: UNO.id, texto: 'x', esperar: true }), /No pasé nada: ya tienes el sí.*sin «esperar»/); assert.equal(n, 0);
  assert.match(await si('pasar_parte', { a: UNO.id, texto: 'x' }), /Esa parte ya la entregó PIXEL \(trabajo p9\)\. Está en lo que hicieron otros agentes/); assert.equal(n, 1, 'sin esperar, sí reparte');
  await crearLlamador({ office, agente: LIDER.id, tarea: 'madre1', modo: 'draft' })('pasar_parte', { a: UNO.id, texto: 'x', esperar: true }); assert.equal(n, 2);
  const HILO = [['../tareas-mcp.mjs', /modo: process\.env\.AO_MODO/], ['../serve.mjs', /AO_MODO: runMode/], ['../cloudflare/worker/lib/agentes/herramientas.js', /llamadorTareas\(\{ office, agente: agente\.id, tarea, modo \}\)/]];
  for (const [f, re] of HILO) assert.match(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), re, f);
  assert.equal((fs.readFileSync(new URL('../cloudflare/worker/lib/agentes/ejecutor.js', import.meta.url), 'utf8').match(/herramientasInternas\(\{ env, db, agente, tarea: [a-z.]+, modo,/g) || []).length, 2, 'las dos veces que el ejecutor arma las herramientas');
});
