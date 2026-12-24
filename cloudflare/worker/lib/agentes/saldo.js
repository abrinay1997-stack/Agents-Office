// Cuando el proveedor de IA se queda sin saldo (24 dic 2026). Antes cada tarea de la cola lo intentaba, «fallaba» y se cerraba: en unos minutos se vaciaba la cola,
// se perdían los OK ya dados y un informe bueno quedaba tapado por el error. Ahora es una PAUSA: nada se cierra, un solo aviso, y se prueba con UNA llamada cada 30 minutos.
// El freno es por proveedor: si Claude está sin saldo, lo que corre con Meta sigue. Vive en el doc `agentes.saldo` = { anthropic?: { desde, proximo }, meta?: {…} }.
import { leerDoc, mutarDoc } from '../almacen.js';
import { elegirModelo } from './llm.js';

const DOC = 'agentes.saldo';
export const CADA_CUANTO = 30 * 60_000;
export const NOMBRE = { anthropic: 'Claude (Anthropic)', meta: 'Meta' };
export const proveedorDe = modelo => (modelo?.meta ? 'meta' : 'anthropic');

/** El freno, leído una vez por minuto y al día en memoria mientras dura ese minuto. */
export async function leerFreno(db) {
  const v = (await leerDoc(db, DOC, {})).valor;
  let estado = v && typeof v === 'object' ? v : {};
  return {
    ver: () => estado,
    /** ¿Toca esperar con este proveedor? (pasada la hora de la prueba, ya no: esa llamada es la prueba) */
    parado: (prov, ahora) => (estado[prov]?.proximo || 0) > ahora,
    hay: () => Object.keys(estado).length > 0,
    /** Sin saldo: se vuelve a probar dentro de media hora. → true si es la primera vez (el dueño recibe UN aviso) */
    async poner(prov, ahora) {
      const nuevo = !estado[prov];
      await mutarDoc(db, DOC, {}, d => (estado = { ...d, [prov]: { desde: d?.[prov]?.desde || ahora, proximo: ahora + CADA_CUANTO } }));
      return nuevo;
    },
    /** Contestó: hay saldo otra vez. → true si estaba parado */
    async quitar(prov) {
      if (!estado[prov]) return false;
      await mutarDoc(db, DOC, {}, d => { const x = { ...d }; delete x[prov]; return (estado = x); });
      return true;
    },
  };
}

/**
 * Lo que espera por saldo, tarea por tarea: tarea → motivo, o null si no hay freno (la cola lo pregunta por `frenados.tarea`, tareas/cola.mjs).
 * Se mira el modelo de ESA tarea (el suyo, el de su rutina o el de su agente): una tarea que pide Claude corre aunque su agente use Meta y Meta esté sin saldo.
 */
export function frenoDeTareas({ freno, agentes, env, cfgModelo, modelos, ahora }) {
  if (!freno.hay()) return null;
  const porId = new Map(agentes.map(a => [a.id, a]));
  return task => {
    const prov = proveedorDe(elegirModelo({ task, agent: porId.get(task.agent) || {}, env, cfgModelo, modelos }));
    return freno.parado(prov, ahora) ? `La cuenta de ${NOMBRE[prov]} está sin saldo` : '';
  };
}

/** El proveedor de cada corrida viva: el que ya eligió, o el que le tocaría. → Map(tarea → proveedor) */
export async function proveedoresDeCorridas(db, { tareas, agentes, env, cfgModelo, modelos }) {
  const { results } = await db.prepare("select tarea, json_extract(datos, '$.modelo.id') id, json_extract(datos, '$.modelo.meta') meta from corridas").all();
  return new Map(results.map(r => {
    if (r.id) return [r.tarea, r.meta ? 'meta' : 'anthropic'];
    const task = tareas.find(t => t.id === r.tarea) || {};
    return [r.tarea, proveedorDe(elegirModelo({ task, agent: agentes.find(a => a.id === task.agent) || {}, env, cfgModelo, modelos }))];
  }));
}
