// Una IA conectada hace el trabajo de un agente (28 dic 2026): recibe EXACTAMENTE lo que recibiría el agente (sus instrucciones, sus lecciones, las notas que leería) y entrega el resultado en su nombre.
// La entrega sigue el camino de siempre (lib/agentes/ejecutor.js → finalizar): si la tarea pide el OK queda en «espera tu OK» con su borrador, y si no, hecha, con su nota en el Cerebro. No gasta IA de la oficina.
// Queda escrito quién la hizo (`hechaPor`), para que el trabajo de la IA conectada no se confunda con lo que el agente ya sabe hacer solo.
import { leerContexto } from '../tareas/contexto.js';
import { cargarTareas, conSesion } from '../tareas/sesion.js';
import { armarEjecucion } from './contexto.js';
import { draftFacts, askLine } from './aprobaciones.js';
import { cerrarAvisosDeTarea } from '../avisos.js';
import { guessNeedsOk } from '../../../../routines-core.mjs';
import { EXTERNO, TRABAJO } from '../../../../tareas/trabajo-externo.mjs';
import { escribirNota, aprender } from './ejecutor.js';

const ENTREGABLES = ['idea', 'scheduled', 'next', 'waiting'];
const MOTIVO = { doing: 'el agente la está haciendo ahora mismo: detenla antes (POST /api/tasks/<id>/stop) o espera', done: 'ya está hecha: para rehacerla, repítela' };

async function buscar(db, id, vale = null) { // `vale`: quien la tiene apartada (lib/agentes/claudes.js → esSuya) dice si puede entregarla
  const C = await leerContexto(db), lista = await cargarTareas(db), tarea = lista.find((t) => t.id === id);
  if (!tarea) return { error: 'No encuentro esa tarea.' };
  const agente = C.agents.find((a) => a.id === tarea.agent);
  if (!agente) return { error: 'Esa tarea no es de un agente (es de una persona o no tiene quién la haga).' };
  if (vale) return vale(tarea) ? { C, lista, tarea, agente } : { error: 'Ese trabajo no lo tiene este hilo: tómalo antes, o ya se cerró.' };
  if (tarea.approving) return { error: 'Esa tarea ya tiene el OK y está saliendo.' };
  if (!ENTREGABLES.includes(tarea.state)) return { error: `Esa tarea no se puede hacer ahora: ${MOTIVO[tarea.state] || `está «${tarea.state}»`}.` };
  return { C, lista, tarea, agente };
}

/** Lo que leería el agente antes de trabajar. → { tarea, agente, lista, sistema, usuario, leidas, origen, expediente } | { error } */
export async function prepararTrabajo({ env, db, id, vale = null, modo = 'work', feedback = null, ahora = Date.now(), via = 'api', abrir = undefined }) {
  const b = await buscar(db, id, vale); if (b.error) return b;
  const e = await armarEjecucion({ db, env, C: b.C, agente: b.agente, tarea: b.tarea, modo, feedback, tareas: b.lista, tieneHabilidades: true, ahora, via, abrir }); // `via` la dice quien llama: la IA propia del agente, 'conector'; trabajo_de_agente conserva lo suyo
  return { tarea: b.tarea, agente: b.agente, lista: b.lista, ...e };
}

/** Guarda el resultado como la entrega de ese agente. Con `vale` (su propio Claude), si espera el OK lo dice `pideOk(t)` (claudes.js → esperaAlEntregar). → { tarea, agente, estado: 'waiting' | 'done' } | { error } */
export async function entregarTrabajo({ db, id, texto, quien, vale = null, pideOk = () => false, ahora = Date.now() }) {
  const limpio = String(texto || '').trim(); if (!limpio) return { error: 'La entrega está vacía.' };
  if (limpio.length > TRABAJO.LETRAS_ENTREGA) return { error: `La entrega pasa de ${TRABAJO.LETRAS_ENTREGA} letras: guárdala como nota del Cerebro y entrega el resumen.` };
  const b = await buscar(db, id, vale); if (b.error) return b;
  let hecha = null, tarde = false;
  await conSesion(db, { contexto: b.C }, async (s) => {
    hecha = null; // si otro guardó a la vez, conSesion repite esto desde cero
    s.alm.cambiar(id, (t) => {
      if (vale ? !vale(t) : !ENTREGABLES.includes(t.state) || t.approving) return false; // cambió mientras tanto
      const espera = vale ? pideOk(t) : t.needsOk ?? guessNeedsOk(t.text || t.title);
      Object.assign(t, { result: limpio, startedAt: t.startedAt || ahora, error: false, hechaPor: String(quien || 'IA conectada').slice(0, 80) });
      for (const k of ['partial', 'lastError', 'retryAt', 'tomadaPor', 'corrida', 'editedDraft', 'remindedAt', ...(vale ? ['okClaude', 'correccion', 'previa', 'draft', 'preview', 'risk'] : [])]) delete t[k];
      const tardia = vale && t.state !== 'doing'; // un callado que entrega tarde (claudes.js → esSuya)
      if (tardia) for (const k of ['quizaSalio', 'approving', 'ask']) delete t[k]; // ya no hay nada que aprobar: lo que iba a salir, salió o no, y aquí está su resultado
      if (vale && t.externo) t.externo = { ...t.externo, estado: EXTERNO.ENTREGADO, visto: ahora };
      if (espera) { Object.assign(t, { needsOk: true, state: 'waiting', draft: limpio, waitingAt: ahora, ask: askLine(t) }); draftFacts(t, b.C.aprobaciones); }
      else Object.assign(t, { state: 'done', doneAt: ahora });
      hecha = structuredClone(t); tarde = !!tardia; if (tardia) s.extra.push(...cerrarAvisosDeTarea(db, id, ahora));
    }, { por: 'agente:' + b.agente.id });
    if (hecha?.state === 'waiting') s.avisar('espera-ok', `«${hecha.title}» está lista y espera tu visto bueno.`, { task: id });
  });
  if (!hecha) return { error: 'La tarea cambió mientras se guardaba. Mírala otra vez antes de entregar.' };
  if (hecha.state === 'done') {
    try { const nota = await escribirNota(db, hecha, b.C, ahora); await conSesion(db, {}, async (s) => { s.alm.cambiar(id, (t) => { t.note = nota; }, { por: 'oficina' }); }); } catch (e) { console.error('[entrega-ia] nota:', e?.message); }
    try { await aprender(db, hecha); } catch (e) { console.error('[entrega-ia] memoria:', e?.message); }
  }
  return { tarea: hecha, agente: b.agente, estado: hecha.state, tardia: tarde };
}
