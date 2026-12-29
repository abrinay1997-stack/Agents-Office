// ESTUDIO EN EL TELÉFONO (29 dic 2026, pedido de Abrinay): es EL MISMO Estudio de la computadora (src/studio.js), no una copia. Aquí solo se abre y se
// cierra, se ponen sus cuatro iconos en la cabecera (Filtrar, Carpetas, Importar, Más) y el «atrás» cierra lo que tenga encima. Cómo se ve en el teléfono
// está en src/css/estudio-z-telefono.css y en `telefono()` de src/studio.js. El aviso de precio antes de generar es, por eso, el mismo.
// `elegirArchivos` es la hoja para tomar imágenes de la galería desde otras pantallas (Dimitri).
import { esc, svg, vacio, esqueleto, falla } from '../ui.js';
import { ic, mediaSrc, leerDataURL } from '../b-comun.js';

export function registrar(shell) {
  shell.registrarVista({
    id: 'estudio', titulo: 'Estudio', icono: 'estudio', grupo: 'mas', sec: 'trabajo', texto: 'Imágenes, video y voz',
    montar(el, ctx) {
      const st = () => window.AO_ESTUDIO, ov = document.getElementById('studioOv');
      if (!st() || !ov) { el.innerHTML = vacio('El Estudio no está listo', 'Recarga la página y vuelve a abrirlo.'); return; }
      const abre = cual => () => st().menu(cual, { foco: false });
      ctx.cabecera({ titulo: 'Estudio', acciones: [
        { icono: 'filtro', etiqueta: 'Filtrar', alTocar: abre('filtrar') }, { icono: 'carpeta', etiqueta: 'Carpetas', alTocar: abre('carpetas') },
        { icono: 'importar', etiqueta: 'Importar', alTocar: () => st().importar() }, { icono: 'mas', etiqueta: 'Más', alTocar: abre('mas') }] });
      // lo que en la computadora abre otra ventana, aquí abre su pantalla: primero se cierra lo de encima, para que un solo «atrás» vuelva al Estudio
      const ir = (id, p) => { for (let i = 0; i < 9; i++) { const l = st().capas(); if (!l.length) break; l.pop()(); } alDia(); ctx.navegar(id, p); };
      const puentes = { toCalendar: (file, kind) => ir('crear', { medio: file, tipo: kind }), openSettings: () => ir('ajustes-seccion', { s: 'estudio' }),
        openTask: t => ir('tareas', { t }), askDimitri: files => ir('dimitri', files[0] ? { adjuntar: files[0] } : {}) };
      // «atrás»: una capa del historial por cada cosa abierta encima (la foto, un panel, lo elegido, un lote)
      let puestas = [], visible = false;
      const alDia = () => {
        if (!visible) return; const n = st().capas().length;
        while (puestas.length > n) puestas.pop().soltar();
        while (puestas.length < n) { const c = shell.capaExterna(() => { puestas = puestas.filter(x => x !== c); const l = st().capas(); if (l.length > puestas.length) l.pop()(); }); puestas.push(c); }
      };
      new MutationObserver(alDia).observe(ov, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
      el._entrar = p => {
        visible = true; st().telefono(true, puentes);
        if (p?.file || p?.q != null) dispatchEvent(new CustomEvent('ao:studio-show', { cancelable: true, detail: p.file ? { file: p.file } : { q: p.q } })); else st().open();
        if (p?.tab) st().pestana(p.tab === 'crear' ? 'gen' : 'gal');
        ctx.contexto?.(() => st().selection()); alDia();
      };
      el._salir = () => { visible = false; const l = puestas; puestas = []; for (const c of l.reverse()) c.soltar(); st().close({ quiet: true }); st().telefono(false); };
    },
    alMostrar(el, ctx, p) { el._entrar?.(p); },
    alOcultar(el) { el._salir?.(); },
    desmontar(el) { if (!el.hidden) el._salir?.(); }, // la ventana creció y se vuelve a la oficina de computadora
  });
}

/** Elegir imágenes (o videos) de la galería del Estudio, o subir una del teléfono. → Promise<string[]|null> */
export function elegirArchivos(ctx, { max = 1, titulo = 'Elegir', tipo = 'image' } = {}) {
  return new Promise(async res => {
    const sel = []; let hecho = false; const fin = v => { if (!hecho) { hecho = true; res(v); } };
    const h = ctx.hoja({ titulo, lleno: true, cuerpo: esqueleto(2), alCerrar: () => fin(null), acciones: [{ texto: 'Cancelar', alTocar: x => x.cerrar() }, { texto: 'Usar', tipo: 'primario', alTocar: x => { fin(sel.slice()); x.cerrar(); } }] });
    let items = [];
    try { const j = await ctx.api('/api/media?n=60&' + (tipo === 'video' ? 'kind=video' : 'kind=image')); items = (j.items || []).filter(i => tipo === 'video' ? i.kind === 'video' : i.kind === 'image'); } catch (e) { h.cuerpo.innerHTML = falla(e.message); return; }
    const pinta = () => { h.cuerpo.innerHTML = `<p class="mv-meta" role="status">${sel.length} de ${max} elegidas</p><input type="file" id="mvSub" class="mv-sr" accept="${tipo === 'video' ? 'video/*' : 'image/*'}"><label for="mvSub" class="mv-btn mv-etq">${ic('subir')} Subir del teléfono</label>${items.length ? `<div class="mv-grid">${items.map(i => `<button type="button" class="mv-tile${sel.includes(i.file) ? ' sel' : ''}" data-f="${esc(i.file)}" aria-pressed="${sel.includes(i.file)}" aria-label="${esc(String(i.prompt || i.file).slice(0, 60))}">${i.kind === 'video' ? `<video src="${esc(mediaSrc(i.file, i.at))}#t=0.1" muted playsinline preload="metadata"></video>` : `<img src="${esc(mediaSrc(i.file, i.at))}" alt="" loading="lazy">`}${sel.includes(i.file) ? `<span class="mv-fav">${svg('check')}</span>` : ''}</button>`).join('')}</div>` : vacio('No hay nada en el Estudio', 'Sube una foto de tu teléfono.', { icono: 'estudio' })}`; };
    pinta();
    h.cuerpo.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = b.dataset.f, i = sel.indexOf(f); if (i >= 0) sel.splice(i, 1); else if (sel.length < max) sel.push(f); else if (max === 1) { sel[0] = f; } else ctx.toast(`Como mucho ${max}.`); pinta(); });
    h.cuerpo.addEventListener('change', async e => {
      if (e.target.id !== 'mvSub') return; const f = e.target.files[0]; if (!f) return;
      try { const r = await ctx.api('/api/media/upload', { method: 'POST', body: { name: f.name || 'foto.jpg', data: await leerDataURL(f) } }); items = [r.item, ...items]; if (sel.length < max) sel.push(r.item.file); pinta(); dispatchEvent(new Event('ao:media-changed')); } catch (er) { ctx.toast('No se pudo subir: ' + er.message); }
    });
  });
}
