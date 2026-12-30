// Versión móvil (25 oct 2026) — EL ARMAZÓN de la versión móvil: cabecera compacta, barra de pestañas inferior, hojas, avisos y las
// vistas que se le registran. Es una versión PROPIA para teléfonos (≤ 820 px), no la de escritorio encogida: la página la trae bajo
// demanda (dist/movil.js, src/movil-carga.js) y la de escritorio no cambia. Las reglas del diseño están en CLAUDE.md → «La versión móvil».
//
// ─── API PARA PORTAR UNA VISTA ───────────────────────────────────────────────────────────────────────────────────────────────────
//   shell.registrarVista({
//     id: 'cerebro',              único; si coincide con una entrada de escritorio (escritorio.js) la REEMPLAZA
//     titulo: 'Cerebro',          lo que dice la cabecera (o una función)
//     icono: 'cerebro',           nombre de ui.js → ICONOS (o añade uno)
//     grupo: 'tab' | 'mas' | 'oculta',   'tab' solo las cinco de la barra; 'mas' tiene su fila en Ajustes; 'oculta' se abre con navegar()
//     texto: 'Tus notas',         (grupo 'mas') la línea gris bajo el nombre
//     montar(el, ctx),            una vez, la primera vez que se abre; `el` es un <section> vacío que tú llenas
//     alMostrar(el, ctx, params), cada vez que se ve (refresca aquí)         alOcultar(el, ctx)      al irse
//   })
//   ctx (el mismo objeto en toda tu vista):
//     ctx.api(ruta, { method, body }) → JSON       fetch con la sesión; errores en palabras; 401 recarga; marca «sin conexión»
//     ctx.store                                    { st: { tareas, rutinas, status }, refrescar(), alCambiar(fn), aprobaciones }
//     ctx.hoja({ titulo, cuerpo, acciones, lleno, alCerrar }) → h      hoja inferior (arrastrable; «atrás» la cierra)
//     ctx.confirmar({ titulo, texto, ok, peligro }) → Promise<boolean>
//     ctx.toast(texto, { accion: 'Deshacer', alAccion, ms })          aviso abajo, sobre la barra de pestañas
//     ctx.navegar(id, params) · ctx.volver()                           ir a otra vista (las 'tab' cambian de pestaña; el resto es una pantalla con «atrás»)
//     ctx.escritorio(id)                                               abre una vista de escritorio en el contenedor con «Volver»
//     ctx.cabecera({ titulo, acciones: [{ icono, etiqueta, alTocar }] })   cambia el título y los botones de la derecha de TU vista
//     ctx.tirar(scroller, fn)                                          tirar hacia abajo para refrescar (fn → Promise)
//     ctx.contexto(fn) · ctx.viendo()                                  una vista dice qué está mirando ({view, kind, id, label}); Dimitri lo lee para su chip «Viendo»
//     ctx.esc · ctx.svg · ctx.vacio · ctx.esqueleto · ctx.falla         (ui.js)
// Reglas: objetivos ≥ 44 px, campos ≥ 16 px, nada de :hover, solo clases `mv-*`, colores de las variables `--mv-*` (claro y oscuro).
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
import { LOGO_SEDA } from '../logo-seda.js';
import { pintarTema } from '../tema-estudio.js';
import { TABS, SUELTAS, RAIZ, leerHash, aHash, pestanaDe, crearPila, esGestoVolver, tiraRefrescar } from './nav.js';
import { crearHojas } from './hoja.js';
import { crearApi, crearStore } from './datos.js';
import { ESCRITORIO, GRUPOS } from './escritorio.js';
import { esc, svg, vacio, esqueleto, falla, html } from './ui.js';
import { MARCA, crearDerecha } from './cabecera-inicio.js';

export function crearShell() {
  const registro = new Map(), pila = crearPila();
  let derecha = null, tab = RAIZ, pantalla = null, enlinea = true, raiz = null, hojas = null, store = null, api = null, activo = false;
  const cab = new Map(); // id de vista → { titulo, acciones } que puso la vista
  const prov = new Map(); let previa = null; // id de vista → () => { view, label, kind, id } (lo que está mirando, para el chip «Viendo» de Dimitri) · la última vista que se vio antes de Dimitri
  const refs = {};

  const $ = s => raiz.querySelector(s);
  // ---- el armazón del DOM ----
  function construir() {
    raiz = document.createElement('div'); raiz.id = 'mvRoot'; raiz.setAttribute('data-shell', '');
    raiz.innerHTML = `
      <header class="mv-bar" role="banner">
        <button type="button" class="mv-ic mv-atras" aria-label="Volver" hidden>${svg('atras')}</button>
        <div class="mv-marca" aria-hidden="true">${MARCA}</div>
        <h1 class="mv-titulo" id="mvTitulo">Inicio</h1>
        <div class="mv-bar-der">
          <span class="mv-conex" role="status" hidden>Sin conexión</span>
          <span class="mv-acc" id="mvAcc"></span>
          <button type="button" class="mv-ic mv-buscar" aria-label="Buscar en la oficina">${svg('buscar')}</button>
          <span class="mv-yo-grupo"></span>
          <button type="button" class="mv-pend" id="mvAprob" hidden></button>
        </div>
      </header>
      <main class="mv-main" id="mvMain" tabindex="-1"></main>
      <nav class="mv-tabs" aria-label="Secciones">${TABS.map(t => `<button type="button" class="mv-tab" data-tab="${t.id}" aria-current="false">${svg(t.id)}<span>${esc(t.titulo)}</span><i class="mv-punto" hidden></i></button>`).join('')}</nav>
      <div class="mv-toasts" aria-live="polite" role="status"></div>`;
    document.body.append(raiz);
    refs.main = $('#mvMain'); refs.titulo = $('#mvTitulo'); refs.atras = $('.mv-atras'); refs.aprob = $('#mvAprob'); refs.acc = $('#mvAcc'); refs.conex = $('.mv-conex'); refs.toasts = $('.mv-toasts');
    refs.atras.addEventListener('click', volver);
    derecha = crearDerecha({ caja: $('.mv-yo-grupo'), antes: $('.mv-bar-der'), store, ctx: ctxDe(RAIZ), navegar, tiene: id => registro.has(id) });
    refs.aprob.addEventListener('click', () => navegar('aprobaciones'));
    $('.mv-buscar').addEventListener('click', () => (registro.has('buscar') ? navegar('buscar') : abrirEscritorio('buscar')));
    $('.mv-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) irPestana(b.dataset.tab); });
    refs.acc.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const c = cab.get(pantalla || tab); c?.acciones?.[+b.dataset.i]?.alTocar?.(b); });
  }

  // ---- el historial: cada capa abierta (hoja, pantalla, contenedor de escritorio) es una entrada; «atrás» cierra la de arriba ----
  // `history.back()` y `history.go()` llegan TARDE (en otro turno). Mientras se viaja, una capa nueva se abre en pantalla pero su entrada se apunta al
  // llegar: antes, abrir algo justo al cerrar otra cosa lo cerraba solo («Ver la tarea completa» dejaba en la lista, sin la tarea).
  let viaje = null;
  const quitarCapa = capa => { if (pila.quitar(capa)) capa.destruir(); };
  const apuntar = n => { try { history.pushState({ mv: n }, '', location.href); } catch { /* sin historial */ } };
  function viajar(pasos, capa, repaso = false) { viaje = { capa, repaso, reloj: setTimeout(llegar, 350) }; try { history.go(-pasos); } catch { llegar(); } }
  function llegar() {
    if (!viaje) return; const { capa, reloj, repaso } = viaje; clearTimeout(reloj); viaje = null;
    if (capa) quitarCapa(capa);
    const sobran = (Number(history.state?.mv) || 0) - pila.todas().filter(c => !c.enCola).length; // algo más se cerró durante el viaje: su entrada también se va (una vez)
    if (sobran > 0 && !repaso) { viajar(sobran, null, true); pintar(); return; }
    pila.todas().forEach((c, i) => { if (c.enCola) { c.enCola = false; apuntar(i + 1); } });
    pintar();
  }
  function empujar(capa) { pila.push(capa); if (viaje) capa.enCola = true; else apuntar(pila.largo); pintar(); }
  function soltar(capa) {
    if (viaje || capa !== pila.cima()) { quitarCapa(capa); pintar(); return; }
    viajar(1, capa);
  }
  function alPopState(e) {
    if (viaje) return llegar();
    const n = (e.state && e.state.mv) || 0;
    while (pila.largo > n) pila.pop().destruir();
    pintar();
  }
  function cerrarTodas() { const n = pila.todas().filter(c => !c.enCola).length; while (pila.largo) pila.pop().destruir(); if (n && !viaje) viajar(n); }

  /** Un panel que no es del armazón (la campanita y el chat del equipo, en la nube) como una capa más: el «atrás» del teléfono lo cierra a él y no la app.
   *  `alCerrar` corre si se va por «atrás»; `soltar()` se llama cuando el panel ya se cerró solo (su ✕) y solo ajusta el historial. */
  function capaExterna(alCerrar) {
    let fuera = false; const capa = { tipo: 'externa', destruir() { if (!fuera) { fuera = true; alCerrar(); } } };
    empujar(capa); return { soltar() { if (!fuera) { fuera = true; soltar(capa); } } };
  }

  // ---- las vistas ----
  function registrarVista(def) { if (!def || !def.id) throw new Error('registrarVista: falta el id'); registro.set(def.id, { def, el: null, ctx: null, montada: false }); }
  const reemplazadas = () => new Set([...registro.keys()]);
  const entradasEscritorio = () => ESCRITORIO.filter(x => !reemplazadas().has(x.id));

  function ctxDe(id) {
    const ctx = {
      id, api, store, esc, svg, vacio, esqueleto, falla, html,
      hoja: o => hojas.abrir(o), confirmar: o => hojas.confirmar(o), toast, navegar, volver, escritorio: abrirEscritorio,
      cabecera: o => { cab.set(id, { ...(cab.get(id) || {}), ...o }); if ((pantalla || tab) === id) pintarCabecera(); },
      tirar: tirarParaRefrescar,
      contexto: fn => { prov.set(id, fn); },   // la vista dice qué está mirando: { view, label, kind?, id? } (los nombres de view son los de la oficina: tareas, cal, contenido…)
      viendo: () => viendo(),                   // lo que se miraba antes de abrir esta vista (Dimitri lo usa): o null
      el: () => registro.get(id)?.el,
    };
    return ctx;
  }
  function montar(id) {
    const r = registro.get(id); if (!r) return null;
    if (!r.montada) {
      r.el = document.createElement('section'); r.el.className = 'mv-vista'; r.el.dataset.vista = id; r.el.hidden = true;
      r.el.setAttribute('aria-label', typeof r.def.titulo === 'function' ? r.def.titulo() : r.def.titulo || id);
      refs.main.append(r.el); r.ctx = ctxDe(id); r.montada = true;
      try { r.def.montar?.(r.el, r.ctx); } catch (e) { console.error(e); r.el.innerHTML = falla('Esta pantalla no pudo abrirse: ' + e.message); }
    }
    return r;
  }

  const DE_ESCRITORIO = { calendario: 'cal', cerebro: 'brain', estudio: 'studio' };
  function viendo() {
    const id = previa; if (!id || id === 'inicio' || id === 'aprobaciones') return null;
    const f = prov.get(id); if (f) { try { const c = f(); if (c && c.view) return c; } catch { /* sin contexto */ } }
    const nombre = id.startsWith('esc:') ? id.slice(4) : id, t = id.startsWith('esc:') ? ESCRITORIO.find(x => x.id === nombre)?.titulo : (() => { const r = registro.get(id); return typeof r?.def.titulo === 'function' ? r.def.titulo() : r?.def.titulo; })();
    return t ? { view: DE_ESCRITORIO[nombre] || nombre, label: t, kind: null } : null;
  }
  /** La pantalla nueva entra: de la derecha si se baja un nivel, de la izquierda si se vuelve y con un fundido entre pestañas (nada con «reducir movimiento»). */
  let hondo = null;
  function entrar(el) {
    const ahora = pila.todas().filter(c => c.tipo === 'pantalla').length, clase = hondo == null ? '' : ahora > hondo ? 'mv-entra' : ahora < hondo ? 'mv-vuelve' : 'mv-funde';
    hondo = ahora; el.classList.remove('mv-entra', 'mv-vuelve', 'mv-funde'); if (!clase || raiz.classList.contains('mv-dim3d')) return; // el acercamiento a Dimitri ya es el paso de una a otra
    el.classList.add(clase); el.addEventListener('animationend', e => { if (e.target === el) el.classList.remove(clase); }, { once: true });
  }
  /** La franja de la hora y lo que rodea a la página llevan el color de la pantalla que se ve (29 dic 2026). */
  let mirando = false;
  function marco() {
    const m = raiz && document.querySelector('meta[name="theme-color"]'); if (!m) return;
    if (!mirando) { mirando = true; new MutationObserver(marco).observe(document.body, { attributes: true, attributeFilter: ['class'] }); if (navigator.standalone) document.documentElement.classList.add('mv-ios'); } // instalada en un iPhone, la hora va siempre en blanco
    const c = document.body.classList.contains('movil') ? getComputedStyle(raiz.querySelector('.mv-main')).getPropertyValue('--mv-bg').trim() : '';
    m.content = c ? '#050607' : '#F7F7F6'; document.documentElement.style.background = c && '#050607'; document.body.style.background = c; // en el teléfono la franja de la hora es oscura en TODAS las pantallas (30 dic 2026)
  }
  let ultima = null;
  function pintar() {
    if (!raiz) return;
    const id = pantalla || tab, fondo = pila.fondo(), enEsc = fondo?.tipo === 'escritorio';
    document.body.classList.toggle('mv-esc', enEsc);
    if (enEsc) previa = 'esc:' + fondo.item.id; else if (id !== 'dimitri') previa = id;
    document.body.classList.toggle('mv-ventana', enEsc && !!fondo.item.ventana);
    document.body.classList.toggle('mv-estudio', !enEsc && id === 'estudio'); pintarTema();
    if (!enEsc) {
      const r = montar(id);
      if (r) {
        for (const o of registro.values()) if (o.montada && o !== r && !o.el.hidden) { o.el.hidden = true; o.def.alOcultar?.(o.el, o.ctx); }
        const nueva = r.el.hidden; r.el.hidden = false;
        if (nueva) entrar(r.el);
        const mostrar = nueva || ultima !== id; ultima = id;
        if (mostrar) { const p = params; params = {}; r.def.alMostrar?.(r.el, r.ctx, p); } // los params valen UNA vez: al volver de otra pantalla no se repite lo que se pidió al entrar (se reabría la tarea, el borrador o la sección)
      } else ultima = id;
    } else {
      for (const o of registro.values()) if (o.montada && !o.el.hidden) { o.el.hidden = true; o.def.alOcultar?.(o.el, o.ctx); }
      ultima = null;
    }
    raiz.dataset.zona = enEsc ? fondo.item.id : id; // el tono de cada zona (src/css/movil-marca.css)
    pintarCabecera(); marco();
    for (const b of raiz.querySelectorAll('.mv-tab')) { const on = b.dataset.tab === (enEsc ? RAIZ : pestanaDe(id)); b.setAttribute('aria-current', on ? 'page' : 'false'); b.classList.toggle('on', on); }
  }
  let params = {};
  function pintarCabecera() {
    const fondo = pila.fondo(), enEsc = fondo?.tipo === 'escritorio', id = pantalla || tab, r = registro.get(id), c = cab.get(id) || {};
    const t = enEsc ? fondo.item.titulo : c.titulo || (typeof r?.def.titulo === 'function' ? r.def.titulo() : r?.def.titulo) || 'Agents Office';
    refs.titulo.textContent = t;
    refs.atras.hidden = !(enEsc || pantalla); refs.atras.setAttribute('aria-label', 'Volver');
    refs.acc.innerHTML = enEsc ? '' : (c.acciones || []).map((a, i) => `<button type="button" class="mv-ic" data-i="${i}" aria-label="${esc(a.etiqueta)}">${svg(a.icono)}${a.punto ? '<i class="mv-ic-punto" aria-hidden="true"></i>' : ''}</button>`).join('');
    const n = store ? store.aprobaciones.length : 0;
    refs.aprob.hidden = !n || id === RAIZ || id === 'aprobaciones' || (enEsc && fondo.item.ventana); refs.aprob.innerHTML = `${svg('alerta')}<b>${n}</b>`; refs.aprob.setAttribute('aria-label', `${n} ${n === 1 ? 'espera' : 'esperan'} tu visto bueno. Abrir`);
    // marca, lupa, campana y fotos solo en Inicio: en las demás pantallas la cabecera es del título y de lo suyo
    raiz.classList.toggle('en-inicio', !enEsc && id === RAIZ); derecha?.pintar();
    const punto = raiz.querySelector('[data-tab="inicio"] .mv-punto'); if (punto) { punto.hidden = !n; punto.textContent = n > 9 ? '9+' : n || ''; }
  }

  // ---- navegar ----
  function irPestana(id) {
    if (pila.largo) cerrarTodas();
    pantalla = null; params = {};
    if (id === tab) registro.get(id)?.el?.querySelector('.mv-scroll')?.scrollTo?.({ top: 0, behavior: 'smooth' });
    tab = id; ultima = null; sinHash(); pintar();
  }
  function navegar(id, p = {}) {
    const r = registro.get(id) || (id === 'aprobaciones' ? null : null); if (!r) { toast('Esa pantalla aún no está en la versión móvil.'); return; }
    const paramsAntes = params; params = p || {};
    if (TABS.some(t => t.id === id)) { if (pila.largo) cerrarTodas(); pantalla = null; tab = id; ultima = null; sinHash(); pintar(); return; }
    if (pantalla === id) { ultima = null; pintar(); return; }
    const previa = pantalla; pantalla = id; ultima = null;
    empujar({ tipo: 'pantalla', id, destruir() { if (pantalla === id) pantalla = previa; ultima = null; } });
  }
  function sinHash() { try { history.replaceState(history.state, '', aHash(pantalla || tab)); } catch {} }
  function volver() {
    if (pila.largo) return soltar(pila.cima());
    if (tab !== RAIZ) irPestana(RAIZ);
  }

  // ---- el contenedor de escritorio ----
  function abrirEscritorio(id) {
    if (registro.has(id)) return navegar(id); // 25 oct 2026: una vista móvil con el MISMO id reemplaza a la de escritorio también cuando otro la pide por su id (Inicio → Estado, Buscar…)
    const item = ESCRITORIO.find(x => x.id === id); if (!item) { toast('No encuentro esa vista.'); return; }
    if (pila.cima()?.tipo === 'escritorio') return;
    let visto = false, quedo = null;
    const capa = {
      tipo: 'escritorio', item,
      destruir() { clearInterval(quedo); try { if (item.abierta()) item.cerrar(); } catch {} document.body.classList.remove('mv-esc', 'mv-ventana'); },
    };
    empujar(capa);
    try { item.abrir(); } catch (e) { console.error(e); }
    const desde = Date.now();
    quedo = setInterval(() => { // si la vista se cierra por dentro (su ✕, un Esc), el contenedor se va con ella
      let abierta = false; try { abierta = item.abierta(); } catch {}
      if (abierta) visto = true; else if ((visto && Date.now() - desde > 600) || Date.now() - desde > 6000) { clearInterval(quedo); if (pila.cima() === capa) soltar(capa); }
    }, 350);
  }

  // ---- avisos ----
  function toast(texto, { accion, alAccion, ms = 4000 } = {}) {
    const t = document.createElement('div'); t.className = 'mv-toast';
    t.innerHTML = `<span>${esc(texto)}</span>${accion ? `<button type="button" class="mv-toast-b">${esc(accion)}</button>` : ''}`;
    const quita = () => { t.classList.add('saliendo'); setTimeout(() => t.remove(), 180); };
    t.querySelector('button')?.addEventListener('click', () => { quita(); alAccion?.(); });
    while (refs.toasts.children.length >= 2) refs.toasts.firstChild.remove(); // como mucho dos a la vez: el más viejo se va
    refs.toasts.style.setProperty('--mv-sobre', altoDeAbajo() + 'px');
    refs.toasts.append(t); setTimeout(quita, accion ? Math.max(ms, 6500) : ms); deslizarFuera(t, quita);
    return { quitar: quita };
  }
  /** Lo que ocupa abajo la pantalla de ahora (el campo de añadir, el de escribir, el botón «+»): el aviso sale por encima y no lo tapa. */
  function altoDeAbajo() {
    const v = registro.get(pantalla || tab)?.el; if (!v || document.body.classList.contains('mv-esc')) return 0;
    const fondo = refs.main.getBoundingClientRect().bottom; let alto = 0;
    for (const n of v.querySelectorAll('.mv-anadir, .mv-compone, .mv-fab, .mv-selbar, .mv-guardar')) {
      const r = n.getBoundingClientRect(); if (r.height && fondo - r.bottom < 24) alto = Math.max(alto, fondo - r.top);
    }
    return Math.round(alto);
  }
  function deslizarFuera(t, quita) {
    let x0 = null, dx = 0;
    t.addEventListener('pointerdown', e => { if (!e.target.closest('button')) { x0 = e.clientX; dx = 0; try { t.setPointerCapture(e.pointerId); } catch { /* sin captura */ } } });
    t.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; t.style.transform = `translateX(${dx}px)`; });
    const fin = () => { if (x0 == null) return; x0 = null; if (Math.abs(dx) > 60) quita(); else t.style.transform = ''; };
    t.addEventListener('pointerup', fin); t.addEventListener('pointercancel', fin);
  }

  // ---- tirar para refrescar ----
  // (29 dic 2026) sin círculo de carga: los hilos del logo asoman y laten mientras se vuelve a leer. En Inicio no hay nada que tirar: ahí se arrastra a Dimitri.
  function tirarParaRefrescar(sc, fn) {
    let y0 = null, dy = 0, pidiendo = false;
    const ind = document.createElement('div'); ind.className = 'mv-tirar'; ind.setAttribute('aria-hidden', 'true'); ind.innerHTML = LOGO_SEDA; sc.prepend(ind);
    sc.addEventListener('touchstart', e => { y0 = sc.scrollTop <= 0 && !pidiendo ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    sc.addEventListener('touchmove', e => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy > 0) { ind.style.height = Math.min(64, dy / 2) + 'px'; ind.classList.toggle('lista', tiraRefrescar({ dy, scrollTop: sc.scrollTop })); } }, { passive: true });
    sc.addEventListener('touchend', async () => {
      if (y0 == null) return; const va = tiraRefrescar({ dy, scrollTop: sc.scrollTop }); y0 = null;
      if (!va) { ind.style.height = '0'; ind.classList.remove('lista'); return; }
      pidiendo = true; ind.classList.add('girando'); ind.style.height = '44px';
      try { await fn(); } catch {} pidiendo = false; ind.classList.remove('girando', 'lista'); ind.style.height = '0';
    });
    return ind;
  }

  // ---- el botón «+» se aparta al bajar por una lista (tapaba la última fila) y vuelve al subir ----
  function apartarMas() {
    let de = null, y = 0;
    raiz.addEventListener('scroll', e => {
      const sc = e.target; if (!(sc instanceof Element) || !sc.matches('.mv-scroll')) return;
      const fab = (sc.closest('.mv-vista') || sc.parentElement)?.querySelector('.mv-fab'); if (!fab) return;
      if (sc !== de) { de = sc; y = sc.scrollTop; return; }
      const d = sc.scrollTop - y; if (Math.abs(d) < 8) return;
      y = sc.scrollTop; fab.classList.toggle('fuera', d > 0 && y > 60);
    }, { capture: true, passive: true });
  }

  // ---- la ventana visible: el teclado del teléfono no tapa los campos ----
  function vistaVisual() {
    const vv = window.visualViewport; if (!vv) return;
    const ajusta = () => {
      raiz.style.setProperty('--mv-vh', vv.height + 'px'); raiz.style.setProperty('--mv-vt', vv.offsetTop + 'px');
      document.body.style.setProperty('--vv-alto', vv.height + 'px'); document.body.style.setProperty('--vv-arriba', vv.offsetTop + 'px'); // lo que vive fuera del armazón (el chat del equipo)
      const tecla = window.innerHeight - vv.height > 140;
      document.body.classList.toggle('mv-teclado', tecla);
      if (tecla && document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) setTimeout(() => document.activeElement?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 60);
    };
    vv.addEventListener('resize', ajusta); vv.addEventListener('scroll', ajusta); ajusta();
  }

  // ---- gesto de volver: deslizar desde el borde izquierdo ----
  function gestoBorde() {
    let x0 = null, y0 = 0;
    raiz.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX <= 24 ? t.clientX : null; y0 = t.clientY; }, { passive: true });
    raiz.addEventListener('touchend', e => { if (x0 == null) return; const t = e.changedTouches[0]; const ok = esGestoVolver({ x0, dx: t.clientX - x0, dy: t.clientY - y0 }); x0 = null; if (ok && (pila.largo || pantalla)) volver(); }, { passive: true });
  }

  function conexion(ok) { if (ok === enlinea) return; enlinea = ok; if (refs.conex) refs.conex.hidden = ok; raiz?.classList.toggle('sin-red', !ok); }

  // ---- encender y apagar ----
  function iniciar() {
    if (activo) return; activo = true;
    api = crearApi({ alConexion: conexion });
    store = crearStore(api); store.alCambiar(() => pintarCabecera());
    construir();
    hojas = crearHojas({ raiz, empujar, soltar, inertes: () => [$('.mv-bar'), refs.main, $('.mv-tabs')] });
    document.body.classList.add('movil');
    const mv = document.querySelector('meta[name=viewport]'); if (mv && !/viewport-fit/.test(mv.content)) { mv.dataset.antes = mv.content; mv.content += ', viewport-fit=cover'; } // el contenido llega al borde y env(safe-area-inset-*) deja sitio a la muesca
    addEventListener('popstate', alPopState);
    try { history.replaceState({ mv: 0 }, '', location.href); } catch {}
    const h = leerHash(location.hash), suelta = SUELTAS.includes(h.vista); tab = suelta ? RAIZ : h.vista; params = suelta ? {} : h.params;
    vistaVisual(); apartarMas(); gestoBorde(); store.iniciar(); if (suelta) sinHash(); pintar();
    if (suelta) navegar(h.vista, h.params); // un aviso o un enlace abre su pantalla encima del inicio: «atrás» lleva al inicio
    addEventListener('online', () => conexion(true)); addEventListener('offline', () => conexion(false));
  }
  function apagar() {
    if (!activo) return; activo = false; cerrarTodas(); store?.detener(); removeEventListener('popstate', alPopState);
    for (const r of registro.values()) { if (r.montada) { r.def.desmontar?.(r.el, r.ctx); r.el.remove(); r.montada = false; r.el = null; } }
    const mv = document.querySelector('meta[name=viewport][data-antes]'); if (mv) { mv.content = mv.dataset.antes; delete mv.dataset.antes; }
    derecha?.quitar(); derecha = null; raiz?.remove(); raiz = null; hojas = null; document.body.classList.remove('movil', 'mv-esc', 'mv-ventana', 'mv-teclado', 'mv-estudio'); pintarTema(); pantalla = null; tab = RAIZ; ultima = null;
  }
  return {
    registrarVista, iniciar, apagar, capaExterna, navegar, volver, abrirEscritorio, toast, entradasEscritorio, GRUPOS,
    get activo() { return activo; }, get raiz() { return raiz; }, get ctx() { return { api, store, hoja: o => hojas.abrir(o) }; },
    vistas: () => [...registro.values()].map(r => r.def), actual: () => pantalla || tab, pila,
    refrescarCabecera: pintarCabecera, viendo,
  };
}
