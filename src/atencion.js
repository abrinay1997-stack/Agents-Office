// QUÉ AGENTE TE NECESITA (29 dic 2026, pedido de Abrinay: «¿por qué no es el mismo Auditor el que me dice que necesita mi atención?»).
// Una sola regla para la página de inicio en 3D (src/inicio/llama.js) y el inicio del teléfono (src/movil/vistas/inicio.js): un agente llama si
//   ok          dejó un borrador que espera tu visto bueno
//   pasada      te pasó una tarea que él no puede hacer
//   sugerencia  te dejó una sugerencia sin responder
// Llama hasta que le haces caso una vez (`marcarVista`); después queda quieto, con su nombre a la vista, hasta que lo resuelvas.
// Puro salvo la memoria de este navegador, con test (tests/atencion.test.mjs).
import { visible } from '../tareas/estados.mjs';
import { esMia } from '../tareas/identidad.mjs';
import { agenteDeOrigen } from '../tareas/dueno.mjs';

const ORDEN = { ok: 0, pasada: 1, sugerencia: 2 };
function motivo(t, yo) {
  if (!t || t.archived || t.piece || t.state === 'done') return null;
  if (visible(t) === 'espera_ok') return t.approving || !t.agent ? null : { tipo: 'ok', agente: t.agent, at: t.waitingAt || 0 };
  if (!esMia(t, yo)) return null;
  if (t.state === 'idea') return t.sugeridaPor ? { tipo: 'sugerencia', agente: t.sugeridaPor, at: t.addedAt || 0 } : null;
  const de = !t.sugeridaPor && !t.tomada && !t.empezada && agenteDeOrigen(t); // la que tú le quitaste, aceptaste o ya empezaste no te la está pidiendo
  return de ? { tipo: 'pasada', agente: de, at: t.addedAt || 0 } : null;
}

/** → una llamada por agente, lo más importante primero: [{ agente, tipo, id, titulo, clave, mas }]. `mas`: cuántas otras cosas tiene para ti. */
export function llamadas(tareas, { yo } = {}) {
  const por = new Map();
  for (const t of tareas || []) {
    const m = motivo(t, yo); if (!m) continue;
    const l = { ...m, id: t.id, titulo: String(t.title || '').trim(), clave: `${t.id}:${m.tipo}:${m.tipo === 'ok' ? m.at : ''}`, mas: 0 }; // un borrador rehecho vuelve a llamar
    por.set(m.agente, [...(por.get(m.agente) || []), l]);
  }
  const antes = (a, b) => ORDEN[a.tipo] - ORDEN[b.tipo] || a.at - b.at;
  return [...por.values()].map(l => ({ ...l.sort(antes)[0], mas: l.length - 1 })).sort(antes);
}

/** Lo que dice el agente, en primera persona. `corta`: al lado de su personaje; `larga`: con de qué se trata. */
export const corta = l => ({ ok: 'Necesito tu visto bueno', pasada: 'Te pasé algo que solo tú puedes hacer', sugerencia: 'Tengo una sugerencia para ti' })[l.tipo];
export const larga = l => ({ ok: `Terminé «${l.titulo}». Necesito tu visto bueno.`, pasada: `Esto solo puedes hacerlo tú: «${l.titulo}».`, sugerencia: `Te sugiero esto: «${l.titulo}».` })[l.tipo];

const LLAVE = 'ao.llamadas.vistas';
const leidas = () => { try { const v = JSON.parse(localStorage.getItem(LLAVE)); return Array.isArray(v) ? v : []; } catch { return []; } };
export const vista = l => leidas().includes(l.clave);
export function marcarVista(l) { if (l && !vista(l)) { try { localStorage.setItem(LLAVE, JSON.stringify([...leidas(), l.clave].slice(-80))); } catch { /* sin memoria: vuelve a llamar */ } } }
