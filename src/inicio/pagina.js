// Lo que va encima de la escena: saludo, lo tuyo de hoy, la frase del departamento, la barra de Dimitri y el sitio de la conversación.
import { DEPTO, bonito, saludo, resumenTareas } from './nombres.js';
const ic = d => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

/** Llena #inicio (lo crea src/inicio-carga.js con la línea de carga). */
export function pagina(api) {
  const raiz = document.getElementById('inicio'), D = api.dimitri.nombre(), Dim = bonito(D);
  raiz.insertAdjacentHTML('beforeend', `<canvas aria-hidden="true"></canvas><div class="ini-ets" aria-hidden="true"></div><div class="ini-lla"></div>
<div class="ini-ui"><div class="sal"><div class="f"></div><h1></h1></div>
<button type="button" class="tar" hidden><u></u><span><b></b><small></small></span></button>
<div class="card"><button type="button" class="back">${ic('M19 12H5M11 18l-6-6 6-6')}Toda la oficina</button><h1></h1><p></p></div>
<div class="ini-pista">Arrastra para girar, usa la rueda para acercar y toca un departamento para entrar</div>
<nav class="ini-nav" aria-label="Departamentos"></nav>
<form class="q"><button type="button" class="dv"></button><input autocomplete="off"><button class="go" aria-label="Enviar">${ic('M12 19V5M6 11l6-6 6 6')}</button></form>
<section class="ini-ch" aria-label="Conversación" inert><h2></h2><div class="cab"><span class="pu"></span><button class="sw" type="button">Ficha</button><button class="x" type="button">Cerrar</button></div><div class="pide" hidden></div><div class="cu"><div class="co"></div><div class="fi"></div></div></section></div>`);
  const dv = raiz.querySelector('.dv'), i = raiz.querySelector('.q input');
  dv.textContent = D.charAt(0); dv.setAttribute('aria-label', `Hablar con ${Dim}`); i.placeholder = `Dile a ${Dim} qué necesitas`; i.setAttribute('aria-label', i.placeholder);
  raiz.querySelector('.tar').onclick = () => api.misTareas();
  try { if (localStorage.getItem('ao.inicio.pista')) raiz.querySelector('.ini-pista').classList.add('no'); } catch {}
  return raiz;
}

/** Los departamentos (y, dentro de uno, sus agentes) como botones: no se ven, pero el teclado y los lectores de pantalla los usan; con el foco aparecen. */
export function navega(raiz, api, { sel, agentes, elige, habla }) {
  const n = raiz.querySelector('.ini-nav'), b = (t, f) => { const e = document.createElement('button'); e.type = 'button'; e.textContent = t; e.onclick = f; return e; };
  const dentro = n.contains(document.activeElement);
  n.replaceChildren(...(sel ? [b('Toda la oficina', () => elige(null)), ...agentes.map(g => b(`Hablar con ${api.agente(g.id).name}`, () => habla(g)))] : Object.entries(DEPTO).map(([k, d]) => b(bonito(api.depto(d).name), () => elige(k)))));
  if (dentro) n.firstChild.focus({ preventScroll: true });
}

/** El saludo, la fecha y lo tuyo de hoy: al volver a la oficina y cada pocos minutos. */
export async function horaDePintar(raiz, api, alLeer) {
  const s = saludo(new Date(), api.nombre()); raiz.querySelector('.sal .f').textContent = s.fecha; raiz.querySelector('.sal h1').textContent = s.saludo;
  const t = raiz.querySelector('.tar'); let r = null; try { const l = await api.mias(); r = resumenTareas(l.hoy); alLeer?.((l.todas || {}).pendientes); } catch { return; } // sin respuesta se deja lo que había
  t.hidden = !r; if (r) { t.querySelector('b').textContent = r.titulo; t.querySelector('small').textContent = r.detalle; t.setAttribute('aria-label', `${r.titulo}. ${r.detalle}. Abrir tus tareas`); }
}
