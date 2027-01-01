/* El chat interno del equipo: el botón, el resumen, la lista de conversaciones y el sondeo (solo en la nube; paquete aparte, la página no crece).
   El hilo (mensajes, memoria y envío) vive en /nube-chat-hilo.js y la piel en /nube-chat.css; este archivo trae los dos. Detrás de `chat.config.activo` (apagado: no pinta nada).
   Sondeo prudente (resumen cada 60 s, el hilo abierto cada 10 s, nada con la pestaña oculta) y puesta al día en `visibilitychange`; con el socket vivo, más espaciado.
   EL PANEL SE ARMA UNA VEZ y después se pinta por partes (por `data-k`): ni la caja de escribir ni el scroll se rehacen.
   Privacidad: aquí solo se pinta lo que la API devuelve a ESTA cuenta; todo texto se escapa con esc() (nombres, canales, mensajes); fuera de la memoria
   de la página solo se guarda el id de la última conversación abierta (`ao.chat.ultimo`). */
(() => {
  'use strict';
  const N = window.AO_NUBE; if (!N || N.chat) return;
  const { api, esc } = N;
  const RESUMEN_MS = 60_000, APAGADO_MS = 300_000, RESUMEN_VIVO_MS = 180_000; // con el socket vivo el sondeo solo es la red de seguridad
  const UNO = '(max-width: 820px), (pointer: coarse) and (max-height: 500px)', ANGOSTA = '(max-width: 440px)';
  let activo = false, abierto = false, vista = 'lista', res = { canales: [], total: 0 }, personas = null, pidiendoPersonas = false, publicos = null, nuevoTab = 'directo';
  let boton = null, panel = null, capa = null, ojo = null, tRes = 0, tRefresco = 0, vivo = null, alerta = null, firmaBoton = '', quien = null, H = null;
  const enVivo = () => { try { return N.conexion?.() === 'conectado'; } catch { return false; } };
  const movil = () => document.body.classList.contains('movil') || matchMedia(UNO).matches;
  const soloLee = () => N.yo()?.rol === 'lectura';
  const nombre = (c) => (c.tipo === 'directo' ? c.nombre : '#' + c.nombre);
  const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" `
    + `stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = { x: svg('<path d="M6 6l12 12M18 6 6 18"/>'), atras: svg('<path d="m14.5 5-7 7 7 7"/>'),
    gente: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.6a3.1 3.1 0 0 1 0 5.8M18.5 14.3c1.6.7 2.5 2.4 2.5 5.2"/>' };

  // La piel y el hilo viajan aparte y se piden una vez, al cargar: cuando alguien toca el botón ya están.
  // La hoja va DESPUÉS de nube.css (que la oficina trae al final de la página): a igual peso gana la última.
  if (!document.getElementById('nbChatCss')) {
    const l = document.createElement('link'), base = document.querySelector('link[href^="/nube.css"]'); l.id = 'nbChatCss'; l.rel = 'stylesheet'; l.href = '/nube-chat.css';
    if (base) base.after(l); else document.head.appendChild(l);
  }
  const hiloListo = new Promise((ok) => {
    const listo = () => { H = N.chatHilo || null; ok(H); }; if (N.chatHilo) return listo();
    const s = document.createElement('script'); s.src = '/nube-chat-hilo.js'; s.onload = listo; s.onerror = listo; document.head.appendChild(s);
  });

  /** Regiones EN VIVO persistentes (fuera del panel): lo nuevo se anuncia sin su texto y los errores salen como alerta. */
  function regiones() {
    if (vivo) return;
    vivo = document.createElement('div'); vivo.className = 'ch-oculto'; vivo.setAttribute('role', 'status'); vivo.setAttribute('aria-live', 'polite');
    alerta = document.createElement('div'); alerta.className = 'ch-oculto'; alerta.setAttribute('role', 'alert');
    document.body.append(vivo, alerta);
  }
  const anunciar = (t) => { if (vivo) { vivo.textContent = ''; setTimeout(() => { vivo.textContent = t; }, 50); } };
  /** El motivo de un fallo: a la vista bajo la caja y, para lectores, por la región de alerta. Con '' se limpia. */
  function fallar(t, { soloVoz = false } = {}) { // `soloVoz`: el motivo ya está escrito junto a lo que falló (la edición abierta)
    const m = panel?.querySelector('#ch-msg'); if (m) m.textContent = soloVoz ? '' : t || '';
    if (alerta) { alerta.textContent = ''; if (t) setTimeout(() => { alerta.textContent = t; }, 50); }
  }

  /** Pinta una lista de piezas `{ k, cls, f, html | poner(nodo), m? }` dentro de `cont` cambiando SOLO lo que cambió: el nodo de una pieza que sigue
   *  igual (misma firma `f`) no se toca; las nuevas se añaden en su sitio y las que sobran se van. La usan la lista y el hilo. */
  function reconciliar(cont, piezas, etiqueta = 'div') {
    const hay = new Map(); for (const n of cont.children) hay.set(n.dataset.k, n);
    // El foco del teclado no se pierde: mover un nodo se lo quita, y una pieza que se va se lo lleva. Primero se van las que sobran; al final
    // el foco vuelve a su botón, o al contenedor (el hilo) si su pieza ya no está («Cargar mensajes anteriores» cuando no quedan más).
    const act = document.activeElement, dentro = act && act !== cont && cont.contains(act), van = new Set(piezas.map((p) => p.k));
    for (const [k, n] of hay) if (!van.has(k)) { n.remove(); hay.delete(k); }
    let i = 0;
    for (const p of piezas) {
      let n = hay.get(p.k);
      if (n) hay.delete(p.k); else { n = document.createElement(etiqueta); n.dataset.k = p.k; }
      if (n.__f !== p.f) {
        const foco = n.contains(document.activeElement) ? document.activeElement : null, a = foco?.dataset?.a;
        n.className = p.cls || ''; if (p.m != null) n.dataset.m = String(p.m); else delete n.dataset.m;
        if (p.poner) p.poner(n); else n.innerHTML = p.html;
        n.__f = p.f;
        if (a) n.querySelector(`[data-a="${a}"]`)?.focus(); // el foco vuelve al mismo botón de la pieza
      }
      if (cont.children[i] !== n) cont.insertBefore(n, cont.children[i] || null);
      i++;
    }
    if (dentro && !cont.contains(document.activeElement)) (act.isConnected ? act : cont.tabIndex >= 0 ? cont : panel)?.focus({ preventScroll: true });
  }

  /** DÓNDE VIVE EL BOTÓN (1 ene 2027, el dueño: «no me permite ver el chat»). Nunca flota y siempre está a la vista:
   *   · computadora → en la barra, justo antes de Dimitri y FUERA de «<» (src/dock.js no lo pliega). A 440 px o menos no se pinta: queda la fila «Chat» del «⋯»;
   *   · teléfono    → en la cabecera, justo antes de la lupa (`.mv-bar-der`).
   *  La campana se pone sola justo antes de Dimitri (nube-notas.js): si quedó entre este botón y Dimitri, ese orden se acepta (la hoja de estilo
   *  los enseña campana · chat · Dimitri) y nadie se mueve dos veces. → false si en esta pantalla no va botón. */
  function colocar() {
    const enMovil = document.body.classList.contains('movil');
    const cab = enMovil ? document.querySelector('#mvRoot .mv-bar-der') : null, dock = enMovil ? null : document.getElementById('topdock');
    if (cab) {
      const lupa = cab.querySelector('.mv-buscar'); boton.className = 'ch-btn mv-ic'; delete boton.dataset.tip;
      if (boton.parentNode === cab && (!lupa || boton.nextElementSibling === lupa)) return true;
      if (lupa) cab.insertBefore(boton, lupa); else cab.appendChild(boton);
      return true;
    }
    if (dock) {
      if (matchMedia(ANGOSTA).matches) return false;
      boton.className = 'ch-btn tb-ic nt-en-dock'; boton.dataset.tip = 'Chat del equipo';
      const d = dock.querySelector('#topDimitri'), sig = boton.nextElementSibling;
      const bien = boton.parentNode === dock && (d ? sig === d || (sig?.id === 'nbCampana' && sig.nextElementSibling === d) : !sig || sig.id === 'nbCampana');
      if (!bien) { if (d) dock.insertBefore(boton, d); else dock.appendChild(boton); }
      return true;
    }
    if (boton.parentNode !== document.body) document.body.appendChild(boton); // respaldo: una página sin barra ni cabecera
    boton.className = 'ch-btn ch-suelto'; delete boton.dataset.tip;
    return true;
  }
  function pintarBoton() {
    if (activo && !boton) {
      boton = document.createElement('button'); boton.type = 'button'; boton.id = 'nbChatBtn'; boton.setAttribute('aria-haspopup', 'dialog');
      boton.addEventListener('click', () => (abierto ? cerrar() : abrir()));
    }
    const va = activo && colocar();
    if (!va && boton) { boton.remove(); if (!activo) boton = null; firmaBoton = ''; }
    N.estadoChat?.({ activo, total: res.total, boton: !!va }); // con botón a la vista, el número va en él y no en la foto
    if (!va) return;
    const n = res.total, f = `${n}|${abierto}`; if (f === firmaBoton) return; firmaBoton = f;
    const dice = n ? `Chat del equipo: ${n} sin leer` : 'Chat del equipo';
    boton.setAttribute('aria-label', dice); boton.title = dice; boton.setAttribute('aria-expanded', String(abierto));
    boton.innerHTML = svg(IC.gente).replace('width="20" height="20"', 'width="22" height="22"') + (n ? `<span class="ch-n" aria-hidden="true">${n > 9 ? '9+' : n}</span>` : '');
  }

  // ---------- el resumen y la lista ----------
  async function cargarResumen() {
    clearTimeout(tRes);
    if (!document.hidden) {
      try {
        const d = await api('/api/chat/resumen'); activo = d.activo === true; res = { canales: d.canales || [], total: d.total || 0 };
        if (!activo) H?.olvidarTodo(); else H?.podar(res.canales.map((c) => c.id)); // lo que ya no es mío deja de recordarse
      } catch { /* sin red: se reintenta */ }
    }
    pintarBoton();
    if (abierto) {
      const c = H?.canal(), al = c && res.canales.find((x) => x.id === c.id); if (al) H.alDia(al);
      if (vista === 'hilo' && !H?.canal()) alPerder(); else { pintarLista(); if (vista === 'lista') elegir(); }
    }
    tRes = setTimeout(cargarResumen, activo ? (enVivo() ? RESUMEN_VIVO_MS : RESUMEN_MS) : APAGADO_MS);
  }
  /** Una conversación de la lista. El botón se crea una vez; después solo cambian el nombre, la vista previa, el número y si es la abierta. */
  function filaDe(c) {
    const marcas = `${c.privado && c.tipo !== 'directo' ? ' <small>privado</small>' : ''}${c.silenciado ? ' <small>silenciado</small>' : ''}`;
    const mal = !!H?.sinEnviar(c.id), on = H?.canal()?.id === c.id; // un envío fallido se dice aquí, en palabras, hasta que se resuelva
    const fn = `<b>${esc(nombre(c))}</b>${marcas}`, prev = mal ? 'No se envió tu mensaje' : c.ultimo ? (c.ultimo.propio ? 'Tú: ' : '') + c.ultimo.texto : 'Sin mensajes';
    const n = c.noLeidos ? `${c.noLeidos > 99 ? '99+' : c.noLeidos}${c.menciones ? ' @' : ''}` : '', dice = `${c.noLeidos} sin leer${c.menciones ? ', ' + c.menciones + ' te mencionan' : ''}`;
    const poner = (li) => {
      let b = li.firstElementChild;
      if (!b?.matches('.ch-fila[data-a="abrir"]')) {
        li.innerHTML = `<button type="button" class="ch-fila" data-a="abrir" data-id="${esc(c.id)}"><span class="ch-fn"></span><span class="ch-prev"></span></button>`; b = li.firstElementChild;
      }
      const [uno, dos] = b.children, bad = b.querySelector('.ch-bad');
      b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      if (uno.__h !== fn) { uno.innerHTML = fn; uno.__h = fn; } if (dos.textContent !== prev) dos.textContent = prev; dos.classList.toggle('mal', mal);
      if (!n) bad?.remove();
      else { const x = bad || b.appendChild(Object.assign(document.createElement('span'), { className: 'ch-bad' })); x.textContent = n; x.setAttribute('aria-label', dice); }
    };
    return { k: 'c' + c.id, cls: '', f: [fn, prev, n, dice, on, mal].join('\u0001'), poner };
  }
  const pieza = (k, html, cls = '') => ({ k, cls, f: html, html });
  /** Sin directos, en vez de un hueco: hasta seis personas a un toque («Escribirle a Ana»). La lista de cuentas se pide una vez. */
  function sugeridos() {
    if (soloLee()) return [pieza('v', 'Con acceso de lectura no se abren chats directos.', 'ch-vacio')];
    if (!personas) { pedirPersonas(); return []; }
    if (!personas.length) return [pieza('v', 'Todavía no hay a quién escribirle.', 'ch-vacio')];
    return personas.slice(0, 6).map((p) => pieza('p' + p.id, `<button type="button" class="ch-fila ch-sug" data-a="directo" data-id="${esc(p.id)}"><span class="ch-fn">Escribirle a <b>${esc(p.nombre)}</b></span></button>`));
  }
  async function pedirPersonas() {
    if (personas || pidiendoPersonas || soloLee()) return; pidiendoPersonas = true;
    try { personas = (await api('/api/chat/personas')).personas || []; } catch { /* se reintenta al abrir otra vez */ } finally { pidiendoPersonas = false; }
    if (abierto) { pintarLista(); if (vista === 'nuevo') pintarNuevo(); }
  }
  function pintarLista() {
    const uc = panel?.querySelector('#ch-canales'), ud = panel?.querySelector('#ch-directos'); if (!uc || !ud) return;
    const dir = res.canales.filter((c) => c.tipo === 'directo'), can = res.canales.filter((c) => c.tipo !== 'directo');
    const crear = soloLee() ? '' : ' <button type="button" class="ch-bt" data-a="nuevo" data-tab="canal">Crear un canal</button>';
    reconciliar(uc, can.length ? can.map(filaDe) : [pieza('v', `Todavía no hay canales.${crear}`, 'ch-vacio')], 'li');
    reconciliar(ud, dir.length ? dir.map(filaDe) : sugeridos(), 'li');
  }

  // ---------- el armazón: se arma una vez (y al cruzar de teléfono a computadora) ----------
  function armar() {
    const uno = movil();
    panel.className = `ch-panel${uno ? ' ch-uno' : ''} ver-${vista === 'lista' ? 'lista' : 'otro'}`;
    const nuevo = soloLee() ? '' : '<button type="button" class="ch-bt" data-a="nuevo">Nuevo</button>';
    const x = uno ? `<button type="button" class="ch-ic" data-a="x" aria-label="Cerrar el chat">${IC.x}</button>` : '';
    panel.innerHTML = `<section class="ch-izq" aria-label="Conversaciones"><div class="ch-cab"><h2 id="ch-t">Chat</h2><span class="ch-cab-a">${nuevo}${x}</span></div>`
      + '<div class="ch-lis"><h3>Canales</h3><ul class="ch-lista" id="ch-canales"></ul><h3>Directos</h3><ul class="ch-lista" id="ch-directos"></ul></div></section>'
      + '<section class="ch-der" aria-label="Conversación"></section>';
  }
  const lado = () => panel?.querySelector('.ch-der');
  function ver(v) { vista = v; if (panel) { panel.classList.toggle('ver-lista', v === 'lista'); panel.classList.toggle('ver-otro', v !== 'lista'); } }
  const ctx = { movil, soloLee, anunciar, fallar, alLeer: () => cargarResumen(), alPerder: () => alPerder(), alCola: () => pintarLista(), avisar: (t) => N.aviso?.(t, 6000) };

  async function abrirCanal(c, { foco = true } = {}) {
    if (!c || !panel) return; await hiloListo; if (!H || !panel) return;
    ver('hilo'); H.abrir(lado(), c, ctx, { foco }); pintarLista();
  }
  /** Sin nada elegido en la computadora no queda un hueco: se abre la conversación con algo sin leer; si no, la última; si no, la primera. */
  function elegir() {
    if (!panel || movil() || vista !== 'lista' || !res.canales.length) return;
    let ultimo = null; try { ultimo = localStorage.getItem('ao.chat.ultimo'); } catch { /* sin almacén */ }
    abrirCanal(res.canales.find((c) => c.noLeidos) || res.canales.find((c) => c.id === ultimo) || res.canales[0], { foco: panel.contains(document.activeElement) });
  }
  /** La conversación abierta dejó de ser mía (salí, se archivó): se quita de la vista y se elige otra. */
  function alPerder() { if (!panel) return; H?.soltar(); ver('lista'); lado().innerHTML = ''; pintarLista(); elegir(); }
  function aLaLista() { H?.soltar(); ver('lista'); lado().innerHTML = ''; pintarLista(); if (movil()) panel.querySelector('.ch-fila, [data-a=nuevo]')?.focus(); else elegir(); cargarResumen(); }
  async function abrirDirecto(con) {
    try { const d = await api('/api/chat/directo', { metodo: 'POST', cuerpo: { con } }); await cargarResumen(); await abrirCanal(res.canales.find((x) => x.id === d.id)); }
    catch (e) { fallar(e.message); }
  }

  // ---------- «Nuevo»: un directo, un canal o unirse a uno público ----------
  function nuevoHTML() {
    const tabs = [['directo', 'Directo'], ['canal', 'Canal nuevo'], ['unirme', 'Unirme']]
      .map(([k, t]) => `<button type="button" class="ch-tab" data-a="tab" data-k="${k}" aria-pressed="${nuevoTab === k}">${t}</button>`).join('');
    let cuerpo = '<div class="ch-fant" aria-hidden="true"><i></i><i></i><i></i></div>';
    const fila = (a, id, dentro) => `<li><button type="button" class="ch-fila" data-a="${a}" data-id="${esc(id)}"><span class="ch-fn">${dentro}</span></button></li>`;
    if (nuevoTab === 'directo' && soloLee()) cuerpo = '<p class="ch-vacio">Con acceso de lectura no se abren chats directos.</p>';
    else if (nuevoTab === 'directo' && personas) {
      cuerpo = `<ul class="ch-lista">${personas.map((p) => fila('directo', p.id, `<b>${esc(p.nombre)}</b>`)).join('') || '<li class="ch-vacio">No hay a quién escribirle todavía.</li>'}</ul>`;
    }
    if (nuevoTab === 'canal') {
      const gente = personas?.length ? `<fieldset><legend>Añadir gente (hasta 10)</legend>${personas.map((p) => `<label class="ch-chk"><input type="checkbox" name="m" value="${esc(p.id)}"> ${esc(p.nombre)}</label>`).join('')}</fieldset>` : '';
      cuerpo = soloLee() ? '<p class="ch-vacio">Con acceso de lectura no se crean canales.</p>'
        : '<form class="ch-nuevo"><label for="ch-nom">Nombre del canal</label><input id="ch-nom" maxlength="40" autocomplete="off">'
          + `<label class="ch-chk"><input type="checkbox" id="ch-priv"> Privado (solo quienes añadas)</label>${gente}<button type="submit" class="ch-pri">Crear canal</button></form>`;
    }
    if (nuevoTab === 'unirme' && publicos) {
      const otros = publicos.filter((c) => !c.yoSoy).map((c) => fila('unirme', c.id, `<b>#${esc(c.nombre)}</b> <small>${c.miembros} personas</small>`)).join('');
      cuerpo = `<ul class="ch-lista">${otros || '<li class="ch-vacio">Ya estás en todos los canales públicos.</li>'}</ul>`;
    }
    return `<div class="ch-cab"><span class="ch-tit"><button type="button" class="ch-ic" data-a="atras" aria-label="Volver a las conversaciones">${IC.atras}</button>`
      + `<h2 id="ch-th" tabindex="-1">Nuevo</h2></span><span class="ch-cab-a"><button type="button" class="ch-ic" data-a="x" aria-label="Cerrar el chat">${IC.x}</button></span></div>`
      + `<div class="ch-tabs">${tabs}</div><div class="ch-nv">${cuerpo}</div><p class="nb-msg ch-msg" id="ch-msg" aria-hidden="true"></p>`;
  }
  /** Al cambiar de pestaña o llegar la lista de personas: lo escrito en «Canal nuevo» y el foco no se pierden. */
  function pintarNuevo() {
    const d = lado(); if (!d || vista !== 'nuevo') return;
    const nom = d.querySelector('#ch-nom')?.value, priv = d.querySelector('#ch-priv')?.checked, foco = d.contains(document.activeElement) ? document.activeElement : null;
    const marca = foco ? { id: foco.id, k: foco.dataset.k } : null;
    d.innerHTML = nuevoHTML();
    const n2 = d.querySelector('#ch-nom'); if (n2 && nom != null) { n2.value = nom; d.querySelector('#ch-priv').checked = !!priv; }
    if (marca) ((marca.id && d.querySelector('#' + marca.id)) || (marca.k && d.querySelector(`[data-k="${marca.k}"]`)) || d.querySelector('#ch-th'))?.focus();
  }
  async function abrirNuevo(tab) {
    if (soloLee()) return; H?.soltar(); nuevoTab = tab || 'directo'; ver('nuevo'); lado().innerHTML = nuevoHTML(); pintarLista();
    (lado().querySelector('#ch-nom') || lado().querySelector('#ch-th'))?.focus();
    pedirPersonas(); if (nuevoTab === 'unirme') pedirPublicos();
  }
  async function pedirPublicos() { try { publicos = (await api('/api/chat/canales')).publicos; pintarNuevo(); } catch (e) { fallar(e.message); } }

  // ---------- abrir y cerrar ----------
  async function abrir() {
    if (abierto && panel) { panel.focus(); return; }
    const sh = window.AO_MOVIL?.shell; capa = sh?.activo ? sh.capaExterna(() => { capa = null; cerrar(); }) : null; // el «atrás» del teléfono cierra el chat, no la app
    abierto = true; vista = 'lista';
    panel = document.createElement('div'); panel.id = 'nbChat'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'ch-t'); panel.tabIndex = -1;
    panel.setAttribute('data-modal-keep', ''); // sobre una vista (Estudio, Contenido…) sigue VIVO: src/modal.js no lo deja inerte
    armar(); document.body.appendChild(panel); pintarBoton(); pintarLista(); panel.focus();
    panel.addEventListener('click', alClic); panel.addEventListener('submit', alEnviar);
    panel.addEventListener('input', (e) => H?.alEscribir(e)); panel.addEventListener('keydown', (e) => { if (H?.alTecla(e)) e.stopPropagation(); });
    document.addEventListener('keydown', alTecla); window.addEventListener('keydown', alTeclaDentro, true); vigilarVentanas();
    await hiloListo; elegir(); // de memoria, en el acto; el resumen llega detrás
    await cargarResumen();
  }
  function cerrar({ foco = true } = {}) {
    const c = capa; capa = null; c?.soltar(); H?.soltar(); document.removeEventListener('keydown', alTecla); window.removeEventListener('keydown', alTeclaDentro, true);
    ojo?.disconnect(); ojo = null; abierto = false; panel?.remove(); panel = null;
    pintarBoton(); if (foco) (boton?.isConnected ? boton : document.getElementById('nubeYo'))?.focus();
  }
  /** Con el foco DENTRO del chat, Tab da la vuelta dentro de él y Escape es suyo. Va en captura sobre `window`: con una vista debajo, la trampa de
   *  foco de src/modal.js (que no conoce el chat) se llevaba el Tab a la barra y desde la caja no se llegaba ni a «Enviar». */
  function alTeclaDentro(e) {
    const f = document.activeElement; if (!panel || !f || !panel.contains(f)) return;
    if (e.key === 'Escape') { e.stopPropagation(); if (H?.alTecla(e)) return; e.preventDefault(); if (vista !== 'lista' && movil()) aLaLista(); else cerrar(); return; }
    if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
    e.stopPropagation(); // en medio, el Tab de siempre del navegador; en los bordes, la vuelta
    const ve = (n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden' && !n.closest('[hidden], [inert]');
    const lista = [...panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(ve);
    if (!lista.length) return;
    const ir = e.shiftKey ? (f === panel || f === lista[0]) && lista.at(-1) : (f === panel || f === lista.at(-1)) && lista[0];
    if (ir) { e.preventDefault(); ir.focus(); }
  }
  /** Una VENTANA de verdad (Ajustes, Buscar, Dimitri ampliado…) deja inerte la barra; una vista, no. Cuando se abre una, el chat se cierra
   *  (lo escrito queda en su memoria): si no, quedaría encima de ella, tapándola. Con una vista debajo sigue abierto y se usa. */
  function vigilarVentanas() {
    const barra = document.getElementById('topbar'); if (!barra || ojo || typeof MutationObserver !== 'function') return;
    ojo = new MutationObserver(() => { if (barra.inert && abierto && !movil()) cerrar({ foco: false }); }); ojo.observe(barra, { attributes: true, attributeFilter: ['inert'] });
  }
  function alTecla(e) {
    if (e.key !== 'Escape' || !abierto || !panel) return;
    const f = document.activeElement; if (f && f !== document.body && !panel.contains(f) && f !== boton && f.id !== 'nubeYo') return; // otra ventana tiene el foco: no se cierra el chat
    e.stopPropagation(); if (vista !== 'lista' && movil()) aLaLista(); else cerrar();
  }
  /** Al cruzar de teléfono a computadora (o al revés) el armazón cambia de forma: se rehace y la conversación vuelve de memoria. */
  function rearmar() {
    if (!panel || panel.classList.contains('ch-uno') === movil()) return;
    const c = H?.canal(), v = vista; H?.soltar(); armar(); pintarLista();
    if (v === 'hilo' && c) abrirCanal(c, { foco: false }); else if (v === 'nuevo') lado().innerHTML = nuevoHTML(); else elegir();
  }

  async function alClic(e) {
    const b = e.target.closest('[data-a]'), a = b?.dataset.a, id = b?.dataset.id;
    try {
      if (H?.clic(a, b, e) || !a) return;
      if (a === 'x') return cerrar();
      if (a === 'atras') return aLaLista();
      if (a === 'abrir') return abrirCanal(res.canales.find((c) => c.id === id));
      if (a === 'nuevo') return abrirNuevo(b.dataset.tab);
      if (a === 'tab') { nuevoTab = b.dataset.k; fallar(''); pintarNuevo(); if (nuevoTab === 'unirme') pedirPublicos(); return; }
      if (a === 'directo') return abrirDirecto(id);
      if (a === 'unirme') { await api(`/api/chat/canales/${id}/miembros`, { metodo: 'POST', cuerpo: {} }); await cargarResumen(); return abrirCanal(res.canales.find((x) => x.id === id)); }
    } catch (err) { fallar(err.message); }
  }
  async function alEnviar(e) {
    e.preventDefault(); const f = e.target; if (H?.alEnviar(f) || !f.classList.contains('ch-nuevo')) return;
    const miembros = [...f.querySelectorAll('input[name=m]:checked')].map((x) => x.value), btn = f.querySelector('[type=submit]');
    btn.setAttribute('aria-busy', 'true');
    try {
      const c = await api('/api/chat/canales', { metodo: 'POST', cuerpo: { nombre: f.querySelector('#ch-nom').value, privado: f.querySelector('#ch-priv').checked, miembros } });
      await cargarResumen(); await abrirCanal(res.canales.find((k) => k.id === c.id));
    } catch (err) { fallar(err.message); btn.removeAttribute('aria-busy'); }
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) return; cargarResumen(); const c = abierto && H?.canal(); if (c) { H.cargar(c.id); H.sondear(); } });
  /** El aviso en vivo trae SOLO ids: ante un mensaje o un cambio, la página pide el contenido con su sesión (D1 decide qué puede ver). */
  window.addEventListener('ao:chat', (e) => {
    const d = e.detail || {}; if (!activo || document.hidden) return;
    if (d.evento === 'escribiendo') { if (abierto) H?.escribiendo(d); return; }
    if (d.evento === 'mensaje') H?.llego(d);
    clearTimeout(tRefresco); tRefresco = setTimeout(() => { cargarResumen(); if (abierto && H?.canal()?.id === d.canal) H.cargar(d.canal); }, 150); // se juntan las ráfagas
  });
  window.addEventListener('ao:chat-conectado', () => { cargarResumen(); const c = abierto && H?.canal(); if (c) H.cargar(c.id); }); // la puesta al día al volver el socket
  // Otra cuenta en esta pestaña: nada de lo recordado es suyo.
  window.addEventListener('ao:yo', () => { const id = N.yo()?.id ?? null; if (quien !== null && id !== quien) { H?.olvidarTodo(); if (abierto) cerrar(); } quien = id; });
  N.chat = { abrir, cerrar, recargar: cargarResumen, reconciliar };
  // La versión móvil crea y destruye su armazón al cruzar los 820 px (y `body.movil` cambia con ella): el botón se muda en ese
  // momento, no en el próximo sondeo, que puede tardar segundos. Observar la clase del body cuesta nada.
  try {
    let eraMovil = document.body.classList.contains('movil');
    new MutationObserver(() => {
      const m = document.body.classList.contains('movil'); if (m !== eraMovil) { eraMovil = m; pintarBoton(); rearmar(); } else if (boton?.isConnected) colocar();
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    for (const q of [UNO, ANGOSTA]) matchMedia(q).addEventListener('change', () => { pintarBoton(); rearmar(); });
  } catch { /* un navegador sin observador sigue mudándose en cada sondeo */ }

  quien = N.yo()?.id ?? null; regiones(); cargarResumen();
})();
