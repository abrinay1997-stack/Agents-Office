// Los entregables de un trabajo, en filas (31 dic 2026): lo pintan igual la conversación del agente, el detalle de la tarea, el teléfono y la pestaña «Entregas». Solo la nube los tiene:
// en la oficina de la computadora una tarea no lleva `entregables` y esto no pinta nada. Abrirlos lo hace el visor (src/entregas.js, que cloudflare/public/nube.js trae al tocar uno).
import { detalleDe } from '../entregas-core.mjs';
import { escHTML as esc } from './md.js';

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONO = {
  pdf: '<path d="M7 3.500h7l4 4v13H7z"/><path d="M14 3.500v4h4M9.500 13h5M9.500 16.500h5"/>', imagen: '<rect x="4" y="5" width="16" height="14" rx="1.500"/><path d="m4 16 4.500-4.500 4 4 2.500-2.500 5 5"/><circle cx="15" cy="9.500" r="1.200"/>',
  video: '<rect x="4" y="5.500" width="16" height="13" rx="1.500"/><path d="m10.500 9.500 4 2.500-4 2.500z"/>', audio: '<path d="M9 17.500V6l9-1.500V16"/><circle cx="7" cy="17.500" r="2"/><circle cx="16" cy="16" r="2"/>',
  web: '<rect x="4" y="5" width="16" height="14" rx="1.500"/><path d="M4 9h16M6.500 7h.1M8.500 7h.1"/>', texto: '<path d="M6 5h12M6 10h12M6 15h12M6 20h7"/>', documento: '<path d="M7 3.500h7l4 4v13H7z"/><path d="M14 3.500v4h4"/>',
  hoja: '<rect x="4" y="5" width="16" height="14" rx="1.500"/><path d="M4 10h16M4 14.500h16M10 5v14"/>', enlace: '<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700L12 7"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700L12 17"/>',
  comprobante: '<path d="M6 3.500h12v17l-3-2-3 2-3-2-3 2z"/><path d="m9 10.500 2.200 2.200L15.500 8.500"/>', falta: '<circle cx="12" cy="12" r="8.500"/><path d="M12 8v5M12 16.300v.1"/>',
};
/** Las portadas de PDF ya dibujadas (id + versión → imagen): sobreviven a que la lista se repinte. */
export const minis = () => (globalThis.__aoMinis ||= new Map());
export const claveMini = x => `${x.id}@${x.at}`;
let avisado = 0;
const pideMinis = () => { if (avisado || typeof window === 'undefined') return; avisado = setTimeout(() => { avisado = 0; window.AO_NUBE?.entregasMinis?.(); }, 60); };
function cara(x) {
  if (x.falta) return `<i class="en-m mal">${svg(ICONO.falta)}</i>`;
  if (x.tipo === 'imagen' && x.bytes < 6e6) return `<i class="en-m foto"><img src="/api/entregas/${esc(x.id)}/archivo?v=${+x.at}" alt="" loading="lazy" decoding="async"></i>`;
  if (x.tipo === 'pdf') { const m = minis().get(claveMini(x)); if (m) return `<i class="en-m foto"><img src="${m}" alt=""></i>`; if (m === undefined && x.bytes < 8e6) { pideMinis(); return `<i class="en-m" data-mini="${esc(claveMini(x))}">${svg(ICONO.pdf)}</i>`; } }
  return `<i class="en-m">${svg(ICONO[x.tipo] || ICONO.documento)}</i>`;
}
const linea = (x, quien) => esc([quien, detalleDe(x)].filter(Boolean).join(' · '));
/** Una fila. `quien`: el nombre del agente (en «Entregas»); `lado`: lo de la derecha. */
export function filaEntrega(x, { quien = '', lado = 'Abrir', elegida = false } = {}) {
  const dentro = `${cara(x)}<span><b>${esc(x.nombre)}</b><small${x.falta ? ' class="mal"' : ''}>${linea(x, quien)}</small></span><em>${esc(lado)}</em>`;
  return x.tipo === 'enlace' && /^https:\/\//.test(x.url || '') ? `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${dentro}</a></li>`
    : `<li><button type="button" data-entrega="${esc(x.id)}"${elegida ? ' aria-current="true"' : ''}>${dentro}</button></li>`;
}
/** Los de una tarea, o '' si no tiene. */
export function entregablesHTML(t, { titulo = false } = {}) {
  const l = t?.entregables || []; if (!l.length) return ''; const copia = l.some(x => x.bytes);
  return `${titulo ? '<h3 class="en-h">Entregables</h3>' : ''}<ul class="en">${l.map(x => filaEntrega(x.tipo === 'enlace' ? { ...x, copia } : x)).join('')}</ul>`;
}
