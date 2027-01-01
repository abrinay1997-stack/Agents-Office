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

const VISTAS = { studioOpen: 'studioOv', calOpen: 'calOv', ctOpen: 'ctOv', tvOpen: 'tvOv', anOpen: 'anOv', anuOpen: 'anuOv', brainOpen: 'brainOv' };
const CLASES = { flota: 'tpFlota', lado: 'tpLado', encima: 'tpEncima' };

/** Qué hace el panel cuando cambia dónde va o qué vista hay debajo (puro). ENCIMA solo se queda si la persona lo abrió ahí:
 *  si llega a «encima» sin pedirlo (se abrió otra vista, entró Dimitri, se achicó la ventana) se pliega solo, y vuelve solo al salir.
 *  `repite`: la vista es Tareas, que ya enseña esa lista: también cede, y T lo trae al lado si se pide. */
export function cederPanel({ modo, cambio, abierto, porSistema, repite = false }) {
  if (!cambio) return porSistema && abierto ? 'suelta' : null; // la persona lo abrió a mano: ya es cosa suya
  if (modo === 'encima' || repite) return abierto ? 'plegar' : null;
  return porSistema ? (abierto ? 'suelta' : 'abrir') : null;
}

/** La ventanita de un día (calendario y Contenido) se coloca contra el borde de la VENTANA: con el panel al lado caía debajo de él. Devuelve su `left` nuevo, o null. */
export function dentroDeLaVista({ izq, ancho, tope, minimo = 12 }) {
  return izq + ancho > tope - 12 ? Math.max(minimo, Math.round(tope - ancho - 12)) : null;
}

export function initPanelLado() {
  const plegar = on => dispatchEvent(new CustomEvent('ao:panel-cede', { detail: { plegar: on } })); // lo hace tasks.js, sin guardarlo como preferencia
  const cl = document.body.classList, panel = document.getElementById('tpanel'); let antes = '', clave = '', t = 0, porSistema = false;
  const avisa = modo => { // el Cerebro 3D y el Estudio vuelven a medir cuando el panel ya está en su sitio
    const w = cl.contains('tpMin') || cl.contains('tpBajo') ? 0 : panel.offsetWidth;
    dispatchEvent(new CustomEvent('ao:panel-ancho', { detail: { w, modo } })); dispatchEvent(new Event('resize'));
  };
  const pop = el => { // la ventanita del día no cae bajo el panel
    if (el.hidden || cl.contains('tpFlota') || cl.contains('tpMin') || cl.contains('tpBajo')) return;
    const r = el.getBoundingClientRect(), x = dentroDeLaVista({ izq: r.left, ancho: r.width, tope: panel.getBoundingClientRect().left });
    if (x !== null && Math.abs(x - r.left) > 1) el.style.left = (parseFloat(el.style.left) || r.left) + x - r.left + 'px';
  };
  const vigila = el => new MutationObserver(() => pop(el)).observe(el, { attributes: true, attributeFilter: ['style', 'hidden'] });
  const busca = () => { for (const id of ['cvPop', 'ctPop']) { const el = document.getElementById(id); if (el && !el.dataset.tpv) { el.dataset.tpv = '1'; vigila(el); } } };
  const mide = () => {
    busca();
    const sub = cl.contains('subOpen') && !cl.contains('subMax') ? Math.round(document.getElementById('subOv')?.getBoundingClientRect().width || 0) : 0;
    const vista = Object.keys(VISTAS).find(c => cl.contains(c)) || '', modo = modoPanel({ ancho: innerWidth, sub, vista: !!vista });
    for (const m in CLASES) if (cl.contains(CLASES[m]) !== (m === modo)) cl.toggle(CLASES[m], m === modo);
    const k = modo + vista, que = cederPanel({ modo, cambio: !!clave && k !== clave, abierto: !cl.contains('tpMin'), porSistema, repite: vista === 'tvOpen' }); clave = k;
    if (que === 'suelta') porSistema = false;
    else if (que) { porSistema = que === 'plegar'; plegar(porSistema); }
    // una ventana DENTRO de la vista (el visor del Estudio, el editor de una publicación) deja inerte al panel: se aparta hasta que se cierra
    const bajo = !!vista && !cl.contains('tpMin') && panel.inert && !document.getElementById(VISTAS[vista])?.inert;
    if (cl.contains('tpBajo') !== bajo) cl.toggle('tpBajo', bajo);
    const ahora = modo + cl.contains('tpMin') + bajo;
    if (ahora === antes) return;
    const primera = !antes; antes = ahora; clearTimeout(t); if (!primera) t = setTimeout(() => avisa(modo), 320);
  };
  new MutationObserver(mide).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(mide).observe(panel, { attributes: true, attributeFilter: ['inert'] });
  for (const id of Object.values(VISTAS)) { const v = document.getElementById(id); if (v) new MutationObserver(mide).observe(v, { attributes: true, attributeFilter: ['inert'] }); }
  addEventListener('resize', mide); addEventListener('ao:sub-ancho', mide); mide();
}
