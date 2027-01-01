/* N1 (Fase 8) — la campanita y la hoja «Mientras no estabas» (solo en la nube). Paquete bajo demanda: lo trae nube.js después de saber quién eres; la página no lo lleva.
   Todo lo decide el servidor (flag `notas.config.activo` apagado por defecto: sin él, esta pieza no pinta nada). Aquí solo se pinta y se manda; todo dato se escapa con esc().
   El aviso en vivo (`ao:nota`) lleva solo la señal: el texto de una nota se pide siempre a la API. */
(() => {
  'use strict';
  const N = window.AO_NUBE; if (!N || N.notas) return;
  const { api, esc } = N;
  const COLORES = [['amarillo', 'Amarillo'], ['rosa', 'Rosa'], ['verde', 'Verde'], ['azul', 'Azul'], ['lila', 'Lila'], ['naranja', 'Naranja']];
  const TOPE = 500, CADA_MS = 60_000, SI_APAGADO_MS = 300_000;
  let campana = null, hoja = null, datos = null, activo = false, pref = null, tg = null, codigoTg = null, tgT = 0, transparencia = '', esAdmin = false, aviso = [], avisoT = 0, timer = 0, personas = null, abierta = false, mensaje = '', capa = null, fallo = false, pintado = {};

  /* La piel de la hoja va en su propio archivo (nube.css no se toca): se enlaza una vez, del mismo origen (la CSP no cambia). */
  if (!document.getElementById('nbNotasCss')) {
    const l = document.createElement('link'); l.id = 'nbNotasCss'; l.rel = 'stylesheet'; l.href = '/nube-notas.css'; document.head.appendChild(l);
  }

  const cuenta = () => (datos ? (datos.notas?.length || 0) + (datos.notificaciones?.noLeidas || 0) : 0);
  const hace = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };

  /** DÓNDE VIVE LA CAMPANITA. En el teléfono NO flota (1 nov 2026, el dueño: «se superpone al contenido»): vive en la cabecera de la versión móvil,
   *  entre la lupa y las fotos, con su contador. En escritorio, en el dock de arriba, al final de las herramientas (24 dic 2026: flotando tapaba los botones de las vistas). La versión móvil crea y destruye su armazón
   *  al cruzar los 820 px (y `body.movil` cambia con ella), así que se vuelve a mirar al cambiar esa clase. */
  function colocar() {
    if (!campana) return;
    const movil = document.body.classList.contains('movil');
    const cab = movil ? document.querySelector('#mvRoot .mv-bar-der') : document.querySelector('#topdock');
    if (!cab) { if (campana.parentNode !== document.body) document.body.appendChild(campana); campana.classList.remove('nt-en-cab', 'nt-en-dock', 'mv-ic', 'tb-ic'); return; }
    for (const [clase, va] of [['nt-en-cab', movil], ['mv-ic', movil], ['nt-en-dock', !movil], ['tb-ic', !movil]]) campana.classList.toggle(clase, va);
    const antes = movil ? cab.querySelector('.mv-yo-grupo') : cab.querySelector('#topDimitri') || cab.querySelector('#topSettings'); // teléfono: después de la lupa y antes de las fotos; escritorio: la última de las herramientas, dentro de «<»
    if (campana.parentNode === cab && (!antes || campana.nextElementSibling === antes)) return;
    if (antes) cab.insertBefore(campana, antes); else cab.appendChild(campana);
  }

  function pintarCampana() {
    if (!activo) { campana?.remove(); campana = null; return; }
    if (!campana) {
      campana = document.createElement('button'); campana.type = 'button'; campana.id = 'nbCampana'; campana.className = 'nt-campana';
      campana.setAttribute('aria-haspopup', 'dialog'); campana.addEventListener('click', () => (abierta ? cerrar() : abrir()));
      document.body.appendChild(campana);
    }
    colocar();
    const n = cuenta();
    campana.setAttribute('aria-label', n ? `Notas y avisos: ${n} sin leer` : 'Notas y avisos');
    campana.setAttribute('aria-expanded', String(abierta));
    campana.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>${n ? `<span class="nt-n" aria-hidden="true">${n > 9 ? '9+' : n}</span>` : ''}`;
  }

  /** Un fallo de red se dice en la hoja («No pude cargar los avisos») y el sondeo sigue: la campanita no desaparece por un fallo. */
  async function cargar() {
    clearTimeout(timer);
    if (document.hidden) { timer = setTimeout(cargar, activo ? CADA_MS : SI_APAGADO_MS); return; } // una pestaña olvidada no marca presencia ni «visita nueva»
    try { datos = await api('/api/notas-personales/entrada'); activo = datos.activo === true; fallo = false; } catch { fallo = true; }
    pintarCampana(); if (abierta) pintarHoja();
    clearTimeout(timer); timer = setTimeout(cargar, activo ? CADA_MS : SI_APAGADO_MS);
  }

  const ICO = (d, t = 18) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" aria-hidden="true" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const CHEVRON = ICO('M9 6l6 6-6 6', 16), EQUIS = ICO('M6 6l12 12M18 6L6 18'), ABAJO = ICO('M6 9l6 6 6-6', 16);
  const NIVEL = { warn: 'Atención', error: 'Error' };
  const dosCifras = (n) => String(n).padStart(2, '0');
  const diaDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`; };
  /** Los emojis con que llega el título de un aviso no son el icono: el nivel lo dice el punto y su palabra. */
  const sinEmoji = (s) => String(s ?? '').replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '');

  /** PURA. Los avisos, ya ordenados del más nuevo al más viejo, en grupos por día: «Hoy», «Ayer», «lun 28 dic». → [{ dia, rotulo, items }] */
  function porDia(items, ahora = Date.now()) {
    const hoy = diaDe(ahora), a = new Date(ahora), ayer = diaDe(new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1).getTime()), grupos = [];
    for (const it of items || []) {
      const dia = diaDe(it.t);
      let g = grupos.find((x) => x.dia === dia);
      if (!g) {
        const largo = new Date(it.t).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '');
        g = { dia, rotulo: dia === hoy ? 'Hoy' : dia === ayer ? 'Ayer' : largo, items: [] }; grupos.push(g);
      }
      g.items.push(it);
    }
    return grupos;
  }
  const horaDe = (t, ahora = Date.now()) => { const d = new Date(t); return diaDe(t) === diaDe(ahora) ? `${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}` : ''; };

  const boton = (a, texto, extra = '') => `<button type="button" class="nt-txt" data-a="${a}"${extra}>${texto}</button>`;
  const tarjetaNota = (n) => `<li class="nt-nota" data-c="${esc(n.color)}" data-id="${esc(n.id)}">
      <p class="nt-de"><b>${esc(n.de)}</b> <small>${esc(hace(n.t))}${n.grupal ? ' · para varios' : ''}</small></p>
      <p class="nt-cuerpo">${esc(n.cuerpo)}</p>
      <div class="nt-acc">${/^tarea:/.test(n.enlace || '') ? boton('abrir', 'Abrir la tarea', ` data-e="${esc(n.enlace)}"`) : ''}${boton('cerrar', 'Cerrar')}
        ${boton('reportar', 'Reportar', ' title="Avisar a un administrador de que esta nota no debería haberse enviado"')}</div></li>`;
  const filaAviso = (a) => { // un aviso de una tarea se abre: es lo que uno espera al tocarlo
    const nivel = NIVEL[a.nivel] ? a.nivel : 'info', hora = horaDe(a.t), abre = /^tarea:/.test(a.enlace || '');
    const dentro = `<i class="nt-pt" aria-hidden="true"></i><span class="nt-tit">${NIVEL[nivel] ? `<span class="nt-sr">${NIVEL[nivel]}: </span>` : ''}${esc(sinEmoji(a.titulo))}</span>
      ${hora ? `<time class="nt-hora">${hora}</time>` : ''}${abre ? CHEVRON : ''}`;
    return `<li class="nt-aviso ${nivel}">${abre ? `<button type="button" class="nt-aviso-b" data-a="abrir" data-e="${esc(a.enlace)}" data-aid="${esc(a.id)}">${dentro}</button>`
      : `<div class="nt-aviso-f">${dentro}</div>`}</li>`;
  };
  function abrirTarea(id) {
    const sh = window.AO_MOVIL?.shell;
    if (sh?.activo) setTimeout(() => sh.navegar('tareas', { t: id }), 320); // cuando el panel ya dejó su sitio en el historial
    else window.dispatchEvent(new CustomEvent('ao:abrir-tarea', { detail: { id } }));
  }

  /** ZONA 1: lo que llegó. Notas para ti y avisos por día; o cargando, o vacío; y si la red falló, se dice y se puede reintentar. */
  function avisosHTML() {
    const notas = datos?.notas || [], av = datos?.notificaciones?.items?.filter((a) => !a.leida) || [];
    const error = fallo ? `<p class="nt-error" role="alert">No pude cargar los avisos. ${boton('reintentar', 'Reintentar')}</p>` : '';
    if (!datos) return error || `<ul class="nt-fantasma" aria-label="Cargando los avisos">${'<li><i></i><i></i></li>'.repeat(3)}</ul>`;
    const grupos = porDia(av).map((g) => `<h3 class="nt-rot">${esc(g.rotulo)}</h3><ul class="nt-avisos">${g.items.map(filaAviso).join('')}</ul>`).join('');
    return `${error}${notas.length ? `<h3 class="nt-rot">Notas para ti</h3><ul class="nt-lista">${notas.map(tarjetaNota).join('')}</ul>` : ''}${grupos}
      ${!notas.length && !av.length && !fallo ? '<div class="nt-vacio"><b>Estás al día.</b><span>No hay notas ni avisos nuevos.</span></div>' : ''}`;
  }

  /** ZONA 2: el formulario de la nota. Plegado: se escribe poco y se lee mucho. */
  function formulario() {
    const rol = N.yo()?.rol;
    if (datos && datos.notasActivas === false) return '<p class="nt-nada">Las notas entre personas todavía no están encendidas.</p>';
    const opts = (personas || []).map((p) => `<option value="persona:${esc(p.id)}">${esc(p.nombre)}</option>`).join('')
      + (rol !== 'lectura' ? '<option value="todos">Todas las personas</option><option value="rol:editor">Los editores</option><option value="rol:admin">Los administradores</option>' : '');
    if (!personas) return '<p class="nt-nada">Cargando a quién puedes escribirle…</p>';
    if (!opts) return '<p class="nt-nada">Todavía no hay a quién dejarle una nota.</p>';
    const puntos = COLORES.map(([id, n], i) => `<label class="nt-pc" data-c="${id}"><input type="radio" name="color" value="${id}" aria-label="${n}"${i === 0 ? ' checked' : ''}><i></i></label>`);
    return `<form class="nt-form" autocomplete="off"><label for="nt-para">Para</label><span class="nt-sel"><select id="nt-para" name="para">${opts}</select>${ABAJO}</span>
      <label for="nt-texto">Tu nota</label>
      <textarea id="nt-texto" name="cuerpo" rows="3" maxlength="${TOPE + 200}" placeholder="Algo corto: lo verá cuando entre."></textarea>
      <div class="nt-cont" id="nt-cont" aria-live="polite">0 / ${TOPE}</div>
      <fieldset class="nt-colores"><legend>Color: <b id="nt-color-n">${COLORES[0][1]}</b></legend><div class="nt-puntos">${puntos.join('')}</div></fieldset>
      <div class="nt-enviar"><button type="submit" class="nt-pri">Dejar la nota</button><span class="nb-msg" role="status"></span></div></form>`;
  }

  /** ZONA 3: preferencias de conexión y Telegram. Lo último y plegado. */
  const interruptor = (p, texto) => `<label class="nt-int"><span>${texto}</span><input type="checkbox" role="switch" data-p="${p}"${pref[p] ? ' checked' : ''}><u aria-hidden="true"></u></label>`;
  function prefsHTML() {
    if (!pref) return tg ? tgHTML() : '<p class="nt-nada">Cargando…</p>'; // con las notas apagadas no hay preferencias, pero el Telegram sí se conecta
    return `<div class="nt-pref">${esAdmin ? interruptor('avisarme', 'Avisarme en la oficina cuando alguien se conecta') : ''}
      ${esAdmin && pref.avisarme ? interruptor('telegram', 'Avisarme también por Telegram (solo si no estás dentro)') : ''}
      ${interruptor('noAvisar', 'No avisar que me conecto')}<p class="nt-transp">${esc(transparencia)}</p></div>${tgHTML()}`;
  }
  const tgHTML = () => {
    if (!tg || !tg.activo || !tg.disponible) return '';
    const e = tg.estado, fila = (t, b = '') => `<div class="nt-tg"><div class="nt-tg-t"><b>Telegram</b> ${t}</div>${b ? `<div class="nt-acc">${b}</div>` : ''}</div>`;
    const quien = tg.username ? '@' + esc(tg.username) : 'sin nombre de usuario';
    if (e === 'admin') return fila('conectado: recibes las aprobaciones y los avisos.', boton('tg-quitar', 'Desvincular'));
    if (e === 'activa') return fila(`conectado${tg.username ? ' como @' + esc(tg.username) : ''}.`, boton('tg-quitar', 'Desvincular'));
    if (e === 'pendiente') return fila(`por confirmar.<p><b>${quien}</b> (id ${esc(tg.telegramId)}) quiere vincularse a tu cuenta. ¿Eres tú?</p>`,
      `<button type="button" class="nt-pri" data-a="tg-ok">Confirmar</button>${boton('tg-no', 'Rechazar')}`);
    if (e === 'codigo' && codigoTg) return fila(`esperando tu código.<p>Escríbele al bot de la oficina: <code class="nt-cod">/vincular ${esc(codigoTg)}</code></p>
      <small>Vale 10 minutos y se usa una vez. Después, vuelve aquí a confirmar.</small>`);
    const admin = 'sin conectar desde tu cuenta. Si el bot ya te contesta cuando le escribes /estado, no hace falta.';
    return fila(tg.rol === 'admin' ? admin : 'sin conectar.', boton('tg-codigo', 'Conectar mi Telegram'));
  };
  /** Lo que dice el resumen de «Preferencias» sin abrirlo. */
  const resumenTg = () => (!tg || !tg.activo || !tg.disponible ? '' : ['admin', 'activa'].includes(tg.estado) ? 'Telegram conectado' : tg.estado === 'pendiente' ? 'Telegram por confirmar' : 'Telegram sin conectar');
  async function cargarTg() {
    try { tg = await api('/api/vinculo-telegram'); if (tg.estado !== 'codigo') codigoTg = tg.estado === 'pendiente' ? null : codigoTg; } catch { /* sin Telegram: la hoja sigue */ }
    clearTimeout(tgT);
    if (abierta && tg && ['codigo', 'pendiente'].includes(tg.estado)) tgT = setTimeout(async () => { await cargarTg(); if (abierta) pintarHoja(); }, 4000);
  }
  async function accionTg(a) {
    try {
      if (a === 'tg-codigo') { const d = await api('/api/vinculo-telegram/codigo', { metodo: 'POST', cuerpo: {} }); codigoTg = d.codigo; }
      else if (a === 'tg-ok' || a === 'tg-no') {
        await api('/api/vinculo-telegram/confirmar', { metodo: 'POST', cuerpo: { aceptar: a === 'tg-ok' } }); codigoTg = null;
        N.aviso(a === 'tg-ok' ? 'Telegram conectado ✓' : 'Rechazado');
      } else if (a === 'tg-quitar') { await api('/api/vinculo-telegram/desvincular', { metodo: 'POST', cuerpo: {} }); N.aviso('Telegram desvinculado'); }
    } catch (e) { N.aviso(e.message); }
    await cargarTg(); if (abierta) pintarHoja();
  }
  async function cargarPref() {
    try {
      const d = await api('/api/notas-personales/preferencias-conexion');
      if (d.activo) { pref = d.pref; esAdmin = d.esAdmin; transparencia = d.transparencia; }
    } catch { /* sin preferencias: la hoja sigue */ }
  }
  async function guardarPref(k, v) {
    try { const d = await api('/api/notas-personales/preferencias-conexion', { metodo: 'POST', cuerpo: { [k]: v } }); pref = d.pref; N.aviso('Guardado ✓'); }
    catch (e) { N.aviso(e.message); pintado.pref = null; } // no se guardó: el interruptor vuelve a decir lo que de verdad está guardado
    if (abierta) pintarHoja();
  }

  /** LA HOJA SE ARMA UNA VEZ y después se pinta POR ZONAS: un sondeo cambia los avisos y no toca el formulario ni lo que estaba desplegado.
   *  Cada zona recuerda lo último que pintó: si sale lo mismo, su DOM no se toca (lo escrito, el foco y el cursor siguen donde estaban). */
  function armarHoja() {
    const seccion = (id, titulo, extra = '') => `<details class="nt-sec" id="nt-d-${id}"><summary><span>${titulo}</span>${extra}${ABAJO}</summary><div id="nt-z-${id}"></div></details>`;
    hoja.innerHTML = `<div class="nt-cab"><h2 id="nt-t">Avisos</h2>${boton('leidas', 'Marcar leídos', ' hidden')}
        <button type="button" class="nt-x" data-a="x" aria-label="Cerrar">${EQUIS}</button></div>
      <div id="nt-z-avisos"></div>${seccion('nota', 'Dejar una nota')}${seccion('pref', 'Preferencias', '<small id="nt-tg-res"></small>')}`;
    pintado = {};
  }
  function zona(id, html) {
    const z = hoja.querySelector('#nt-z-' + id); if (!z || pintado[id] === html) return null;
    const foco = z.contains(document.activeElement) ? document.activeElement : null, d = foco?.dataset || {};
    const pista = d.p ? `[data-p="${d.p}"]` : d.a === 'reintentar' ? '[data-a=reintentar]' : '';
    pintado[id] = html; z.innerHTML = html;
    if (foco) (pista && z.querySelector(pista) || hoja).focus(); // el foco no se pierde al repintar
    return z;
  }
  function pintarHoja() {
    if (!hoja) return;
    zona('avisos', avisosHTML());
    const b = hoja.querySelector('[data-a=leidas]'), sinAvisos = !datos?.notificaciones?.items?.some((a) => !a.leida);
    if (b) { if (sinAvisos && document.activeElement === b) hoja.focus(); b.hidden = sinAvisos; } // el botón que se esconde no se lleva el foco
    const guardado = hoja.querySelector('#nt-texto')?.value, para = hoja.querySelector('#nt-para')?.value, color = hoja.querySelector('input[name=color]:checked')?.value;
    const z = zona('nota', formulario());
    if (z) { // cambió la lista de personas o el permiso: lo escrito, el destinatario y el color se conservan
      const t = z.querySelector('#nt-texto'); if (t && guardado) { t.value = guardado; contar(); }
      const sel = z.querySelector('#nt-para'); if (sel && para) sel.value = para;
      if (color) { const r = z.querySelector(`input[name=color][value="${color}"]`); if (r) r.checked = true; }
      const m = z.querySelector('.nb-msg'); if (m) m.textContent = mensaje;
      nombrarColor();
    }
    zona('pref', prefsHTML());
    const res = hoja.querySelector('#nt-tg-res'); if (res) res.textContent = resumenTg();
  }
  function contar() {
    const t = hoja?.querySelector('#nt-texto'), c = hoja?.querySelector('#nt-cont'); if (!t || !c) return;
    const l = t.value.trim().length; c.textContent = l > TOPE ? `Te sobran ${l - TOPE}` : `${l} / ${TOPE}`; c.classList.toggle('mal', l > TOPE);
  }
  /** El color elegido se dice con su nombre, no solo con el punto. */
  function nombrarColor() {
    const v = hoja?.querySelector('input[name=color]:checked')?.value, n = hoja?.querySelector('#nt-color-n');
    if (n) n.textContent = (COLORES.find(([id]) => id === v) || COLORES[0])[1];
  }
  const desplegar = (id) => { const d = hoja?.querySelector('#nt-d-' + id); if (d) d.open = true; };

  async function abrir({ nota = false } = {}) {
    abierta = true; mensaje = ''; const sh = window.AO_MOVIL?.shell; capa = sh?.activo ? sh.capaExterna(() => { capa = null; cerrar(); }) : null;
    hoja = document.createElement('section'); hoja.id = 'nbNotas'; hoja.className = 'nt-hoja'; hoja.setAttribute('role', 'dialog');
    hoja.setAttribute('aria-modal', 'false'); /* no modal: no bloquea la oficina */ hoja.setAttribute('aria-labelledby', 'nt-t'); hoja.tabIndex = -1;
    hoja.setAttribute('data-shell', ''); // junto a una vista es parte de la página, como la barra y Dimitri: modal.js no la deja inerte y Tab la recorre; una ventana de verdad sí la bloquea
    armarHoja(); if (nota) desplegar('nota');
    document.body.appendChild(hoja); pintarHoja(); pintarCampana(); hoja.focus();
    hoja.addEventListener('click', alClic); hoja.addEventListener('input', (e) => { if (e.target.id === 'nt-texto') contar(); }); hoja.addEventListener('submit', alEnviar);
    hoja.addEventListener('change', (e) => { const p = e.target.dataset?.p; if (p) guardarPref(p, e.target.checked); else if (e.target.name === 'color') nombrarColor(); });
    document.addEventListener('keydown', alTecla);
    await cargar(); if (!pref) { await Promise.all([cargarPref(), cargarTg()]); if (abierta) pintarHoja(); }
    if (!personas) { try { personas = (await api('/api/notas-personales/personas')).personas; } catch { personas = []; } if (abierta) pintarHoja(); }
  }
  function alTecla(e) { if (e.key === 'Escape' && abierta) { e.stopPropagation(); cerrar(); } }
  function cerrar() {
    const c = capa; capa = null; c?.soltar(); document.removeEventListener('keydown', alTecla); clearTimeout(tgT);
    abierta = false; hoja?.remove(); hoja = null; pintarCampana(); campana?.focus();
  }

  async function alClic(e) {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, li = b.closest('[data-id]');
    if (a === 'x') return cerrar();
    if (a === 'reintentar') { // la zona se repinta SIEMPRE al volver: si falla otra vez, el botón queda vivo y con el foco
      b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Cargando…'; pintado.avisos = null; await cargar();
      if (hoja && (!document.activeElement || document.activeElement === document.body)) (hoja.querySelector('[data-a=reintentar]') || hoja).focus(); // un botón apagado suelta el foco
      return;
    }
    if (a.startsWith('tg-')) return accionTg(a);
    if (a === 'abrir') {
      const id = b.dataset.e.slice(6);
      if (b.dataset.aid) api('/api/notificaciones/leer', { metodo: 'POST', cuerpo: { ids: [b.dataset.aid] } }).then(cargar).catch(() => {});
      cerrar(); abrirTarea(id); return;
    }
    try {
      if (a === 'leidas') await api('/api/notificaciones/leer', { metodo: 'POST', cuerpo: { todas: true } });
      else if (li && (a === 'cerrar' || a === 'reportar')) {
        await api(`/api/notas-personales/${li.dataset.id}/${a}`, { metodo: 'POST' });
        if (a === 'reportar') { N.aviso('Cerré la nota. Un administrador podrá leerla porque la reportaste.'); await api(`/api/notas-personales/${li.dataset.id}/cerrar`, { metodo: 'POST' }); }
      }
    } catch (err) { N.aviso(err.message); }
    await cargar();
  }
  async function alEnviar(e) {
    e.preventDefault(); const f = e.target, btn = f.querySelector('button[type=submit]'), msg = f.querySelector('.nb-msg');
    const cuerpo = f.cuerpo.value.trim(); if (!cuerpo) { msg.textContent = 'Escribe la nota.'; return; }
    btn.disabled = true; btn.setAttribute('aria-busy', 'true'); msg.textContent = 'Enviando…';
    try {
      await api('/api/notas-personales', { metodo: 'POST', cuerpo: { para: f.para.value, cuerpo, color: f.color.value } });
      mensaje = 'Nota dejada ✓'; f.cuerpo.value = ''; contar(); msg.textContent = mensaje;
    } catch (err) { msg.textContent = err.message; }
    btn.disabled = false; btn.removeAttribute('aria-busy');
  }

  /* «Ana se conectó» (N2b): un aviso pequeño abajo a la izquierda, sin sonido, que se va a los 6 s. Una vez por visita lo garantiza el servidor; aquí se juntan las ráfagas. */
  function avisoConexion(id) {
    const p = (N.presentes?.() || []).find((x) => x.userId === id);
    if (!aviso.some((x) => x.id === id)) aviso.push({ id, nombre: p?.nombre || 'Alguien' });
    let el = document.getElementById('nbConexion');
    if (!el) { el = document.createElement('div'); el.id = 'nbConexion'; el.className = 'nt-conexion'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
    const n = aviso.length, texto = n === 1 ? `${aviso[0].nombre} se conectó` : `${aviso[0].nombre} y ${n - 1} más se conectaron`;
    el.innerHTML = `<span>${esc(texto)}</span> ${datos?.notasActivas ? `<button type="button" class="sg-btn" data-a="escribir">Escribirle</button>` : ''}`;
    el.querySelector('[data-a=escribir]')?.addEventListener('click', async () => {
      const id0 = aviso[0].id; quitarAviso(); if (!abierta) await abrir({ nota: true }); else desplegar('nota');
      const s = hoja?.querySelector('#nt-para'), o = s && [...s.options].find((x) => x.value === `persona:${id0}`);
      if (o) { s.value = o.value; hoja.querySelector('#nt-texto')?.focus(); }
    });
    clearTimeout(avisoT); avisoT = setTimeout(quitarAviso, 6000);
  }
  function quitarAviso() { aviso = []; document.getElementById('nbConexion')?.remove(); }
  window.addEventListener('ao:conexion', (e) => { if (activo && e.detail?.userId) avisoConexion(e.detail.userId); });
  window.addEventListener('ao:nota', () => cargar());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cargar(); });
  try { new MutationObserver(() => { if (campana) colocar(); }).observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true }); } catch { /* sin observador: se coloca en cada sondeo */ }
  N.notas = { abrir, cerrar, recargar: cargar, porDia };
  cargar();
})();
