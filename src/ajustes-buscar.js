// 1 ene 2027 — El buscador de Ajustes (src/settings.js). Puro: recibe las secciones que hay y los campos del servidor
// (settings.FIELDS, tal como llegan en GET /api/settings) y dice dónde está lo que se busca. Sin tildes ni mayúsculas.
// Orden: las secciones que se llaman así, luego los campos por su nombre y al final los que solo lo dicen en su ayuda.
const llano = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * @param {string} q lo escrito
 * @param {{ secciones?: [string, string][], fields?: { path: string, group: string, label: string, help?: string }[] }} [donde]
 * @param {number} [max] cuántos resultados como mucho
 * @returns {{ tab: string, seccion: string, campo: string, path: string }[]} `campo` vacío = la sección entera
 */
export function buscarAjustes(q, { secciones = [], fields = [] } = {}, max = 12) {
  const palabras = llano(q).split(/\s+/).filter(Boolean); if (!palabras.length) return [];
  const nombre = new Map(secciones), da = t => { const x = llano(t); return palabras.every(p => x.includes(p)); };
  const deSeccion = [], porNombre = [], porAyuda = [];
  for (const [k, t] of secciones) if (da(t)) deSeccion.push({ tab: k, seccion: t, campo: '', path: '' });
  for (const f of fields) {
    if (!nombre.has(f.group)) continue; // un campo de una sección que esta cuenta no ve no se ofrece
    const r = { tab: f.group, seccion: nombre.get(f.group), campo: f.label, path: f.path };
    if (da(f.label)) porNombre.push(r); else if (da(`${f.label} ${f.help || ''}`)) porAyuda.push(r);
  }
  return [...deSeccion, ...porNombre, ...porAyuda].slice(0, max);
}
