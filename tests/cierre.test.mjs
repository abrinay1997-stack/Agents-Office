// Un solo cierre (plan del puente, E6): lo que decide tareas/cierre.mjs cuando un agente entrega, por API o con su propia IA. Puro.
// La paridad de punta a punta (ejecutor.js contra entrega-ia.js) está en cloudflare/tests/cierre-paridad.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cerrarEntrega, TRAS_EL_SI, SIN_JEFE } from '../tareas/cierre.mjs';

const AHORA = 1_800_000_000_000;
const T = (c = {}) => ({ id: 't1', agent: 'gfx', dept: 'marketing', title: 'Cartel', text: 'Haz el cartel.', state: 'doing', tomadaPor: 'agente:gfx', corrida: { modo: 'draft' }, lastError: 'x', partial: 'y', retryAt: 5, ...c });
const CFG = { agente: { id: 'gfx', name: 'GRÁFICO', department: 'marketing' }, nombre: 'GRÁFICO', personas: [{ name: 'Solo ventas', depts: ['sales'] }, { name: 'Cuenta', soloCuenta: true }, { name: 'Ana', depts: ['marketing'] }] };
const cerrar = (t, o = {}) => cerrarEntrega(t, { texto: 'Listo el cartel.', cfg: CFG, ahora: AHORA, ...o });
const aplicar = (t, r) => { const m = { ...t, ...r.campos }; for (const k of r.quitar) delete m[k]; return m; };

test('HECHA: el resultado, sin las marcas del intento, y la tarea de entrada no se toca', () => {
  const t = T(), antes = JSON.stringify(t), r = cerrar(t), m = aplicar(t, r);
  assert.equal(r.estado, 'hecha'); assert.equal(JSON.stringify(t), antes, 'pura: no muta');
  assert.deepEqual([m.state, m.doneAt, m.result, m.error], ['done', AHORA, 'Listo el cartel.', false]);
  for (const k of ['tomadaPor', 'corrida', 'approving', 'retryAt', 'lastError', 'partial']) assert.ok(!(k in m), k);
  assert.deepEqual(r.avisos, []); assert.equal(r.leccion, null);
});

test('ESPERA: con needsOk, o si lo pide al entregar, o si intentó enviar sin el OK; deja el borrador, el riesgo, lo que saldrá y un aviso', () => {
  const r = cerrar(T({ needsOk: true, editedDraft: true, remindedAt: 3 })), m = aplicar(T({ needsOk: true, editedDraft: true, remindedAt: 3 }), r);
  assert.equal(r.estado, 'espera'); assert.deepEqual([m.state, m.draft, m.waitingAt, m.needsOk], ['waiting', 'Listo el cartel.', AHORA, true]);
  assert.match(m.ask, /espera tu visto bueno/); assert.ok(m.risk && m.preview); assert.ok(!('editedDraft' in m) && !('remindedAt' in m));
  assert.deepEqual(r.avisos.map((a) => a.tipo), ['espera-ok']);
  assert.equal(cerrar(T(), { dice: true }).estado, 'espera'); assert.equal(cerrar(T(), { dice: true }).campos.needsOk, true);
  const q = cerrar(T(), { retener: true }); assert.equal(q.estado, 'espera'); assert.equal(q.campos.heldForOk, true); assert.equal(q.campos.needsOk, true);
  assert.equal(cerrar(T({ needsOk: true }), { retener: true }).campos.heldForOk, undefined, 'ya pedía el OK: no es una retenida');
});

test('PERSONA: «PASAR A UNA PERSONA» la deja en la lista de alguien de su departamento, sin la marca, con el porqué y un aviso; nunca en la que sigue a un sí', () => {
  const texto = 'PASAR A UNA PERSONA: falta la firma del cliente.\nYa dejé el contrato listo.', r = cerrar(T({ needsOk: true }), { texto, feedback: 'x' }), m = aplicar(T({ needsOk: true }), r);
  assert.equal(r.estado, 'persona'); assert.deepEqual([m.state, m.person, m.needsOk, m.deAgente, m.addedAt], ['next', 'Ana', false, 'gfx', AHORA]);
  assert.equal(m.result, 'falta la firma del cliente.\nYa dejé el contrato listo.'); assert.deepEqual(m.handoff, { at: AHORA, from: 'gfx', why: 'falta la firma del cliente. Ya dejé el contrato listo.' });
  assert.deepEqual(r.avisos, [{ tipo: 'handoff', texto: 'GRÁFICO pasa «Cartel» a Ana: falta la firma del cliente. Ya dejé el contrato listo.', persona: 'Ana' }]);
  assert.equal(r.leccion, null); assert.equal(m.revisions, undefined); assert.ok(!('tomadaPor' in m));
  assert.equal(cerrar(T(), { texto, cfg: { ...CFG, personas: [] } }).campos.person, 'Tú');
  assert.equal(cerrar(T({ draft: 'B' }), { texto, aprobado: 'B' }).estado, 'hecha', 'tras el sí, lo que dice es el reporte del envío');
  // lo dice TARDE un hilo que se había dado por callado (cerrada como fallida): ya no es una fallida, la tiene una persona. Si no, al marcarla hecha quedaba «hecha con error» y no soltaba a quien la esperaba
  const callada = T({ state: 'done', error: true, doneAt: 5, errorKind: 'x', stopped: true }), n = aplicar(callada, cerrar(callada, { texto }));
  assert.deepEqual([n.state, n.person, n.error, n.doneAt, n.errorKind, n.stopped, n.lastError], ['next', 'Ana', false, undefined, undefined, undefined, undefined]);
});

test('CON EL SÍ: borrador + AFTER YOUR OK + reporte, aprobada; si aprobar era cerrar, queda el borrador solo; nunca vuelve a esperar', () => {
  const t = T({ needsOk: true, draft: 'Para: ana@x.com. Hola Ana.' }), r = cerrar(t, { texto: 'Enviado a ana@x.com.', aprobado: t.draft }), m = aplicar(t, r);
  assert.equal(r.estado, 'hecha'); assert.equal(m.result, `Para: ana@x.com. Hola Ana.${TRAS_EL_SI}Enviado a ana@x.com.`); assert.deepEqual([m.approved, m.approvedAt, m.state], [true, AHORA, 'done']);
  const s = aplicar(t, cerrar(t, { texto: '', aprobado: t.draft, sinEnvio: true })); assert.equal(s.result, t.draft); assert.equal(s.approved, true); assert.equal(s.state, 'done');
  assert.equal(cerrar(t, { texto: 'x', aprobado: t.draft, retener: true, sinJefe: true }).estado, 'hecha');
});

test('REHECHA: la corrección cuenta una devolución y sale como lección; el pie se pega siempre al resultado', () => {
  const r = cerrar(T({ needsOk: true, revisions: 1 }), { feedback: 'Más corto', pie: '\n\n---\n⚠ REVISA' });
  assert.equal(r.campos.revisions, 2); assert.equal(r.leccion, 'Más corto'); assert.equal(r.campos.result, 'Listo el cartel.\n\n---\n⚠ REVISA'); assert.equal(r.campos.draft, r.campos.result);
  assert.equal(cerrar(T()).campos.revisions, undefined);
});

test('REVISAR: lo delicado que hizo su propia IA espera en Aprobaciones «sin revisión del jefe», sin volverse una tarea que pide el OK; por API no', () => {
  const fin = T({ dept: 'fin', agent: 'invo', title: 'Cierre de mes' }), cfg = { ...CFG, agente: { id: 'invo', department: 'fin' } };
  const r = cerrar(fin, { sinJefe: true, cfg }), m = aplicar(fin, r);
  assert.equal(r.estado, 'revisar'); assert.deepEqual([m.state, m.revisar, m.draft, m.needsOk], ['waiting', true, 'Listo el cartel.', undefined]);
  assert.ok(m.ask.includes(SIN_JEFE)); assert.match(m.ask, /no se envía nada/); assert.ok(r.avisos[0].texto.includes(SIN_JEFE));
  assert.equal(cerrar(fin, { cfg }).estado, 'hecha', 'por API el jefe ya la revisó');
  assert.equal(cerrar(T({ title: 'Propuesta para Ana' }), { sinJefe: true }).estado, 'revisar', 'por una palabra del título');
  assert.equal(cerrar(T(), { sinJefe: true, texto: 'Pagar $9,000.00 al proveedor.', cfg: { ...CFG, apr: { amountLimit: 200 } } }).estado, 'revisar', 'por un importe sobre el tope');
  assert.equal(cerrar(T(), { sinJefe: true }).estado, 'hecha', 'lo que no es delicado no se para');
  assert.equal(cerrar(fin, { sinJefe: true, cfg: { ...cfg, agente: { id: 'flead', department: 'fin', lead: true } } }).estado, 'hecha', 'el jefe no se revisa a sí mismo');
  assert.equal(cerrar({ ...fin, routine: 'cierre', needsOk: false }, { sinJefe: true, cfg }).estado, 'hecha', 'una rutina que alguien dejó sin OK a mano se respeta');
  assert.equal(cerrar({ ...fin, needsOk: true }, { sinJefe: true, cfg }).estado, 'espera', 'la que ya pedía el OK lo pide como siempre');
  assert.equal(cerrar(fin, { sinJefe: true, dice: true, cfg }).estado, 'espera', 'si el agente pide permiso, es un permiso');
  const otra = cerrar({ ...T(), revisar: true }, { sinJefe: true, pideOk: true, feedback: 'corrige el total' }); // la devolviste y la rehízo: sigue siendo «léela y ciérrala»
  assert.equal(otra.estado, 'revisar'); assert.equal(otra.campos.revisions, 1);
  assert.ok(cerrar({ ...T(), revisar: true }).quitar.includes('revisar'), 'cerrada de otra forma, la marca se va');
  // …pero si lo rehecho ANUNCIA UN ENVÍO, ya no es «léela y ciérrala»: aprobarla la cerraría como «hecha y aprobada» sin que saliera nada. Espera el OK de siempre (con el sí, vuelve a su hilo)
  const correo = 'Asunto: Propuesta\nPara: ana@x.com\nHola Ana, aquí va, con logo.\nAl aprobar: se envía este correo a ana@x.com.';
  for (const [o, por] of [[{ texto: correo, feedback: 'Ponle el logo' }, 'nombra a quién'], [{ texto: 'Lista, con logo.', feedback: 'Ponle el logo y envíasela a Ana' }, 'la corrección manda enviar'], [{ texto: correo, feedback: 'x', pideOk: false }, 'aunque nadie pidiera el OK']]) {
    const t = { ...T(), revisar: true }, r = cerrar(t, { sinJefe: true, pideOk: true, ...o }), m = aplicar(t, r);
    assert.equal(r.estado, 'espera', por); assert.deepEqual([m.state, m.needsOk, m.revisar], ['waiting', true, undefined], por); assert.ok(!m.ask.includes(SIN_JEFE), por);
  }
  assert.equal(cerrar({ ...T(), revisar: true }, { sinJefe: true, pideOk: true, feedback: 'No se la envíes a nadie: solo corrige el total' }).estado, 'revisar', 'una corrección que dice que NO se envíe no cuenta');
});

test('RETOQUE: quien llama puede añadir algo al resultado y pedir el OK justo antes de decidir; nunca tras un sí ni al pasarla a una persona', () => {
  const lote = (v) => ({ result: v.result + '\n\nLOTE', pideOk: true }), r = cerrar(T(), { retoque: lote });
  assert.equal(r.estado, 'espera'); assert.equal(r.campos.result, 'Listo el cartel.\n\nLOTE'); assert.equal(r.campos.draft, r.campos.result);
  const s = cerrar(T({ draft: 'B' }), { aprobado: 'B', retoque: lote }); assert.equal(s.estado, 'hecha'); assert.match(s.campos.result, /LOTE$/);
  let llamado = 0; assert.equal(cerrar(T(), { texto: 'PASAR A UNA PERSONA: no puedo.', retoque: (v) => { llamado++; return v; } }).estado, 'persona'); assert.equal(llamado, 0);
  assert.equal(cerrar(T({ needsOk: true }), { retoque: (v) => ({ ...v, pideOk: v.pideOk }) }).estado, 'espera', 'recibe si ya esperaba');
});
test('EL PORQUÉ DE UN FALLO se enseña donde se pinta el resultado: un resultado bueno que no se pisó va con su motivo delante, en el detalle y en Telegram', async () => {
  const { motivoDeFallo, conMotivo } = await import('../tareas/trabajo-externo.mjs'), { crearAvisador } = await import('../telegram-core.mjs');
  const callada = { id: 'c1', title: 'Cartel', state: 'done', error: true, result: 'VERSIÓN BUENA del cartel.', lastError: 'El Claude de GRÁFICO empezó este trabajo y no me ha contestado.' };
  assert.equal(motivoDeFallo(callada), callada.lastError); assert.equal(conMotivo(callada), `${callada.lastError}\n\n${callada.result}`);
  assert.equal(motivoDeFallo({ ...callada, result: callada.lastError }), '', 'si el resultado ya es el motivo, no se dice dos veces');
  assert.equal(motivoDeFallo({ ...callada, error: false }), ''); assert.equal(motivoDeFallo({ ...callada, state: 'next' }), '', 'un reintento en la cola no es un fallo'); assert.equal(conMotivo({ result: 'x' }), 'x');
  const enviados = [], av = crearAvisador({ tg: {}, notify: { failures: true }, who: ['1'], approvers: {}, st: { held: [] }, saveSt: () => {}, send: async (id, text) => { enviados.push(text); } });
  await av.tarea(callada); assert.match(enviados[0], /Falló[\s\S]*no me ha contestado\.\n\nVERSIÓN BUENA/);
  const detalle = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/tareas/detalle.js', import.meta.url), 'utf8')), movil = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/movil/vistas/tareas-detalle.js', import.meta.url), 'utf8'));
  assert.match(detalle, /conMotivo\(t\)/); assert.match(movil, /motivoDeFallo\(t\)/);
});
