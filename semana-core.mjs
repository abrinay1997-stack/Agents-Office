// Lo que el resumen del lunes sabe de ESTA semana (23 dic 2026). Código PURO: lo comparten la nube (dimitri/semanal.js) y la oficina local (serve.mjs).
// Por qué existe: el resumen recibía los últimos 15 trabajos de CUALQUIER fecha y ningún dato de anuncios, así que repetía una tarea de hace
// dos meses que decía «no pude leer Meta» como si fuera de esta semana. Y contaba como mal trabajo de un agente un fallo de la clave de IA.
import { recentText, anunciosText } from './sub-core.mjs';
import { byAgent } from './quality.mjs';

export const SEMANA_MS = 7 * 864e5;
const MAX_ANUNCIOS = 3000;

/** Las causas que NO son del agente: la clave, el saldo, los límites y la conexión con el proveedor de IA. */
const AJENAS = [
  ['clave', /rechaz[oó] la clave|falta el secreto|invalid api key|authentication|not logged in|iniciar sesi[oó]n|\b401\b|unauthori[sz]ed/i,
    'el proveedor de IA rechazó la clave (no es culpa del agente: se arregla la clave)'],
  ['saldo', /sin saldo|credit balance|\b402\b/i, 'la cuenta de IA se quedó sin saldo (no es culpa del agente)'],
  ['tope', /presupuesto|tope (del|de) /i, 'un tope de gasto de la oficina la frenó (no es culpa del agente)'],
  ['limite', /l[ií]mite de uso|usage limit|rate.?limit|saturado|overloaded|\b(429|529)\b/i, 'el proveedor de IA estaba saturado o en su límite (no es culpa del agente)'],
  ['red', /network|timed? ?out|tard[oó] demasiado|took longer|fetch failed|\b(500|502|503|504)\b/i, 'falló la conexión con el proveedor de IA (no es culpa del agente)'],
];

const limpio = (t) => String(t?.result || '').replace(/^(Could not complete this (task|piece)|No se pudo terminar esta tarea):\s*/i, '').replace(/\s+/g, ' ').trim();

/** La causa de una tarea fallida: { id, texto, ajena }. `ajena` = no depende de cómo trabajó el agente. */
export function causaDe(t) {
  const m = limpio(t), a = AJENAS.find(([, re]) => re.test(m));
  return a ? { id: a[0], texto: a[2], ajena: true } : { id: 'tarea', texto: m.slice(0, 120) || 'sin motivo anotado', ajena: false };
}

const deLaSemana = (t, desde) => !t.archived && (t.doneAt || t.waitingAt || 0) >= desde;
const fallida = (t) => t.state === 'done' && t.error && !t.stopped;

/** Los fallos de la semana, agrupados por causa: «3 porque el proveedor de IA rechazó la clave…: «Título» (AGENTE)». */
export function fallosTexto(tasks, agents, desde) {
  const nombre = (id) => agents.find((a) => a.id === id)?.name || id, grupos = new Map();
  for (const t of tasks.filter((x) => deLaSemana(x, desde) && fallida(x))) {
    const c = causaDe(t), k = c.ajena ? c.id : c.texto, g = grupos.get(k) || { ...c, tareas: [] };
    g.tareas.push(`«${String(t.title).slice(0, 50)}» (${nombre(t.agent)})`); grupos.set(k, g);
  }
  if (!grupos.size) return 'Fallos de la semana: ninguno.';
  const linea = (g) => `${g.tareas.length} por esto: ${g.texto}. Tareas: ${g.tareas.slice(0, 3).join(', ')}`;
  return 'Fallos de la semana, por causa:\n' + [...grupos.values()].sort((a, b) => b.tareas.length - a.tareas.length).slice(0, 6).map((g) => '- ' + linea(g)).join('\n');
}

/** Las líneas de trabajo de la semana para el resumen: entregas, fallos por causa y calidad sin contar los fallos ajenos. */
export function lineasSemana(tasks, agents, ahora = Date.now()) {
  const desde = ahora - SEMANA_MS, propias = tasks.filter((t) => !(fallida(t) && causaDe(t).ajena));
  const q = byAgent(propias, agents, ahora, 7).filter((a) => a.tasks);
  return [
    `Trabajos entregados en estos 7 días: ${recentText(tasks.filter((t) => deLaSemana(t, desde)), agents, 15) || 'ninguno'}`,
    fallosTexto(tasks, agents, desde),
    `Calidad por agente en estos 7 días (sin contar los fallos que no son suyos): ${q.map((a) => `${a.name} ${a.score}/100 (${a.tasks})`).join(', ') || 'ningún agente entregó trabajo'}`,
  ];
}

/** La publicidad de la semana, tal como la leyó la oficina de Meta. `error`: la lectura falló y se dice; sin vista ni error no se afirma nada. */
export function anunciosSemana(v, error = '') {
  if (error) return `Anuncios de Meta: esta vez no los pude leer (${String(error).slice(0, 120)}). Eso no significa que la cuenta esté desconectada.`;
  return v ? anunciosText(v).slice(0, MAX_ANUNCIOS) : '';
}
