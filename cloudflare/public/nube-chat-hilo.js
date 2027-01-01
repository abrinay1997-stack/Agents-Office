/* El hilo del chat del equipo: lo puro y lo que se pinta por partes (lo trae nube-chat.js).
   · MEMORIA: cada conversación abierta se recuerda en la página (12 como mucho, 200 mensajes cada una) para pintarla en el acto al volver;
     la red reconcilia detrás. Nunca en localStorage ni sessionStorage: son mensajes y nombres. Se olvida lo que deja de venir en el resumen.
   · ENVÍO: el mensaje sale en pantalla al instante («Enviando…») y viaja en una cola por conversación. Si falla se queda con «No se envió»
     y dos botones; NUNCA se reintenta solo (el servidor no deduplica).
   · Se pinta por partes (por `data-k`): la caja de escribir y el scroll de quien lee arriba no se tocan. Todo texto pasa por esc(). */
(() => {
  'use strict';
  const N = window.AO_NUBE; if (!N || N.chatHilo) return;
  const { api, esc } = N;
  const MAX_CONV = 12, MAX_MSGS = 200, JUNTO_MS = 5 * 60_000, EDITA_MS = 15 * 60_000;
  const HILO_MS = 10_000, HILO_VIVO_MS = 30_000, ESCRIBE_CADA_MS = 3000, ESCRIBE_DURA_MS = 6000;
  const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" `
    + `stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = { x: svg('<path d="M6 6l12 12M18 6 6 18"/>'), atras: svg('<path d="m14.5 5-7 7 7 7"/>') };

  // ---------- lo puro ----------
  const hora = (t) => new Date(t).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  const claveDia = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  /** «Hoy», «Ayer» o «lun 28 dic». */
  function diaTxt(t, ahora = Date.now()) {
    const k = claveDia(t); if (k === claveDia(ahora)) return 'Hoy'; if (k === claveDia(ahora - 86_400_000)) return 'Ayer';
    return new Date(t).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '');
  }
  const nombre = (c) => (c.tipo === 'directo' ? c.nombre : '#' + c.nombre);
  /** Texto plano → HTML seguro: escapado, saltos de línea y enlaces http(s) (lo único que se adorna). */
  const cuerpoHTML = (t) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`).replace(/\n/g, '<br>');
  /** ¿Va pegado al anterior? Mismo autor, mismo día y a menos de 5 minutos: sin nombre ni hora a la vista. */
  function vaJunto(prev, m) {
    if (!prev || prev.borrado || m.borrado || claveDia(prev.at) !== claveDia(m.at) || m.at - prev.at >= JUNTO_MS) return false;
    return (!!prev.mio && !!m.mio) || (prev.deId != null && prev.deId === m.deId);
  }
  /** Lo recordado + lo que acaba de decir el servidor (sus 50 últimos). Lo más viejo ya cargado se conserva si no queda un hueco en medio;
   *  lo que se acaba de enviar y el servidor aún no devuelve (`local`) no se pierde. → { msgs, hayMasViejos } */
  function fundir(local, srv, hayMas, habiaViejos) {
    if (!srv.length) return { msgs: local.filter((m) => m.local), hayMasViejos: false };
    const min = srv[0].id, max = srv.at(-1).id, solapa = local.some((m) => !m.local && m.id >= min);
    let viejos = local.filter((m) => m.id < min); if (viejos.length && !solapa && hayMas) viejos = []; // puede faltar un tramo: se empieza de nuevo
    return { msgs: [...viejos, ...srv, ...local.filter((m) => m.local && m.id > max)], hayMasViejos: viejos.length ? !!habiaViejos : !!hayMas };
  }

  // ---------- la memoria de conversaciones (solo en la página) ----------
  const memoria = new Map();
  function entrada(id) {
    let e = memoria.get(id);
    if (!e) {
      e = { id, msgs: [], pend: [], cambios: new Map(), casados: new Set(), hayMasViejos: false, listo: false, ultimoVisto: 0, scroll: null, borrador: '', nuevos: null, t: 0 };
      memoria.set(id, e);
    }
    e.t = Date.now();
    if (memoria.size > MAX_CONV) { // se va la menos reciente (nunca una con algo sin enviar)
      const v = [...memoria.values()].filter((x) => x !== e && !x.pend.length).sort((a, b) => a.t - b.t)[0]; if (v) memoria.delete(v.id);
    }
    return e;
  }
  function olvidar(id) { if (canal?.id === id) soltar(); memoria.delete(id); }
  function olvidarTodo() { soltar(); memoria.clear(); }
  /** Lo que ya no viene en el resumen (salí del canal, se archivó) se borra de la memoria: no se vuelve a pintar. */
  function podar(ids) { const s = new Set(ids); for (const id of [...memoria.keys()]) if (!s.has(id)) olvidar(id); }

  // ---------- el hilo abierto ----------
  let der = null, canal = null, e = null, ctx = {}, st = { editando: null, borrando: null, sel: null };
  let tHilo = 0, tEscribe = 0, escribe = null, ultimoEscribi = 0, cargandoViejos = false, nT = 0, nl = 0;
  const $ = (s) => der?.querySelector(s);
  const abierto = (id) => !!der && der.isConnected && canal?.id === id;
  const enVivo = () => { try { return N.conexion?.() === 'conectado'; } catch { return false; } };
  const tactil = () => matchMedia('(hover: none)').matches;
  const alFondo = (h) => h.scrollHeight - h.scrollTop - h.clientHeight < 60;

  function soltar() {
    if (e && der) {
      const ta = $('#ch-texto'), h = $('#ch-hilo'); if (ta) e.borrador = ta.value; if (h) e.scroll = alFondo(h) ? null : h.scrollTop;
      if (e.msgs.length > MAX_MSGS) { e.msgs = e.msgs.slice(-MAX_MSGS); e.hayMasViejos = true; }
      e.nuevos = null;
    }
    clearTimeout(tHilo); clearTimeout(tEscribe); der = null; canal = null; e = null; escribe = null; st = { editando: null, borrando: null, sel: null };
  }

  function armazon() {
    const c = canal, nom = esc(nombre(c));
    const atras = ctx.movil() ? `<button type="button" class="ch-ic" data-a="atras" aria-label="Volver a la lista">${IC.atras}</button>` : '';
    const sil = c.tipo !== 'directo' ? `<button type="button" class="ch-bt" data-a="silenciar" aria-pressed="${c.silenciado ? 'true' : 'false'}">${c.silenciado ? 'Silenciado' : 'Silenciar'}</button>` : '';
    const pie = ctx.soloLee() ? '<p class="ch-vacio ch-solo">Con acceso de lectura puedes leer este canal, no escribir.</p>'
      : `<form class="ch-form"><label for="ch-texto" class="ch-oculto">Escribir en ${nom}</label>`
        + `<textarea id="ch-texto" rows="1" maxlength="4200" placeholder="Escribe un mensaje…" enterkeyhint="${ctx.movil() ? 'enter' : 'send'}"></textarea>`
        + '<button type="submit" class="ch-enviar">Enviar</button></form>';
    return `<div class="ch-cab"><span class="ch-tit">${atras}<h2 id="ch-th" tabindex="-1">${nom}</h2></span>`
      + `<span class="ch-cab-a">${sil}<button type="button" class="ch-ic" data-a="x" aria-label="Cerrar el chat">${IC.x}</button></span></div>`
      + `<div class="ch-hilo" id="ch-hilo" tabindex="0" aria-label="Mensajes de ${nom}"></div>`
      + '<p class="ch-red" id="ch-red" hidden>Sin conexión. <button type="button" class="ch-bt" data-a="recargar">Reintentar</button></p>'
      + `<p class="ch-escribe" id="ch-escribe" aria-hidden="true"></p>${pie}<p class="nb-msg ch-msg" id="ch-msg" aria-hidden="true"></p>`;
  }

  /** Abre (o vuelve a) una conversación dentro de `nodo`: pinta de memoria en el acto y pide lo nuevo detrás. */
  function abrir(nodo, c, contexto, { foco = true } = {}) {
    if (der === nodo && canal?.id === c.id && nodo.querySelector('#ch-hilo')) { canal = c; if (foco) enfocar(); return; }
    soltar(); der = nodo; canal = c; ctx = contexto; e = entrada(c.id); nl = c.noLeidos || 0; e.nuevos = null;
    der.innerHTML = armazon();
    const ta = $('#ch-texto'); if (ta) { ta.value = e.borrador || ''; crecer(ta); }
    pintar({ inicio: true }); if (foco) enfocar();
    try { localStorage.setItem('ao.chat.ultimo', String(c.id)); } catch { /* sin almacén: solo se pierde «la última abierta» */ }
    cargar(c.id); sondear();
  }
  function enfocar() { ($('#ch-texto') || $('#ch-th'))?.focus(); }
  /** El resumen trae el canal al día (silenciado, nombre): la cabecera lo sigue sin rehacer nada. */
  function alDia(c) {
    if (!canal || c.id !== canal.id) return; canal = c;
    const b = $('[data-a=silenciar]'); if (b) { b.setAttribute('aria-pressed', c.silenciado ? 'true' : 'false'); b.textContent = c.silenciado ? 'Silenciado' : 'Silenciar'; }
  }
  const red = (mal) => { const r = $('#ch-red'); if (r) r.hidden = !mal; };
  /** La caja crece de 1 a 6 líneas; quien estaba al final del hilo sigue al final (la caja no le tapa lo último). */
  function crecer(ta) {
    const h = $('#ch-hilo'), pegado = h && alFondo(h);
    ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 6 * 24 + 18) + 'px'; $('.ch-enviar')?.classList.toggle('hay', !!ta.value.trim());
    if (pegado) h.scrollTop = h.scrollHeight;
  }

  // ---------- pintar por partes ----------
  function accionesHTML(m, c) {
    if (m.pend === 'fallo') {
      return `<span class="ch-acc ch-conf" role="group" aria-label="Mensaje sin enviar"><span class="ch-est mal">No se envió</span>`
        + `<button type="button" data-a="reintentar" data-id="${m.id}">Reintentar</button><button type="button" data-a="descartar" data-id="${m.id}">Descartar</button></span>`;
    }
    if (m.pend) return '<span class="ch-est">Enviando…</span>';
    const borra = m.mio || (N.yo()?.rol === 'admin' && !c.privado && c.tipo !== 'directo'), edita = m.mio && Date.now() - m.at < EDITA_MS;
    if (ctx.soloLee() || (!borra && !edita)) return '';
    if (st.borrando === m.id) {
      return `<span class="ch-acc ch-conf" role="group" aria-label="Confirmar">¿Borrar? <button type="button" data-a="borrar-si" data-id="${m.id}">Sí, borrar</button>`
        + `<button type="button" data-a="borrar-no" data-id="${m.id}">No</button></span>`;
    }
    return `<span class="ch-acc">${edita ? `<button type="button" data-a="editar" data-id="${m.id}">Editar</button>` : ''}`
      + `${borra ? `<button type="button" data-a="borrar" data-id="${m.id}">Borrar</button>` : ''}</span>`;
  }
  function piezaMensaje(m, prev, c) {
    const k = 'm' + m.id, jun = vaJunto(prev, m);
    if (m.borrado) return { k, m: m.id, cls: 'ch-m ch-borrado', f: 'b', html: '<i>Mensaje borrado</i>' };
    if (st.editando === m.id) {
      return { k, m: m.id, cls: 'ch-m mio ch-editando', f: 'ed', html: '<form class="ch-edit"><label class="ch-oculto" for="ch-ed">Editar el mensaje</label>'
        + `<textarea id="ch-ed" rows="2" maxlength="4200">${esc(m.cuerpo)}</textarea><span class="ch-acc ch-conf">`
        + '<button type="submit" class="ch-pri">Guardar</button><button type="button" data-a="editar-no">Cancelar</button></span></form>' };
    }
    const h = esc(hora(m.at)), acc = accionesHTML(m, c), ed = m.editado ? ' · editado' : '';
    const quien = jun ? `<span class="ch-oculto">${esc(m.mio ? 'Tú' : m.de)}, ${h}${ed}. </span>`
      : `<div class="ch-quien">${m.mio ? '<span class="ch-oculto">Tú, </span>' : `<b>${esc(m.de)}</b> `}<small>${h}${ed}</small></div>`;
    const cls = `ch-m${m.mio ? ' mio' : ''}${jun ? ' junto' : ''}${m.pend ? ' ch-pend' : ''}${m.pend === 'fallo' ? ' ch-fallo' : ''}${st.sel === m.id ? ' sel' : ''}`;
    const marca = jun && m.editado ? ' <small class="ch-editado">editado</small>' : '';
    return { k, m: m.id, cls, f: [cls, h, ed, m.de, m.cuerpo, acc].join('\u0001'), html: `${quien}<div class="ch-txt" title="${h}">${cuerpoHTML(m.cuerpo)}${marca}</div>${acc}` };
  }
  function piezas() {
    const c = canal, lista = [...e.msgs, ...e.pend.map((p) => ({ id: p.t, mio: true, cuerpo: p.cuerpo, at: p.at, pend: p.estado }))], out = [];
    if (e.hayMasViejos) out.push({ k: 'viejos', cls: 'ch-vacio ch-mas', f: 'v', html: '<button type="button" class="ch-bt" data-a="viejos">Cargar mensajes anteriores</button>' });
    if (!lista.length) {
      if (!e.listo) return [{ k: 'fant', cls: 'ch-fant', f: 'f', html: '<i></i><i></i><i></i>' }];
      const con = c.tipo === 'directo' ? `con ${esc(c.nombre)}` : `en ${esc(nombre(c))}`;
      return [{ k: 'vacio', cls: 'ch-vacio ch-inicio', f: con, html: `Aquí empieza la conversación ${con}.` }];
    }
    let prev = null, dia = '';
    for (const m of lista) {
      const d = claveDia(m.at);
      if (d !== dia) { dia = d; const t = esc(diaTxt(m.at)); out.push({ k: 'd' + d, cls: 'ch-dia', f: t, html: `<span>${t}</span>` }); }
      if (e.nuevos != null && m.id === e.nuevos) out.push({ k: 'nuevos', cls: 'ch-dia ch-nuevos', f: 'n', html: '<span>Nuevos</span>' });
      out.push(piezaMensaje(m, prev, c)); prev = m;
    }
    return out;
  }
  /** Solo cambia lo que cambió. `abajo`: pegarse al final si ya se estaba ahí; `fondo`: ir al final siempre (lo propio); `anclar`: al cargar anteriores. */
  function pintar({ abajo = false, fondo = false, anclar = false, inicio = false } = {}) {
    const h = $('#ch-hilo'); if (!h || !e) return;
    const pegado = alFondo(h), top = h.scrollTop, alto = h.scrollHeight;
    N.chat.reconciliar(h, piezas());
    if (inicio) {
      const linea = h.querySelector('.ch-nuevos');
      h.scrollTop = linea ? Math.max(0, linea.offsetTop - 8) : e.scroll != null ? e.scroll : h.scrollHeight;
    } else if (fondo || (abajo && pegado)) h.scrollTop = h.scrollHeight;
    else if (anclar) h.scrollTop = top + (h.scrollHeight - alto);
  }
  /** El nodo de un provisional pasa a ser el del mensaje real: mismo objeto, sin parpadeo. */
  function cambiarClave(de, a) { const n = $('#ch-hilo')?.querySelector(`[data-k="m${de}"]`); if (n) { n.dataset.k = 'm' + a; n.dataset.m = String(a); } }

  // ---------- la red ----------
  /** Lo enviado que el servidor ya devuelve en el hilo (antes de que conteste el POST) se da por confirmado aquí. */
  function casar(x, id) {
    for (const p of [...x.pend]) {
      if (p.estado !== 'enviando') continue;
      const m = x.msgs.find((y) => y.mio && !y.borrado && y.id > p.desde && y.cuerpo === p.cuerpo && !x.casados.has(y.id)); if (!m) continue;
      x.casados.add(m.id); x.pend.splice(x.pend.indexOf(p), 1); if (abierto(id)) cambiarClave(p.t, m.id);
    }
  }
  function aplicarCambios(x) {
    for (const [id, c] of x.cambios) { const m = x.msgs.find((y) => y.id === id); if (m) Object.assign(m, c); }
  }
  async function cargar(id, { marcar = true } = {}) {
    const x = memoria.get(id); if (!x) return;
    let d;
    try { d = await api(`/api/chat/canales/${id}/mensajes?limite=50`); }
    catch (err) { // ya no soy de ese canal (o no existe): su memoria se borra; sin red: lo pintado se queda y se ofrece reintentar
      if ([401, 403, 404].includes(err.estado)) { const era = abierto(id); olvidar(id); if (era) ctx.alPerder?.(id); } else if (abierto(id)) red(true);
      return;
    }
    if (memoria.get(id) !== x) return; // se olvidó mientras viajaba
    const eraListo = x.listo, ultimoAntes = x.msgs.reduce((a, m) => Math.max(a, m.id), 0);
    const r = fundir(x.msgs, d.mensajes || [], !!d.hayMas, x.hayMasViejos); x.msgs = r.msgs; x.hayMasViejos = r.hayMasViejos; x.listo = true;
    casar(x, id); aplicarCambios(x);
    if (!abierto(id)) return;
    red(false);
    const ajenos = x.msgs.filter((m) => m.id > ultimoAntes && !m.mio && !m.borrado).length;
    let alNuevo = false;
    if (nl) { const aj = x.msgs.filter((m) => !m.mio && !m.borrado); x.nuevos = aj[Math.max(0, aj.length - nl)]?.id ?? null; nl = 0; alNuevo = x.nuevos != null; }
    if (eraListo && ajenos) ctx.anunciar(`${ajenos === 1 ? '1 mensaje nuevo' : ajenos + ' mensajes nuevos'} en ${nombre(canal)}`);
    pintar({ abajo: true, inicio: alNuevo });
    const ult = x.msgs.filter((m) => !m.local).at(-1)?.id || 0;
    if (marcar && !document.hidden && ult > x.ultimoVisto) {
      x.ultimoVisto = ult; await api(`/api/chat/canales/${id}/leido`, { metodo: 'POST', cuerpo: { hasta: ult } }).catch(() => {}); ctx.alLeer?.();
    }
  }
  async function cargarViejos() {
    const x = e, primero = x?.msgs[0]; if (!primero || !canal || cargandoViejos) return;
    cargandoViejos = true; const id = canal.id;
    try {
      const d = await api(`/api/chat/canales/${id}/mensajes?limite=50&antes=${primero.id}`);
      if (memoria.get(id) !== x) return;
      const ya = new Set(x.msgs.map((m) => m.id)); x.msgs = [...d.mensajes.filter((m) => !ya.has(m.id)), ...x.msgs]; x.hayMasViejos = d.hayMas;
      if (abierto(id)) pintar({ anclar: true });
    } catch (err) { ctx.fallar(err.message); } finally { cargandoViejos = false; }
  }
  function sondear() {
    clearTimeout(tHilo); if (!der || !canal) return;
    tHilo = setTimeout(async () => { if (!document.hidden && canal) await cargar(canal.id); sondear(); }, enVivo() ? HILO_VIVO_MS : HILO_MS);
  }

  // ---------- enviar: al instante en pantalla, en cola hacia el servidor ----------
  function enviar() {
    const ta = $('#ch-texto'); if (!ta || !e) return; const cuerpo = ta.value.trim(); if (!cuerpo) return;
    ta.value = ''; e.borrador = ''; crecer(ta);
    e.pend.push({ t: 't' + (++nT), cuerpo, estado: 'enviando', at: Date.now(), desde: e.msgs.reduce((a, m) => Math.max(a, m.id), 0) });
    ctx.fallar(''); pintar({ fondo: true }); bombear(e);
  }
  /** Uno tras otro, en orden, por conversación. Un fallo NO se repite solo: se queda a la vista con «Reintentar» y «Descartar». */
  async function bombear(x) {
    if (x.enviando) return; x.enviando = true; const id = x.id;
    try {
      for (;;) {
        const p = x.pend.find((y) => y.estado === 'enviando'); if (!p) break;
        try {
          const d = await api(`/api/chat/canales/${id}/mensajes`, { metodo: 'POST', cuerpo: { cuerpo: p.cuerpo } }), real = d.mensaje?.id;
          const i = x.pend.indexOf(p);
          if (i >= 0) { // si el hilo ya lo trajo, `casar` lo quitó antes
            x.pend.splice(i, 1);
            if (real != null && !x.msgs.some((m) => m.id === real)) {
              const yo = N.yo() || {}; x.casados.add(real);
              x.msgs.push({ id: real, de: yo.nombre || 'Tú', deId: yo.id ?? null, cuerpo: p.cuerpo, at: p.at, mio: true, editado: false, borrado: false, local: true });
              if (abierto(id)) cambiarClave(p.t, real);
            }
          }
        } catch (err) { p.estado = 'fallo'; p.motivo = err.message; if (abierto(id)) ctx.fallar(`No se envió: ${err.message}`); }
        if (abierto(id)) pintar({ abajo: true });
      }
    } finally { x.enviando = false; }
    if (memoria.get(id) === x) cargar(id); // la verdad del servidor (y la lista de la izquierda) detrás
  }

  // ---------- editar y borrar: al instante, y se deshace si el servidor dice que no ----------
  async function cambio(id, nuevo, pedir) {
    const x = e, cid = canal.id, m = x.msgs.find((y) => y.id === id); if (!m) return;
    const antes = { cuerpo: m.cuerpo, editado: m.editado, borrado: m.borrado };
    x.cambios.set(id, nuevo); Object.assign(m, nuevo); pintar(); enfocar();
    try { await pedir(); x.cambios.delete(id); }
    catch (err) {
      x.cambios.delete(id); const k = x.msgs.find((y) => y.id === id); if (k) Object.assign(k, antes);
      if (abierto(cid)) { ctx.fallar(err.message); pintar(); }
    }
    if (memoria.get(cid) === x) cargar(cid, { marcar: false });
  }
  function guardarEdicion(form) {
    const id = st.editando, m = e?.msgs.find((y) => y.id === id), cuerpo = form.querySelector('textarea').value.trim(); if (!m || !cuerpo) return;
    st.editando = null; if (cuerpo === m.cuerpo) { pintar(); return enfocar(); }
    cambio(id, { cuerpo, editado: true }, () => api(`/api/chat/mensajes/${id}`, { metodo: 'PATCH', cuerpo: { cuerpo } }));
  }
  function editar(id) { st = { editando: id, borrando: null, sel: null }; pintar(); const ed = $('#ch-ed'); if (ed) { ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length); } }

  // ---------- lo que la persona hace ----------
  /** Un clic dentro del hilo. → true si era suyo. */
  function clic(a, b, ev) {
    if (!der || !canal) return false;
    const id = b?.dataset.id, num = Number(id);
    if (!a) { // tocar un mensaje en una pantalla táctil enseña sus acciones; tocar fuera las guarda
      const m = ev.target.closest?.('.ch-m[data-m]'), mid = m && !ev.target.closest('a, textarea') ? Number(m.dataset.m) : null;
      const nuevo = tactil() && mid && mid !== st.sel && m.querySelector('.ch-acc') ? mid : null;
      if (nuevo !== st.sel) { st.sel = nuevo; pintar(); }
      return false;
    }
    if (a === 'viejos') { cargarViejos(); return true; }
    if (a === 'recargar') { red(false); cargar(canal.id); return true; }
    if (a === 'silenciar') { silenciar(); return true; }
    if (a === 'editar') { editar(num); return true; }
    if (a === 'editar-no') { st.editando = null; pintar(); enfocar(); return true; }
    if (a === 'borrar') { st = { editando: null, borrando: num, sel: st.sel }; pintar(); $(`[data-a="borrar-no"][data-id="${num}"]`)?.focus(); return true; }
    if (a === 'borrar-no') { st.borrando = null; pintar(); enfocar(); return true; }
    if (a === 'borrar-si') { st.borrando = null; cambio(num, { borrado: true, cuerpo: '' }, () => api(`/api/chat/mensajes/${num}`, { metodo: 'DELETE' })); return true; }
    if (a === 'reintentar') { const p = e.pend.find((y) => y.t === id); if (p && p.estado === 'fallo') { p.estado = 'enviando'; ctx.fallar(''); pintar(); bombear(e); } return true; }
    if (a === 'descartar') { e.pend = e.pend.filter((y) => y.t !== id); ctx.fallar(''); pintar(); enfocar(); return true; }
    return false;
  }
  async function silenciar() {
    const c = canal, era = !!c.silenciado; alDia({ ...c, silenciado: !era });
    try { await api(`/api/chat/canales/${c.id}/silenciar`, { metodo: 'POST', cuerpo: { silenciado: !era } }); ctx.alLeer?.(); }
    catch (err) { if (canal?.id === c.id) alDia({ ...canal, silenciado: era }); ctx.fallar(err.message); }
  }
  function alEnviar(form) {
    if (form.classList.contains('ch-edit')) { guardarEdicion(form); return true; }
    if (form.classList.contains('ch-form')) { enviar(); return true; }
    return false;
  }
  function alEscribir(ev) {
    const t = ev.target; if (t.id !== 'ch-texto' || !e) return;
    e.borrador = t.value; crecer(t);
    if (t.value && enVivo() && Date.now() - ultimoEscribi > ESCRIBE_CADA_MS) { ultimoEscribi = Date.now(); api(`/api/chat/canales/${canal.id}/escribiendo`, { metodo: 'POST', cuerpo: {} }).catch(() => {}); }
  }
  /** Enter envía (Mayús+Enter baja de línea; en el teléfono Enter baja de línea); ↑ en la caja vacía edita lo último tuyo; Esc deja de editar. → true si se la quedó */
  function alTecla(ev) {
    const t = ev.target, compone = ev.isComposing || ev.keyCode === 229; if (!der || !der.contains(t)) return false;
    if (ev.key === 'Enter' && !ev.shiftKey && !compone && !ctx.movil() && (t.id === 'ch-texto' || t.id === 'ch-ed')) { ev.preventDefault(); t.closest('form')?.requestSubmit(); return true; }
    if (ev.key === 'ArrowUp' && t.id === 'ch-texto' && !t.value && !compone) {
      const m = [...e.msgs].reverse().find((y) => y.mio && !y.borrado && !y.local && Date.now() - y.at < EDITA_MS); if (m) { ev.preventDefault(); editar(m.id); return true; }
    }
    if (ev.key === 'Escape' && t.id === 'ch-ed') { st.editando = null; pintar(); enfocar(); return true; }
    return false;
  }

  /** «Dani está escribiendo…» (6 s): el nombre sale de lo que la página ya sabe (presencia o autores del hilo); nunca del evento, que solo trae un id. */
  function nombreDe(uid) { const p = (N.presentes?.() || []).find((y) => y.userId === uid); return p?.nombre || e?.msgs.find((m) => m.deId === uid)?.de || 'Alguien'; }
  function escribiendo(d) {
    if (!abierto(d.canal)) return;
    escribe = { de: d.de, hasta: Date.now() + ESCRIBE_DURA_MS };
    const el = $('#ch-escribe'); if (el) el.textContent = `${nombreDe(d.de)} está escribiendo…`; // sin repintar el hilo
    clearTimeout(tEscribe); tEscribe = setTimeout(() => { const e2 = $('#ch-escribe'); if (e2) e2.textContent = ''; escribe = null; }, ESCRIBE_DURA_MS + 50);
  }
  /** Llegó su mensaje: deja de «estar escribiendo». */
  function llego(d) { if (escribe && escribe.de === d.de && abierto(d.canal)) { clearTimeout(tEscribe); escribe = null; const el = $('#ch-escribe'); if (el) el.textContent = ''; } }

  N.chatHilo = {
    abrir, soltar, alDia, cargar, sondear, clic, alEnviar, alEscribir, alTecla, escribiendo, llego, podar, olvidar, olvidarTodo, IC, nombre,
    canal: () => canal, recuerda: (id) => memoria.has(id), puro: { fundir, vaJunto, diaTxt, cuerpoHTML },
  };
})();
