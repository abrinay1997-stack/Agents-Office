// Agents Office V4.4 (25 Sep 2026) — «Ajustes» (audit J5, I10, H4, H6, H9). Key «,» or the gear in the dock.
// Every setting that used to need a JSON file, as a form that explains itself: security, approvals, costs, notices,
// connectors, quality, the team; plus the company's figures (H4), the brand voice (H6) and «set the office up from my
// website» (H9). The server validates and writes office.config.local.json (settings.mjs).
// V4.5 (27 Sep 2026, the owner): two tabs that live in this browser, not on the server, so they work in the demo too —
// «Apariencia» (the theme: Claro by default, Oscuro, Automático) and «Atajos de teclado» (the list that was the ? sheet;
// ? still opens it, here). Both apply at once, with no Guardar. The Estudio's caps are a server group («Estudio»).
// 8 oct 2026: «Estado» (the office's health, src/health.js) is the first tab — it was a dock button and a window of its own. The gear
// carries its light; with something amber or red, the gear opens here. Key O opens it straight away.
import { modal } from './modal.js';
import { listaDeptos } from './deptos-nombre.js';
import { unaTeclaOn, setUnaTecla } from './teclas1.js'; // IMG-26 (6 Oct 2026)
import { conEstado, pedir, enviar } from './accion.js'; // 25 oct 2026: Guardar y las demás acciones dicen qué pasa
import { buscarAjustes } from './ajustes-buscar.js'; // 1 ene 2027: Ajustes es una pantalla, con buscador

export function initSettings({ served, esc, keys = [], runKey, theme, health = null }) {
  const btn = document.getElementById('topSettings');
  const el = document.createElement('div'); el.id = 'setOv'; el.hidden = true;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'setT');
  // 1 ene 2027 (pedido del dueño): no una ventana sino una PANTALLA. «Volver» a la izquierda, Guardar arriba, el buscador sobre la lista.
  const ICO = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICO_X = ICO('M6 6l12 12M18 6L6 18'), FAN = '<div class="sg-fan" aria-hidden="true"><i></i><i></i><i></i></div>', LEE = FAN + '<p class="sr" role="status">Cargando…</p>';
  el.innerHTML = `<div class="sg-box"><div class="sg-head"><button type="button" class="sg-x" aria-label="Volver: cerrar Ajustes" title="Cerrar (Esc)">${ICO('M15 5l-7 7 7 7')}<span>Volver</span></button>
      <h2 id="setT">Ajustes</h2><span class="sp"></span><span class="sg-st"></span><button type="button" class="sg-btn pri ac" data-a="save">Guardar</button></div>
    <div class="sg-wrap"><div class="sg-lado"><input type="search" class="sg-busca" placeholder="Buscar un ajuste" aria-label="Buscar un ajuste (tecla /)" autocomplete="off" spellcheck="false">
      <div class="sg-tabs" role="tablist" aria-label="Secciones"></div><div class="sg-res" role="group" aria-label="Resultados" hidden></div></div>
      <div class="sg-pane" role="tabpanel" tabindex="-1"></div></div>
    <div class="sg-foot"><span class="sg-msg" role="status" aria-live="polite"></span></div></div>`;
  document.body.appendChild(el);
  let data = null, sinAjustes = false, loadErr = '', tab = served ? 'general' : 'apariencia', opener = null, dirty = {}, cifras = null, voice = null;
  const tocadas = new Set(), errX = {}; // tocadas: secciones con lo suyo sin guardar (Cifras, Voz y una persona a medio escribir)
  const EXTRA = [['cifras', 'Cifras de la empresa'], ['voz', 'Voz de marca'], ['empresa', 'Preparar desde mi web']];
  const LOCAL = ['estado', 'apariencia', 'atajos'], NO_SAVE = ['empresa', ...LOCAL];
  const ESTADO = health ? [['estado', 'Estado']] : [];
  const ajeno = () => (Array.isArray(window.AO_AJUSTES_EXTRA) ? window.AO_AJUSTES_EXTRA : []); // pestañas que añade quien aloja la oficina (en la nube: Mi perfil y Equipo, cloudflare/public/nube.js); local: ninguna
  const propias = primera => ajeno().filter(t => !!t.primera === primera && !t.oculta).map(t => [t.key, t.label]); // «Mi perfil» va la primera
  const accion = k => ajeno().find(t => t.key === k)?.accion; // «Chat» y «Salir» no son secciones: hacen algo y cierran Ajustes
  // La lista tenía veintitantas secciones seguidas: se leen en cinco grupos. Una sección nueva sin grupo cae en «La oficina».
  const GRUPOS = [
    ['Tu cuenta', ['nube-perfil', 'nube-equipo', 'nube-chat']],
    ['La oficina', ['general', 'cifras', 'voz', 'empresa', 'revisar-web']],
    ['Agentes y control', ['nube-claudes', 'seguridad', 'aprobaciones', 'calidad', 'costos', 'limites', 'nube-modelos', 'nube-funciones']],
    ['Contenido', ['estudio', 'nube-series', 'contenido', 'anuncios']],
    ['Conexiones', ['conectores', 'nube-conectores', 'nube-conectar-claude', 'ia', 'avisos']],
    ['Personas y respaldo', ['equipo', 'restablecer']],
    ['Esta oficina', ['estado', 'apariencia', 'atajos']], // lo de este navegador y la salud de la oficina, al final (1 ene 2027)
    [' ', ['nube-salir']], // siempre lo último (Abrinay, 28 dic 2026)
  ];
  const grupoDe = k => { const i = GRUPOS.findIndex(g => g[1].includes(k)); return i < 0 ? 1 : i; };
  const lugar = k => { const i = GRUPOS[grupoDe(k)][1].indexOf(k); return grupoDe(k) * 100 + (i < 0 ? 99 : i); };
  const tabList = () => secciones().map(([k, t]) => [k, k === 'equipo' && ajeno().some(x => x.key === 'nube-equipo') ? 'Personas para tareas' : t]).sort((a, b) => lugar(a[0]) - lugar(b[0]));
  const secciones = () => (served && data ? [...propias(true), ...ESTADO, data.groups[0], ['apariencia', 'Apariencia'], ...data.groups.slice(1), ...EXTRA, ...propias(false), ['atajos', 'Atajos de teclado']] : [...propias(true), ...ESTADO, ['apariencia', 'Apariencia'], ...propias(false), ['atajos', 'Atajos de teclado']]);
  const THEME_NAME = { light: 'Claro', dark: 'Oscuro', auto: 'Automático' };
  function themeHTML() {
    const cur = theme ? theme.get() : 'light', sys = theme && theme.systemDark() ? 'oscuro' : 'claro';
    const opt = (v, note) => `<label class="sg-th"><input type="radio" name="sgTheme" value="${v}"${cur === v ? ' checked' : ''}><span class="sg-sw ${v}" aria-hidden="true"><i class="l"></i><i class="d"></i></span><b>${THEME_NAME[v]}</b><small>${note}</small><span class="sg-ok" aria-hidden="true">✓</span></label>`;
    return `<p class="sg-lead">Cómo se ve la oficina en este navegador. Se aplica al instante y se recuerda aquí: cada computadora elige el suyo.</p>
      <fieldset class="sg-theme"><legend>Tema</legend>${opt('light', 'El de siempre. Es el predeterminado.')}${opt('dark', 'Para la noche o una sala a oscuras.')}${opt('auto', `Sigue a tu sistema y cambia con él (ahora: ${sys}).`)}</fieldset>
      <fieldset class="sg-theme"><legend>Versión</legend>${[['auto', 'Automática'], ['movil', 'Móvil'], ['escritorio', 'Escritorio']].map(([v, t]) => `<label class="sg-th"><input type="radio" name="sgMv" value="${v}"${(localStorage.getItem('ao.movil') || 'auto') === v ? ' checked' : ''}><b>${t}</b></label>`).join('')}</fieldset>
      <p class="sg-lead">¿Grabas la pantalla? El modo para grabar (tecla V) pone un fondo neutro que no se quema en video.</p><p class="sg-lead">Versión 1.1.1 · © 2026 · Agents Office by Abrinay</p>`;
  }
  const keysHTML = () => `<div class="sg-keys"><label class="sg-k1"><input type="checkbox" class="sg-k1c"${unaTeclaOn() ? ' checked' : ''}> <span><b>Atajos de una tecla</b> (una letra sola, sin Ctrl). Apágalos si usas control por voz o si a veces pulsas teclas sin querer: Ctrl + K, Esc y las flechas siguen.</span></label><p class="sg-lead">Funcionan cuando no estás escribiendo. Pulsa una línea para hacerlo ahora. <kbd>?</kbd> abre esta lista desde cualquier sitio.</p>
    <div class="ks-grid">${keys.map(([h, rows]) => `<section><h3>${esc(h)}</h3>${rows.map(([k, t, key]) => key
      ? `<button type="button" class="ks-row" data-key="${esc(key)}"><kbd>${esc(k)}</kbd><span>${esc(t)}</span></button>`
      : `<div class="ks-row"><kbd>${esc(k)}</kbd><span>${esc(t)}</span></div>`).join('')}</section>`).join('')}</div></div>`;
  const msg = (t, bad) => { const m = el.querySelector('.sg-msg'); m.textContent = t || ''; m.classList.toggle('bad', !!bad); };
  const pendientes = () => { if (!served || el.hidden) return 0; if (data && !NO_SAVE.includes(tab) && !sinDatos(tab)) collect(); return Object.keys(dirty).length + tocadas.size; }; // lo editado y aún sin guardar, de TODAS las secciones
  const estado = (t, cls) => { const s = el.querySelector('.sg-st'); s.textContent = t || ''; s.className = 'sg-st' + (cls ? ' ' + cls : ''); };
  const marcar = () => { const n = pendientes(); estado(n ? 'Sin guardar' : '', n ? 'sin' : ''); if (n) msg(''); sucias(); };
  function sucias() { // la sección con cambios sin guardar lleva un punto junto a su nombre
    const g = new Set([...Object.keys(dirty).map(p => data?.fields.find(f => f.path === p)?.group), ...tocadas]);
    for (const b of el.querySelectorAll('.sg-tabs [data-tab]')) { const s = g.has(b.dataset.tab); b.toggleAttribute('data-sucia', s); if (s) b.title = 'Con cambios sin guardar'; else if (!b.dataset.luz) b.removeAttribute('title'); }
  }
  const val = p => (p in dirty ? dirty[p] : data.values[p]);
  function field(f) {
    const id = 'sg-' + f.path.replace(/\W/g, '-'), v = val(f.path), help = f.help ? `<small id="${id}-h">${esc(f.help)}</small>` : '', desc = f.help ? ` aria-describedby="${id}-h"` : '';
    const lab = `<label for="${id}">${esc(f.label)}${f.restart ? ' <i class="sg-re">se aplica al reiniciar</i>' : ''}</label>`;
    if (f.type === 'bool') return `<div class="sg-f sg-bool"><input type="checkbox" role="switch" id="${id}" data-p="${f.path}"${v ? ' checked' : ''}${desc}>${lab}${help}</div>`;
    if (f.type === 'select') return `<div class="sg-f">${lab}<select id="${id}" data-p="${f.path}"${desc}>${f.options.map(([k, t]) => `<option value="${k}"${v === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>${help}</div>`;
    if (f.type === 'number') return `<div class="sg-f">${lab}<input type="number" inputmode="decimal" id="${id}" data-p="${f.path}" value="${v ?? ''}"${f.default !== undefined ? ` placeholder="${f.default} (por defecto)"` : ''} min="${f.min}" max="${f.max}" step="${f.step || 1}"${desc}>${help}</div>`;
    if (f.type === 'time') return `<div class="sg-f">${lab}<input type="time" id="${id}" data-p="${f.path}" value="${esc(v || '')}"${desc}>${help}</div>`;
    if (f.type === 'list') return `<div class="sg-f">${lab}<textarea id="${id}" data-p="${f.path}" rows="3" placeholder="uno por línea"${desc}>${esc((v || []).join('\n'))}</textarea>${help}</div>`;
    if (f.type === 'depts') return `<fieldset class="sg-f sg-depts"><legend>${esc(f.label)}</legend>${listaDeptos().map(([k, t]) => `<label><input type="checkbox" data-p="${f.path}" data-d="${k}"${(v || []).includes(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}${help}</fieldset>`;
    if (f.type === 'checks') return `<fieldset class="sg-f sg-depts"><legend>${esc(f.label)}</legend>${f.options.map(([k, t]) => `<label><input type="checkbox" data-p="${f.path}" data-d="${k}"${(v ?? f.default ?? []).includes(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}${help}</fieldset>`;
    if (f.type === 'people') return `<div class="sg-f"><span class="sg-l">${esc(f.label)}</span>${help}<div class="sg-people" data-p="${f.path}">${(v || []).map((p, i) => personRow(p, i)).join('')}</div><button type="button" class="sg-btn" data-a="add-person">+ Añadir una persona</button></div>`;
    return `<div class="sg-f">${lab}<input type="text" id="${id}" data-p="${f.path}" value="${esc(v ?? '')}" maxlength="${f.max || 200}"${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}${desc}>${help}</div>`;
  }
  const personRow = p => `<div class="sg-person"><input aria-label="Nombre" placeholder="Nombre" value="${esc(p.name || '')}" data-k="name">
    <input aria-label="Id de Telegram (opcional)" placeholder="Id de Telegram (opcional)" value="${esc(p.telegram || '')}" data-k="telegram" inputmode="numeric">
    <select aria-label="Departamento" data-k="dept"><option value="">Toda la oficina</option>${listaDeptos().map(([k, t]) => `<option value="${k}"${(p.depts || [])[0] === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
    <button type="button" class="sg-del" data-a="del-person" aria-label="Quitar a ${esc(p.name || 'esta persona')}">${ICO_X}</button></div>`;
  function readPeople() { return [...el.querySelectorAll('.sg-person')].map(r => ({ name: r.querySelector('[data-k=name]').value.trim(), telegram: r.querySelector('[data-k=telegram]').value.trim(), depts: r.querySelector('[data-k=dept]').value ? [r.querySelector('[data-k=dept]').value] : [] })).filter(p => p.name); }
  let tabVista = '', firmaTabs = '';
  const nombreDe = k => tabList().find(([x]) => x === k)?.[1] || '';
  const conTit = h => `<h3 class="sg-tit">${esc(nombreDe(tab))}</h3>${h}`;
  const sinDatos = k => LOCAL.includes(k) || ajeno().some(t => t.key === k); // secciones que no salen de /api/settings
  function luces() { // la luz de Estado, junto a su nombre (ámbar o rojo, y dicho en el título)
    const e = el.querySelector('#sgt-estado'), s = health?.needsAttention() ? btn?.dataset.state : ''; if (!e) return;
    if (s === 'warn' || s === 'bad') { e.dataset.luz = s; e.title = 'Algo necesita tu atención'; } else if (e.dataset.luz) { delete e.dataset.luz; e.removeAttribute('title'); }
  }
  function pintaTabs(all) { // la lista se pinta UNA vez; al cambiar de sección solo se mueven la elegida y el tabindex
    const tabs = el.querySelector('.sg-tabs'), firma = JSON.stringify(all);
    if (firma !== firmaTabs) { // solo si cambia la lista o una etiqueta («Chat · 1 sin leer»)
      const arriba = tabs.scrollTop; firmaTabs = firma;
      const titulo = (k, i) => { const g = GRUPOS[grupoDe(k)][0]; return g && (!i || grupoDe(all[i - 1][0]) !== grupoDe(k)) ? `<span class="sg-gr${g.trim() ? '' : ' sg-sep'}" role="presentation">${g}</span>` : ''; };
      tabs.innerHTML = all.map(([k, t], i) => `${titulo(k, i)}<button type="button" role="tab" id="sgt-${k}" aria-controls="sgp" data-tab="${k}"${accion(k) ? ' data-acc' : ''}>${esc(t)}</button>`).join('');
      tabs.scrollTop = arriba; sucias();
    }
    for (const b of tabs.children) if (b.dataset.tab) { const s = b.dataset.tab === tab; b.setAttribute('aria-selected', s); b.tabIndex = s || b.hasAttribute('data-acc') ? 0 : -1; }
    luces();
  }
  const ESPERA = /^(Cargando|Abriendo|Leyendo)[^.]{0,48}…$/;
  function cuida() { // las secciones de la nube pintan ellas el panel: se les repone el título y su «Cargando…» se ve como líneas, sin saltos
    const pane = el.querySelector('.sg-pane'); if (el.hidden || !ajeno().some(t => t.key === tab)) return;
    if (!pane.querySelector(':scope > .sg-tit')) pane.insertAdjacentHTML('afterbegin', conTit(''));
    const esp = ESPERA.test([...pane.childNodes].filter(n => !n.classList?.contains('sg-tit') && !n.classList?.contains('sg-fan')).map(n => n.textContent).join('').trim());
    if (esp && !pane.querySelector(':scope > .sg-fan')) pane.insertAdjacentHTML('beforeend', FAN); else if (!esp) pane.querySelector(':scope > .sg-fan')?.remove();
    pane.classList.toggle('sg-esp', esp);
  }
  new MutationObserver(cuida).observe(el.querySelector('.sg-pane'), { childList: true, subtree: true }); // subtree: algunas cambian el texto de una caja suya
  function render() {
    const pane = el.querySelector('.sg-pane');
    const all = tabList();
    if ((!served || data || sinAjustes) && !all.some(([k]) => k === tab)) tab = served && all.some(([k]) => k === 'general') ? 'general' : all[0][0]; // sinAjustes: el servidor no tiene /api/settings (la nube hasta la fase 6): no se queda esperando para siempre
    pintaTabs(all);
    const cambio = tabVista !== tab, pinta = h => { pane.innerHTML = conTit(h); if (cambio) pane.scrollTop = 0; };
    if (cambio) { tabVista = tab; el.querySelector('.sg-tabs [aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    pane.id = 'sgp'; pane.setAttribute('aria-labelledby', 'sgt-' + tab); delete pane.dataset.nube; pane.classList.remove('sg-esp');
    el.querySelector('[data-a="save"]').hidden = NO_SAVE.includes(tab) || !served || ajeno().some(t => t.key === tab);
    const otra = ajeno().find(t => t.key === tab); if (otra) { pinta(''); otra.render(pane); cuida(); return; }
    if (tab === 'estado') return pinta(health.html());
    if (tab === 'apariencia') return pinta(themeHTML());
    if (tab === 'atajos') return pinta(keysHTML());
    if (!served) return pinta('<p class="sg-lead">Esta es la demo: el resto de los ajustes se cambia en la oficina real (<code>npm start</code>).</p>');
    if (!data) return pinta(loadErr ? `<p class="sg-lead" role="alert">${esc(loadErr)}</p><button type="button" class="sg-btn pri ac" data-a="reload">Reintentar</button>` : LEE);
    const espX = k => (errX[k] ? `<p class="sg-lead" role="alert">${esc(errX[k])}</p><button type="button" class="sg-btn pri ac" data-a="reload-x">Reintentar</button>` : LEE);
    if (tab === 'cifras') {
      const fila = c => `<tr>${[['name', 'Nombre'], ['value', 'Valor'], ['unit', 'Unidad'], ['note', 'Nota']].map(([k, t]) => `<td><input aria-label="${t}" placeholder="${t}" value="${esc(c[k] || '')}" data-c="${k}"></td>`).join('')}
        <td><button type="button" class="sg-del" data-a="del-cifra" aria-label="Quitar ${esc(c.name)}">${ICO_X}</button></td></tr>`;
      const tabla = () => `<div class="sg-tw"><table class="sg-cif"><thead><tr><th>Nombre</th><th>Valor</th><th>Unidad</th><th>Nota</th><th><span class="sr">Quitar</span></th></tr></thead>
        <tbody>${cifras.map(fila).join('')}</tbody></table></div><button type="button" class="sg-btn" data-a="add-cifra">+ Añadir una cifra</button>`;
      return pinta(`<p class="sg-lead">Precios, comisiones, metas, horarios: los agentes los leen antes de cada trabajo y los usan tal cual, en vez de adivinarlos. Se guardan en el cerebro de esta máquina.</p>${cifras === null ? espX('cifras') : tabla()}`);
    }
    if (tab === 'voz') return pinta(`<p class="sg-lead">Cómo habla tu marca: el tono, las palabras que usa y las que nunca, cómo firma. Todos los agentes la leen. Se guarda como la nota «voice» del Cerebro.</p>${voice === null ? espX('voz') : `<label for="sgVoice" class="sg-l">Voz de marca</label><textarea id="sgVoice" rows="16">${esc(voice)}</textarea>`}`);
    if (tab === 'empresa') return pinta(`<p class="sg-lead">Dame tu web y la oficina la lee: escribe en el Cerebro el perfil de tu empresa, tu oferta y precios, tu voz y las preguntas frecuentes; da instrucciones a cada jefe que aún no las tenga y propone cifras para confirmar. Tarda unos minutos; te aviso al terminar.</p>
      <div class="sg-f"><label for="sgUrl">Tu web</label><input id="sgUrl" type="url" placeholder="https://tuempresa.com" inputmode="url"></div>
      <div class="sg-f"><label for="sgAbout">Lo que la web no dice (opcional)</label><textarea id="sgAbout" rows="4" placeholder="A quién le vendes, qué te diferencia, qué nunca prometes…"></textarea></div>
      <button type="button" class="sg-btn pri" data-a="bootstrap">Leer mi web y preparar la oficina</button>`);
    const fs = data.fields.filter(f => f.group === tab);
    const extra = tab === 'anuncios' ? `<p class="sg-lead">Nada que gaste dinero ocurre sin tus dos clics ni por encima de estos topes, y todo se crea en pausa. Los agentes y tu asistente por MCP nunca gastan. El token y el secreto de Meta van solo en ${globalThis.AO_NUBE ? 'secretos del repositorio en GitHub' : 'variables de Windows'} (<code>META_ACCESS_TOKEN</code>, <code>META_APP_SECRET</code>), nunca aquí.</p>` : tab === 'avisos' ? `<p class="sg-lead">Telegram: ${data.telegram.on ? `encendido (${data.telegram.owners} dueño${data.telegram.owners === 1 ? '' : 's'})` : 'apagado — se enciende con dos variables de entorno; mira docs/telegram.md'}. Webhooks: ${data.hookToken ? 'con clave' : 'sin clave AO_HOOK_TOKEN'}.</p>` : tab === 'general' ? `<p class="sg-lead">${globalThis.AO_NUBE ? 'Estos ajustes valen para toda la oficina.' : `Estos ajustes se guardan en <code>${esc(data.localFile)}</code>: son de esta máquina y ganan sobre los del equipo.`} ${data.embeddings ? 'Búsqueda por significado: ' + esc(data.embeddings) + '.' : globalThis.AO_NUBE ? '' : 'Búsqueda por significado: apagada (se enciende sola si hay GEMINI_API_KEY, OPENAI_API_KEY o VOYAGE_API_KEY).'}</p>` : '';
    pinta(extra + fs.map(field).join(''));
  }
  const AVISO_NUBE = 'Los demás ajustes todavía no están en esta oficina de la nube: se cambian en la de tu computadora.';
  // Rapidez (1 ene 2027): los ajustes se piden una vez en reposo y se guardan; abrir pinta de memoria y la red solo revalida detrás.
  let pide = null, ver = 0; // ver sube al guardar: lo que se pidió antes ya no vale
  const trae = async () => { try { const r = await fetch('/api/settings'), j = await r.json(); return r.ok && Array.isArray(j.groups) ? j : null; } catch { return undefined; } };
  function repinta() { // sin tocar la sección que no depende de estos datos, y sin quitarle el foco a quien escribe
    if (tabVista === tab && sinDatos(tab) && tabList().some(([k]) => k === tab)) return pintaTabs(tabList());
    const a = document.activeElement, id = el.querySelector('.sg-pane').contains(a) ? a.id : ''; render(); if (id) document.getElementById(id)?.focus({ preventScroll: true });
  }
  function load() {
    if (!served) return Promise.resolve(render());
    return pide ||= (async () => {
      let j, v; loadErr = '';
      do { v = ver; j = await trae(); } while (v !== ver);
      const primera = !data;
      if (j === undefined && primera) loadErr = 'No pude cargar los ajustes: sin conexión con la oficina.';
      if (j === null && primera) { sinAjustes = true; if (!el.hidden) msg(AVISO_NUBE, true); } // con datos en memoria, un 503 de paso no es «aquí no existen»
      if (j && sinAjustes) { sinAjustes = false; if (el.querySelector('.sg-msg').textContent === AVISO_NUBE) msg(''); } // cualquier respuesta buena quita el aviso
      if (j && (primera || (!pendientes() && JSON.stringify(j) !== JSON.stringify(data)))) data = j; else if (!primera) return; // igual, o a medio editar: no se toca
      if (!el.hidden) repinta();
    })().finally(() => { pide = null; });
  }
  // Cifras y Voz: lo que hay en memoria solo sirve para pintar al instante. Se vuelven a pedir al abrir Ajustes y al entrar en su
  // sección (otra pantalla, «Revisar lo que leí» o un compañero pueden haberlas cambiado): guardar una lista vieja borraba lo nuevo.
  const verX = { cifras: 0, voz: 0 }, pX = {}, hayX = k => (k === 'cifras' ? cifras : voice), ponX = (k, v) => { if (k === 'cifras') cifras = v; else voice = v; };
  const traeX = k => pX[k] ||= (async () => {
    const v = verX[k], j = await pedir(k === 'cifras' ? '/api/cifras' : '/api/voice'), n = k === 'cifras' ? j.items : j.text; errX[k] = '';
    if (v !== verX[k] || tocadas.has(k)) return; // se guardó mientras tanto, o se está editando: lo que llega ya no manda
    const igual = JSON.stringify(n) === JSON.stringify(hayX(k)); ponX(k, n); if (!igual && tab === k && !el.hidden) repinta();
  })().finally(() => { pX[k] = null; });
  const pideX = k => traeX(k).catch(e => { if (hayX(k) !== null) return; errX[k] = `No pude leer ${k === 'cifras' ? 'las cifras' : 'la voz de marca'}: ${e.message}`; if (tab === k && !el.hidden) render(); });
  function extras() { if (served) { pideX('cifras'); pideX('voz'); } } // las dos a la vez, al abrir
  function loadTab() { if (served && (tab === 'cifras' || tab === 'voz')) return pideX(tab); }
  function collect() {
    for (const i of el.querySelectorAll('.sg-pane [data-p]')) {
      const p = i.dataset.p, f = data.fields.find(x => x.path === p); if (!f) continue;
      let v;
      if (f.type === 'bool') v = i.checked;
      else if (f.type === 'depts' || f.type === 'checks') v = [...el.querySelectorAll(`[data-p="${p}"][data-d]`)].filter(x => x.checked).map(x => x.dataset.d);
      else if (f.type === 'people') v = readPeople();
      else if (f.type === 'list') v = i.value.split('\n').map(s => s.trim()).filter(Boolean);
      else v = i.value;
      // V4.5: only what changed goes to the server — an empty number keeps its default (it was sent as 0, and «0» now means
      // «sin tope» for the Estudio), an untouched switch or list stays unset instead of being written as off or empty
      const o = data.values[p] ?? (f.type === 'checks' ? f.default : undefined);
      const same = f.type === 'number' ? v === '' || (o != null && +v === +o)
        : f.type === 'bool' ? (o == null ? !v : !!o === v)
        : f.type === 'depts' ? [...v].sort().join() === [...(o || [])].sort().join() // el orden en pantalla no es un cambio
        : Array.isArray(v) ? (o == null && !v.length) || JSON.stringify(v) === JSON.stringify(o)
        : String(v) === String(o ?? (f.type === 'select' ? f.options.find(([k]) => k === '')?.[0] ?? f.options[0]?.[0] : '') ?? ''); // sin valor guardado, el select enseña su primera opción: eso no es un cambio
      if (same) delete dirty[p]; else dirty[p] = v;
    }
  }
  const readCifras = () => [...el.querySelectorAll('.sg-cif tbody tr')].map(tr => Object.fromEntries([...tr.querySelectorAll('[data-c]')].map(i => [i.dataset.c, i.value.trim()])));
  // Guardar devuelve el texto de lo hecho o lanza el motivo; conEstado lo muestra en el botón y lo anuncia (src/accion.js)
  async function guardar() { // guarda TODO lo pendiente: los ajustes de cualquier sección, y las cifras y la voz si se tocaron
    const que = []; let reinicio = false, solo = '';
    for (const k of ['cifras', 'voz']) if (!tocadas.has(k) && pX[k]) await pX[k].catch(() => {}); // lo que no se tocó se guarda como está AHORA en el servidor, no como estaba al abrir
    if (tab === 'cifras' && cifras) cifras = readCifras(); if (tab === 'voz' && voice !== null) voice = el.querySelector('#sgVoice')?.value ?? voice;
    if (cifras && (tab === 'cifras' || tocadas.has('cifras'))) {
      const env = JSON.stringify(cifras), j = await enviar('/api/cifras', { items: cifras }); verX.cifras++;
      // lo escrito mientras se guardaba se queda en pantalla y sigue «sin guardar»
      if (JSON.stringify(tab === 'cifras' ? readCifras() : cifras) === env) { cifras = j.items; tocadas.delete('cifras'); if (tab === 'cifras') render(); }
      que.push('las cifras'); solo = `Guardadas ${j.items.length} cifras. Los agentes las usan desde su próxima tarea.`;
    }
    if (voice !== null && (tab === 'voz' || tocadas.has('voz'))) {
      const env = voice; await enviar('/api/voice', { text: env }); verX.voz++;
      if ((tab === 'voz' ? el.querySelector('#sgVoice')?.value ?? env : voice) === env) tocadas.delete('voz');
      que.push('la voz de marca'); solo = 'Guardada. Los agentes hablan así desde su próxima tarea.';
    }
    if (data && !sinDatos(tab)) collect();
    const env = { ...dirty }; // lo que se manda: lo que cambie mientras viaja no se da por guardado
    if (Object.keys(env).length) {
      const j = await enviar('/api/settings', { changes: env });
      if (j.errors?.length) throw new Error(j.errors.join(' · '));
      for (const [p, v] of Object.entries(env)) { // se confirma con la respuesta: lo guardado ya está en memoria
        data.values[p] = data.fields.find(f => f.path === p)?.type === 'number' ? +v : v; if (JSON.stringify(dirty[p]) === JSON.stringify(v)) delete dirty[p];
      }
      for (const k of [...tocadas]) if (k !== 'cifras' && k !== 'voz') tocadas.delete(k);
      if (!sinDatos(tab)) collect(); ver++; if (!Object.keys(dirty).length && tab !== 'cifras') render(); load(); // la red revalida detrás, sin esperarla
      reinicio = !!j.restart; que.push('los ajustes'); solo = reinicio ? 'Guardado. Algunos cambios se aplican al reiniciar la oficina.' : 'Guardado y aplicado.';
    }
    if (!que.length) return { hecho: 'No hay cambios que guardar.' };
    return { hecho: que.length === 1 ? solo : `Guardado: ${que.slice(0, -1).join(', ')} y ${que.at(-1)}.${reinicio ? ' Algunos cambios se aplican al reiniciar la oficina.' : ''}` };
  }
  async function save(b = el.querySelector('[data-a="save"]')) {
    if (b.getAttribute('aria-busy') === 'true') return false; // un segundo clic mientras guarda no hace nada
    msg(''); estado('Guardando…');
    const r = await conEstado(b, guardar, { ocupado: 'Guardando…', hecho: 'Guardado' });
    if (!r.ok) { msg(r.error, true); estado('Sin guardar', 'sin'); sucias(); return false; }
    msg(r.valor.hecho);
    if (pendientes()) estado('Sin guardar', 'sin'); // se escribió algo mientras se guardaba: eso sigue pendiente
    else { estado(r.valor.hecho.startsWith('No hay') ? '' : 'Guardado ✓', 'ok'); setTimeout(() => { if (el.querySelector('.sg-st.ok')) estado(''); }, 4000); }
    sucias(); return true;
  }
  function showTab(t) { if (t === tab) return; if (tab === 'cifras' && cifras) cifras = readCifras(); if (tab === 'voz' && voice !== null) voice = el.querySelector('#sgVoice')?.value ?? voice; /* lo escrito se queda al cambiar de pestaña */ if (data) collect(); tab = t; render(); loadTab(); marcar(); el.querySelector(`[data-tab="${tab}"]`)?.focus(); }
  function open(at) {
    if (!el.hidden) { if (at) showTab(at); return; }
    opener = document.activeElement; if (at) tab = at; el.hidden = false; modal.open(el); btn?.setAttribute('aria-expanded', 'true'); msg(sinAjustes ? AVISO_NUBE : '', sinAjustes); estado('');
    render(); load(); extras(); // de memoria y al instante (8 oct 2026: la pestaña anterior asomaba un momento); la red revalida detrás
    if (tab === 'estado' && health) health.refresh(); requestAnimationFrame(() => el.classList.add('on')); el.querySelector('.sg-x').focus({ preventScroll: true });
  }
  let alCerrar = null;
  function close(fuerza) {
    if (el.hidden) return;
    if (!fuerza && pendientes()) { // cambios sin guardar: no se pierden sin decirlo
      if (el.querySelector('.sg-warn')) return el.querySelector('.sg-warn button').focus();
      const w = document.createElement('div'); w.className = 'sg-warn'; w.setAttribute('role', 'alertdialog'); w.setAttribute('aria-label', 'Cambios sin guardar');
      w.innerHTML = '<span>Tienes cambios sin guardar.</span><button type="button" class="sg-btn pri ac" data-a="warn-save">Guardar y cerrar</button><button type="button" class="sg-btn" data-a="warn-drop">Descartar</button><button type="button" class="sg-btn" data-a="warn-stay">Seguir editando</button>';
      el.querySelector('.sg-box').appendChild(w); w.querySelector('button').focus(); return;
    }
    el.querySelector('.sg-warn')?.remove(); for (const k of ['cifras', 'voz']) if (tocadas.has(k)) ponX(k, null); /* lo descartado no se queda en memoria */ tocadas.clear(); estado(''); if (el.contains(document.activeElement)) document.activeElement.blur(); modal.close(el); el.classList.remove('on'); el.hidden = true; btn?.setAttribute('aria-expanded', 'false'); dirty = {}; busca.value = ''; pintaRes(); sucias(); if (opener && document.contains(opener) && opener.focus) opener.focus({ preventScroll: true }); const ac = alCerrar; alCerrar = null; ac?.(); }
  // El buscador (src/ajustes-buscar.js): con texto, la lista se cambia por «Campo — Sección»; Enter o un clic abre la sección y enfoca el campo.
  const busca = el.querySelector('.sg-busca'), res = el.querySelector('.sg-res');
  function pintaRes() {
    const q = busca.value.trim(); res.hidden = !q; el.querySelector('.sg-tabs').hidden = !!q; if (!q) return;
    const l = buscarAjustes(q, { secciones: tabList(), fields: data?.fields || [] });
    const uno = r => `<button type="button" data-ir="${esc(r.tab)}" data-campo="${esc(r.path)}">${r.campo ? `<span>${esc(r.campo)}</span><small>${esc(r.seccion)}</small>` : `<span>${esc(r.seccion)}</span>`}</button>`;
    res.innerHTML = l.length ? l.map(uno).join('') : '<p>Nada con ese nombre.</p>';
  }
  function ir(b) {
    const k = b.dataset.ir, campo = b.dataset.campo; busca.value = ''; pintaRes();
    const ac = accion(k); if (ac) { alCerrar = ac; close(); return; }
    showTab(k); if (!campo) return el.querySelector(`.sg-tabs [data-tab="${k}"]`)?.focus();
    const c = el.querySelector('#sg-' + campo.replace(/\W/g, '-')) || el.querySelector(`.sg-pane [data-p="${campo}"]`); if (!c) return;
    c.focus(); c.scrollIntoView({ block: 'center' }); const f = c.closest('.sg-f'); f.classList.add('sg-hi'); setTimeout(() => f.classList.remove('sg-hi'), 1200);
  }
  busca.addEventListener('input', pintaRes);
  busca.addEventListener('keydown', e => {
    if (e.key === 'Escape' && busca.value) { e.stopPropagation(); busca.value = ''; pintaRes(); } // Esc vacía el buscador; no cierra Ajustes
    else if (e.key === 'Enter' && !res.hidden) { const b = res.querySelector('button'); if (b) ir(b); }
    else if (e.key === 'ArrowDown' && !res.hidden) { e.preventDefault(); res.querySelector('button')?.focus(); }
  });
  el.addEventListener('click', async e => {
    if (e.target === el || e.target.closest('.sg-x')) return close();
    const r = e.target.closest('[data-ir]'); if (r) return ir(r);
    const ac = accion(e.target.closest('[data-acc]')?.dataset.tab); if (ac) { alCerrar = ac; close(); return; } // con cambios sin guardar pregunta antes
    const t = e.target.closest('[data-tab]'); if (t) { showTab(t.dataset.tab); return; }
    const kr = e.target.closest('.ks-row[data-key]'); if (kr) { close(); if (runKey) runKey(kr.dataset.key); return; } // a shortcut pressed from the list does what the key does
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'save') return save();
    if (a === 'reload-x') { const b = e.target.closest('button'), k = tab; await conEstado(b, async () => { await pideX(k); if (errX[k]) throw new Error(errX[k]); }, { ocupado: 'Cargando…', hecho: 'Listo' }); if (!errX[k] && tab === k) render(); return; }
    if (a === 'reload') { const b = e.target.closest('button'); await conEstado(b, async () => { await load(); if (!data && !sinAjustes) throw new Error(loadErr); }, { ocupado: 'Cargando…', hecho: 'Listo' }); return; }
    if (a === 'warn-stay') { alCerrar = null; el.querySelector('.sg-warn')?.remove(); return; }
    if (a === 'warn-drop') { dirty = {}; return close(true); }
    if (a === 'warn-save') { if (await save(e.target.closest('button'))) { el.querySelector('.sg-warn')?.remove(); close(); } return; } // si quedó algo escrito mientras guardaba, vuelve a preguntar
    if ((a === 'probe' || a === 'read' || a === 'retry') && health) { await health.act(a, e.target.closest('button')); return; } // Estado: it repaints itself (onData)
    if (a === 'add-person') { collect(); const p = data.fields.find(f => f.type === 'people').path; dirty[p] = [...readPeople(), { name: '', telegram: '', depts: [] }]; render(); const rows = el.querySelectorAll('.sg-person [data-k=name]'); rows[rows.length - 1]?.focus(); return; }
    if (a === 'del-person') { e.target.closest('.sg-person').remove(); marcar(); return; }
    if (a === 'add-cifra') { cifras = [...readCifras(), { name: '', value: '', unit: '', note: '' }]; tocadas.add(tab); render(); marcar(); const r = el.querySelectorAll('.sg-cif [data-c=name]'); r[r.length - 1]?.focus(); return; }
    if (a === 'del-cifra') { e.target.closest('tr').remove(); tocadas.add(tab); marcar(); return; }
    if (a === 'bootstrap') { const b = e.target.closest('button'); b.classList.add('ac'); const r = await conEstado(b, () => enviar('/api/onboard/company', { url: el.querySelector('#sgUrl').value.trim(), about: el.querySelector('#sgAbout').value.trim() }), { ocupado: 'Enviando…', hecho: 'En marcha' }); msg(r.ok ? 'En marcha: te aviso en el semáforo (y por Telegram) cuando termine.' : r.error, !r.ok); }
  });
  document.addEventListener('keydown', e => { // «/» lleva al buscador desde cualquier punto de Ajustes (también con el foco en la página), sin escribir la barra
    if (el.hidden || el.inert || e.key !== '/' || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    e.preventDefault(); e.stopPropagation(); busca.focus();
  }, true);
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    const rb = e.target.closest('.sg-res button'); if (rb && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); ((e.key === 'ArrowDown' ? rb.nextElementSibling : rb.previousElementSibling) || busca).focus(); }
    const t = e.target.closest('[role=tab]'); if (t && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const l = [...el.querySelectorAll('[role=tab]:not([data-acc])')], i = l.indexOf(t), n = l[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]; n.click(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); }
  });
  el.addEventListener('input', e => { if (e.target.closest('.sg-pane') && (e.target.closest('#sgVoice, .sg-cif, .sg-person'))) tocadas.add(tab); if (e.target.closest('.sg-pane')) marcar(); });
  el.addEventListener('change', e => { if (e.target.closest('.sg-pane') && !e.target.classList?.contains('sg-k1c') && e.target.name !== 'sgTheme') marcar(); });
  el.addEventListener('change', e => { if (e.target.classList?.contains('sg-k1c')) { setUnaTecla(e.target.checked); msg(e.target.checked ? 'Atajos de una tecla encendidos.' : 'Atajos de una tecla apagados: solo Ctrl + K, Esc y las flechas.'); return; } }); // IMG-26
  el.addEventListener('change', e => { // Apariencia: the theme applies at once, remembered in this browser
    if (e.target.name === 'sgMv') { localStorage.setItem('ao.movil', e.target.value); dispatchEvent(new Event('ao:movil')); return; }
    if (e.target.name !== 'sgTheme' || !theme) return;
    theme.set(e.target.value); msg(`Tema: ${THEME_NAME[e.target.value] || e.target.value}. Se recuerda en este navegador.`);
  });
  if (health) health.onData(() => { // a fresh reading repaints the Estado tab if it is the one showing; the keyboard stays on its button
    luces();
    if (el.hidden || tab !== 'estado' || el.querySelector('.sg-pane .ac-busy, .sg-pane .ac-ok, .sg-pane .ac-bad')) return; // mientras el botón muestra su ✓, no se repinta
    const pane = el.querySelector('.sg-pane'), was = pane.contains(document.activeElement) ? document.activeElement.dataset.a : null;
    pane.innerHTML = conTit(health.html()); if (was) (pane.querySelector(`[data-a="${was}"]`) || pane).focus({ preventScroll: true });
  });
  // Una vez, en reposo tras arrancar (no en el teléfono: su Ajustes pide lo suyo): así la primera apertura tampoco espera a la red.
  if (served && !document.documentElement.classList.contains('mv-tel')) (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => { if (!data && el.hidden) load(); }, { timeout: 6000 });
  btn?.addEventListener('click', () => (el.hidden ? open(health && health.needsAttention() ? 'estado' : undefined) : close())); // amber or red on the gear: it opens on what needs you
  return { open, close, toggle: () => (el.hidden ? open() : close()), isOpen: () => !el.hidden, tab: () => tab };
}
