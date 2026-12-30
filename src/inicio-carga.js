// LA PÁGINA DE INICIO en 3D (27 dic 2026; src/inicio/): lo mínimo en la página. Trae dist/inicio.js y sus modelos solo en la oficina servida y en una
// pantalla de computadora. Sin 3D sale la misma oficina en fotos (src/inicio/foto.js); si no llega ni inicio.js, «Toca para reintentar».
//   ao.inicio = 'foto' enseña las fotos a propósito. Un navegador automático (las pruebas) ve la página vacía salvo con ao.inicio = 'nueva' o 'foto'.
/* global __AO_INICIO_VERSION__ */
import { threeCompartido } from './three-compartido.js';
import { LOGO_SEDA } from './logo-seda.js';
const pref = () => { try { return localStorage.getItem('ao.inicio'); } catch { return null; } };
if (typeof window !== 'undefined') window.AO_PON_THREE = () => (window.AO_THREE = window.AO_THREE || threeCompartido()); // Dimitri en el teléfono (src/movil/dimitri-portada.js)
const movil = () => { try { return localStorage.getItem('ao.movil'); } catch { return null; } }; // «Versión: Escritorio» en un teléfono: también ve esta página
const MOVIL = '(max-width:820px),(pointer:coarse) and (max-height:500px)';

export function initInicio() {
  let viva = false, cara = null, cola = [];
  const quiere = () => location.protocol !== 'file:' && (pref() === 'nueva' || pref() === 'foto' || !navigator.webdriver) && (movil() === 'escritorio' || !matchMedia(MOVIL).matches);
  const con3d = () => typeof WebGL2RenderingContext === 'function' && typeof DecompressionStream === 'function' && pref() !== 'foto'; // 'foto': para probar el respaldo
  const pide = (m, a) => { if (cara) cara[m](...a); else cola.push([m, a]); };
  if (quiere()) {
    viva = true; document.body.classList.add('inicio', 'ini-ve', 'tpMin'); // oscura y despejada desde el primer instante
    const d = document.createElement('div'); d.id = 'inicio'; d.style.cssText = 'position:fixed;inset:0;z-index:2;background:#050607;color:#FAFAF9';
    d.innerHTML = `<div class="ini-carga" role="status" aria-label="Abriendo la oficina" style="position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:18px;pointer-events:none"><span style="width:64px;height:64px">${LOGO_SEDA}</span>
      <b class="ini-linea" style="display:block;width:150px;height:1px;background:rgba(222,224,226,.16)"><i style="display:block;height:1px;background:#DEE0E2;transform-origin:0 0;transform:scaleX(.08);transition:transform .3s"></i></b></div>`;
    document.getElementById('office').append(d);
  }
  document.body.classList.remove('ini-pronto'); // el telón negro que pone shell.html antes del primer dibujo: ya hay página debajo
  const ini = {
    on: () => viva,
    entra: (k, id) => pide('entra', [k, id]), casa: () => pide('casa', []), habla: (id, tab) => pide('habla', [id, tab]), refresca: () => { if (cara) cara.refresca(); },
    /** Al final de src/main.js, con la oficina ya en pie: trae la escena. */
    conecta(api) {
      if (!viva) return;
      const falla = e => { console.warn('[inicio] no se pudo abrir:', e); window.AO_SIN_RED?.(); };
      const usa = c => { cara = c; c.refresca(); const q = cola; cola = []; for (const [m, a] of q) cara[m](...a); };
      const enFoto = e => { console.warn('[inicio] sin 3D, sale la foto:', e); try { usa(window.AO_INICIO.foto(api)); } catch (x) { falla(x); } };
      window.AO_THREE = window.AO_THREE || threeCompartido();
      const s = document.createElement('script'); s.src = 'inicio.js?v=' + (typeof __AO_INICIO_VERSION__ === 'string' ? __AO_INICIO_VERSION__ : 'dev');
      s.onerror = () => falla(new Error('no llegó inicio.js'));
      s.onload = () => { if (con3d()) window.AO_INICIO.arranca(api).then(usa).catch(enFoto); else enFoto('esta computadora no tiene WebGL2'); };
      document.head.append(s);
    },
  };
  return ini;
}
