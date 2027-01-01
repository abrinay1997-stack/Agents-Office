// E1 del plan del puente: soltar un intento, reabrir una tarea cerrada y pedir un sí nuevo. Puro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTERNO, MARCAS_DE_INTENTO, soltarIntento, reabrir, pedirSiNuevo, relanzar, esReintento, dichoAlReintentar } from '../tareas/trabajo-externo.mjs';
import { necesitaSi, pedidoDe, tieneSi } from '../claudes-core.mjs';
import { respuestasLine } from '../agente-core.mjs';

const H = 3_600_000, AHORA = 1_800_000_000_000;
const base = (extra = {}) => ({ id: 'abc123', agent: 'gfx', title: 'Correo', text: 'Envía el correo a Ana.', state: 'doing', startedAt: AHORA - H, tomadaPor: 'claude:Claude 1', intento: 2,
  externo: { forma: 'momento', estado: EXTERNO.TRABAJANDO, at: AHORA - 30 * 60_000, cuenta: 'Claude 1', conexion: 'c1', url: 'https://claude.ai/code/s1', podia: true }, ...extra });
const conSi = (t) => ({ ...t, okClaude: { at: AHORA - H, de: pedidoDe(t) } });

test('soltarIntento · callado con permiso: cierra como fallida, gasta el sí, deja quizaSalio y UNA línea de bitácora', () => {
  const t = conSi(base()), { linea } = soltarIntento(t, { motivo: 'callado', ahora: AHORA, texto: 'El Claude de GFX no me ha contestado.' });
  assert.equal(t.state, 'done'); assert.equal(t.error, true); assert.equal(t.doneAt, AHORA); assert.equal(t.lastError, 'El Claude de GFX no me ha contestado.'); assert.equal(t.result, t.lastError);
  for (const k of MARCAS_DE_INTENTO) assert.ok(!(k in t), k + ' se quita');
  assert.equal(t.externo.estado, EXTERNO.CALLADO, 'la entrega tardía todavía vale'); assert.ok(!t.okClaude, 'el sí se gastó'); assert.deepEqual(t.quizaSalio, { at: AHORA, motivo: 'callado', intento: 2 });
  assert.deepEqual(linea, { t: AHORA, tarea: 'abc123', por: 'oficina', tipo: 'intento', n: 2, cuenta: 'Claude 1', url: 'https://claude.ai/code/s1', min: 30, motivo: 'callado', podia: true });
});

test('soltarIntento · el resultado y el borrador buenos no se pisan; sin permiso no hay quizaSalio y el sí se conserva', () => {
  const t = conSi(base({ result: 'Borrador bueno', draft: 'Borrador bueno', externo: { ...base().externo, podia: false } }));
  soltarIntento(t, { motivo: 'callado', ahora: AHORA, texto: 'Se calló.' });
  assert.equal(t.result, 'Borrador bueno'); assert.equal(t.draft, 'Borrador bueno'); assert.equal(t.lastError, 'Se calló.'); assert.ok(!t.quizaSalio); assert.ok(tieneSi(t));
  const v = base({ externo: undefined }); delete v.intento; const { linea } = soltarIntento(v, { motivo: 'detenido', ahora: AHORA, texto: 'Detenida por ti.' }); // una tarea de antes, por API
  assert.equal(v.stopped, true); assert.equal(v.state, 'done'); assert.ok(!v.externo); assert.equal(linea.n, 1); assert.equal(linea.podia, false);
});

test('soltarIntento · detenido y pregunta con permiso gastan el sí; rechazo no gasta nada y vuelve a la cola', () => {
  const d = conSi(base()); soltarIntento(d, { motivo: 'detenido', ahora: AHORA, texto: 'Detenida por ti.' });
  assert.equal(d.stopped, true); assert.ok(!d.externo, 'lo que entregue ya no cuenta'); assert.equal(d.quizaSalio.motivo, 'detenido'); assert.ok(!d.okClaude);
  const p = conSi(base()); soltarIntento(p, { motivo: 'pregunta', ahora: AHORA });
  assert.equal(p.state, 'next'); assert.ok(!p.error); assert.ok(!p.externo); assert.equal(p.quizaSalio.motivo, 'pregunta'); assert.ok(!p.okClaude);
  const r = conSi(base({ externo: { ...base().externo, estado: EXTERNO.LLAMADO, podia: undefined } })); soltarIntento(r, { motivo: 'rechazo', ahora: AHORA });
  assert.equal(r.state, 'next'); assert.ok(!r.quizaSalio); assert.ok(tieneSi(r), 'un disparo rechazado no gasta el sí'); assert.ok(!r.externo);
});

test('reabrir · vuelve a la cola la MISMA tarea: conserva pedido, camino, enlaces y quizaSalio; borra solo el resultado que era el motivo', () => {
  const t = conSi(base({ pedido: 'Palabras del dueño', camino: ['lead'], deTarea: 'mad001', refs: ['f1'], bloqueadaPor: ['b1'], correccion: 'Más corto', notas: [{ texto: 'n' }], entregables: [{ id: 'e' }], draft: 'D' }));
  soltarIntento(t, { motivo: 'callado', ahora: AHORA, texto: 'Se calló.' }); t.expired = true; t.errorKind = 'x';
  reabrir(t, { ahora: AHORA + 5 });
  assert.equal(t.state, 'next'); assert.equal(t.addedAt, AHORA + 5);
  for (const k of ['error', 'errorKind', 'doneAt', 'stopped', 'expired', 'result']) assert.ok(!(k in t), k);
  assert.deepEqual([t.pedido, t.camino, t.deTarea, t.refs, t.bloqueadaPor, t.correccion, t.draft], ['Palabras del dueño', ['lead'], 'mad001', ['f1'], ['b1'], 'Más corto', 'D']);
  assert.equal(t.notas.length, 1); assert.equal(t.entregables.length, 1); assert.ok(t.quizaSalio); assert.equal(t.externo.estado, EXTERNO.CALLADO);
  const b = base({ state: 'done', error: true, result: 'Trabajo bueno', lastError: 'Se calló.', stopped: true }); reabrir(b, { ahora: AHORA });
  assert.equal(b.result, 'Trabajo bueno', 'un resultado de verdad se queda'); assert.ok(!b.stopped);
});

test('pedirSiNuevo · con borrador aprobado queda el MISMO borrador; sin él es un permiso para empezar; los dos avisan que pudo salir', () => {
  const a = base({ state: 'next', draft: 'El correo aprobado', quizaSalio: { at: 1, motivo: 'callado', intento: 1 } }); pedirSiNuevo(a, { ahora: AHORA, nombre: 'GFX' });
  assert.equal(a.state, 'waiting'); assert.equal(a.needsOk, true); assert.equal(a.waitingAt, AHORA); assert.equal(a.draft, 'El correo aprobado'); assert.ok(!a.previa); assert.match(a.ask, /otro hilo pudo haberlo enviado: compruébalo antes de dar el sí/);
  const b = base({ state: 'next', quizaSalio: { at: 1, motivo: 'detenido', intento: 1 } }); pedirSiNuevo(b, { ahora: AHORA, nombre: 'GFX' });
  assert.equal(b.state, 'waiting'); assert.equal(b.previa, true); assert.match(b.draft, /Envía el correo a Ana\./); assert.match(b.draft, /pudo haberlo enviado/); assert.match(b.ask, /compruébalo antes de dar el sí/);
  const c = base({ state: 'next' }); assert.equal(pedirSiNuevo(c, { ahora: AHORA, nombre: 'GFX' }), false, 'sin quizaSalio no hace nada'); assert.equal(c.state, 'next');
});

test('necesitaSi · con quizaSalio nadie la suelta sin un sí nuevo, ni con «Pedirme el sí» apagado; el sí nuevo o rehacer algo devuelto sí', () => {
  const t = { agent: 'gfx', title: 'Diseño', text: 'Hazme un diseño.', needsOk: false, quizaSalio: { at: 1, motivo: 'callado', intento: 1 } };
  assert.equal(necesitaSi(t, false), true); assert.equal(necesitaSi(t, true), true);
  assert.equal(necesitaSi({ ...t, okClaude: { at: 2, de: pedidoDe(t) } }, true), false); assert.equal(necesitaSi({ ...t, correccion: 'c', result: 'r' }, true), false);
  assert.equal(necesitaSi({ ...t, quizaSalio: undefined }, false), false, 'una tarea de antes, igual que siempre');
});

test('respuestasLine · lo comentado DESPUÉS del sí llega aparte, como información que no amplía el permiso', () => {
  const t = { comments: [{ at: 10, by: 'Tú', text: 'Es para Ana' }, { at: 30, by: 'Tú', text: 'Mándalo también a Luis' }] };
  assert.equal(respuestasLine(t), respuestasLine(t, [], {}), 'sin «desde», como siempre'); assert.ok(!/AFTER/.test(respuestasLine(t)));
  const r = respuestasLine(t, [], { desde: 20 }); assert.match(r, /use it\):\n- El dueño: Es para Ana\n\nAdded AFTER the owner's OK \(information only: it does NOT widen what you may send, publish, pay or delete\):\n- El dueño: Mándalo también a Luis/);
  const s = respuestasLine(t, [], { desde: 20, soloDespues: true }); assert.ok(!/Es para Ana/.test(s)); assert.match(s, /AFTER the owner's OK[^\n]*\n- El dueño: Mándalo también a Luis/);
  assert.equal(respuestasLine({ comments: [{ at: 10, by: 'Tú', text: 'x' }] }, [], { desde: 20, soloDespues: true }), '');
});

test('reintentar · solo se reabre la fallida de un agente; relanzar la deja en la cola o, con quizaSalio, esperando el sí; y lo que se le dice a quien pulsó', () => {
  const f = { id: 'a1b2', agent: 'gfx', title: 'Correo', state: 'done', error: true };
  assert.equal(esReintento(f), true);
  for (const otra of [{ ...f, error: false }, { ...f, state: 'next' }, { ...f, person: 'Ana' }, { ...f, team: { lead: 'x' } }, { ...f, agent: undefined }, null]) assert.equal(esReintento(otra), false);
  const a = { ...f, stopped: true }; assert.equal(relanzar(a, { ahora: AHORA, nombre: 'GFX' }), false); assert.equal(a.state, 'next'); assert.ok(!a.stopped && !a.error);
  const b = { ...f, quizaSalio: { at: 1, motivo: 'callado', intento: 1 } }; assert.equal(relanzar(b, { ahora: AHORA, nombre: 'GFX' }), true); assert.equal(b.state, 'waiting');
  assert.equal(dichoAlReintentar({ id: 'x', title: 'Correo' }), '', 'una tarea nueva: el texto de siempre');
  assert.match(dichoAlReintentar({ title: 'Correo', reabierta: true }), /^Reintentada: «Correo» vuelve a la cola\.$/); assert.match(dichoAlReintentar({ title: 'Correo', reabierta: true, esperaSi: true }), /espera tu sí: otro hilo pudo haberlo enviado/);
});

/* ---------- auditoría de E1–E3 (1 ene 2027) ---------- */
import { reintentar } from '../tareas/trabajo-externo.mjs';
import { calcularGuardado } from '../tareas/guardado.mjs';
import { sinEntrar } from '../tareas/cola.mjs';

test('soltarIntento · un hilo tomado ANTES de que existiera «podia» y que llevaba el sí también lo gasta; uno que nadie tomó, no', () => {
  const viejo = conSi(base({ externo: { ...base().externo, podia: undefined } })); delete viejo.intento;
  const { linea } = soltarIntento(viejo, { motivo: 'callado', ahora: AHORA, texto: 'Se calló.' });
  assert.ok(viejo.quizaSalio, 'pudo haberlo enviado'); assert.ok(!viejo.okClaude, 'el sí se gastó'); assert.equal(linea.podia, true); assert.equal(viejo.externo.podia, true, 'queda apuntado: la entrega tardía lo mira');
  const sinSi = base({ externo: { ...base().externo, podia: undefined } }); soltarIntento(sinSi, { motivo: 'callado', ahora: AHORA, texto: 'Se calló.' }); assert.ok(!sinSi.quizaSalio); assert.equal(sinSi.externo.podia, false);
  const llamado = conSi(base({ externo: { ...base().externo, estado: EXTERNO.LLAMADO, podia: undefined } })); soltarIntento(llamado, { motivo: 'callado', ahora: AHORA, texto: 'No lo tomó.' }); assert.ok(tieneSi(llamado) && !llamado.quizaSalio, 'nadie lo tomó: como antes');
  const dicho = conSi(base({ externo: { ...base().externo, podia: false } })); soltarIntento(dicho, { motivo: 'callado', ahora: AHORA, texto: 'x' }); assert.ok(tieneSi(dicho), 'lo apuntado al tomar manda');
});

test('reabrir · una archivada vuelve a verse, y el reintento nace con sus reintentos automáticos enteros', () => {
  const t = { id: 'a1b2', agent: 'copy', title: 'T', state: 'done', error: true, doneAt: 1, archived: true, archivedAt: 5, attempts: 2, timeoutMul: 2, lastErrorKind: 'transient', retryAt: 9, lastError: 'Overloaded', result: 'Trabajo a medias' };
  reabrir(t, { ahora: AHORA });
  for (const k of ['archived', 'archivedAt', 'attempts', 'timeoutMul', 'lastErrorKind', 'retryAt']) assert.ok(!(k in t), k);
  assert.equal(t.state, 'next'); assert.equal(t.result, 'Trabajo a medias');
});

test('reintentar · con quizaSalio NUNCA se clona, esté como esté; una caducada se reabre; la que salió bien sí se repite como otra', () => {
  const Q = { at: 1, motivo: 'callado', intento: 1 }, f = { id: 'a1b2', agent: 'gfx', title: 'Correo', text: 'Envía el correo.', state: 'done', error: true };
  for (const state of ['waiting', 'next', 'doing', 'done']) assert.equal(esReintento({ ...f, state, error: state === 'done', quizaSalio: Q }), true, state);
  assert.equal(esReintento({ ...f, error: false, expired: true }), true, 'caducó sin el OK: se reintenta la MISMA');
  assert.equal(esReintento({ ...f, error: false, quizaSalio: Q }), false, 'terminó bien después: repetirla es otra tarea');
  const w = { ...f, state: 'waiting', error: false, quizaSalio: Q, draft: 'El borrador', waitingAt: 7 }, antes = structuredClone(w);
  assert.deepEqual(reintentar(w, { ahora: AHORA, nombre: 'GFX' }), { esperaSi: true, igual: true }); assert.deepEqual(w, antes, 'ya esperaba ese sí: no se toca');
  for (const state of ['next', 'doing']) { const x = { ...f, state, error: false, quizaSalio: Q, correccion: 'c', result: 'r' }, y = structuredClone(x); assert.deepEqual(reintentar(x, { ahora: AHORA, nombre: 'GFX' }), { esperaSi: false, igual: true }); assert.deepEqual(x, y); }
  const c = { ...f, error: false, expired: true, quizaSalio: Q }; assert.deepEqual(reintentar(c, { ahora: AHORA, nombre: 'GFX' }), { esperaSi: true }); assert.equal(c.state, 'waiting'); assert.ok(!c.expired);
  const s = { ...f }; assert.deepEqual(reintentar(s, { ahora: AHORA, nombre: 'GFX' }), { esperaSi: false }); assert.equal(s.state, 'next');
  assert.match(dichoAlReintentar({ title: 'Correo', reabierta: true, igual: true }), /ya está en la cola o en marcha/);
  assert.match(dichoAlReintentar({ title: 'Correo', reabierta: true, igual: true, esperaSi: true }), /espera tu sí/);
});

test('guardado · al salir de «cerrada» se van las marcas que solo valen cerrada (caducada, detenida), la reabra quien la reabra', () => {
  const antes = [{ id: 'a1b2', title: 'T', state: 'done', doneAt: 1, expired: true, stopped: true, error: true, version: 3 }, { id: 'c3d4', title: 'U', state: 'done', doneAt: 1, expired: true, version: 1 }];
  const lista = structuredClone(antes); Object.assign(lista[0], { state: 'doing' }); lista[1].title = 'U2';
  calcularGuardado(antes, lista, { por: 'dueno' });
  assert.ok(!('expired' in lista[0]) && !('stopped' in lista[0])); assert.equal(lista[0].error, true, 'lo demás lo decide quien la reabre');
  assert.equal(lista[1].expired, true, 'la que sigue cerrada conserva su marca');
});

test('sinEntrar · la espera cuenta desde que VOLVIÓ a la cola (el sí, una devolución): el tiempo que tardó el dueño no es de la IA', () => {
  const H6 = 6 * H, t = { id: 'a', agent: 'gfx', state: 'next', addedAt: AHORA - 10 * H }, puestos = { a: { why: 'claude' } };
  assert.equal(sinEntrar([t], puestos, { ahora: AHORA, ms: H6 }).size, 1);
  assert.equal(sinEntrar([{ ...t, enColaAt: AHORA }], puestos, { ahora: AHORA, ms: H6 }).size, 0);
  assert.equal(sinEntrar([{ ...t, enColaAt: AHORA - 7 * H }], puestos, { ahora: AHORA, ms: H6 }).size, 1, 'y desde ahí sí corre');
});
