// LA LÍNEA DEL ESTUDIO (pedido de Abrinay, 28 dic 2026): el título y, en la misma línea, Filtrar, Carpetas, Importar y «Más».
// Reemplaza la barra de la galería (Mostrar, buscador, Subir, Seleccionar) y la cabecera con el tope y la ✕. Lo puro, con test en tests/studio-linea.test.mjs.
import { listaFiltros, miles } from './galeria-filtro.js';

/** Los grupos del menú «Filtrar»: dentro de uno basta con cumplir uno; entre grupos, todos. */
export const GRUPOS = [
  ['Qué es', [['photo', 'Fotos'], ['video', 'Videos'], ['audio', 'Voz y música'], ['fav', 'Favoritas']]],
  ['De quién', [['you', 'Ideas mías'], ['up', 'Subidas por mí'], ['bots', 'Agentes'], ['dimitri', 'Dimitri']]],
];
const NOMBRE = { ...Object.fromEntries(GRUPOS.flatMap(([, l]) => l)), voice: 'Voz', music: 'Música', agent: 'De agentes' };
export const nombreFiltro = f => (f.startsWith('m:') ? f.slice(2) : NOMBRE[f] || f);

/** Los modelos que hay en la galería, los más usados primero. */
export const modelosDe = (cuentas, tope = 14) => Object.entries(cuentas?.modelos || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, tope);

/** Lo que está puesto ahora, para los chips de la línea: [{ que, valor, texto }] */
export function puestos({ filtro = 'all', carpeta = 'all', q = '', carpetas = [] } = {}) {
  const l = listaFiltros(filtro).map(f => ({ que: 'filtro', valor: f, texto: nombreFiltro(f) }));
  if (carpeta && carpeta !== 'all') { const c = carpetas.find(x => x.id === carpeta); l.push({ que: 'carpeta', valor: 'all', texto: carpeta === 'none' ? 'Sin carpeta' : c ? c.name : 'Carpeta' }); }
  if (q.trim()) l.push({ que: 'q', valor: '', texto: `«${q.trim()}»` });
  return l;
}

/** El menú «Filtrar». `t` = { esc, check } */
export function filtrarHTML(filtro, cuentas, { esc, check }) {
  const on = new Set(listaFiltros(filtro)), c = cuentas || {};
  const fila = (f, txt, n) => `<button type="button" class="st-m" role="menuitemcheckbox" aria-checked="${on.has(f)}" data-filtro="${esc(f)}"><span>${esc(txt)}</span><small>${miles(n || 0)}</small>${on.has(f) ? check : '<i></i>'}</button>`;
  const ms = modelosDe(c), sueltos = [...on].filter(f => f.startsWith('m:') && !ms.some(([m]) => 'm:' + m === f));
  return GRUPOS.map(([t, l]) => `<div role="group" aria-label="${t}"><h3>${t}</h3>${l.map(([f, txt]) => fila(f, txt, c[f])).join('')}</div>`).join('') +
    (ms.length || sueltos.length ? `<div role="group" aria-label="Modelo"><h3>Modelo</h3>${sueltos.map(f => fila(f, f.slice(2), 0)).join('')}${ms.map(([m, n]) => fila('m:' + m, m, n)).join('')}</div>` : '') +
    (on.size ? '<hr><button type="button" class="st-m" data-filtro="all"><span>Quitar los filtros</span></button>' : '');
}
