// CONNECTORS — per-department dock of MCP brand-logo tiles (AJ's spec, 2 Aug 2026, rev 2).
// v1 was an orbit ring; AJ: "uncoordinated and hard to notice". Now each dept has ONE fixed
// "CONNECTORS" group — a tidy camera-facing row of tiles — with constant back-and-forth
// packet traffic between tiles and desks so the connectors visibly help the agents work.
// Real sim events fire a strong pulse + tile→desk beam + return ack; ambient exchanges keep
// steady energy between events. Full brand colour · LOD small-out/full-in · click = tooltip.
//
// V3.1 (7 Sep 2026): the list is REAL when served — `connectors` (src/connectors.js) carries the
// MCP servers the user's Claude Code is connected to, their status, which pods they feed, and
// the roster's tool preferences; onToolsUsed() lights the wire an agent actually pulled on.
// Opened as a file (no server) the demo list below still plays.
import * as THREE from 'three';
import { MCP_LOGOS, MCP_BY_DEPT } from './mcplogos.js';
import { applyAgentTools, profileShared } from './profile.js';
import { tile, waitSummary } from './connectors.js';
// a logo's centre on screen, measured at most once a second (and on resize): measuring each logo every frame,
// between SVG writes, forced ~10 layouts a frame
const cxCache = new Map(); let cxAt = 0;
function centreX(el) {
  const now = performance.now(); if (now - cxAt > 1000) { cxCache.clear(); cxAt = now; }
  let v = cxCache.get(el); if (v === undefined) { const r = el.getBoundingClientRect(); v = (r.left + r.right) / 2; cxCache.set(el, v); }
  return v;
}
addEventListener('resize', () => cxCache.clear());

// agent → tools they'd plausibly be driving (falls back to any connector in the dept's dock)
export const AGENT_MCP = {
  // marketing
  mlead: ['meta', 'clarity', 'notion'], ada: ['meta', 'clarity'], newt: ['beehiiv', 'loops'], gfx: ['canva'], iggy: ['canva', 'clarity'], riley: ['meta', 'beehiiv', 'clarity', 'notion'],
  vid: ['hyperframes', 'canva'],
  // emails
  elead: ['gmail', 'notion'], cmail: ['gmail'], imail: ['gmail', 'notion'], vmail: ['gmail'], kmail: ['gmail'],
  // sales
  enzo: ['fullenrich'], lexi: ['notion', 'gmail'], ilm: ['gmail', 'imessage', 'fullenrich'], pros: ['apollo', 'gmail'],
  piper: ['notion', 'gmail'], folo: ['gmail', 'imessage'],
  // operations
  olead: ['notion', 'gmail', 'pandadoc'], scout: ['notion'], legal: ['pandadoc', 'gmail'], comply: ['notion', 'gmail'], report: ['gmail', 'notion'], dash: ['notion'],
  // finance
  alead: ['xero', 'gmail'],
  invo: ['xero', 'stripe'], apay: ['xero'], recon: ['stripe', 'xero'],
  // delivery
  dlead: ['notion', 'gmail'], pco: ['notion'], qa: ['notion'], crep: ['pandadoc', 'notion'], cass: ['canva', 'notion'],
  dasst: ['canva'], ona: ['gmail', 'notion'],
};
applyAgentTools(AGENT_MCP); // INDUSTRY PROFILE (12 Sep 2026): per-industry demo file; no-op otherwise

// screen axes in world space (iso azimuth 45°): SR = screen-right, FRONT = toward camera
const SR = new THREE.Vector3(1, 0, -1).normalize();
const FRONT = new THREE.Vector3(1, 0, 1).normalize();

// per-dept dock anchor: direction * distance from pod centre, picked to dodge billboards,
// the Brain constellation and each dept's focus rail. Verified by screenshot, not theory.
// fdir/fdist/fh (optional) = a SECOND anchor used while that dept is focused, lerped in by
// focusDim — the marketing focus look (row floating in the empty gap beside the pod, labels
// under, pill above) is AJ's approved reference; support/sales re-anchor to match it.
// 27 Dec 2026: by PLACE (LAYOUT.hueco) — the departments changed places, the open floor beside each place did not.
const DOCKS = {
  izq:       { dir: SR.clone().negate(), dist: 12.5, h: 8.0 },  // screen-left of pod — the approved reference look
  arriba:    { dir: SR.clone(),          dist: 12.5, h: 8.0,    // overview: screen-right of pod (was support's slot)
               fdir: SR.clone().negate(), fdist: 12.5 },        // focus: mirror marketing (rail LEFT, empty gap left of pod)
  arribaDer: { dir: SR.clone().negate(), dist: 12.5, h: 8.0 },  // rail LEFT like marketing → dock in the gap beside the pod
  der:       { dir: FRONT.clone(),       dist: 17.5, h: 8.0,    // overview: front row below the pod (old right-edge stack clipped off-screen)
               fdir: SR.clone().negate(), fdist: 13.5 },        // focus: marketing-style row in the open floor (rail is RIGHT)
  abajo:     { dir: FRONT.clone(), dist: 20.5, h: 8.0 },        // front-bottom past the corner; camera-facing
                                                                // (20.5 not 17.5 — the pod lost 2 rows in the ops/finance split)
  abajoIzq:  { dir: SR.clone().negate(), dist: 13.5, h: 8.0,    // bottom-left pod: dock in the open floor to its screen-left
               fdir: SR.clone().negate(), fdist: 13.5 },
};

function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

export function initMcp({ scene, hud, LAYOUT, DEPTS, FR, R, connectors = null }) {
  const LIVE = !!(connectors && connectors.live);
  const BY_DEPT = LIVE ? connectors.byDept : MCP_BY_DEPT;
  const LOGOS = LIVE ? { ...MCP_LOGOS, ...connectors.logos } : MCP_LOGOS;
  const AGENT_TOOLS = (LIVE && connectors.agentTools) || AGENT_MCP;
  const STATUS = (LIVE && connectors.status) || {};
  const NAMES = (LIVE && connectors.names) || {};

  const loader = new THREE.TextureLoader();
  const items = [];          // every connector tile
  const byDeptKey = {};      // `${dept}:${key}` -> item
  const byDept = {};         // dept -> items
  const sprites = [];        // raycast targets
  const beams = [];          // travelling data packets
  const dotTex = {};         // per-colour packet textures
  const docks = {};          // dept -> runtime (label el, seats, ambient timer)
  const v3 = new THREE.Vector3();

  function glowTexture(hex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, hex + 'ff'); g.addColorStop(0.45, hex + '88'); g.addColorStop(1, hex + '00');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function dotTexture(hex) {
    if (!dotTex[hex]) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      x.beginPath(); x.arc(32, 32, 18, 0, 7); x.fillStyle = hex; x.fill();
      x.lineWidth = 4; x.strokeStyle = 'rgba(21,20,20,0.55)'; x.stroke();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      dotTex[hex] = t;
    }
    return dotTex[hex];
  }

  for (const [dept, keys] of Object.entries(BY_DEPT)) {
    const L = LAYOUT[dept];
    const D = DOCKS[LAYOUT[dept].hueco];
    const glowT = glowTexture(DEPTS[dept].chip);
    const anchor = new THREE.Vector3(
      L.pos[0] + D.dir.x * D.dist, D.h, L.pos[1] + D.dir.z * D.dist);
    byDept[dept] = [];
    keys.forEach((key, i) => {
      const def = LOGOS[key];
      const tex = loader.load(def.img);
      tex.colorSpace = THREE.SRGBColorSpace;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowT, transparent: true, opacity: 0, depthTest: false }));
      glow.renderOrder = 48; glow.visible = false; // lit only while it pulses
      scene.add(glow);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      s.renderOrder = 50;
      s.userData.dept = dept;       // joins the focus-dim pass
      s.userData.mcpKey = key;
      scene.add(s);
      sprites.push(s);

      const label = document.createElement('div');
      label.className = 'mcpl';
      label.textContent = def.name.toUpperCase();
      hud.appendChild(label);

      const item = {
        dept, key, name: def.name, sprite: s, glow, label,
        anchor, i, n: keys.length,
        bobPhase: i * 0.9 + Math.random() * 0.4,
        pulseT0: -1e9, pulseAmp: 0.3,
        lastActive: performance.now() - Math.random() * 9000,
      };
      items.push(item);
      byDept[dept].push(item);
      byDeptKey[dept + ':' + key] = item;
    });

    // the group label — this is what names the dock "CONNECTORS" at every zoom
    const conn = document.createElement('div');
    conn.className = 'connl';
    conn.innerHTML = `<span class="dot" style="background:${DEPTS[dept].chip}"></span>CONECTORES`;
    hud.appendChild(conn);
    docks[dept] = {
      anchor, conn,
      seats: Object.values(R).filter(r => r.a.dept === dept).map(r => r.seat),
      nextAmbient: performance.now() + 600 + Math.random() * 1400,
    };
  }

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
      img.addEventListener('click', () => fireConnector(k)); // presenter cue: click a logo → its dept(s) light up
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
      (st !== 'connected' && howTo(s) ? `<dt>Cómo conectarlo</dt><dd>${howTo(s)}</dd>` : '') + '</dl>' +
      (st === 'connected' && s.key && uniqKeys.includes(s.key || s.id) ? `<button type="button" class="cp-fire" data-k="${escH(s.key || s.id)}">Ver su flujo hacia los departamentos</button>` : '');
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
      const f = e.target.closest('.cp-fire'); if (f) return fireConnector(f.dataset.k);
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

  // cam + dockAcur are set every tick. At overview (dockAcur low) all connector traffic
  // rides the PERMANENT WIRES below — nothing free-flies (free packets from the top bar
  // read as "drones attacking the pods", AJ). Zoomed in, tile→desk beams as before.
  // volleyAt schedules the boot/replay flourish: a pulse from every connector into its dept(s).
  let cam = null, dockAcur = 0;
  let volleyAt = performance.now() + uniqKeys.length * 90 + 900;

  // ── permanent wiring loom (overview mode) ──
  // One fixed conduit per dept: leaves the top bar under that dept's logo cluster, bows out
  // toward the screen side and enters the pod at a floor-level corner port — cable tray, not
  // flight path (entering from the sky is what made it look like an airstrike). The dash
  // pattern crawls toward the pod for constant "data flowing" life; real events send a
  // brighter pulse dot along the wire (reverse = desk→tool ack rides back up).
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.id = 'wires';
  hud.insertBefore(svg, hud.firstChild); // under every HUD overlay, above the 3D canvas
  const PORT_CORNER = { izq: [-1, 1], arriba: [-1, -1], der: [1, -1], abajoIzq: [1, -1], abajo: [1, -1], arribaDer: [-1, -1] }; // by place
  const wires = {}, wirePulses = [];
  Object.keys(BY_DEPT).forEach((dept, ji) => {
    const L = LAYOUT[dept], [cx, cz] = PORT_CORNER[L.hueco];
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', DEPTS[dept].chip);
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-dasharray', '3 8');
    svg.appendChild(path);
    // branch fan: a thin drop from EACH of this dept's logos, converging at a junction
    // node under the bar — makes "which tools feed this dept" readable at a glance
    const branch = document.createElementNS(svgNS, 'path');
    branch.setAttribute('fill', 'none');
    branch.setAttribute('stroke', DEPTS[dept].chip);
    branch.setAttribute('stroke-width', '1.3');
    branch.setAttribute('stroke-linecap', 'round');
    branch.setAttribute('stroke-dasharray', '2 5');
    svg.appendChild(branch);
    const jdot = document.createElementNS(svgNS, 'circle'); // junction node
    jdot.setAttribute('r', '1.9');
    jdot.setAttribute('fill', DEPTS[dept].chip);
    svg.appendChild(jdot);
    const dot = document.createElementNS(svgNS, 'circle'); // the pod-side socket
    dot.setAttribute('r', '2.6');
    dot.setAttribute('fill', DEPTS[dept].chip);
    svg.appendChild(dot);
    wires[dept] = { path, branch, jdot, dot, offset: 0, ji,
      port: [L.pos[0] + cx * L.w / 2, 1.3, L.pos[1] + cz * L.d / 2],
      fport: [L.pos[0] - L.w / 2, 1.3, L.pos[1] - L.d / 2] }; // V3.5 focus: the back corner
  });
  // SHARED wiring (gmail per AJ 3 Aug rev 2; notion joins 5 Sep): NOT part of any dept fan/loom —
  // from its far-right logo each shared connector drops to its own junction, then runs one fully
  // INDEPENDENT trunk-style conduit per using dept, entering the pod at its own socket a few
  // units along the edge from the dept's port (cables plugged in side by side, never merged).
  // Traffic keyed to a shared connector pulses on ITS wire, not the dept trunk.
  const shared = {};
  Object.keys(SHARED).forEach((key, si) => {
    const ink = SHARED[key];
    const drop = document.createElementNS(svgNS, 'path'); // logo → junction
    drop.setAttribute('fill', 'none');
    drop.setAttribute('stroke', ink);
    drop.setAttribute('stroke-width', '1.3');
    drop.setAttribute('stroke-linecap', 'round');
    drop.setAttribute('stroke-dasharray', '2 5');
    svg.appendChild(drop);
    const jdot = document.createElementNS(svgNS, 'circle');
    jdot.setAttribute('r', '1.9');
    jdot.setAttribute('fill', ink);
    svg.appendChild(jdot);
    const wiresOf = {};
    Object.keys(BY_DEPT).filter(d => BY_DEPT[d].includes(key)).forEach(dept => {
      const L = LAYOUT[dept], [cx, cz] = PORT_CORNER[L.hueco];
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', ink);
      path.setAttribute('stroke-width', '1.4');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-dasharray', '3 8');
      svg.appendChild(path);
      const dot = document.createElementNS(svgNS, 'circle'); // its own socket at the pod
      dot.setAttribute('r', '2.3');
      dot.setAttribute('fill', ink);
      svg.appendChild(dot);
      // socket sits 4 (gmail) / 8 (notion) world units along the pod edge from the dept port
      wiresOf[dept] = { path, dot,
        port: [L.pos[0] + cx * L.w / 2 - cx * 4 * (si + 1), 1.3, L.pos[1] + cz * L.d / 2],
        fport: [L.pos[0] - L.w / 2 + 4 * (si + 1), 1.3, L.pos[1] - L.d / 2] };
    });
    shared[key] = { ink, drop, jdot, wires: wiresOf, offset: 0, jy: 92 + si * 10 };
  });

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
      img.addEventListener('click', () => modelPulse(k, true));
      topmodels.appendChild(img);
      modelImgs[k] = img;
    });
  }
  const mwires = {};
  Object.keys(MODELS).forEach((k, i) => {
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', MODELS[k]);
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-dasharray', '3 8');
    svg.appendChild(path);
    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('r', '2.6');
    dot.setAttribute('fill', MODELS[k]);
    svg.appendChild(dot);
    // sockets on the Brain pod's back edge, side by side
    mwires[k] = { path, dot, port: [LAYOUT.brain.w / 2 - 2 - i * 4, 1.3, -LAYOUT.brain.d / 2] };
  });
  let nextModelPulse = performance.now() + 2600;
  // V3.6 (A3 · B1 · C1): the plan's own gauge beside the Claude logo — session and week, as Claude Code shows them.
  // Live means Claude only: the ChatGPT tile and its wire are demo theatre and go the first time usage arrives.
  let usageEl = null;
  // the brain the office runs on: Claude by default, Meta when the .bat started it that way (its logo, and why the claude.ai connectors are missing)
  function setProvider(p) {
    if (!p || !modelImgs.claude) return;
    const meta = p.id === 'meta', img = modelImgs.claude;
    if (modelImgs.chatgpt) { modelImgs.chatgpt.remove(); delete modelImgs.chatgpt; const w = mwires.chatgpt; if (w) { w.path.setAttribute('d', ''); w.dot.setAttribute('opacity', 0); delete mwires.chatgpt; } }
    if (meta && LOGOS.meta) img.src = LOGOS.meta.img;
    img.alt = meta ? 'Meta' : p.id === 'anthropic' ? 'Claude' : p.name;
    img.title = meta ? 'Los agentes trabajan con Meta (Muse Spark). En este modo Claude Code no carga los conectores de claude.ai (Gmail, Canva, Notion, Drive…): abre el iniciador con 1 (Claude) para usarlos.'
      : p.id === 'anthropic' ? 'Los agentes trabajan con Claude (tu sesión de Claude Code).' : `Los agentes trabajan con ${p.name} (${p.host || ''}).`;
  }
  function setUsage(u) {
    if (!topmodels) return;
    if (modelImgs.chatgpt) { modelImgs.chatgpt.remove(); delete modelImgs.chatgpt; const w = mwires.chatgpt; if (w) { w.path.setAttribute('d', ''); w.dot.setAttribute('opacity', 0); delete mwires.chatgpt; } }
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
  function modelPulse(k, strong = false) {
    if (!modelImgs[k] || !mwires[k]) return; // a tile that has gone (ChatGPT in a live office), or one with no wire, has nothing to pulse
    wirePulse('brain', { model: k, scale: strong ? 1.2 : 0.9 });
    wirePulse('brain', { model: k, reverse: true, delay: 900, scale: strong ? 1 : 0.75 });
    if (modelImgs[k] && strong) { modelImgs[k].classList.remove('tpulse'); void modelImgs[k].offsetWidth; modelImgs[k].classList.add('tpulse'); }
  }

  // subtle by design (rev 2, AJ: pulses still read as attacks): small, dim, slow glides
  function wirePulse(dept, { reverse = false, delay = 0, scale = 1, shared: sk = null, model = null } = {}) {
    const el = document.createElementNS(svgNS, 'circle');
    el.setAttribute('r', 2.2 * scale);
    el.setAttribute('fill', model ? MODELS[model] : sk ? SHARED[sk] : DEPTS[dept].chip);
    el.setAttribute('opacity', '0');
    svg.appendChild(el);
    wirePulses.push({ dept, el, reverse, shared: sk, model, t0: performance.now() + delay, dur: 1400 });
  }
  let stripDept = undefined;
  function tickWires(now, dt, wireA, focused) {
    // V3.4 (AJ): inside a department the header strip shows THAT dept's connectors (the others
    // hide); the wiring loom still fades out. At overview every logo shows and the loom is back.
    const f = (focused && focused !== 'brain') ? focused : null;
    if (topconn) {
      if (f) {
        topconn.style.opacity = 1; topconn.style.visibility = 'visible';
        if (stripDept !== f) { // centre the strip and name the department it feeds
          for (const [k, img] of Object.entries(topImgs)) img.style.display = BY_DEPT[f].includes(k) ? '' : 'none';
          topconn.classList.add('focus');
          topconn.querySelector('.tc-lab').innerHTML =
            `<span class="dot" style="background:${DEPTS[f].chip}"></span>${DEPTS[f].short} · CONECTORES`;
        }
      } else {
        topconn.style.opacity = wireA;
        topconn.style.visibility = wireA < 0.02 ? 'hidden' : 'visible';
        if (stripDept !== null) {
          for (const img of Object.values(topImgs)) img.style.display = '';
          topconn.classList.remove('focus');
          topconn.querySelector('.tc-lab').innerHTML = `<span class="dot"></span>CONECTORES`;
        }
      }
      stripDept = f;
    }
    if (topmodels) {
      topmodels.style.opacity = f ? 1 : wireA;
      topmodels.style.visibility = (!f && wireA < 0.02) ? 'hidden' : 'visible';
    }
    if (wireA < 0.02) { svg.style.display = 'none'; return; }
    svg.style.display = 'block';
    const hideWire = (w) => { w.path.setAttribute('d', ''); w.branch && w.branch.setAttribute('d', ''); w.jdot && w.jdot.setAttribute('opacity', 0); w.dot.setAttribute('opacity', 0); };
    for (const [dept, w] of Object.entries(wires)) {
      if (f && dept !== f) { hideWire(w); continue; } // focus: only this department's loom
      // branch fan: one drop per logo → junction under the cluster; trunk: junction → port.
      // junction depths are staggered per dept so neighbouring fans don't overlap.
      // gmail is EXCLUDED from every fan — it feeds the junctions via its own loom below
      const xs = BY_DEPT[dept].filter(k => !SHARED[k]).map(k => {
        return centreX(topImgs[k]);
      });
      if (!xs.length) { // a dept fed only by shared connectors (EMAILS) has no trunk of its own
        w.path.setAttribute('d', ''); w.branch.setAttribute('d', '');
        w.jdot.setAttribute('opacity', 0); w.dot.setAttribute('opacity', 0);
        continue;
      }
      const jx = xs.reduce((a, b) => a + b, 0) / xs.length;
      const jy = f ? 100 : 104 + w.ji * 12, sy = 50;
      w.branch.setAttribute('d', xs.map(x =>
        `M ${x} ${sy} C ${x} ${sy + (jy - sy) * 0.5}, ${jx} ${jy - (jy - sy) * 0.4}, ${jx} ${jy}`).join(' '));
      const pt = f ? w.fport : w.port;
      v3.set(pt[0], pt[1], pt[2]).project(cam);
      const ex = (v3.x * 0.5 + 0.5) * innerWidth, ey = (-v3.y * 0.5 + 0.5) * innerHeight;
      const side = ex < innerWidth * 0.5 ? -1 : 1;
      const bow = f ? 30 : Math.min(170, 40 + Math.abs(ex - jx) * 0.25);
      w.path.setAttribute('d', `M ${jx} ${jy} C ${jx + side * bow * 0.35} ${jy + (ey - jy) * 0.4}, ` +
        `${ex + side * bow} ${ey - (ey - jy) * 0.45}, ${ex} ${ey}`);
      w.offset -= dt * (f ? 13 : 6); // slow crawl toward the pod (slower still at rest)
      w.path.setAttribute('stroke-dashoffset', w.offset);
      w.path.setAttribute('stroke-opacity', (f ? 0.8 : 0.26) * wireA); // V3.5: at rest the loom is half as loud (AJ)
      w.path.setAttribute('stroke-width', f ? 2.2 : 1.6); // heavier in focus so the camera reads it
      w.branch.setAttribute('stroke-dashoffset', w.offset);
      w.branch.setAttribute('stroke-opacity', (f ? 0.85 : 0.3) * wireA);
      w.branch.setAttribute('stroke-width', f ? 1.8 : 1.3);
      w.jdot.setAttribute('cx', jx); w.jdot.setAttribute('cy', jy);
      w.jdot.setAttribute('opacity', (f ? 0.75 : 0.38) * wireA);
      w.dot.setAttribute('cx', ex); w.dot.setAttribute('cy', ey);
      w.dot.setAttribute('opacity', (f ? 0.85 : 0.45) * wireA);
    }
    // shared wiring: each shared logo drops to its own junction, then an INDEPENDENT
    // trunk-style conduit per using dept, ending at that connector's own socket on the pod
    for (const [key, sh] of Object.entries(shared)) {
      if (!topImgs[key]) continue;
      const gx = centreX(topImgs[key]), gsy = 50, gjy = sh.jy;
      sh.drop.setAttribute('d', `M ${gx} ${gsy} L ${gx} ${gjy}`);
      sh.offset -= dt * (f ? 13 : 6);
      sh.drop.setAttribute('stroke-dashoffset', sh.offset);
      sh.drop.setAttribute('stroke-opacity', (f ? 0.6 : 0.3) * wireA);
      sh.jdot.setAttribute('cx', gx); sh.jdot.setAttribute('cy', gjy);
      sh.jdot.setAttribute('opacity', (f ? 0.75 : 0.38) * wireA);
      for (const [dept, g] of Object.entries(sh.wires)) {
        if (f && dept !== f) { hideWire(g); continue; }
        const gp = f ? g.fport : g.port;
        v3.set(gp[0], gp[1], gp[2]).project(cam);
        const ex = (v3.x * 0.5 + 0.5) * innerWidth, ey = (-v3.y * 0.5 + 0.5) * innerHeight;
        const side = ex < innerWidth * 0.5 ? -1 : 1;
        const bow = Math.min(170, 40 + Math.abs(ex - gx) * 0.25);
        g.path.setAttribute('d', `M ${gx} ${gjy} C ${gx + side * bow * 0.35} ${gjy + (ey - gjy) * 0.4}, ` +
          `${ex + side * bow} ${ey - (ey - gjy) * 0.45}, ${ex} ${ey}`);
        g.path.setAttribute('stroke-dashoffset', sh.offset);
        g.path.setAttribute('stroke-opacity', (f ? 0.75 : key === 'notion' ? 0.16 : 0.26) * wireA);
        g.path.setAttribute('stroke-width', f ? 2 : 1.4);
        g.dot.setAttribute('cx', ex); g.dot.setAttribute('cy', ey);
        g.dot.setAttribute('opacity', (f ? 0.85 : 0.45) * wireA);
      }
    }
    // model wiring: V4.1 (24 Sep 2026) — the dashed line from the model's logo into the centre is gone with the rest of the
    // lines over the Brain (the owner: the centre is the Brain's icon and Dimitri); the logo keeps its own pulse
    for (const [k, m] of Object.entries(mwires)) {
      if (m.path.getAttribute('d')) { m.path.setAttribute('d', ''); m.dot.setAttribute('opacity', 0); }
    }
    if (now > nextModelPulse) {
      modelPulse(Math.random() < 0.6 ? 'claude' : 'chatgpt');
      nextModelPulse = now + 2400 + Math.random() * 3200;
    }
    for (let i = wirePulses.length - 1; i >= 0; i--) {
      const p = wirePulses[i];
      const k = (now - p.t0) / p.dur;
      if (k < 0) continue;
      if (k >= 1) { p.el.remove(); wirePulses.splice(i, 1); continue; }
      if (p.model && !mwires[p.model]) { p.el.remove(); wirePulses.splice(i, 1); continue; } // its wire went with the tile: every frame used to throw here
      const path = p.model ? mwires[p.model].path
        : (p.shared && shared[p.shared].wires[p.dept]) ? shared[p.shared].wires[p.dept].path : wires[p.dept].path;
      if (!path.getAttribute('d')) { p.el.remove(); wirePulses.splice(i, 1); continue; } // wire hidden (other dept in focus)
      const e = k * k * (3 - 2 * k);
      const pt = path.getPointAtLength((p.reverse ? 1 - e : e) * path.getTotalLength());
      p.el.setAttribute('cx', pt.x); p.el.setAttribute('cy', pt.y);
      p.el.setAttribute('opacity', (k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1) * 0.55 * wireA);
    }
  }

  function fireConnector(key) {
    const now = performance.now();
    for (const [dept, keys] of Object.entries(BY_DEPT)) {
      if (!keys.includes(key)) continue;
      const item = byDeptKey[dept + ':' + key];
      const seats = docks[dept].seats;
      if (!item || !seats.length) continue;
      pulse(item, now, 0.3);
      const seat = seats[Math.floor(Math.random() * seats.length)];
      spawnBeam(item, seat, now, { count: 3 });                                        // tool → desk
      spawnBeam(item, seat, now, { reverse: true, count: 2, delay: 650, scale: 0.8 }); // desk → tool ack
    }
  }

  // C hotkey / CC.connectorReveal(): re-pop the top-bar logos, then the beam volley
  function startReveal(now) {
    for (const img of Object.values(topImgs)) {
      img.classList.remove('in', 'tpulse');
      img.style.animation = 'none'; void img.offsetWidth; img.style.animation = '';
    }
    volleyAt = now + uniqKeys.length * 90 + 600;
  }

  function pulse(item, now, amp = 0.3) {
    item.pulseT0 = now;
    item.pulseAmp = amp;
    item.lastActive = now;
    // docks hidden (overview) → the top-bar logo carries the activity pulse instead
    if (dockAcur < 0.5) {
      const img = topImgs[item.key];
      if (img && img.classList.contains('in')) {
        img.classList.remove('tpulse'); void img.offsetWidth; img.classList.add('tpulse');
      }
    }
  }

  // packet train along an arc. reverse=true sends desk → tile (the "ack"/request direction)
  // ephemeral connection line under an exchange — packets riding a visible wire read as
  // data transfer; the same dots free-flying read as projectiles ("attacking the pods", AJ)
  const streams = new Map(); // key -> {line, mat, dept, t0, until}
  function ensureStream(from, mid, to, dept, now, until) {
    const key = [from.x, from.z, to.x, to.z].map(v => v.toFixed(1)).join(':');
    const s = streams.get(key);
    if (s) { s.until = Math.max(s.until, until); return; }
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      pts.push(from.clone().lerp(mid, t).lerp(mid.clone().lerp(to, t), t));
    }
    const mat = new THREE.LineBasicMaterial({
      color: DEPTS[dept].chip, transparent: true, opacity: 0, depthTest: false });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
    line.renderOrder = 45; // under the tiles (50) and packets (60)
    line.userData.dept = dept;
    scene.add(line);
    streams.set(key, { line, mat, dept, t0: now, until });
  }
  function tickStreams(now, focused, focusDim) {
    for (const [key, s] of streams) {
      const fadeIn = Math.min(1, (now - s.t0) / 250);
      const fadeOut = now > s.until ? Math.max(0, 1 - (now - s.until) / 350) : 1;
      const dimmed = focused && focused !== 'brain' && s.dept !== focused;
      s.mat.opacity = 0.34 * fadeIn * fadeOut * (dimmed ? 1 - 0.85 * focusDim : 1);
      if (fadeOut === 0) {
        scene.remove(s.line); s.line.geometry.dispose(); s.mat.dispose();
        streams.delete(key);
      }
    }
  }

  function spawnBeam(item, seatPos, now, { reverse = false, count = 4, delay = 0, scale = 1 } = {}) {
    if (!cam) return;
    // overview: docks are hidden, so the exchange rides the dept's permanent wire instead
    // of free-flying packets — one pulse dot per train, direction preserved
    if (dockAcur < 0.5) { wirePulse(item.dept, { reverse, delay, scale, shared: SHARED[item.key] ? item.key : null }); return; }
    const tile = item.sprite.position.clone();
    const desk = seatPos.clone(); desk.y += 3.1;
    const from = reverse ? desk : tile, to = reverse ? tile : desk;
    const mid = from.clone().lerp(to, 0.5); mid.y = Math.max(from.y, to.y) + 2.4;
    const hex = DEPTS[item.dept].chip;
    ensureStream(from, mid, to, item.dept, now, now + delay + count * 105 + 720);
    for (let i = 0; i < count; i++) {
      const d = new THREE.Sprite(new THREE.SpriteMaterial({
        map: dotTexture(hex), transparent: true, depthTest: false, opacity: 0 }));
      d.renderOrder = 60;
      d.scale.set(0.9 * scale, 0.9 * scale, 1);
      scene.add(d);
      beams.push({ s: d, from, mid, to, t0: now + delay + i * 105, dur: 720 });
    }
  }

  function tickBeams(now) {
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      const k = (now - b.t0) / b.dur;
      if (k < 0) { b.s.material.opacity = 0; continue; }
      if (k >= 1) { scene.remove(b.s); b.s.material.dispose(); beams.splice(i, 1); continue; }
      const e = k * k * (3 - 2 * k); // eased glide along the wire, not constant missile speed
      const a1 = v3.copy(b.from).lerp(b.mid, e);
      const a2 = b.mid.clone().lerp(b.to, e);
      b.s.position.copy(a1.lerp(a2, e));
      b.s.material.opacity = k < 0.12 ? k / 0.12 : k > 0.8 ? (1 - k) / 0.2 : 1;
    }
  }

  // an agent did real work → their connector lights up, ships a packet train to the desk,
  // and the desk answers with a return train — visible request/response
  function onAgentEvent(agentId, dept, seatPos, now) {
    const prefs = (AGENT_TOOLS[agentId] || []).filter(k => byDeptKey[dept + ':' + k]);
    const dock = BY_DEPT[dept] || [];
    if (!dock.length) return;
    const key = prefs.length ? prefs[Math.floor(Math.random() * prefs.length)]
                             : dock[Math.floor(Math.random() * dock.length)];
    const item = byDeptKey[dept + ':' + key];
    if (!item) return;
    pulse(item, now, 0.3);
    spawnBeam(item, seatPos, now);                                   // tile → desk
    spawnBeam(item, seatPos, now, { reverse: true, count: 3, delay: 850, scale: 0.85 }); // desk → tile ack
  }

  // LIVE: an agent really called these tools → their logos pulse and the exchange rides the
  // wire into that agent's pod (keys as the server gives them: logo key, server id, or 'web')
  function onToolsUsed(agentId, keys) {
    const r = R[agentId]; if (!r || !Array.isArray(keys)) return;
    keys.forEach((key, i) => setTimeout(() => {
      const t = performance.now();
      if (key === 'web') { modelPulse('claude', true); return; }
      const item = byDeptKey[r.a.dept + ':' + key] || items.find(it => it.key === key);
      if (!item) return;
      pulse(item, t, 0.3);
      if (item.dept === r.a.dept) {
        spawnBeam(item, r.seat, t, { count: 3 });
        spawnBeam(item, r.seat, t, { reverse: true, count: 2, delay: 650, scale: 0.8 });
      } else wirePulse(item.dept, { shared: SHARED[key] ? key : null });
      if (byDeptKey[r.a.dept + ':' + key] === undefined && SHARED[key]) wirePulse(r.a.dept, { shared: key });
    }, i * 420));
  }

  // click tooltip
  const tip = document.createElement('div');
  tip.className = 'mcp-tip';
  document.body.appendChild(tip);
  let tipHideAt = 0;
  function showTip(sprite, x, y, now) {
    if (!sprite.visible) return; // docks hidden at overview — raycast still hits invisible sprites
    const item = items.find(it => it.sprite === sprite);
    if (!item) return;
    pulse(item, now, 0.3);
    const idle = Math.max(0, Math.round((now - item.lastActive) / 1000));
    tip.innerHTML = `<b>${item.name}</b> MCP<br><span class="t-live">● ${STATUS[item.key] || 'conectado'}</span> · ` +
      `${DEPTS[item.dept].short.toLowerCase()} · ${idle < 2 ? 'activo ahora' : 'activo hace ' + idle + 's'}`;
    tip.style.left = Math.min(x + 14, innerWidth - 190) + 'px';
    tip.style.top = (y - 10) + 'px';
    tip.classList.add('on');
    tipHideAt = now + 2600;
  }

  function tick(now, dt, view, camera, focused, focusDim) {
    const z = view.zoom;
    const pxPerWorld = z * innerHeight / (2 * FR);
    // pixel-targeted sizing: ~32px tiles at overview, ~80px zoomed in — holds at any viewport
    const targetPx = 32 + 48 * smooth(1.15, 3.2, z);
    const base = targetPx / pxPerWorld;
    const gap = base * 1.16;                    // row spacing scales with tile size
    const labelA = smooth(2.0, 2.5, z);
    const pillScale = 0.68 + 0.32 * smooth(1.2, 2.4, z);
    cam = camera;
    // V3.5 (AJ, 6 Sep): the in-world tile docks are RETIRED — the top-bar strip is the
    // connectors at every zoom (centred + wired to the pod in focus). dockA pinned to 0 keeps
    // the sprites/labels/pills hidden and routes all traffic onto the wires.
    const dockA = 0;
    dockAcur = dockA;

    // boot/replay flourish: ONE gentle pulse per department, well spaced — a per-connector
    // volley (17 exchanges at once) read as a barrage
    if (volleyAt && now > volleyAt) {
      const go = !focused;
      volleyAt = 0;
      if (go) Object.keys(BY_DEPT).forEach((dept, i) => setTimeout(() => {
        const its = byDept[dept], seats = docks[dept].seats;
        if (!its.length || !seats.length) return;
        const item = its[Math.floor(Math.random() * its.length)];
        pulse(item, performance.now(), 0.3);
        spawnBeam(item, seats[Math.floor(Math.random() * seats.length)], performance.now(), { scale: 0.9 });
      }, 350 + i * 420));
    }

    // current dock anchor per dept: overview anchor, lerped to the focus anchor (if any)
    // by focusDim while that dept is focused
    const anchorOf = (dept, out) => {
      const L = LAYOUT[dept], D = DOCKS[L.hueco];
      const k = (focused === dept && D.fdir) ? focusDim : 0;
      const fd = D.fdir || D.dir, fdist = D.fdist ?? D.dist, fh = D.fh ?? D.h;
      return out.set(
        L.pos[0] + D.dir.x * D.dist * (1 - k) + fd.x * fdist * k,
        D.h * (1 - k) + fh * k,
        L.pos[1] + D.dir.z * D.dist * (1 - k) + fd.z * fdist * k);
    };

    for (const it of items) {
      const off = (it.i - (it.n - 1) / 2) * gap;
      // coordinated group breath: whole row bobs gently, tiles slightly phase-offset
      const bob = 0.22 * Math.sin(now / 750 + it.bobPhase);
      anchorOf(it.dept, it.sprite.position);
      it.sprite.position.x += SR.x * off;
      it.sprite.position.y += bob;
      it.sprite.position.z += SR.z * off;

      it.sprite.visible = it.glow.visible = dockA > 0.02;
      it.sprite.material.opacity = dockA;
      const pk = (now - it.pulseT0) / 600;
      const pop = pk >= 0 && pk < 1 ? 1 + it.pulseAmp * Math.sin(Math.min(pk, 1) * Math.PI) : 1;
      it.sprite.scale.set(base * pop, base * pop, 1);
      it.glow.position.copy(it.sprite.position);
      it.glow.scale.set(base * 2.1 * pop, base * 2.1 * pop, 1);
      it.glow.material.opacity = (pk >= 0 && pk < 1 ? 0.85 * Math.sin(pk * Math.PI) * it.pulseAmp / 0.3 : 0) * dockA;
      it.glow.visible = it.glow.material.opacity > 0.01; // a halo at opacity 0 still cost a draw call every frame (67 of them)

      // per-tile name label, zoomed-in only
      const dimmed = focused && focused !== 'brain' && it.dept !== focused;
      const a = labelA * dockA * (dimmed ? 1 - 0.85 * focusDim : 1);
      if (a < 0.02) { it.label.style.display = 'none'; }
      else {
        it.label.style.display = 'block';
        v3.copy(it.sprite.position).project(camera);
        const sx = (v3.x * 0.5 + 0.5) * innerWidth;
        const sy = (-v3.y * 0.5 + 0.5) * innerHeight + base * pxPerWorld * 0.5 + 5;
        it.label.style.transform = `translate(${sx}px,${sy}px) translate(-50%,0)`;
        it.label.style.opacity = a;
      }
    }

    // CONNECTORS group labels + ambient back-and-forth traffic per dock
    for (const [dept, dk] of Object.entries(docks)) {
      const n = byDept[dept].length;
      anchorOf(dept, v3);
      v3.y += 0.6 + base * 0.62; // pill floats above the row centre
      v3.project(camera);
      const sx = (v3.x * 0.5 + 0.5) * innerWidth;
      const sy = (-v3.y * 0.5 + 0.5) * innerHeight;
      const dimmed = focused && focused !== 'brain' && dept !== focused;
      dk.conn.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-100%) scale(${pillScale})`;
      dk.conn.style.opacity = (dimmed ? 1 - 0.85 * focusDim : 1) * dockA;

      // steady exchange: a random connector and a random desk trade packets both ways —
      // the constant "connectors helping the agents" energy AJ asked for
      if (now > dk.nextAmbient && dk.seats.length && n) { // a department with no connector in its dock has nothing to trade (it threw every frame)
        const item = byDept[dept][Math.floor(Math.random() * n)];
        const seat = dk.seats[Math.floor(Math.random() * dk.seats.length)];
        const outFirst = Math.random() < 0.5;
        pulse(item, now, 0.18);
        spawnBeam(item, seat, now, { reverse: !outFirst, count: 3, scale: 0.8 });
        spawnBeam(item, seat, now, { reverse: outFirst, count: 2, delay: 700, scale: 0.7 });
        // overview wires want calm — sparse pulses; zoomed-in docks keep the busy exchange
        dk.nextAmbient = now + (1300 + Math.random() * 1900) * (focused && focused !== 'brain' ? 1.5 : 2.8);
      }
    }
    tickBeams(now);
    tickStreams(now, focused, focusDim);
    tickWires(now, dt, 1 - dockA, focused);
    if (tipHideAt && now > tipHideAt) { tip.classList.remove('on'); tipHideAt = 0; }
  }

  // dark mode: the two ink-coloured looms (Notion, ChatGPT) would vanish on a dark ground
  const inkBlack = new Set(Object.keys(SHARED).filter(k => SHARED[k] === '#151414'));
  function setDark(on) {
    const ink = on ? '#E8E6DF' : '#151414';
    MODELS.chatgpt = ink;
    for (const k of inkBlack) {
      SHARED[k] = ink;
      const sh = shared[k];
      if (sh) { sh.ink = ink; sh.drop.setAttribute('stroke', ink); sh.jdot.setAttribute('fill', ink); for (const g of Object.values(sh.wires)) { g.path.setAttribute('stroke', ink); g.dot.setAttribute('fill', ink); } }
    }
    if (mwires.chatgpt) { mwires.chatgpt.path.setAttribute('stroke', ink); mwires.chatgpt.dot.setAttribute('fill', ink); }
  }
  return { tick, sprites: [], onAgentEvent, onToolsUsed, showTip, startReveal, setDark, setUsage, setProvider, live: LIVE, keys: uniqKeys }; // sprites: none clickable — docks retired
}
