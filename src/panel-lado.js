// El panel de tareas (#tpanel, tecla T) convive con la vista abierta: AL LADO cuando cabe y ENCIMA cuando no (1 ene 2027, pedido del dueño:
// con el Estudio abierto el botón «no hacía nada», el panel se abría debajo). Sin vista flota sobre la oficina, como siempre.
// `modoPanel` es puro (tests/panel-lado.test.mjs); `initPanelLado` escribe en <body> una de tpFlota · tpLado · tpEncima y avisa del ancho.
export const ANCHO_PANEL = 380, SITIO_MINIMO = 680;

/** Dónde va el panel. `ancho` = la ventana; `sub` = lo que ocupa Dimitri al lado (0 si no está o va ampliado); `vista` = hay una vista abierta. */
export function modoPanel({ ancho, sub = 0, vista, panel = ANCHO_PANEL }) {
  if (!vista) return 'flota';
  if (ancho < 900) return 'encima';
  return ancho - sub - panel >= SITIO_MINIMO ? 'lado' : 'encima';
}

const VISTAS = ['studioOpen', 'calOpen', 'ctOpen', 'tvOpen', 'anOpen', 'anuOpen', 'brainOpen'], CLASES = { flota: 'tpFlota', lado: 'tpLado', encima: 'tpEncima' };

export function initPanelLado() {
  const cl = document.body.classList, panel = document.getElementById('tpanel'); let antes = '', t = 0;
  const avisa = modo => { // el Cerebro 3D y el Estudio vuelven a medir cuando el panel ya está en su sitio
    dispatchEvent(new CustomEvent('ao:panel-ancho', { detail: { w: cl.contains('tpMin') ? 0 : panel.offsetWidth, modo } })); dispatchEvent(new Event('resize'));
  };
  const mide = () => {
    const sub = cl.contains('subOpen') && !cl.contains('subMax') ? Math.round(document.getElementById('subOv')?.getBoundingClientRect().width || 0) : 0;
    const modo = modoPanel({ ancho: innerWidth, sub, vista: VISTAS.some(c => cl.contains(c)) }), ahora = modo + cl.contains('tpMin');
    for (const m in CLASES) if (cl.contains(CLASES[m]) !== (m === modo)) cl.toggle(CLASES[m], m === modo);
    if (ahora === antes) return;
    const primera = !antes; antes = ahora; clearTimeout(t); if (!primera) t = setTimeout(() => avisa(modo), 320);
  };
  new MutationObserver(mide).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', mide); addEventListener('ao:sub-ancho', mide); mide();
}
