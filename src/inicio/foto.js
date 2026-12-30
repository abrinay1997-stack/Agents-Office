// EL RESPALDO DE LA PÁGINA DE INICIO (30 dic 2026, pedido del dueño: «la antigua no la quiero ver nunca más»). Si el 3D no puede salir, se ve la misma
// oficina en FOTO: se toca una isla para entrar, un personaje para hablarle, y todo lo demás (saludo, tareas, Dimitri, chat, ficha) es lo mismo.
// Las fotos y los sitios de cada quien salen del propio 3D: scripts/inicio-fotos.mjs.
import { Chat } from './chat.js';
import { pagina, horaDePintar, navega } from './pagina.js';
import { DEPTO, bonito } from './nombres.js';
import SITIOS from './foto-datos.json';
const COLOR = { direccion: '#E2C48D', clientes: '#6FD6D0', bukoflow: '#FDB74A', panaclaw: '#FF6A24', atelier: '#FF9BE8', patrimonio: '#5FE3A8' };

export function foto(api) {
  const raiz = document.getElementById('inicio'); raiz.querySelectorAll(':scope > :not(.ini-carga)').forEach(e => e.remove()); raiz.className = '';
  pagina(api); raiz.querySelector('canvas').remove(); raiz.classList.add('en-foto');
  const $ = s => raiz.querySelector(s), marco = document.createElement('div'); marco.className = 'ini-foto'; raiz.insertBefore(marco, $('.ini-ets'));
  $('.ini-pista').classList.remove('no');
  const av = document.createElement('div'); av.className = 'ini-aviso'; av.setAttribute('role', 'status');
  av.innerHTML = '<span>El 3D no pudo abrir. Todo lo demás funciona.</span><button type="button">Reintentar</button>'; av.lastChild.onclick = () => location.reload(); $('.ini-ui').append(av);
  let sel = null, con = null, pinta = 0; // con: el agente con quien se habla, o 'dimitri'
  const chat = new Chat($('.ini-ch'), { api, cerrar: () => calla() }); chat.cierra();
  const zona = (r, nombre, f, c = '') => { const b = document.createElement('button'), s = document.createElement('span');
    b.type = 'button'; b.className = 'zo ' + c; b.style.cssText = `left:${r[0]}%;top:${r[1]}%;width:${r[2]}%;height:${r[3]}%`; s.textContent = nombre; b.append(s); b.onclick = f; return b; };
  const nombre = k => api.depto(DEPTO[k]).name;
  function zonas() {
    marco.querySelectorAll('.zo').forEach(e => e.remove());
    if (sel) for (const [id, r] of Object.entries(SITIOS.cerca[sel])) marco.append(zona(r, api.agente(id).name, () => habla(id), 'ag'));
    else for (const [k, r] of Object.entries(SITIOS.lejos)) marco.append(k === 'dimitri' ? zona(r, api.dimitri.nombre(), () => hablaD()) : zona(r, nombre(k), () => elige(k)));
  }
  function elige(k) {
    calla(); sel = k; const n = ++pinta, im = new Image(); im.alt = ''; im.src = `/web/inicio-${k || 'oficina'}.webp`;
    const pon = () => { if (n !== pinta) return; const v = marco.querySelectorAll('img'); marco.prepend(im); v.forEach(e => { e.classList.add('va'); setTimeout(() => e.remove(), 500); }); };
    if (im.complete) pon(); else im.onload = pon;
    $('.ini-pista').textContent = k ? 'Toca a la persona con quien quieres hablar' : 'Toca un departamento para entrar';
    raiz.classList.toggle('cerca', !!k); zonas(); nav();
    if (k) { const d = api.depto(DEPTO[k]); raiz.style.setProperty('--ac', COLOR[k]); $('.card').style.setProperty('--ac', COLOR[k]); $('.card h1').textContent = bonito(d.name); $('.card p').textContent = d.frase; } else raiz.style.removeProperty('--ac');
  }
  const nav = () => navega(raiz, api, { sel, agentes: sel ? Object.keys(SITIOS.cerca[sel]).map(id => ({ id })) : [], elige, habla: g => habla(g.id) });
  /** El personaje queda grande a la izquierda y la conversación a su derecha, como en el 3D. */
  function enfoca(r, z) { marco.style.transform = r ? `translate(${(28 - (r[0] + r[2] / 2) * z).toFixed(2)}%, ${(52 - (r[1] + r[3] * .45) * z).toFixed(2)}%) scale(${z})` : ''; }
  function habla(id, pestana) {
    const k = Object.keys(SITIOS.cerca).find(x => SITIOS.cerca[x][id]); if (!k) return;
    if (sel !== k) elige(k); if (api.dimitri.abierto()) api.dimitri.cierra();
    con = id; api.panel(false); enfoca(SITIOS.cerca[k][id], 1.9); raiz.classList.add('habla'); chat.abre(id, COLOR[k], pestana);
  }
  function conDimitri() { chat.cierra(); con = 'dimitri'; if (!sel) enfoca(SITIOS.lejos.dimitri, 3); raiz.classList.add('habla'); }
  function hablaD(t) { conDimitri(); api.dimitri.abre(t); }
  function calla() { if (!con) return; const d = con === 'dimitri'; con = null; enfoca(null); raiz.classList.remove('habla'); chat.cierra(); if (d && api.dimitri.abierto()) api.dimitri.cierra(); }
  marco.addEventListener('click', e => { if (!e.target.closest('.zo')) { if (con) calla(); else if (sel) elige(null); } });
  raiz.addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (con && e.target.id === 'mIn') { e.stopPropagation(); calla(); } else if (e.target.closest('.q')) { e.stopPropagation(); e.target.blur(); } }, true);
  $('.back').onclick = () => elige(null); $('.q').onsubmit = e => { e.preventDefault(); const i = $('.q input'), t = i.value.trim(); i.value = ''; i.blur(); hablaD(t); }; $('.dv').onclick = () => hablaD();
  let visible = false, n = 0;
  const mira = () => { // con una vista encima no se enseña; el chat de Dimitri se puede abrir y cerrar desde fuera
    if (con && con !== 'dimitri' && !document.body.classList.contains('tpMin')) calla();
    const v = api.visible(); if (v !== visible) { visible = v; document.body.classList.toggle('ini-ve', v); api.tema(); if (v) horaDePintar(raiz, api); }
    if (!v) return; if (++n % 720 === 0) horaDePintar(raiz, api);
    const d = api.dimitri.abierto(); if (d && con !== 'dimitri') conDimitri(); else if (!d && con === 'dimitri') calla();
  };
  elige(null); mira(); setInterval(mira, 250); raiz.classList.add('lista');
  return { // lo mismo que la escena (cara, en escena.js)
    entra(dep, id) { if (id) return habla(id); elige(Object.keys(DEPTO).find(x => DEPTO[x] === dep) || null); },
    casa() { if (con) calla(); else elige(null); }, habla,
    refresca() { zonas(); nav(); horaDePintar(raiz, api); },
  };
}
