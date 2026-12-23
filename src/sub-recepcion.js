// La recepción en la página (escritorio y teléfono): los botones de un mensaje que dice a qué agente le toca. Preguntarle a uno = su respuesta en este mismo chat.
import { DIRECTO } from '../recepcion-core.mjs';

/** `derivar`: [{ id, name }]. Solo en el último mensaje: después, la pregunta ya es otra. */
export function derivarHTML(m, { esc, activo = false, nombre = 'Dimitri', clase = 'sb-rc-b' } = {}) {
  if (!activo || !Array.isArray(m.derivar) || !m.derivar.length) return '';
  const boton = (a, k) => `<button type="button" class="${clase}${k ? '' : ' primario'}" data-rc-agente="${esc(a.id)}" data-rc-nombre="${esc(a.name)}">Preguntarle a ${esc(a.name)}</button>`;
  return `<div class="sb-rc" role="group" aria-label="Quién te contesta">${m.derivar.map(boton).join('')}<button type="button" class="${clase}" data-rc-directo>Que me conteste ${esc(nombre)}</button></div>`;
}

/** Lo que se envía al tocar uno de esos botones → { texto, extra } o null si no era uno de ellos. */
export function toqueDerivar(boton) {
  if (boton?.dataset.rcAgente) return { texto: `Pregúntale a ${boton.dataset.rcNombre}.`, extra: { agente: boton.dataset.rcAgente } };
  return boton?.hasAttribute('data-rc-directo') ? { texto: DIRECTO, extra: { directo: true } } : null;
}
