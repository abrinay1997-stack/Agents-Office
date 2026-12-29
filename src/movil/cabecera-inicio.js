// Versión móvil (28 dic 2026) — lo de arriba en el INICIO: la marca y, a la derecha, lupa, campana, la otra persona conectada y tu foto.
// Pedido del dueño: los cuatro se ven a la misma distancia. Un icono pinta 22 px y una foto 28, así que lo que se iguala es el HUECO entre lo
// pintado (src/css/movil-inicio.css → .mv-bar-der), no la caja que se toca (44 px en todos).
// Tu foto abre Ajustes, donde está todo lo que no tiene botón fuera; lleva los mensajes sin leer del chat y la luz de la oficina.
import { LOGO_SEDA } from '../logo-seda.js';
import { esc, svg } from './ui.js';
import { abrirAvisos, contar } from './avisos.js';

export const MARCA = `${LOGO_SEDA}<b>Agents Office</b>`;
const LUZ = { warn: ' La oficina tiene algo por revisar', bad: ' La oficina tiene un problema' };

export function crearDerecha({ caja, antes, store, ctx, navegar, tiene }) {
  let ultimo = '';
  // sin las notas del equipo (la oficina de tu computadora) no hay campanita: esta abre los avisos de la oficina y se esconde si llega la otra (CSS)
  const campana = document.createElement('button'); campana.type = 'button'; campana.className = 'mv-ic mv-campana'; campana.setAttribute('aria-label', 'Avisos');
  campana.addEventListener('click', () => abrirAvisos(ctx)); antes.insertBefore(campana, caja);
  caja.addEventListener('click', e => { const b = e.target.closest('[data-va]'); if (b) navegar(b.dataset.va); });
  const oye = () => pintar();
  document.addEventListener('ao:presencia', oye); addEventListener('ao:yo', oye);

  function pintar() {
    const n = contar(store.st); campana.innerHTML = `${svg('campana')}${n ? `<b class="mv-num" aria-hidden="true">${n > 9 ? '9+' : n}</b>` : ''}`; campana.setAttribute('aria-label', n ? `Avisos: ${n}` : 'Avisos');
    const N = window.AO_NUBE, yo = N?.yo?.(), chat = N?.estadoDelChat?.() || {}, luz = store.st.status?.overall;
    const otros = yo && N.avatar ? [...new Map((N.presentes?.() || []).filter(p => p.userId !== yo.id).map(p => [p.userId, p])).values()] : [];
    const punto = LUZ[luz] ? `<i class="ini-luz ${luz}" aria-hidden="true"></i>` : '', sin = chat.activo && chat.total ? chat.total : 0;
    const cara = p => N.avatar(p).replace('<span', '<span aria-hidden="true"'); // el botón ya dice de quién es: la foto (o sus iniciales) no se repite
    const nombre = `Ajustes${yo ? ' y tu perfil' : ''}.${sin ? ` ${sin} ${sin === 1 ? 'mensaje' : 'mensajes'} sin leer.` : ''}${LUZ[luz] ? LUZ[luz] + '.' : ''}`;
    const h = (otros.length && tiene('equipo') ? `<button type="button" class="mv-foto" data-va="equipo" aria-label="${esc(otros.map(p => p.nombre).join(', '))}: en la oficina ahora. Abrir Equipo">`
        + `${cara({ ...otros[0], etiqueta: undefined })}${otros.length > 1 ? `<b class="mv-num" aria-hidden="true">+${otros.length - 1}</b>` : ''}</button>` : '')
      + `<button type="button" class="${yo && N.avatar ? 'mv-foto' : 'mv-ic'} mv-yo" data-va="ajustes" aria-label="${esc(nombre)}">`
      + `${yo && N.avatar ? cara({ ...yo, userId: yo.id, etiqueta: undefined }) : svg('ajustes')}${sin ? `<b class="mv-num" aria-hidden="true">${sin > 9 ? '9+' : sin}</b>` : ''}${punto}</button>`;
    if (h !== ultimo) { ultimo = h; caja.innerHTML = h; } // solo si cambió: una foto que se vuelve a poner parpadea
  }
  return { pintar, quitar() { document.removeEventListener('ao:presencia', oye); removeEventListener('ao:yo', oye); } };
}
