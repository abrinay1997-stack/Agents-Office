// La recepción en la nube: UNA llamada corta al modelo barato, antes de leer notas, estado y manual. Las reglas y los textos están en recepcion-core.mjs (puro).
// Nunca lanza por un fallo de la IA: sin una respuesta clara devuelve null y contesta Dimitri como siempre.
import * as rc from '../../../../recepcion-core.mjs';
import { delAjuste, buscar } from '../../../../modelos-core.mjs';
import { nameOf } from '../../../../sub-core.mjs';
import { leerModelos } from '../modelos.js';
import { modeloPorId } from '../agentes/llm.js';
import { preguntar } from './modelo.js';
import { conversar as conversarConAgente } from '../agentes/chat.js';
import { injectionIn } from '../../../../safety.mjs';
import { MIN_AGENTES, costoTexto } from '../../../../reunion-core.mjs';
import { costoEstimado } from './reunion.js';

/** El modelo que el dueño puso para el «Enrutador» en Ajustes → Modelos; si no puso ninguno, el más barato. */
async function modeloRecepcion(db) {
  const modelos = await leerModelos(db), propio = modelos?.funciones?.enrutador ? delAjuste(modelos, { funcion: 'enrutador' }) : null;
  const id = propio?.id || rc.MODELO_RECEPCION;
  return { modelo: modeloPorId(id, modelos, propio?.de || 'la recepción'), nombre: buscar(id, modelos)?.nombre || id };
}

/** → { referidos, texto, ia, reunion? } si le toca a uno o varios agentes, o null si contesta Dimitri. `ctx`: { env, db, cfg, fetchFn, signal }. */
export async function recibir(ctx, { C, texto, mensajes }) {
  const nombre = nameOf(ctx.cfg);
  try {
    const resuelto = await modeloRecepcion(ctx.db);
    const barato = resuelto.modelo.id === rc.MODELO_RECEPCION;
    const sistema = rc.sistemaRecepcion({ nombre, negocio: ctx.cfg.name || 'Agents Office', agents: C.agents, depts: C.depts });
    const r = await preguntar(ctx, sistema, rc.pedidoRecepcion({ nombre, mensajes, texto }), { maxTokens: barato ? 500 : 2000, tipo: 'dimitri', resuelto, sinPensar: barato });
    const referidos = rc.leerRecepcion(r.text, C.agents);
    if (!referidos) return null;
    const usd = referidos.length >= MIN_AGENTES ? await costoEstimado(ctx) : 0, varios = referidos.length >= MIN_AGENTES;
    return { referidos, texto: rc.textoRecepcion(referidos, C.depts, costoTexto(usd)), ia: resuelto.nombre, ...(varios ? { reunion: { costo: costoTexto(usd) } } : {}) };
  } catch (e) { if (ctx.signal?.aborted) throw e; console.warn('[dimitri] recepción:', e?.message ?? e); return null; }
}

/** El agente contesta en el chat de Dimitri: es el MISMO chat directo del agente (solo lectura, su guardián y el tope del mes), con lo ya hablado con él aquí. → { agente, texto } */
export async function contestaElAgente(ctx, { C, id, pregunta, mensajes }) {
  const agente = C.agents.find((a) => a.id === id);
  if (!agente) throw new Error('Ese agente ya no está en la oficina.');
  const fetchFn = ctx.signal ? (u, init = {}) => (ctx.fetchFn || ctx.env.__pruebas?.fetch || fetch)(u, { ...init, signal: ctx.signal }) : ctx.fetchFn;
  const r = await conversarConAgente({ env: ctx.env, db: ctx.db, p: { agente, texto: pregunta.slice(0, 4000), historial: rc.historialDelAgente(mensajes, id) }, fetchFn });
  const raro = injectionIn(r.reply); // su respuesta entra al historial que lee Dimitri: con órdenes escondidas no se guarda
  return { agente: { id, name: agente.name }, texto: raro ? `🛡 No te muestro la respuesta de ${agente.name}: trae órdenes escondidas (${raro}).` : r.reply };
}
