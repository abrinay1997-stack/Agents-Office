// La marca de los departamentos en el teléfono (27 dic 2026): la placa oscura que encabeza un grupo, el nombre con su símbolo y el campo de
// elegir departamento. Colores, frases, orden y dibujos salen de src/marca-deptos.js; el nombre, de deptos.js (lo pone el dueño).
import { MARCA, simbolo, fichaDepto, numeroDepto, montarMarcas } from '../marca-deptos.js';
import { DEPTS } from './deptos.js';
import { esc } from './ui.js';

export { fichaDepto as ficha };

/** El símbolo y el nombre juntos. Un departamento que no conocemos sale solo con su texto. */
export const conSimbolo = k => (MARCA[k] ? `<span class="mv-dp">${fichaDepto(k)}<span>${esc(DEPTS[k])}</span></span>` : esc(k || ''));

/** La placa de un departamento: símbolo, nombre, número y frase. `extra` es una línea corta más («5 agentes»). */
export function placa(k, { nivel = 3, extra = '' } = {}) {
  if (!MARCA[k]) return '';
  return `<div class="mv-placa" data-md="${k}"><span class="mv-placa-s">${simbolo(k)}</span>
    <h${nivel} class="mv-placa-n">${esc(DEPTS[k])}</h${nivel}><span class="mv-placa-o" aria-hidden="true">${numeroDepto(k)}</span>
    <p class="mv-placa-f">${esc(MARCA[k].frase)}</p>${extra ? `<p class="mv-placa-x">${esc(extra)}</p>` : ''}</div>`;
}

/** Un <select> de departamento con el símbolo del elegido a la izquierda (dentro de un <option> no se puede dibujar). */
export const campoDepto = (k, select) => `<div class="mv-cdp${MARCA[k] ? ' con' : ''}"><span class="mv-cdp-s">${fichaDepto(k)}</span>${select}</div>`;

/** Al arrancar: los dibujos y colores en la página, y el símbolo del campo que sigue a lo elegido. */
let montadas = false;
export function montarPlacas(doc = document) {
  if (!montadas) doc.addEventListener('change', e => {
    const c = e.target.closest?.('.mv-cdp'); if (!c || e.target.tagName !== 'SELECT') return;
    const k = e.target.value; c.classList.toggle('con', !!MARCA[k]); c.querySelector('.mv-cdp-s').innerHTML = fichaDepto(k);
  }, true);
  montadas = true; montarMarcas(doc);
}
