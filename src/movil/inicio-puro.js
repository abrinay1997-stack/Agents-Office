// Versión móvil — la parte pura de los AVISOS (sin DOM, con test): sin repetir y separados en los de hoy y los de antes.
const inicioDe = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** El texto sin lo que cambia de un aviso al otro de lo mismo: marcas, acentos graves, espacios, mayúsculas. */
export const normaTexto = t => String(t ?? '').replace(/[`⚑▲●■]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Avisos de la oficina sin repetir. El mismo aviso (misma tarea, mismo tipo, mismo texto) sale UNA vez, el más nuevo, con cuántas veces se dijo.
 * Separa lo de hoy de lo anterior y deja fuera los ya leídos (salvo `leidos: true`).
 * @returns {{ hoy: object[], antes: object[], total: number }}  cada aviso lleva `veces`
 */
export function avisosSinRepetir(notices, { ahora = Date.now(), leidos = false } = {}) {
  const lista = (Array.isArray(notices) ? notices : []).filter(n => n && n.text && (leidos || !n.read)).sort((a, b) => (b.t || 0) - (a.t || 0));
  const vistos = new Map();
  for (const n of lista) {
    const k = `${n.task || ''}|${n.kind || ''}|${normaTexto(n.text)}`;
    const v = vistos.get(k); if (v) { v.veces++; if (!n.read) v.leido = false; v.ids.push(n.id); continue; }
    vistos.set(k, { ...n, veces: 1, leido: !!n.read, ids: [n.id] });
  }
  const unicos = [...vistos.values()], desde = inicioDe(ahora);
  return { hoy: unicos.filter(n => (n.t || 0) >= desde), antes: unicos.filter(n => (n.t || 0) < desde), total: unicos.length };
}
