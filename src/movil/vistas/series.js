// Versión móvil (N6, 31 oct 2026) — SERIES DE IMÁGENES (solo en la nube): ver las series, su presupuesto, generar con la cifra a la vista (segundo toque), pausar, cancelar, el libro de lo gastado y las líneas «huérfanas».
// La pantalla es la MISMA que la de escritorio (cloudflare/public/nube-series.js, que la nube inyecta en la página): aquí solo se le da un contenedor y el conEstado de la versión móvil. Todo lo decide el servidor
// (modulos/series.js); los motores de pago siguen cerrados. Si la pantalla compartida todavía no llegó, se dice y se ofrece reintentar: nunca una pantalla en blanco.
import { conEstado } from '../../accion.js';
import { esc } from '../ui.js';

export function registrar(shell) {
  // Con el paquete en la memoria del teléfono, este archivo puede llegar ANTES que nube.js: se espera su aviso (en la oficina local nunca llega)
  if (!window.AO_NUBE) { globalThis.addEventListener?.('ao:yo', () => registrar(shell), { once: true }); return; }
  shell.registrarVista({
    id: 'series', titulo: 'Series de imágenes', icono: 'estudio', grupo: 'mas', sec: 'trabajo', texto: 'Generar con la cifra a la vista, pausar, lo gastado',
    montar(el) {
      el.innerHTML = '<div class="mv-scroll"><div class="mv-cuerpo mv-series" aria-live="polite"></div></div>';
      const cuerpo = el.querySelector('.mv-series');
      let vista = null;
      function cargar() { // una sola instancia: al volver a la pantalla se reanuda (con su estado, también una confirmación abierta); no se crea otra
        const N = window.AO_NUBE;
        if (vista && !vista.cerrada) { vista.mostrar(); return; }
        if (!N?.series) { cuerpo.innerHTML = `<p class="ac-vacio" role="alert"><b>No pude cargar.</b> ${esc('La pantalla de series todavía no llegó. Revisa tu conexión.')} <button type="button" class="mv-btn" data-reintentar>Reintentar</button></p>`; cuerpo.querySelector('[data-reintentar]').addEventListener('click', cargar); return; }
        cuerpo.innerHTML = ''; vista = N.series.abrir(cuerpo, { conEstado, movil: true });
      }
      el._cargar = cargar; el._ocultar = () => vista?.ocultar();
    },
    alMostrar(el) { el._cargar(); },
    alOcultar(el) { el._ocultar?.(); }, // el armazón oculta con `hidden` sin desconectar: se para el sondeo de 10 s hasta volver
  });
}
