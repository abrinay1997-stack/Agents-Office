// Versión móvil (28 dic 2026) — DIMITRI EN EL INICIO: el botón es él. Pasea sobre el fondo oscuro; al tocarlo, la cámara se acerca hasta que su
// cabeza cubre la pantalla con el color de su chat, y al salir del chat vuelve a su sitio.
//   · El 3D viaja aparte (dist/movil-dimitri.js, src/movil/tresd/) y llega cuando el inicio ya se ve. Mientras tanto, o si no llega, o sin WebGL2,
//     o con «reducir movimiento», queda su imagen quieta y el toque abre el chat directamente: nunca hay un hueco ni un botón muerto.
//   · Un navegador automático ve la imagen quieta, salvo `ao.dimitri3d` = `si` (los recorridos no dependen de una tarjeta de video).
import { quitaTelon } from './telon.js';
const VERSION = typeof __AO_MOVIL_3D_VERSION__ === 'string' ? __AO_MOVIL_3D_VERSION__ : 'dev';
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lee = k => { try { return localStorage.getItem(k); } catch { return null; } };
export const quiere3d = () => !quieto() && !!window.WebGL2RenderingContext && !!window.DecompressionStream && !!window.AO_PON_THREE && (!navigator.webdriver || lee('ao.dimitri3d') === 'si');

let cargando = null, viva = null;
function traer() {
  if (window.AO_MOVIL_DIMITRI) return Promise.resolve(window.AO_MOVIL_DIMITRI);
  return (cargando ||= new Promise((ok, mal) => {
    window.AO_PON_THREE(); // three.js es el de la página: no viaja dos veces
    const s = document.createElement('script'); s.src = 'movil-dimitri.js?v=' + VERSION;
    s.onload = () => (window.AO_MOVIL_DIMITRI ? ok(window.AO_MOVIL_DIMITRI) : mal(new Error('sin paquete')));
    s.onerror = () => { cargando = null; mal(new Error('sin conexión')); };
    document.head.append(s);
  }));
}
/** La pantalla de Dimitri lo llama al irse: si lo siguiente que se ve es el inicio, él vuelve a su sitio desde donde quedó. */
export const salioDelChat = () => viva?.salio();

export function crearPortada({ raiz, hueco, ctx }) {
  let d3 = null, capa = null, ocupado = false, marca = 0, a = true, falla = false, espera = 0;
  const main = raiz.querySelector('.mv-main'), clase = si => raiz.classList.toggle('mv-dim3d', si);
  /** Su cuadro en px de la capa. Sin getBoundingClientRect: la pantalla puede estar entrando con una animación. */
  function sitio() {
    let x = 0, y = 0; for (let n = hueco; n && n !== raiz; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    const l = Math.round(Math.min(ctx.lleno?.() ? 380 : 320, hueco.offsetHeight * .98, raiz.clientWidth - 30)), sc = hueco.closest('.mv-scroll');
    hueco.style.setProperty('--l', l + 'px');
    return { x: Math.round(x + (hueco.offsetWidth - l) / 2), y: Math.round(y - (sc ? sc.scrollTop : 0) + (hueco.offsetHeight - l) / 2), l };
  }
  async function encender() {
    if (d3 || falla || capa || !quiere3d()) return;
    capa = document.createElement('div'); capa.className = 'md-capa'; capa.setAttribute('aria-hidden', 'true'); raiz.append(capa);
    try { const p = await traer(); if (!capa) return; d3 = await p.crear({ capa, sitio, listo: () => hueco.classList.add('en3d') }); quitaTelon(); if (!a) { dormir(); ctx.alSaludar?.(); } else d3.saluda(() => ctx.alSaludar?.()); }
    catch (e) { console.warn('Dimitri en 3D no se pudo mostrar:', e?.message); falla = true; soltar(); ctx.alSaludar?.(); quitaTelon(); }
  }
  function soltar() { d3?.quitar?.(); d3 = null; capa?.remove(); capa = null; hueco.classList.remove('en3d'); clase(false); }
  const hay = () => { if (d3 && !d3.vivo) { falla = true; soltar(); } return !!d3; };
  function dormir() { if (!capa || ocupado) return; capa.hidden = true; d3?.ver(false); }

  const yo = {
    async tocar() {
      if (ocupado) return;
      if (!hay()) return ctx.navegar('dimitri');
      ocupado = true; clase(true);
      await d3.abrir(); ctx.navegar('dimitri'); // el chat se monta debajo, ya cubierto con su mismo color
      requestAnimationFrame(() => requestAnimationFrame(() => {
        capa?.classList.add('md-suelta');
        setTimeout(() => { ocupado = false; if (!d3) return; if (!a) { capa.hidden = true; d3.ver(false); } d3.reposo(); capa.classList.remove('md-suelta'); if (!espera) clase(false); }, 320);
      }));
    },
    salio() { if (!hay() || ocupado) return; marca = performance.now(); clase(true); setTimeout(() => { if (marca && !espera) { marca = 0; clase(false); } }, 160); },
    mostrar() {
      a = true; const vuelve = marca && performance.now() - marca < 160; marca = 0;
      if (hay() && !ocupado) {
        capa.hidden = false;
        if (vuelve) { ocupado = true; d3.mide(); d3.cerrar(); clearInterval(espera); espera = setInterval(() => { if (!d3 || !d3.vivo || d3.zk <= 0) { clearInterval(espera); espera = 0; ocupado = false; clase(false); if (!a) dormir(); hay(); } }, 60); }
        else d3.ver(true);
      } else if (!d3 && !falla) requestAnimationFrame(() => requestAnimationFrame(() => { if (!a) return; if (quiere3d()) encender(); else { ctx.alSaludar?.(); quitaTelon(); } }));
      sitio();
    },
    /** Las barras de abajo suben y lo levantan: `pon` las coloca (cambia su sitio) y se mueven en el mismo dibujo que él. */
    levanta(pon, barras) {
      if (!hay() || !a || ocupado) { pon(); return; }
      pon(); const alto = barras.offsetHeight + 24;
      d3.levanta(k => { barras.style.transform = k < 1 ? `translate3d(0,${((1 - k) * alto).toFixed(1)}px,0)` : ''; barras.style.opacity = k < 1 ? Math.min(1, k * 2.2).toFixed(3) : ''; });
    },
    ocultar() { a = false; dormir(); },
    mide() { if (d3 && !ocupado && a) d3.mide(); else sitio(); },
    quitar() { document.removeEventListener('visibilitychange', deVuelta); clearInterval(espera); ro.disconnect(); if (viva === yo) viva = null; soltar(); },
  };
  const ro = new ResizeObserver(() => { if (a) yo.mide(); }); ro.observe(hueco); ro.observe(main);
  // (29 dic 2026) se le agarra y se mueve con el dedo; hacia arriba, vuela. Un toque sin moverlo (menos de 10 px) abre su chat, como siempre.
  let dedo = null, movio = false;
  hueco.addEventListener('pointerdown', e => { movio = false; if (!e.isPrimary || ocupado || !hay()) return; dedo = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  hueco.addEventListener('pointermove', e => {
    if (!dedo || e.pointerId !== dedo.id) return; const x = e.clientX - dedo.x, y = e.clientY - dedo.y;
    if (!movio) { if (Math.hypot(x, y) < 10) return; movio = true; try { hueco.setPointerCapture(e.pointerId); } catch {} }
    d3?.arrastra(x, y);
  });
  const soltarDedo = () => { if (dedo && movio) d3?.suelta(); dedo = null; };
  hueco.addEventListener('pointerup', soltarDedo); hueco.addEventListener('pointercancel', soltarDedo);
  hueco.addEventListener('click', e => { if (movio && e.detail) { movio = false; e.stopImmediatePropagation(); } }, true);
  // volver a la aplicación tras un buen rato también es llegar: te recibe otra vez
  let fuera = 0; const deVuelta = () => { if (document.hidden) fuera = Date.now(); else if (fuera && Date.now() - fuera > 300000 && a && !ocupado && hay()) d3.saluda(); };
  document.addEventListener('visibilitychange', deVuelta);
  viva = yo; return yo;
}
