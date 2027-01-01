// Un solo cierre (plan del puente, E6): qué pasa con una tarea cuando su agente entrega. Lo usan los tres que cierran: el ejecutor de la nube
// (cloudflare/worker/lib/agentes/ejecutor.js), la oficina local (serve.mjs) y la entrega de una IA conectada o de la IA propia de un agente (entrega-ia.js).
// Puro, con test (tests/cierre.test.mjs): no lee ni guarda. Decide el estado y los campos; la nota del Cerebro, la memoria, el costo y la corrida los pone quien llama.
import { HANDOFF, needsReview } from '../agente-core.mjs';
import { askLine } from '../routines-core.mjs';
import * as approvals from '../approvals.mjs';
import { saleAlMundo } from '../claudes-core.mjs';

export const TRAS_EL_SI = '\n\n---\nAFTER YOUR OK\n';
export const SIN_JEFE = 'sin revisión del jefe';
const askRevisar = (t) => `«${t.title}» está lista, ${SIN_JEFE}: es un trabajo delicado y lo hizo la IA propia del agente. Léela y apruébala para cerrarla (no se envía nada), o recházala y dime qué cambiar.`;
/** Lo delicado (agente-core.mjs → needsReview) se lee antes de darlo por bueno. Una rutina que alguien dejó «sin OK» a mano se respeta. */
/** ¿Lo entregado anuncia que algo sale? Nombra a quién (un correo, un teléfono) o la corrección que rehízo mandaba enviar, publicar, pagar o borrar. En la duda, sí: aprobar de más solo cuesta otro hilo. */
const anunciaEnvio = (texto, feedback) => { const p = approvals.preview(texto); return p.to.length > 0 || p.phones.length > 0 || saleAlMundo(feedback || ''); };
const delicado = (t, texto, cfg) => !(t.routine && t.needsOk === false) && needsReview(t, texto, { agent: cfg.agente, cfgReview: cfg.review, amountLimit: cfg.apr?.amountLimit });

/**
 * `t`: la tarea como está (no se toca). Lo que dice quien llama:
 *  · texto: lo que entregó.          · aprobado: el borrador que el dueño aprobó, si esta entrega es el envío que sigue a su sí ('' si no).
 *  · sinEnvio: aprobar era cerrar (no había nada que enviar): queda el borrador, sin reporte.
 *  · pideOk: la entrega espera el OK (si no se dice, `t.needsOk`).   · dice: lo pidió el propio agente al entregar.
 *  · retener: intentó enviar sin el OK: espera el OK con su borrador.   · feedback: la corrección del dueño que esta entrega rehace.
 *  · sinJefe: la hizo su propia IA, sin permiso para actuar, y ningún jefe la revisó.
 *  · pie: se pega al resultado, salga por donde salga.   · cfg: { apr, review, agente, personas, nombre }.
 *  · retoque({ result, pideOk }) → { result, pideOk }: lo último antes de decidir si espera. Quien llama puede añadir algo al resultado o pedir el OK (la oficina local: lo que hizo el Estudio y sus lotes).
 * → { estado: 'hecha' | 'espera' | 'persona' | 'revisar', campos, quitar, avisos: [{ tipo, texto, persona? }], leccion }
 *   `campos` se ponen y `quitar` se borran; `leccion` es la corrección, para apuntarla sin preguntarle a ninguna IA.
 */
export function cerrarEntrega(t, { texto, aprobado = '', sinEnvio = false, pideOk = !!t.needsOk, dice = false, retener = false, feedback = null, sinJefe = false, pie = '', retoque = null, cfg = {}, ahora }) {
  const dicho = String(texto || ''), campos = {}, quitar = ['tomadaPor', 'corrida', 'approving', 'retryAt', 'lastError', 'partial', 'revisar'], avisos = [];
  const fin = (estado) => ({ estado, campos, quitar: quitar.filter((k) => !(k in campos)), avisos, leccion: feedback && estado !== 'persona' ? String(feedback) : null });
  if (!aprobado && HANDOFF.test(dicho)) { // el agente no puede: lo tiene que hacer alguien, con todo lo que adelantó
    const persona = (cfg.personas || []).find((p) => !p.soloCuenta && (!p.depts?.length || p.depts.includes(t.dept)))?.name || 'Tú'; // una cuenta de la plataforma solo recibe lo que se le asigna a ella
    const resto = dicho.replace(HANDOFF, ''), why = resto.split('\n').slice(0, 3).join(' ').slice(0, 300);
    Object.assign(campos, { handoff: { at: ahora, from: t.agent, why }, person: persona, result: resto + pie, state: 'next', needsOk: false, addedAt: ahora, deAgente: t.agent, error: false });
    quitar.push('doneAt', 'errorKind', 'stopped'); // si lo dice tarde un hilo que se dio por callado, la tarea ya no es una fallida: la tiene una persona
    avisos.push({ tipo: 'handoff', texto: `${cfg.nombre || t.agent} pasa «${t.title}» a ${persona}: ${why}`, persona });
    return fin('persona');
  }
  Object.assign(campos, { result: (aprobado ? (sinEnvio ? aprobado : aprobado + TRAS_EL_SI + dicho) : dicho) + pie, error: false }, aprobado ? { approved: true, approvedAt: ahora } : {});
  if (feedback) campos.revisions = (t.revisions || 0) + 1;
  const retenida = !aprobado && !t.needsOk && retener; // lo que intentó enviar sin el OK no se pierde
  if (retenida) campos.heldForOk = true;
  let espera = !aprobado && (pideOk || dice || retenida);
  if (retoque) { const v = retoque({ result: campos.result, pideOk: espera }); campos.result = v.result; espera = !aprobado && !!v.pideOk; }
  // la que se devolvió y se rehízo sigue siendo «léela y ciérrala»… salvo que ahora anuncie un envío: esa espera el OK de siempre y, con el sí, vuelve a su hilo (aprobar «revisar» la cerraría sin que saliera nada)
  const sale = !aprobado && sinJefe && !!t.revisar && anunciaEnvio(dicho, feedback); if (sale) espera = true;
  const revisar = !aprobado && !dice && sinJefe && !sale && (!!t.revisar || (!espera && delicado(t, dicho, cfg)));
  if (!espera && !revisar) { Object.assign(campos, { state: 'done', doneAt: ahora }); return fin('hecha'); }
  Object.assign(campos, { state: 'waiting', draft: campos.result, waitingAt: ahora, ask: revisar ? askRevisar(t) : askLine(t), risk: approvals.risk(campos.result, cfg.apr || undefined), preview: approvals.preview(campos.result) },
    revisar ? { revisar: true } : { needsOk: true }); // «revisar» no la vuelve una tarea que pide permiso: aprobarla la cierra
  quitar.push('editedDraft', 'remindedAt');
  avisos.push({ tipo: 'espera-ok', texto: revisar ? `«${t.title}» está lista, ${SIN_JEFE}: léela y apruébala para cerrarla.` : `«${t.title}» está lista y espera tu visto bueno.` });
  return fin(revisar ? 'revisar' : 'espera');
}
