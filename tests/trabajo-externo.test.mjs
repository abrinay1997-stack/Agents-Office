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
