// Versión móvil — INICIO. Rehecho el 28 dic 2026 (pedido y diseño aprobado por el dueño): sin ruido, solo Dimitri y lo que pide una decisión.
//   Dimitri es el botón (../dimitri-portada.js) · «Esperan tu OK»: una y «Ver todas» · «Lo tuyo hoy»: una y «Ver más», que abre Tareas.
// Sin saludo, sin atajos, sin conectores ni avisos repetidos: lo demás tiene su pestaña, la campana, o está en Ajustes (tu foto).
// Siempre oscuro, sin tocar el tema elegido (src/css/movil-inicio.css). Todo sale del `store` compartido.
import { deLista } from '../../../tareas/dueno.mjs';
import { esc, falla, limiteTexto } from '../ui.js';
import { crearPortada } from '../dimitri-portada.js';
import { DIMITRI_QUIETO } from '../dimitri-quieto.js';

const seccion = (titulo, enlace, atr, cuerpo) => `<section class="ini-sec"><div class="ini-ti"><h2>${titulo}</h2>${enlace ? `<button type="button" class="ini-ver" ${atr}>${enlace}</button>` : ''}</div>${cuerpo}</section>`;
const nada = t => `<p class="ini-nada">${t}</p>`;

export function registrar(shell) {
  shell.registrarVista({
    id: 'inicio', titulo: 'Inicio', icono: 'inicio', grupo: 'tab',
    montar(el, ctx) {
      el.innerHTML = `<div class="mv-scroll ini-scroll"><button type="button" class="ini-dim" aria-label="Hablar con Dimitri"><img src="${DIMITRI_QUIETO}" alt="" width="320" height="320" draggable="false"></button><div class="ini-cosas" aria-live="polite"><div class="ini-den"></div></div></div>`;
      const sc = el.querySelector('.mv-scroll'), cosas = el.querySelector('.ini-den'), hueco = el.querySelector('.ini-dim'), st = ctx.store.st;
      const dim = el._dim = crearPortada({ raiz: shell.raiz, hueco, ctx: { ...ctx, lleno: () => !sc.classList.contains('ini-listo'), alSaludar: () => { saludo = true; subir(); } } }); let ultimo = '', nombres = new Map(), saludo = false;
      // La bienvenida (30 dic 2026) es UN movimiento: Dimitri ya está ahí, abre los brazos, y «Esperan tu OK» y «Lo tuyo hoy» suben, lo levantan y se los
      // hacen bajar (dim.levanta). Si el 3D no llega en 2,5 s, están puestas desde el principio, debajo del telón.
      function subir() { if (saludo && (st.cargado || st.error) && !sc.classList.contains('ini-listo')) dim.levanta(() => sc.classList.add('ini-listo'), el.querySelector('.ini-cosas')); }
      setTimeout(() => { saludo = true; subir(); }, 2500);
      ctx.store.agentes().then(l => { nombres = new Map(l.map(a => [a.id, a.name])); pintar(); }).catch(() => {});
      hueco.addEventListener('click', () => dim.tocar());
      sc.addEventListener('scroll', () => dim.mide(), { passive: true });

      function html() {
        if (!st.cargado) return st.error ? falla(st.error) : '<span class="mv-sr" role="status">Cargando…</span>';
        const ok = ctx.store.aprobaciones, hoy = deLista(st.tareas, 'hoy'), una = ok[0], t = hoy.pendientes[0], vence = t && t.limite ? limiteTexto(t.limite) : '';
        return seccion('Esperan tu OK', ok.length ? `Ver todas (${ok.length})` : '', 'data-aprob', una
            ? `<button type="button" class="ini-ok" data-aprob><span>${esc(una.title)}</span>${nombres.get(una.agent) ? `<small>${esc(nombres.get(una.agent))}</small>` : ''}</button>` : nada('Nada espera tu OK.'))
          + seccion('Lo tuyo hoy', hoy.pendientes.length ? `Ver más (${hoy.pendientes.length})` : 'Ver tareas', 'data-tareas', t
            ? `<div class="ini-tarea" data-id="${esc(t.id)}"><button type="button" class="ini-hecha" data-hecha aria-label="Marcar como hecha: ${esc(t.title)}"><i></i></button><button type="button" class="ini-t" data-abrir><span>${esc(t.title)}</span>${vence ? `<small${vence.startsWith('vencida') ? ' class="tarde"' : ''}>${esc(vence)}</small>` : ''}</button></div>`
            : nada(hoy.hechas.length ? `Todo hecho: ${hoy.hechas.length} ${hoy.hechas.length === 1 ? 'hecha' : 'hechas'} hoy.` : 'Nada pendiente.'));
      }
      function pintar() { const h = html(); if (h !== ultimo) { ultimo = h; cosas.innerHTML = h; } subir(); }

      cosas.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        if ('aprob' in b.dataset) return ctx.navegar('aprobaciones');
        if ('tareas' in b.dataset) return ctx.navegar('tareas', { l: 'hoy' });
        if (b.hasAttribute('data-reintentar')) return ctx.store.refrescar();
        const fila = b.closest('.ini-tarea'), t = fila && st.tareas.find(x => x.id === fila.dataset.id); if (!t) return;
        if ('abrir' in b.dataset) return ctx.navegar('tareas', { t: t.id });
        if (fila.classList.contains('ya')) return;
        fila.classList.add('ya'); // se ve tachada un momento antes de que llegue la siguiente
        const antes = t.state;
        try {
          await Promise.all([ctx.api(`/api/tareas/${t.id}/estado`, { method: 'POST', body: { a: 'done' } }), new Promise(r => setTimeout(r, 450))]);
          t.state = 'done'; t.doneAt = Date.now(); pintar();
          ctx.toast(`Hecha: «${t.title.slice(0, 36)}»`, { accion: 'Deshacer', alAccion: async () => { try { await ctx.api(`/api/tareas/${t.id}/estado`, { method: 'POST', body: { a: 'next' } }); } catch (er) { ctx.toast('No se pudo deshacer: ' + er.message); } ctx.store.refrescar(); } });
        } catch (er) { t.state = antes; fila.classList.remove('ya'); ctx.toast('No se pudo: ' + er.message); }
        ctx.store.refrescar();
      });
      ctx.store.alCambiar(() => { if (!el.hidden) pintar(); });
      el._pintar = pintar; pintar();
    },
    alMostrar(el, ctx) { el._pintar(); el._dim.mostrar(); ctx.store.refrescar(); },
    alOcultar(el) { el._dim.ocultar(); },
    desmontar(el) { el._dim.quitar(); },
  });
}
