// Una IA conectada hace el trabajo de un agente (28 dic 2026): recibe EXACTAMENTE lo que recibiría el agente (sus instrucciones, sus lecciones, las notas que leería) y entrega el resultado en su nombre.
// La entrega se cierra con la MISMA regla que la de la API (tareas/cierre.mjs): hecha con su nota en el Cerebro, esperando el OK con su borrador, en manos de una persona si no pudo,
// o, si es delicada y ningún jefe la revisó, esperando a que el dueño la lea. No gasta IA de la oficina.
// Queda escrito quién la hizo (`hechaPor`), para que el trabajo de la IA conectada no se confunda con lo que el agente ya sabe hacer solo.
import { leerContexto } from '../tareas/contexto.js';
import { cargarTareas, conSesion } from '../tareas/sesion.js';
import { armarEjecucion } from './contexto.js';
import { cerrarAvisosDeTarea } from '../avisos.js';
import { guessNeedsOk } from '../../../../routines-core.mjs';
import { EXTERNO, TRABAJO } from '../../../../tareas/trabajo-externo.mjs';
import { cerrarEntrega } from '../../../../tareas/cierre.mjs';
import { escribirNota, aprender } from './ejecutor.js';
import { registrarLeccion } from './lecciones.js';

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

/** Guarda el resultado como la entrega de ese agente. Con `vale` (su propia IA), lo que el cierre necesita saber lo dice `como(t)` (claudes.js → alEntregar): si espera el OK, si llevaba el sí, qué corrección rehízo.
 *  → { tarea, agente, estado: el de la tarea ('done' · 'waiting' · 'next'), cierre: 'hecha' · 'espera' · 'persona' · 'revisar', tardia } | { error } */
export async function entregarTrabajo({ db, id, texto, quien, vale = null, como = () => ({}), ahora = Date.now() }) {
  const limpio = String(texto || '').trim(); if (!limpio) return { error: 'La entrega está vacía.' };
  if (limpio.length > TRABAJO.LETRAS_ENTREGA) return { error: `La entrega pasa de ${TRABAJO.LETRAS_ENTREGA} letras: guárdala como nota del Cerebro y entrega el resumen.` };
  const b = await buscar(db, id, vale); if (b.error) return b;
  let hecha = null, tarde = false, c = null;
  await conSesion(db, { contexto: b.C }, async (s) => {
    hecha = c = null; // si otro guardó a la vez, conSesion repite esto desde cero
    s.alm.cambiar(id, (t) => {
      if (vale ? !vale(t) : !ENTREGABLES.includes(t.state) || t.approving) return false; // cambió mientras tanto
      const o = vale ? como(t) : { pideOk: t.needsOk ?? guessNeedsOk(t.text || t.title), sinJefe: true }; // lo que hace una IA conectada tampoco lo revisa ningún jefe
      c = cerrarEntrega(t, { texto: limpio, ...o, cfg: { apr: b.C.aprobaciones, review: b.C.ajustes?.quality?.review, agente: b.agente, personas: b.C.personas, nombre: b.C.nombreAgente(t.agent) }, ahora });
      Object.assign(t, { startedAt: t.startedAt || ahora, hechaPor: String(quien || 'IA conectada').slice(0, 80) });
      for (const k of ['editedDraft', 'remindedAt', ...(vale ? ['okClaude', 'correccion', 'previa', 'conReserva', ...(o.aprobado ? [] : ['draft', 'preview', 'risk'])] : [])]) delete t[k];
      // (el borrador aprobado se queda con la tarea, como por API. `conReserva` vale para UN intento: lo que siga, el envío tras el sí, vuelve a la cuenta principal)
      const tardia = vale && t.state !== 'doing'; // un callado que entrega tarde (claudes.js → esSuya)
      if (tardia) for (const k of ['quizaSalio', 'approving', 'ask']) delete t[k]; // ya no hay nada que aprobar: lo que iba a salir, salió o no, y aquí está su resultado
      if (vale && t.externo) t.externo = { ...t.externo, estado: EXTERNO.ENTREGADO, visto: ahora };
      Object.assign(t, c.campos); for (const k of c.quitar) delete t[k];
      hecha = structuredClone(t); tarde = !!tardia; if (tardia) s.extra.push(...cerrarAvisosDeTarea(db, id, ahora));
    }, { por: 'agente:' + b.agente.id });
    if (hecha) for (const a of c.avisos) s.avisar(a.tipo, a.texto, { task: id });
  });
  if (!hecha) return { error: 'La tarea cambió mientras se guardaba. Mírala otra vez antes de entregar.' };
  if (hecha.state === 'done') {
    try { const nota = await escribirNota(db, hecha, b.C, ahora); await conSesion(db, {}, async (s) => { s.alm.cambiar(id, (t) => { t.note = nota; }, { por: 'oficina' }); }); } catch (e) { console.error('[entrega-ia] nota:', e?.message); }
    try { await aprender(db, hecha); } catch (e) { console.error('[entrega-ia] memoria:', e?.message); }
  }
  if (c.leccion) try { await registrarLeccion(db, b.agente, hecha, c.leccion, null); } catch (e) { console.warn('[entrega-ia] lección:', e?.message); } // lo que el dueño corrigió queda apuntado, sin preguntarle a ninguna IA
  return { tarea: hecha, agente: b.agente, estado: hecha.state, cierre: c.estado, tardia: tarde };
}
