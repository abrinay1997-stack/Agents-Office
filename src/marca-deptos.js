// La marca de cada departamento (Abrinay, 27 dic 2026): su ORDEN, colores, frase y símbolo, en un solo sitio. Lo leen la escena, las tarjetas, las listas
// y el teléfono. Los nombres NO van aquí: los pone el dueño (deptos-nombre.js, movil/deptos.js).
//   fondo, tono: el fondo de su placa · luz: el color que lo distingue (puntos, camisas, cables) · piso: el suelo de su isla en la oficina.
// BUKOFLOW se reconoce por el degradado de fuego y PANACLAW por el naranja plano: no usar uno en el sitio del otro.
import { SIMBOLOS } from './marca-simbolos.js';

export const MARCA = {
  emails: { fondo: '#0B0C0E', tono: '#24272C', luz: '#E2C48D', piso: '#33373E', frase: 'Marca el rumbo de los dos y fiscaliza que todo se cumpla.' },
  ops: { fondo: '#06181C', tono: '#12424C', luz: '#6FD6D0', piso: '#12424C', frase: 'Mantiene la lealtad con nuestros clientes leales.' },
  sales: { fondo: '#000000', tono: '#2A1608', luz: '#FDA925', piso: '#1B1410', frase: 'Firma el talento, produce el sonido y construye la carrera.' },
  marketing: { fondo: '#100101', tono: '#3A1206', luz: '#FF5100', piso: '#5A1E08', frase: 'Detecta la oportunidad, negocia el precio y cierra el trato.' },
  delivery: { fondo: '#1E061C', tono: '#561350', luz: '#FF9BE8', piso: '#561350', frase: 'De la firma a la entrega.' },
  fin: { fondo: '#021710', tono: '#064A33', luz: '#5FE3A8', piso: '#064A33', frase: 'Ni un dólar sin propósito.' },
};
/** El orden de los departamentos en TODA la oficina, del 1 al 6. */
export const ORDEN_DEPTOS = Object.keys(MARCA);
export const numeroDepto = k => ORDEN_DEPTOS.indexOf(k) + 1;

/** El símbolo, por referencia al dibujo único de la página. Adorna: el nombre va siempre escrito al lado. */
// el <use> ya encuadra el dibujo con el viewBox de su <symbol>: aquí se empieza en 0 0 o saldría corrido
const caja0 = k => `0 0 ${SIMBOLOS[k][0].split(' ').slice(2).join(' ')}`;
export const simbolo = k => (SIMBOLOS[k] ? `<svg class="md-svg" viewBox="${caja0(k)}" aria-hidden="true" focusable="false"><use href="#md-${k}"></use></svg>` : '');
/** El símbolo sobre su propia placa oscura, para listas y fichas (en fondo claro el platino no se ve). */
export const fichaDepto = k => (SIMBOLOS[k] ? `<span class="md-ficha" data-md="${k}">${simbolo(k)}</span>` : '');
/** El símbolo como archivo, para pintarlo en un lienzo (la escena). */
export const simboloSvg = k => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="${SIMBOLOS[k][0]}">${SIMBOLOS[k][1]}</svg>`;

/** Pone en la página, una sola vez, los dibujos y los colores ([data-md="…"] → --df, --dt, --dl). */
export function montarMarcas(doc = document) {
  if (doc.getElementById('mdSimbolos')) return;
  const caja = doc.createElement('div'); caja.id = 'mdSimbolos'; caja.setAttribute('aria-hidden', 'true');
  caja.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; // con display:none los degradados no se pintan
  caja.innerHTML = `<svg width="0" height="0">${ORDEN_DEPTOS.map(k => `<symbol id="md-${k}" viewBox="${SIMBOLOS[k][0]}">${SIMBOLOS[k][1]}</symbol>`).join('')}</svg>`;
  const estilo = doc.createElement('style');
  estilo.textContent = ORDEN_DEPTOS.map(k => `[data-md="${k}"]{--df:${MARCA[k].fondo};--dt:${MARCA[k].tono};--dl:${MARCA[k].luz}}`).join('');
  doc.head.append(estilo); doc.body.prepend(caja);
}
