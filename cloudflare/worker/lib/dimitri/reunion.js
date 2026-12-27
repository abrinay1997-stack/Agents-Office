// La reunión corta en la nube: junta lo que sabe cada agente referido y hace UNA llamada al modelo. Las reglas y los textos están en reunion-core.mjs (puro).
// Solo lee: no tiene herramientas y no crea nada. Lo acordado vuelve como piezas de un plan, que nacen con el clic del dueño (ops.js → enviarPlan).
import * as rn from '../../../../reunion-core.mjs';
import * as costsCore from '../../../../costs-core.mjs';
import { nameOf, nombresDe } from '../../../../sub-core.mjs';
import { cifrasLine } from '../../../../agente-core.mjs';
import { injectionIn } from '../../../../safety.mjs';
import { resumenDueno } from '../../../../tareas/dueno.mjs';
import { anunciosSemana } from '../../../../semana-core.mjs';
import { estadoDelMes } from '../agentes/costos.js';
import { skillsDe, leccionesDe, cifrasDe, leerMemoria, indiceDeNotas, notasRelevantes, contextText } from '../agentes/contexto.js';
import { semanticaPara } from '../significado.js';
import { preguntar, resolverModelo } from './modelo.js';

const MODELO = { tipo: 'dimitri', model: 'sonnet' }; // el que el dueño puso para Dimitri; si no puso ninguno, Sonnet

/** Cuánto se espera que cueste la reunión con el modelo de ahora, en US$. */
export async function costoEstimado(ctx) {
  const { modelo } = await resolverModelo(ctx, MODELO);
  return rn.costoReunion(modelo.id, ctx.cfg.costs?.prices);
}

/** Las notas del Cerebro que tocan el asunto. Una con órdenes escondidas no entra. */
async function notasPara({ db, env }, texto) {
  const [{ index, stale }, mem] = await Promise.all([indiceDeNotas(db), leerMemoria(db)]);
  const halladas = notasRelevantes(index, null, texto, mem, 3, await semanticaPara({ db, env, texto }));
  const sanas = halladas.filter((n) => !injectionIn(`${index.get(n) || ''}\n${(halladas.passages?.get(n) || []).join('\n')}`));
  return { texto: contextText(index, Object.assign(sanas, { passages: halladas.passages, via: halladas.via }), stale, rn.TOPES.notas), leidas: [...sanas] };
}

/** Los anuncios solo entran si en la reunión hay alguien de Marketing: son los que tienen esas cifras. Un fallo se dice y no tumba la reunión. */
async function anunciosPara(agentes, office) {
  if (!agentes.some((a) => a.department === 'marketing')) return '';
  try { return anunciosSemana(await office('/api/anuncios?rango=7d')); } catch (e) { return anunciosSemana(null, e?.message || 'sin detalle'); }
}

const limpio = (t) => (injectionIn(t) ? '' : t);

/** → { respuesta, extra } para guardar en el chat. Lanza con un mensaje en palabras si no se puede hacer. */
export async function reunir(ctx, { C, ids, pregunta, lista, yo = null, office }) {
  const { db, cfg } = ctx, agentes = ids.map((id) => C.agents.find((a) => a.id === id)).filter(Boolean);
  if (agentes.length < rn.MIN_AGENTES) throw new Error('Esos agentes ya no están en la oficina. Escríbeme la pregunta de nuevo.');
  if (costsCore.config(cfg.costs).stopAtBudget && (await estadoDelMes(db, cfg.costs)).level === 'over') {
    throw new Error('Se llegó al tope de gasto del mes (Ajustes → Costos): no hago la reunión hasta que lo subas o empiece otro mes.');
  }
  const resuelto = await resolverModelo(ctx, MODELO), nombre = nameOf(cfg), personas = nombresDe(C.personas);
  const [cifras, notas, anuncios, ...instrucciones] = await Promise.all([cifrasDe(db), notasPara(ctx, pregunta), anunciosPara(agentes, office),
    ...agentes.map(async (a) => rn.instruccionesReunion(a, { skills: await skillsDe(db, a), rules: (await leccionesDe(db, a.id)).rules || [], pregunta }))]);
  const hoy = new Date().toLocaleDateString('es-PA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const sistema = rn.sistemaReunion({ nombre, negocio: cfg.name || 'Agents Office', agentes: agentes.map((a, i) => ({ ...a, instrucciones: instrucciones[i] })), depts: C.depts, personas, hoy, cifras: cifrasLine(cifras) });
  const pendientes = limpio(resumenDueno(lista, { nombre: C.nombreAgente, yo }));
  const r = await preguntar(ctx, sistema, rn.pedidoReunion({ pregunta, notas: notas.texto, pendientes, anuncios: limpio(anuncios) }), { maxTokens: rn.MAX_SALIDA, esfuerzo: rn.ESFUERZO, tipo: 'dimitri', resuelto });
  const junta = { reunion: { agentes: agentes.map(({ id, name }) => ({ id, name })), usd: r.usd } }, base = { ia: resuelto.nombre, mode: 'analisis', ...junta };
  const raro = injectionIn(r.text);
  if (raro) return { respuesta: `🛡 No te muestro lo que salió de la reunión: trae órdenes escondidas (${raro}).`, extra: base };
  const acta = rn.leerReunion(r.text, { agentes, agents: C.agents, depts: C.depts, personas, sinEspacio: r.stop === 'max_tokens' });
  // cortada o ilegible: el mensaje guarda el asunto y los mismos botones, para repetirla con un toque (solo si el dueño lo pide: vuelve a costar)
  const costo = rn.costoTexto(rn.costoReunion(resuelto.modelo.id, cfg.costs?.prices));
  const otraVez = { asunto: pregunta, derivar: agentes.map(({ id, name, department }) => ({ id, name, dept: department })), reunir: { costo } };
  if (!acta) return { respuesta: rn.textoIlegible(costo), extra: { ...base, ...otraVez } };
  const plan = acta.tasks.length || acta.questions.length ? { plan: { tasks: acta.tasks, questions: acta.questions } } : {};
  return { respuesta: rn.textoReunion(acta, agentes, costo), extra: { ...base, ...(acta.cortada ? otraVez : {}), ...(notas.leidas.length ? { read: notas.leidas } : {}), ...plan } };
}
