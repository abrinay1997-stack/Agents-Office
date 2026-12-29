// La ventana del aviso de precio (28 dic 2026). Una sola para todo lo que genera en la computadora: el Estudio, los presets, los
// lotes y Dimitri. Cancelar tiene el foco: Enter sin leer no gasta. Un paquete aparte la recibe por ctx, no la importa (modal.js
// guarda una pila de ventanas y tiene que ser la misma).
import { modal } from './modal.js';
import { textoAviso } from './precio-texto.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let abierto = null;

/** → Promise<boolean>: true solo si se pulsa «Sí, generar». */
export function avisoPrecio(o) {
  if (abierto) abierto(false);
  const t = textoAviso(o), de = document.activeElement, w = document.createElement('div');
  w.className = 'ao-precio'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-labelledby', 'aoPrecioT'); w.setAttribute('aria-describedby', 'aoPrecioD');
  w.innerHTML = `<div class="ao-precio-c"><h2 id="aoPrecioT">${esc(t.titulo)}</h2>${t.nota ? `<p>${esc(t.nota)}</p>` : ''}
    <div id="aoPrecioD"><strong class="ao-precio-n${t.cifra.length > 9 ? ' largo' : ''}">${esc(t.cifra)}</strong>${t.queda ? `<p>${esc(t.queda)}</p>` : ''}</div>
    <div class="ao-precio-b"><button type="button" data-no>Cancelar</button><button type="button" data-si>${esc(t.si)}</button></div></div>`;
  document.body.appendChild(w); modal.open(w); w.querySelector('[data-no]').focus();
  return new Promise(listo => {
    const fin = v => { if (!abierto) return; abierto = null; removeEventListener('keydown', tecla, true); modal.close(w); w.remove(); if (de && document.contains(de)) de.focus({ preventScroll: true }); listo(v); };
    const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fin(false); } };
    abierto = fin; addEventListener('keydown', tecla, true);
    w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-no]')) fin(false); else if (e.target.closest('[data-si]')) fin(true); });
  });
}
