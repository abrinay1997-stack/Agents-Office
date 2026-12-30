// CONECTORES: la lista real de servidores MCP conectados (src/connectors.js), su panel y los logos de la barra.
// Abierta como archivo (sin servidor) usa la lista de ejemplo de abajo.
import { MCP_LOGOS, MCP_BY_DEPT } from './mcplogos.js';
import { applyAgentTools, profileShared } from './profile.js';
import { tile, waitSummary } from './connectors.js';
// agent → tools they'd plausibly be driving (falls back to any connector in the dept's dock)
export const AGENT_MCP = {
  // marketing
  mlead: ['meta', 'clarity', 'notion'], ada: ['meta', 'clarity'], newt: ['beehiiv', 'loops'], gfx: ['canva'], iggy: ['canva', 'clarity'], riley: ['meta', 'beehiiv', 'clarity', 'notion'],
  vid: ['hyperframes', 'canva'],
  // emails
  elead: ['gmail', 'notion'], cmail: ['gmail'], imail: ['gmail', 'notion'], vmail: ['gmail'], kmail: ['gmail'],
  // sales
  enzo: ['fullenrich'], lexi: ['notion', 'gmail'], ilm: ['gmail', 'imessage', 'fullenrich'], pros: ['apollo', 'gmail'],
  piper: ['notion', 'gmail'],
  // operations
  olead: ['notion', 'gmail', 'pandadoc'], scout: ['notion'], comply: ['notion', 'gmail'], report: ['gmail', 'notion'],
  // finance
  alead: ['xero', 'gmail'],
  invo: ['xero', 'stripe'], apay: ['xero'], recon: ['stripe', 'xero'],
  // delivery
  dlead: ['notion', 'gmail'], qa: ['notion'], cass: ['canva', 'notion'],
  dasst: ['canva'], ona: ['gmail', 'notion'],
};
applyAgentTools(AGENT_MCP); // INDUSTRY PROFILE (12 Sep 2026): per-industry demo file; no-op otherwise

export function initMcp({ DEPTS, connectors = null }) {
  const LIVE = !!(connectors && connectors.live);
  const BY_DEPT = LIVE ? connectors.byDept : MCP_BY_DEPT;
  const LOGOS = LIVE ? { ...MCP_LOGOS, ...connectors.logos } : MCP_LOGOS;
  const AGENT_TOOLS = (LIVE && connectors.agentTools) || AGENT_MCP;
  const STATUS = (LIVE && connectors.status) || {};
  const NAMES = (LIVE && connectors.names) || {};

  // ── top-bar connector strip — the overview face of the connectors ──
  // The overview is the demo's first frame: familiar brand logos ARE the header (they
  // replaced the agent-count tags), and data visibly beams from each logo down into its
  // department(s). The 3D docks beside the pods only exist zoomed IN (dockA fade below);
  // at overview all connector traffic originates from the top bar instead.
  // SHARED connectors (gmail: five depts; notion: every dept, V3.1) sit at the far RIGHT end
  // of the strip and each runs its OWN loom (below) instead of joining any dept's cluster/fan
  const SHARED = LIVE ? connectors.shared : (profileShared() || { notion: '#151414', gmail: '#EA4335' });
  const uniqKeys = [...new Set(Object.values(BY_DEPT).flat())].filter(k => !SHARED[k]);
  for (const k of ((LIVE && connectors.off) || [])) if (!uniqKeys.includes(k)) uniqKeys.push(k); // present but unusable: shown grey, never wired
  for (const k of Object.keys(SHARED)) uniqKeys.push(k);
  const topconn = document.getElementById('topconn');
  const topImgs = {};
  if (topconn) {
    topconn.innerHTML = `<span class="tc-lab"><span class="dot"></span>CONECTORES</span>`;
    uniqKeys.forEach((k, i) => {
      const img = document.createElement('img');
      img.src = LOGOS[k].img;
      img.alt = img.title = LOGOS[k].name;
      if (STATUS[k] && STATUS[k] !== 'connected') { // real list: a server that is there but not usable
        img.classList.add('off', 'st-' + STATUS[k]);
        img.title = LOGOS[k].name + ' — ' + (k === 'chrome' && STATUS[k] === 'pending' ? 'Extensión Claude in Chrome no vinculada en esta máquina — ejecuta `claude --chrome` una vez, luego reinicia la oficina' // V3.2 (16 Sep)
          : ({ 'needs-auth': 'necesita autenticación (ejecuta claude, luego /mcp)', failed: 'no se pudo conectar', pending: 'conectando…', denied: 'conectado · bloqueado para los agentes en office.config.json' }[STATUS[k]] || STATUS[k]));
      }
      img.style.setProperty('--d', (0.15 + i * 0.09) + 's'); // staggered pop-in on load
      img.addEventListener('animationend', (e) => { if (e.animationName === 'tcin') img.classList.add('in'); });
      topconn.appendChild(img);
      topImgs[k] = img;
    });
    if (LIVE && connectors.hidden) { // MCP-10: the servers waiting for a login, connecting or switched off are a count, not 113 grey icons
      const more = document.createElement('button');
      more.type = 'button'; more.className = 'tc-more';
      more.textContent = '+' + connectors.hidden;
      more.title = `${connectors.hidden} conectores más, sin usar (piden entrar, conectando o desactivados): ver el panel`;
      more.setAttribute('aria-label', more.title);
      more.addEventListener('click', e => { e.stopPropagation(); togglePanel(); });
      topconn.appendChild(more);
    }
    if (LIVE && !uniqKeys.length && !connectors.hidden) { // honest empty state — nothing is wired until the user connects something
      const nb = connectors.nube || globalThis.AO_NUBE, none = document.createElement(nb ? 'button' : 'span'); // en la nube (el servidor lo dice con `nube`): un botón a Ajustes → Conectores MCP
      none.className = 'tc-none';
      none.textContent = nb ? 'sin conectores · + añadir uno' : 'nada aún — conecta en claude.ai o ejecuta: claude mcp add';
      if (nb) { none.type = 'button'; none.onclick = () => globalThis.AO_NUBE?.abrirConectores?.(); }
      topconn.appendChild(none);
    }
  }
  // V4 (24 Sep 2026): the connectors' own panel. Auditoría MCP (1 oct 2026, MCP-10/11): every server by its own name (the
  // plugin under it), its state and the exact reason, the departments in words, its tools marked lee · envía · gasta (as the
  // guard sees them), how to connect it, and «Volver a comprobar». A disclosure under the bar label, not a dialog.
  const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STATE_TXT = { connected: 'conectado', 'needs-auth': 'pide entrar', failed: 'no conecta', pending: 'conectando…', disabled: 'desactivado', denied: 'bloqueado para los agentes', 'not-configured': 'sin configurar' };
  const KIND_TXT = { read: 'lee', write: 'envía', cost: 'gasta' };
  let panel = null, opener = null, liveServers = LIVE ? connectors.servers : null, checking = false;
  const pretty = n => String(n).replace(/^plugin:[^:]+:/i, '').replace(/^claude\.ai\s+/i, '').replace(/[-_]+/g, ' ').replace(/^\w/, c => c.toUpperCase()); // «plugin:small-business:gmail» → «Gmail» (it said «Small-business»)
  const stOf = s => (s.denied || s.allowed === false ? 'denied' : s.status);
  // the demo (opened as a file) has no server list: its logos become servers that are all connected
  const demoServers = () => uniqKeys.map(k => ({ id: k, key: k, name: LOGOS[k].name, status: 'connected', allowed: true, depts: Object.keys(BY_DEPT).filter(d => BY_DEPT[d].includes(k)), tools: [], source: 'demo' }));
  const servers = () => (liveServers || demoServers()).filter(s => !s.browser || LIVE);
  function howTo(s) {
    if (s.browser) return 'Ejecuta <code>claude --chrome</code> una vez en esta computadora para vincular la extensión Claude in Chrome y reinicia la oficina.';
    if (s.source === 'claude.ai') return 'Se conecta en <a href="https://claude.ai/settings/connectors" target="_blank" rel="noopener">claude.ai → Ajustes → Conectores</a>.';
    if (s.source === 'plugin') return `Abre Claude Code en esta computadora, escribe <code>/mcp</code>, elige «${escH(s.raw || s.name)}» y entra. Después, «Volver a comprobar».`;
    if (s.source === 'nube') return s.status === 'needs-auth' ? 'Ajustes → Conectores MCP: pon su token y pulsa «Probar».' : '';
    if (s.source === 'local') return `Revisa su configuración con <code>claude mcp get ${escH(s.raw || s.name)}</code>.`;
    return '';
  }
  function detailHTML(s) {
    const st = stOf(s), ds = (s.depts || []).filter(d => DEPTS[d]);
    const deptTxt = ds.length >= 6 ? 'Toda la oficina.' : ds.length ? ds.map(d => escH(DEPTS[d].name)).join(', ') + '.' : 'Ninguno todavía: un conector que la oficina no conoce no llega a ninguna mesa. Asígnalo en <code>office.config.json → mcp.departments</code> (o en las herramientas de un agente).';
    const kinds = s.kinds || {}, tools = s.tools || [];
    const chips = tools.slice(0, 40).map(t => `<li class="cp-t k-${kinds[t] || 'read'}"><span>${escH(t)}</span><b>${KIND_TXT[kinds[t]] || 'lee'}</b></li>`).join('') + (tools.length > 40 ? `<li class="cp-t"><span>y ${tools.length - 40} más</span></li>` : '');
    const why = st === 'denied' ? (s.defaultDenied ? 'Bloqueado por defecto: es tu canal personal con Claude, no un conector del negocio. Para dárselo a un departamento, nómbralo en <code>office.config.json → mcp.departments</code>.' : 'Conectado, pero lo bloqueaste para los agentes (Ajustes → Conectores).')
      : s.fresh ? 'Apareció después de la última comprobación: ninguna mesa lo usa hasta «Volver a comprobar».' : '';
    return `<dl class="cp-dl"><dt>Estado</dt><dd>${escH(STATE_TXT[st] || st)}${s.detail ? ` — <span class="cp-why">${escH(s.detail)}</span>` : ''}${why ? `<br>${why}` : ''}</dd>` +
      `<dt>Departamentos</dt><dd>${deptTxt}</dd>` +
      (s.target ? `<dt>Dónde</dt><dd>${escH(s.target === 'local' ? 'en esta computadora' : s.target)}${s.plugin ? ` · plugin ${escH(s.plugin)}` : ''}</dd>` : '') +
      (tools.length ? `<dt>Herramientas · ${tools.length}</dt><dd><ul class="cp-tools">${chips}</ul><span class="cp-legend">«envía» y «gasta» esperan tu OK según Ajustes → Seguridad.</span></dd>` : '') +
      (st !== 'connected' && howTo(s) ? `<dt>Cómo conectarlo</dt><dd>${howTo(s)}</dd>` : '') + '</dl>';
  }
  // the panel is three parts: the header and the body are repainted; the live line (.cp-live) stays the same node, so a screen
  // reader announces what is written in it after a check (a region that has just entered the page is often not read)
  const LIVE_HTML = '<p class="cp-live" role="status" aria-live="polite"></p>';
  function panelHTML() {
    const list = servers(), empty = list.filter(s => s.status === 'not-configured'), live = list.filter(s => s.status !== 'not-configured');
    let n = 0;
    const card = s => {
      const st = stOf(s), i = 'cpd' + (n++), logo = LOGOS[s.key] || LOGOS[s.id];
      const img = s.iconUri || (logo ? logo.img : tile(s.name, s.key));
      const sub = s.plugin ? `plugin ${s.plugin}` : s.source === 'claude.ai' ? 'claude.ai' : s.browser ? 'tu navegador' : s.source === 'local' ? 'en esta computadora' : '';
      return `<div class="cp-item" data-sid="${escH(s.id)}"><button type="button" class="cp-c${st === 'connected' ? '' : ' off'}" aria-expanded="false" aria-controls="${i}"><img src="${img}" alt=""><span class="cp-n">${escH(pretty(s.name))}</span>` +
        `<span class="cp-d">${escH(STATE_TXT[st] || st)}${sub ? ' · ' + escH(sub) : ''}</span></button><div class="cp-det" id="${i}" hidden>${detailHTML(s)}</div></div>`;
    };
    const ready = live.filter(s => stOf(s) === 'connected'), bad = live.filter(s => stOf(s) === 'failed'), auth = live.filter(s => ['needs-auth', 'pending', 'disabled'].includes(stOf(s))), denied = live.filter(s => stOf(s) === 'denied');
    const sec = (t, l, fold) => !l.length ? '' : fold ? `<details class="cp-fold"><summary class="cp-sec">${t} · ${l.length}</summary><div class="cp-g">${l.map(card).join('')}</div></details>` : `<div class="cp-sec">${t} · ${l.length}</div><div class="cp-g">${l.map(card).join('')}</div>`;
    return `<div class="cp-h"><b>Conectores</b><span class="cp-count">${ready.length} listos${live.length !== ready.length ? ` de ${live.length}` : ''}</span><span class="sp"></span>` +
      (LIVE ? `<button type="button" class="cp-re"${checking ? ' disabled' : ''}>${checking ? 'Comprobando…' : 'Volver a comprobar'}</button>` : '') +
      `<label class="cp-sw"><input type="checkbox" class="cp-icons"${document.body.classList.contains('connFold') ? '' : ' checked'}><span>Iconos en la barra</span></label><button type="button" class="cp-x" aria-label="Cerrar" title="Cerrar (Esc)">✕</button></div>` +
      LIVE_HTML +
      `<div class="cp-body">${sec('Listos para los agentes', ready)}${sec('No conectan', bad)}${sec('Piden entrar, conectando o desactivados', auth, auth.length > 6)}${sec('Bloqueados para los agentes', denied)}` +
      (live.length ? '' : '<p class="cp-foot">Aún no hay conectores.</p>') +
      (empty.length ? `<p class="cp-foot">${empty.length} huecos de plugins sin configurar (no cuentan ni fallan).</p>` : '') +
      (connectors.nube || globalThis.AO_NUBE ? '<p class="cp-foot"><button type="button" class="cp-add">+ Añadir conector</button> o cambia los que ya tienes en Ajustes → Conectores MCP.</p></div>' : `<p class="cp-foot">Para añadir uno: conéctalo en claude.ai o ejecuta <code>claude mcp add …</code>, y «Volver a comprobar». Qué departamento usa cuál: <code>office.config.json → mcp.departments</code>; cuáles nunca: Ajustes → Conectores.</p></div>`);
  }
  function render(keepFocus) {
    if (!panel) return;
    const sc = panel.querySelector('.cp-body')?.scrollTop || 0;
    const open = new Set([...panel.querySelectorAll('.cp-c[aria-expanded="true"]')].map(c => c.closest('.cp-item')?.dataset.sid)); // the cards the owner had open stay open
    const tmp = document.createElement('div'); tmp.innerHTML = panelHTML();
    for (const sel of ['.cp-h', '.cp-body']) { const now = panel.querySelector(sel), next = tmp.querySelector(sel); if (now && next) now.replaceWith(next); }
    for (const it of panel.querySelectorAll('.cp-item')) if (open.has(it.dataset.sid)) setCard(it.querySelector('.cp-c'), true);
    const b = panel.querySelector('.cp-body'); if (b) b.scrollTop = sc;
    if (keepFocus) panel.querySelector(keepFocus)?.focus();
  }
  function setCard(c, open) { const det = c && panel.querySelector('#' + c.getAttribute('aria-controls')); if (!det) return; c.setAttribute('aria-expanded', String(open)); det.hidden = !open; c.parentElement.classList.toggle('open', open); }
  const say = t => { const l = panel && panel.querySelector('.cp-live'); if (l) l.textContent = t; };
  async function recheck() {
    if (checking) return; checking = true; render('.cp-x'); say('Comprobando todos los conectores con Claude Code (1–2 min)…');
    const m = await waitSummary({ refresh: true });
    checking = false;
    if (m && m.servers) liveServers = m.servers;
    render('.cp-re');
    say(m ? `Comprobado: ${(m.servers || []).filter(s => s.status === 'connected' && !s.browser).length} conectados. Los iconos de la barra cambian al recargar la página.` : 'No se pudo comprobar: ¿está la oficina abierta?');
  }
  function closePanel(focusBack) { if (!panel) return; panel.remove(); panel = null; if (focusBack) (opener && opener.isConnected ? opener : topconn.querySelector('.tc-lab'))?.focus(); opener = null; document.removeEventListener('mousedown', outside, true); topconn && topconn.querySelector('.tc-lab')?.setAttribute('aria-expanded', 'false'); }
  function outside(e) { if (panel && !panel.contains(e.target) && !e.target.closest('#topconn .tc-lab, #topconn .tc-more')) closePanel(); }
  function togglePanel() {
    if (panel) return closePanel();
    opener = document.activeElement && document.activeElement.closest?.('#topconn .tc-lab, #topconn .tc-more') || null; // Esc and ✕ give the focus back to what opened it («+N» or the label)
    panel = document.createElement('div'); panel.id = 'connPanel'; panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', 'Conectores');
    panel.innerHTML = panelHTML(); document.body.appendChild(panel);
    const lab = topconn.querySelector('.tc-lab'); lab.setAttribute('aria-expanded', 'true');
    const r = lab.getBoundingClientRect(); panel.style.left = Math.max(12, Math.min(r.left, innerWidth - panel.offsetWidth - 12)) + 'px';
    panel.addEventListener('click', e => {
      if (e.target.closest('.cp-x')) { closePanel(true); return; }
      if (e.target.closest('.cp-add')) { closePanel(); return globalThis.AO_NUBE?.abrirConectores?.(); }
      if (e.target.closest('.cp-re')) return recheck();
      const c = e.target.closest('.cp-c'); if (!c) return;
      setCard(c, c.getAttribute('aria-expanded') !== 'true');
    });
    panel.addEventListener('change', e => { if (!e.target.classList.contains('cp-icons')) return; const fold = !e.target.checked; document.body.classList.toggle('connFold', fold); try { localStorage.setItem('ao.connFold', fold ? '1' : '0'); } catch {} dispatchEvent(new Event('resize')); });
    panel.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closePanel(true); });
    setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
    panel.querySelector('.cp-x').focus();
  }
  if (topconn) {
    const lab = topconn.querySelector('.tc-lab');
    lab.setAttribute('role', 'button'); lab.tabIndex = 0; lab.setAttribute('aria-controls', 'connPanel'); lab.setAttribute('aria-expanded', 'false'); lab.title = 'Ver los conectores';
    lab.addEventListener('click', e => { e.stopPropagation(); togglePanel(); });
    lab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePanel(); } });
  }

  // ── the MODEL layer (AJ, 5 Sep 2026): Claude + ChatGPT run the office headless ──
  // Two logos on the right of the top bar, each wired straight into the Brain pod — the
  // conduits pulse on their own so the thinking is visible even when nothing else fires.
  const MODELS = { claude: '#D97757', chatgpt: '#151414' };
  const topmodels = document.getElementById('topmodels');
  const modelImgs = {};
  if (topmodels) {
    topmodels.innerHTML = ''; // V4: the logo alone says which brain runs the office (it said «OPERA CON»)
    Object.keys(MODELS).forEach((k, i) => {
      const img = document.createElement('img');
      img.src = LOGOS[k].img;
      img.alt = img.title = LOGOS[k].name + ' — headless';
      img.style.setProperty('--d', (0.9 + i * 0.12) + 's');
      img.addEventListener('animationend', (e) => { if (e.animationName === 'tcin') img.classList.add('in'); });
      topmodels.appendChild(img);
      modelImgs[k] = img;
    });
  }
  // V3.6 (A3 · B1 · C1): the plan's own gauge beside the Claude logo — session and week, as Claude Code shows them.
  // Live means Claude only: the ChatGPT tile and its wire are demo theatre and go the first time usage arrives.
  let usageEl = null;
  // the brain the office runs on: Claude by default, Meta when the .bat started it that way (its logo, and why the claude.ai connectors are missing)
  function setProvider(p) {
    if (!p || !modelImgs.claude) return;
    const meta = p.id === 'meta', img = modelImgs.claude;
    if (modelImgs.chatgpt) { modelImgs.chatgpt.remove(); delete modelImgs.chatgpt; }
    if (meta && LOGOS.meta) img.src = LOGOS.meta.img;
    img.alt = meta ? 'Meta' : p.id === 'anthropic' ? 'Claude' : p.name;
    img.title = meta ? 'Los agentes trabajan con Meta (Muse Spark). En este modo Claude Code no carga los conectores de claude.ai (Gmail, Canva, Notion, Drive…): abre el iniciador con 1 (Claude) para usarlos.'
      : p.id === 'anthropic' ? 'Los agentes trabajan con Claude (tu sesión de Claude Code).' : `Los agentes trabajan con ${p.name} (${p.host || ''}).`;
  }
  function setUsage(u) {
    if (!topmodels) return;
    if (modelImgs.chatgpt) { modelImgs.chatgpt.remove(); delete modelImgs.chatgpt; }
    // V4: the plan's gauge lives in the bottom-left corner, out of the way (it sat in the top bar)
    if (!usageEl) { const dock = document.getElementById('usageDock'); usageEl = document.createElement('span'); usageEl.className = 'tm-usage'; (dock || topmodels).appendChild(usageEl); if (dock) dock.hidden = false; }
    const when = ts => ts ? new Date(ts).toLocaleString('es-PA', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
    const bar = (lab, x) => { if (!x) return ''; const cls = x.percent >= 90 ? 'c' : x.percent >= 75 ? 'w' : ''; return `<span>${lab}</span><span class="ub"><i class="${cls}" style="width:${x.percent}%"></i></span><b>${x.percent >= 100 ? 'LÍMITE' : x.percent + '%'}</b>`; };
    if (u && u.ok && u.source === 'claude') {
      usageEl.className = 'tm-usage';
      usageEl.innerHTML = bar('SESIÓN', u.session) + (u.session && u.week ? '<span class="sep">·</span>' : '') + bar('SEMANA', u.week);
      usageEl.title = `Tu plan de Claude, como lo muestra Claude Code. La sesión se reinicia ${when(u.session && u.session.resetsAt)} · la semana se reinicia ${when(u.week && u.week.resetsAt)}.`;
    } else if (u && u.ok && u.source === 'nube') { // nube: se paga por token con llaves, no hay ventana de 5 h: gasto de hoy y del mes
      const d = u.today || {}, m = u.month || {}, us = x => 'US$' + (x < 10 ? x.toFixed(2) : x < 100 ? x.toFixed(1) : Math.round(x)).replace('.', ','), p = m.percent;
      usageEl.className = 'tm-usage';
      usageEl.innerHTML = `<span>HOY</span><b>${us(d.usd || 0)}</b><span class="sep">·</span><span>MES</span><b>${us(m.usd || 0)}</b>` + (m.budget ? `<span>de ${m.budget}</span><span class="ub"><i class="${p >= 90 ? 'c' : p >= 75 ? 'w' : ''}" style="width:${Math.min(100, p)}%"></i></span><b>${p} %</b>` : '');
      usageEl.title = `Gasto estimado de la oficina en la nube: lo que dice el libro de costos (tokens × precios de la tabla del ${u.pricesAsOf}). No hay ventana de uso ni plan que se reinicie: se paga por token con tus llaves. Hoy: ${d.runs || 0} ejecuciones y ${d.tokens || 0} tokens.${m.budget ? ` Tope del mes: US$${m.budget} (Ajustes → Costos).` : ' Pon un tope del mes en Ajustes → Costos para ver el porcentaje.'} Es una estimación: la factura real es la de tu proveedor.`;
    } else if (u && u.ok && u.source === 'office') {
      const w = u.window || {}; const n = w.tokens || 0; const tok = n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n);
      usageEl.className = 'tm-usage off';
      usageEl.innerHTML = `<span>ESTA VENTANA</span><b>${tok}</b><span>TOKENS</span><span class="sep">·</span><b>${w.runs || 0}</b><span>EJECUCIONES</span>` + (w.resetsAt ? `<span class="sep">·</span><span>SE REINICIA</span><b>${new Date(w.resetsAt).toLocaleTimeString('es-PA', { hour: 'numeric', minute: '2-digit' })}</b>` : '');
      usageEl.title = `El medidor de uso de Claude no está disponible (${u.reason || 'sin respuesta'}). Este es el conteo propio de la oficina para la ventana actual de cinco horas.`;
    } else { usageEl.className = 'tm-usage off'; usageEl.innerHTML = '<span>USO NO DISPONIBLE</span>'; usageEl.title = (u && u.reason) || ''; }
  }
  return { setUsage, setProvider, live: LIVE, keys: uniqKeys };
}
