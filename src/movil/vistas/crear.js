// Versión móvil — PUBLICAR (rehecho el 29 dic 2026, pedido del dueño: «la foto o el video y debajo la descripción, igual que en Instagram»). Ya no
// hay pasos: todo está en UNA pantalla y es el MISMO panel de la computadora (src/pieza.js, en dist/pieza-editor.js), que en un ancho estrecho abre
// sus menús como hojas. Así las reglas, el guardado, «Mejorar» y los cinco detalles de Instagram existen una sola vez. Aquí solo vive lo del
// teléfono: elegir del Estudio, las fotos y la cámara, la hoja «¿Aprobar y programar?» y el «atrás». GUARDAR NO APRUEBA; aprobar es del dueño.
import { formatosConRedes, medidaDeItem } from '../../contenido-reglas.js';
import { mejoresDelDia, siguienteBuena, FUENTE } from '../../contenido-hora.js';
import { crearDatos } from '../../contenido-datos.js';
import { panelBajoDemanda } from '../../pieza-carga.js';
import { esc } from '../ui.js';
import { miniatura, subirArchivo, hoyYmd, sumaDias, resumenSalida, motivo } from './d-comun.js';

const PRINCIPALES = ['instagram', 'facebook'];
const POR_PAGINA = 60;

export function registrar(shell) {
  shell.registrarVista({
    id: 'crear', titulo: 'Publicar', icono: 'mas1', grupo: 'oculta',
    montar(el, ctx) {
      const S = { ajustes: {}, otras: [], cuentas: null, medidas: {}, horas: new Map(), fuente: '', vuelta: 0, saliendo: false };
      const datos = crearDatos({ served: true });
      el.innerHTML = '<p class="mv-meta pz-espera" role="status">Cargando…</p><div class="ct-panel pz-telefono" hidden></div>';
      const host = el.lastElementChild;
      const apuntar = it => { const m = it && medidaDeItem(it); if (m) S.medidas[it.file] = m; };
      async function mejorHora(redes) {
        const k = [...redes].sort().join(','); if (!S.horas.has(k)) S.horas.set(k, datos.mejorHora(redes).catch(() => null));
        const v = await S.horas.get(k); S.fuente = v?.fuente || S.fuente; return v;
      }
      /** Día y hora con que nace: la mejor hora libre (o la del día que tocaste en la agenda). */
      async function horaBuena(fecha, redes) {
        const grid = (await mejorHora(redes))?.grid || null, ahora = Date.now(), hoy = hoyYmd();
        if (fecha) { const hora = mejoresDelDia(grid, fecha, 1)[0]?.hora || '18:00'; return fecha === hoy && new Date(`${fecha}T${hora}:00`).getTime() < ahora + 15 * 60e3 ? { fecha: sumaDias(fecha, 1), hora } : { fecha, hora }; }
        const ocupadas = S.otras.filter(o => o.fecha && o.hora).map(o => new Date(`${o.fecha}T${o.hora}:00`).getTime()), s = grid ? siguienteBuena(grid, { ahora, ocupadas }) : null;
        return s ? { fecha: s.fecha, hora: s.hora } : { fecha: sumaDias(hoy, 1), hora: '18:00' };
      }
      const cuentaBase = () => Object.fromEntries((S.cuentas?.cuentas || []).filter(c => c.id === S.cuentas.porDefecto?.[c.red]).map(c => [c.red, { nombre: c.nombre, usuario: c.usuario || '', foto: c.foto || '' }]));

      /** La galería del Estudio en una hoja: se tocan las que quieres, en el orden en que salen, y «Agregar». */
      function pickMedia(actuales = []) {
        return new Promise(ok => {
          const sel = []; let antes = 0, listo = false;
          const h = ctx.hoja({ titulo: 'Del Estudio', lleno: true, alCerrar: () => ok(listo ? sel : []), cuerpo: '<div class="md-gal grande" data-g role="group" aria-label="Galería del Estudio"></div><button type="button" class="mv-btn" data-mas hidden>Ver más</button><p class="mv-meta" data-estado role="status">Cargando…</p>',
            acciones: [{ texto: 'Agregar', tipo: 'primario', alTocar: x => { listo = true; x.cerrar(); } }] });
          const g = h.cuerpo.querySelector('[data-g]'), mas = h.cuerpo.querySelector('[data-mas]'), dice = h.cuerpo.querySelector('[data-estado]');
          const marcar = () => g.querySelectorAll('[data-gal]').forEach(b => { const i = sel.indexOf(b.dataset.gal), ya = actuales.includes(b.dataset.gal); b.setAttribute('aria-pressed', String(i >= 0 || ya)); b.querySelector('.md-gal-ok')?.remove(); if (i >= 0 || ya) b.insertAdjacentHTML('beforeend', `<i class="md-gal-ok" aria-hidden="true">${ya ? '✓' : i + 1}</i>`); });
          async function traer() {
            dice.textContent = 'Cargando…'; mas.hidden = true;
            try {
              const r = await ctx.api(`/api/media?n=${POR_PAGINA}${antes ? `&before=${antes}` : ''}`), its = r.items || [];
              for (const i of its) { apuntar(i); antes = i.at || antes; }
              g.insertAdjacentHTML('beforeend', its.filter(i => i.kind === 'image' || i.kind === 'video').map(i => `<button type="button" class="md-gal-b" data-gal="${esc(i.file)}" aria-pressed="false" aria-label="${esc(i.prompt || i.name || 'Archivo del Estudio')}">${miniatura(i.file, { clase: 'md-mini fill' })}</button>`).join(''));
              marcar(); mas.hidden = its.length < POR_PAGINA; dice.textContent = g.children.length ? '' : 'Todavía no hay imágenes ni videos en el Estudio.';
            } catch (e) { dice.textContent = motivo(e); mas.hidden = false; mas.textContent = 'Reintentar'; }
          }
          mas.addEventListener('click', () => { mas.textContent = 'Ver más'; traer(); });
          g.addEventListener('click', e => { const b = e.target.closest('[data-gal]'); if (!b || actuales.includes(b.dataset.gal)) return; const i = sel.indexOf(b.dataset.gal); if (i >= 0) sel.splice(i, 1); else sel.push(b.dataset.gal); marcar(); });
          traer();
        });
      }
      const telefono = {
        subir: f => subirArchivo(ctx.api, f),
        confirmar: p => ctx.confirmar({ titulo: '¿Aprobar y programar?', texto: `${(p.texto || p.titulo || '').slice(0, 80) || 'Sin texto'}\n${resumenSalida(p)}\nSale a su hora. Antes puedes quitarla de la cola.`, ok: 'Aprobar' }),
      };
      async function alCambiar(p, que = {}) {
        if (que.eliminar) {
          if (!p?.id) return;
          try { await datos.remove(p.id); ctx.toast('Publicación a la papelera.'); } catch (e) { ctx.toast('No la pude eliminar: ' + motivo(e)); }
          return;
        }
        if (que.cerrada && !S.saliendo) { S.saliendo = true; if (p?.id && p.estado === 'borrador') ctx.toast('Guardada como borrador. No sale hasta que la apruebes.'); ctx.volver(); }
      }
      const panel = panelBajoDemanda({ host, datos, esc, telefono, pickMedia, apuntar, mejorHora, onChange: alCambiar, note: t => ctx.toast(t),
        fuenteHora: () => FUENTE[S.fuente] || '', zona: () => S.ajustes.zona || null, otras: () => S.otras, cuenta: cuentaBase, cuentasMeta: () => S.cuentas, medidaDe: id => S.medidas[id] || null,
        redesUsadas: () => (S.ajustes.redes?.length ? S.ajustes.redes : PRINCIPALES), openSettings: () => ctx.escritorio('ajustes') });

      async function iniciar({ id = '', fecha = '', medio = '', tipo = '' } = {}) {
        const v = ++S.vuelta; S.saliendo = false; S.horas.clear(); panel.precargar();
        const [lista, cu, una] = await Promise.allSettled([datos.list({ desde: sumaDias(hoyYmd(), -1), hasta: sumaDias(hoyYmd(), 60) }), datos.cuentas(), id ? ctx.api(`/api/contenido/piezas/${encodeURIComponent(id)}`) : null]);
        if (v !== S.vuelta) return;
        if (lista.status === 'fulfilled') { S.ajustes = lista.value.ajustes || {}; S.otras = lista.value.piezas || []; }
        if (cu.status === 'fulfilled') S.cuentas = cu.value;
        if (id && una.status === 'rejected') { ctx.toast(motivo(una.reason)); ctx.volver(); return; }
        let p;
        if (id) p = una.value.pieza;
        else { const redes = (S.ajustes.redes?.length ? S.ajustes.redes : PRINCIPALES).slice(0, 4), h = await horaBuena(fecha, redes); if (v !== S.vuelta) return; const formato = tipo === 'video' ? 'reel' : 'post'; p = { ...h, redes, formato, ...formatosConRedes({ formato, redes: [] }, redes), ...(medio ? { medios: [medio] } : {}) }; }
        await panel.open(p);
      }
      el._iniciar = iniciar;
      el._salir = () => { S.vuelta++; if (S.saliendo) return; S.saliendo = true; panel.close({ quiet: true }); };
    },
    alMostrar(el, ctx, params) { document.body.classList.add('mv-inmersivo', 'mv-publicar'); ctx.cabecera({ titulo: 'Publicar', acciones: [] }); el._iniciar?.(params || {}); },
    alOcultar(el) { document.body.classList.remove('mv-inmersivo', 'mv-publicar'); el._salir?.(); },
  });
}
