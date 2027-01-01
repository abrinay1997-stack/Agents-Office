// La oficina: arranque, barra, atajos, chats, aprobaciones y tema. La primera pantalla es la página de inicio en 3D (src/inicio/).
import { elegirTema, pintarTema } from './tema-estudio.js';
import { initSheet } from './agentsheet.js'; // the agent sheet: edit who an agent is from the office
import { opcionesModelo, MODEL_KEYS as SHEET_MODELS, modelName as sheetModelName, EFFORT_KEYS as SHEET_EFFORTS } from './models.js';
import { initStudio } from './studio.js'; // the Estudio: images and video, by hand and by the agents
import { initAnaliticas } from './analiticas.js'; // V4.7 (F2): Analíticas — how Instagram and Facebook are doing, read only (R)
import { initAnunciosCarga } from './anuncios-carga.js'; // Fase A1 (9 oct 2026): la vista Anuncios (J) — Resumen, Campañas, Historial; solo lectura, se descarga al abrirla
import { initInicio } from './inicio-carga.js'; // 27 dic 2026: la página de inicio en 3D (dist/inicio.js), en computadora
import { initMovil } from './movil-carga.js'; // 25 oct 2026: la versión móvil (dist/movil.js), solo en un teléfono
import { initTareasCarga } from './tareas-carga.js'; // plan T2 (6 oct 2026): la vista Tareas (H) — Inicio, Lista, Tablero, Proyectos, Medidas; se descarga al abrirla
import { initContenido } from './contenido.js'; // V4.7: Contenido — the calendar of what is published, its schedule, the piece panel (K)
import { modal } from './modal.js'; // V4.1: the page outside an open window is inert
import { initPanelLado } from './panel-lado.js';
import { views } from './views.js'; // V4.5: the Estudio, the calendar and the Brain take turns under the top bar
import { initSub } from './sub.js'; // the Subgerente: one chat above the six departments
import { initHealth } from './health.js'; // V4.4: the office's health (O) · 8 oct 2026: the first tab of Ajustes, its light on the gear
import { initCosts } from './costs.js'; // V4.4: costs and return (U)
import { initSettings } from './settings.js'; // V4.4: the settings window (,)
import { initBusiness } from './business.js'; // V4.4: how the business is doing (N)
import { initDock } from './dock.js'; // V4.7: on a phone, Salud, Negocio and Ajustes fold into one «⋯»
import { initSearch } from './search.js'; // V4.4: search everything (Ctrl+K)
import { mdToHtml } from './md.js';
import { entregablesHTML } from './entregas-filas.js'; // lo que dejó el agente (solo la nube)
import './i18n.js'; // FASE 1 (20 Sep 2026): sistema i18n central (es por defecto); los textos visibles ya están traducidos directo al español, el wiring total a t() queda para fase 2
import { DEPTS, DEPT_KEYS, AGENTS, APPROVAL_ASKS, APPROVAL_BY_AGENT } from './data.js';
import { MARCA, montarMarcas, simbolo } from './marca-deptos.js';
import { P, rnd, ri, person, money } from './v1base.js';
// Fase 0.0 (29 oct 2026): los personajes, archivos de muestra y cifras de ejemplo (~135 KB) son SOLO de la demo file://: los trae dist/v1demo.js
// (un <script> sincrónico antes de la página, solo si se abre como archivo) en window.AO_V1DEMO. La oficina servida no los lleva.
const DEMO = (typeof window !== 'undefined' && window.AO_V1DEMO) || {};
const V1 = DEMO.V1 || [], FILE_GEN = DEMO.FILE_GEN || {}, KPIS = DEMO.KPIS || [];
const STATS = DEMO.STATS || new Proxy({}, { get: (o, k) => (k in o ? o[k] : 0) }); // servida: sin cifras inventadas (las cuentas reales las pone SERVED)
import { PROFILE, profileRows, profileTickKpi, profileMockup, applyTopbar } from './profile.js';
import { initMcp } from './mcp.js';
import { loadConnectors } from './connectors.js';
import { initTasks } from './tasks.js';
import { keyEventInit } from './keys-run.js';
import { initBrain } from './brain.js';
import { LOGO_SEDA } from './logo-seda.js'; // 26 dic 2026: la marca de la oficina, en la barra superior
import { cargarDictado } from './dictado-carga.js'; // fase 10 (25 oct 2026): dictar con el micrófono; el paquete suelto dist/dictado.js solo se pide si el navegador sabe dictar
import { ignorar as ignorarTecla } from './teclas1.js'; // IMG-26 (6 Oct 2026): single-key shortcuts can be turned off (Ajustes → Atajos de teclado)
const ini = initInicio();
let focused = null; // el departamento con el panel de la izquierda abierto
let tasks = null; // V3 task boards — initialised after the rail constants exist
const SERVED = location.protocol.startsWith('http'); // opened as a file = the demo showcase; served = the owner's real office

/* ---------- los agentes ---------- */
montarMarcas(); // los símbolos y colores de los departamentos
const R = {};              // runtime per agent
let brain = initBrain({ esc: (t) => esc(t) }); // G abre el mapa entero (src/brain.js)

for (const a of AGENTS) {
  R[a.id] = {
    a, state: 'working', ask: null,
    v1: V1.find(x => x.id === a.id) || { role: '', tagline: '', greeting: '', chips: [] }, feed: [], // servida: lo de cada agente lo pone applyRoster
  };
}

/* CONNECTORS — V3.1: served, the list is the user's REAL MCP servers (GET /api/mcp) — the strip waits for it.
   Opened as a file the demo list plays at once. `mcp` is a thin proxy so the rest of the office
   never cares which it got. */
let mcpImpl = null;
const mcp = {
  setUsage: u => { mcpUsage = u; if (mcpImpl) mcpImpl.setUsage(u); }, // V3.6: the plan's gauge; kept until the strip exists
  isLive: () => !!(mcpImpl && mcpImpl.live),
};
let mcpUsage = null;
loadConnectors().then(c => { mcpImpl = initMcp({ DEPTS, connectors: c }); if (mcpUsage) mcpImpl.setUsage(mcpUsage); });
applyTopbar(); // INDUSTRY PROFILE (12 Sep 2026): the demo company's name beside the brand

/* ---------- department billboards — v1's exact agreed metric rows + amber approval row ---------- */
const kv = id => (KPIS.find(k => k.id === id) || {}).val || 0;
let brainNotes = brain.state.notes;
const BB_ROWS = profileRows() || {
  emails: [
    ['CORREOS ENVIADOS', () => STATS.emailsSent],
    ['RESPUESTAS REDACTADAS', () => STATS.drafts]],
  delivery: [
    ['INFORMES ENVIADOS', () => STATS.reports],
    ['EN CURSO', () => STATS.onTrack + ' / ' + STATS.projects]],
  sales: [
    ['LLAMADAS S·A·J', () => STATS.spencer + '·' + STATS.arwin + '·' + STATS.jack],
    ['NUEVOS GERENTES', () => STATS.managers],
    ['INCORPORADOS AUTO.', () => STATS.autoOnb]],
  marketing: [
    ['NUEVAS IDEAS', () => STATS.insMkt],
    ['COSTO POR USUARIO', () => '$' + Math.round(STATS.cpa)]],
  ops: [
    ['PROPUESTAS HECHAS', () => Math.round(kv('proposals'))],
    ['NUEVAS IDEAS', () => STATS.insOps]],
  fin: [
    ['FACTURAS EMITIDAS', () => Math.round(kv('invoices'))],
    ['CUENTAS PAGADAS', () => STATS.billsPaid]],
  brain: [
    ['NOTAS INDEXADAS', () => brainNotes.toLocaleString('es-PA')]],
};
if (PROFILE && !BB_ROWS.brain) BB_ROWS.brain = [['NOTAS INDEXADAS', () => brainNotes.toLocaleString('es-PA')]];
if (SERVED) { // a real office shows real counts, never the demo's invented metrics
  const realCount = (k, state) => { try { return tasks ? tasks.tasks.filter(t => t.live && !t.piece && t.state === state && (AGENTS.find(a => a.id === t.agent) || {}).dept === k).length : 0; } catch { return 0; } }; // a team's pieces are not deliveries of their own
  for (const k of DEPT_KEYS) BB_ROWS[k] = [['ENTREGAS REALES', () => realCount(k, 'done')], ['ESPERAN TU OK', () => realCount(k, 'waiting')]];
}
if (SERVED) setInterval(() => { if (!document.hidden) updateBillboards(); }, 1500);
function updateBillboards() { // las cifras de la cabecera del panel del departamento abierto
  if (!focused) return;
  BB_ROWS[focused].forEach((row, i) => {
    const nv = String(row[1]()), el = document.querySelector(`[data-rm="${focused}-${i}"]`);
    if (!el || el.textContent === nv) return;
    el.textContent = nv;
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  });
}

/* ---------- atajos de teclado ---------- */
addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; // typing in the bar, the big editor or a menu never fires a hotkey
  if (e.target.isContentEditable || ((e.ctrlKey || e.metaKey || e.altKey) && e.key !== 'Escape')) return; // Ctrl+C, Alt+… belong to the browser and to screen readers
  if (ignorarTecla(e)) return; // IMG-26: the owner turned single-key shortcuts off
  // Esc closes the window on top, one at a time, newest first; only with nothing open does it leave the department
  if (e.key === 'Escape') {
    if (costsWin.isOpen()) { costsWin.close(); return; }
    if (settingsWin.isOpen()) { settingsWin.close(); return; }
    if (bizWin.isOpen()) { bizWin.close(); return; }
    const cp = document.getElementById('connPanel'); if (cp) { cp.querySelector('.cp-x').click(); return; }
    if (tasks && tasks.detail && tasks.detail.isOpen()) { tasks.detail.close(); return; }
    if (agentSheet && agentSheet.isOpen && agentSheet.isOpen()) { agentSheet.close(); return; }
    if (subger.isOpen()) { subger.close(); return; }
    if (studio.isOpen()) { studio.close(); return; }
    if (tareasV.isOpen()) { if (!tareasV.back()) tareasV.close(); return; } // plan T2: the task's detail (and a form, a project, a figure) before the view
    if (anuncios.isOpen()) { if (!anuncios.back()) anuncios.close(); return; } // Fase A1: the campaign's detail before the view
    if (analiticas.isOpen()) { analiticas.close(); return; } // V4.7 (F2): Analíticas
    if (contenido.isOpen()) { if (contenido.panelOpen()) contenido.closePanel(); else if (contenido.popOpen()) contenido.closePop(); else contenido.close(); return; } // V4.7: the piece, then the day's list, then Contenido
    if (tasks && tasks.calendar && tasks.calendar.isOpen()) { if (tasks.calendar.popOpen()) tasks.calendar.closePop(); else tasks.calendar.close(); return; }
    if (brain.isOpen()) { if (!brain.back()) brain.close(); return; } // V4.6: the search's list, then the card, then the Brain
    if (tasks && tasks.isOpen()) { tasks.close(); return; }
    zoomOut(); return;
  }
  if (e.key === '?' || (e.key === '/' && e.shiftKey)) { showKeys(); return; } // V4.5: every key, in Ajustes → Atajos de teclado
  if (costsWin.isOpen() || settingsWin.isOpen() || bizWin.isOpen()) return; // a window on top: its keys only (a letter used to open another window behind it)
  const key = e.key.toLowerCase();
  // with a drawer or a sheet open, the one-letter keys stay out — except that window's own key, which closes it
  const topWin = subger.isOpen() && (!views.current() || subger.isWindow()) ? 's' : (tasks && tasks.detail && tasks.detail.isOpen()) ? '·' : (agentSheet && agentSheet.isOpen && agentSheet.isOpen()) ? '·' : '';
  if (topWin && key !== topWin) return;
  // V4.5 (27 Sep 2026): a view (the Estudio, the calendar, the Brain) keeps the top bar — its dock's keys switch views or open a
  // window on top; the office's own keys (1–6, +, −, T…) wait, and the calendar keeps its own (← → T D W M A)
  if (views.current()) {
    if (key === 'e') studio.toggle(); else if (key === 'p') { if (tasks && tasks.calendar) tasks.calendar.toggle(); } else if (key === 'k') contenido.toggle(); else if (key === 'r') analiticas.toggle(); else if (key === 'g') brain.toggle(); else if (key === 'h') tareasV.toggle(); else if (key === 'j') anuncios.toggle();
    else if (key === 's') subger.toggle(); // V4.8: Dimitri beside the view (the view moves over, src/css/dimitri.css)
    else if (key === 'o') openEstado(); else if (key === 'n') bizWin.toggle(); else if (key === 'u') costsWin.toggle(); else if (key === ',') settingsWin.toggle();
    else if (key === 's') subger.toggle(); // A11-04: Dimitri sits beside a view — S (and his dock button) open him there too
    return;
  }
  if (key === 'p') { if (tasks && tasks.calendar) tasks.calendar.toggle(); } // V3.2.1 (16 Sep 2026): the calendar
  else if (key === 'k') contenido.toggle(); // V4.7: Contenido
  else if (key === 'h') tareasV.toggle(); // plan T2: Tareas
  else if (key === 'r') analiticas.toggle(); // V4.7 (F2): Analíticas
  else if (key === 'j') anuncios.toggle(); // Fase A1: Anuncios
  else if (key === 'g') brain.toggle(); // V3.6: the full-screen Brain graph
  else if (key === 'b') { if (tasks) tasks.toggle(); } // V3: the company-wide board
  else if (e.key === '0') zoomOut();
  else if (e.key >= '1' && e.key <= '6') { // jump straight to a department
    const dept = DEPT_KEYS[+e.key - 1];
    if (focused !== dept) enterFocus(dept);
  }
  else if (key === 'c') { // in a department: open its (lead) agent's chat
    if (focused) {
      const a = AGENTS.find(x => x.dept === focused && x.lead) || AGENTS.find(x => x.dept === focused);
      if (a) openAgentRail(a.id, 'chat');
    }
  }
  else if (key === 'v') setCam(!document.body.classList.contains('cam'));
  else if (key === 's') subger.toggle(); // Dimitri's chat
  else if (key === 't') document.getElementById('topPanel').click(); // show / hide the task panel
  else if (key === 'e') studio.toggle(); // the Estudio
  else if (key === 'o') openEstado(); // V4.4: the office's health · 8 oct 2026: Ajustes → Estado
  else if (key === 'u') costsWin.toggle(); // V4.4: costs and return
  else if (e.key === ',') settingsWin.toggle(); // V4.4: settings
  else if (key === 'n') bizWin.toggle(); // V4.4: how the business is doing
  else if (key === 'w' && !SERVED) requestApproval('apay'); // demo cue only: the owner's real office never shows an invented approval
});

/* ---------- V4.1 (24 Sep 2026, audit 27): every shortcut in one list — B, 1–6 and the rest used to exist only as keys nobody
   could discover. V4.5 (27 Sep 2026, the owner): the list lives in Ajustes → «Atajos de teclado» (? opens it there) and the
   dark mode left it for Ajustes → Apariencia. Each line with a key is also a button that does it. A new key goes here too. ---------- */
const KEYS = (() => {
  const DEPT_NAMES = DEPT_KEYS.map((k, i) => `${i + 1} ${DEPTS[k].name}`).join(' · ');
  const G = [
    ['Ventanas', [['E', 'El Estudio: imágenes y video', 'e'], ['P', 'El calendario', 'p'], ['H', 'Tareas: hoy, lista, tablero, proyectos y medidas', 'h'], ['K', 'Contenido: lo que se publica en Instagram y Facebook', 'k'], ['R', 'Analíticas: cómo rinden Instagram y Facebook', 'r'], ['J', 'Anuncios: cómo van tus campañas de Meta', 'j'], ['G', 'El Cerebro: tus notas', 'g'], ['O', 'Estado de la oficina (Ajustes → Estado): conexiones, fallos y avisos', 'o'], ['U', 'Costos, calidad y retorno: cuánto cuesta, cómo trabaja cada agente, cuánto ahorra', 'u'], ['N', 'Cómo va el negocio: tus indicadores', 'n'], [',', 'Ajustes de la oficina', ','], ['?', 'Esta lista de atajos'], ['Ctrl+K', 'Buscar en toda la oficina: tareas, notas, agentes, rutinas, imágenes', 'ctrl+k'], ['S', 'Dimitri, tu mano derecha', 's'], ['B', 'El tablero de toda la empresa', 'b'], ['T', 'Mostrar u ocultar el panel de tareas', 't'], ['Esc', 'Cerrar la ventana de arriba; sin ventanas, volver a la vista general']]],
    ['Tareas abierta', [['/', 'Ir al campo de arriba: añadir o buscar'], ['← →', 'Sobre las pestañas: Inicio, Lista, Tablero, Proyectos, Medidas'], ['Arrastrar una tarjeta', 'Cambiarla de estado, de turno o de departamento (con DESHACER)'], ['Esc', 'Cerrar el detalle; luego, Tareas']]],
    ['Estudio, calendario, Contenido o Cerebro abiertos', [['E · P · H · K · G', 'Pasar de uno a otro (la barra de arriba sigue a mano)'], ['S', 'Dimitri al lado: la vista se corre y sigue a mano; ve lo que tienes seleccionado', 's'], ['O · N · U · ,', 'Abrir esa ventana encima'], ['Clic en el nombre de tu empresa', 'Volver a la oficina']]],
    ['La oficina', [['1–6', 'Ir a un departamento: ' + DEPT_NAMES], ['C', 'Dentro de un departamento: el chat de su jefe'], ['0', 'Vista general', '0']]],
    ['Escribir tareas', [['Enter', 'Agregar la tarea'], ['Mayús + Enter', 'Nueva línea'], ['Ctrl + Mayús + E', 'El editor grande']]],
    ['Dictar', [['Alt + Mayús + M', 'Dictar con el micrófono en el campo donde escribes (Dimitri, los jefes, las tareas…); otra vez para parar. Chrome, Edge o Safari; Firefox no lo tiene']]],
    ['Contenido abierto', [['← →', 'Mes, semana o día anterior y siguiente'], ['T', 'Hoy'], ['W · M · A · D', 'Semana, mes, agenda o día'], ['Arrastrar una tarjeta', 'Mover la pieza a otro día (si estaba aprobada, vuelve a revisión)'], ['Esc', 'Cerrar la pieza, la lista del día o Contenido']]],
    ['Estudio abierto', [['Ctrl + Enter', 'Generar, desde la idea'], ['/', 'Buscar en la galería (al principio de la idea: abre el banco de presets)'], ['B', 'El banco de presets: buscar, apilar y combinar (imagen o video, pasa a Avanzado)'], ['L', 'Lotes: muchas fotos con la misma receta, con el costo antes de gastar (y volver a Crear)'], ['↑ ↓ · Espacio', 'En el banco: moverse entre presets y marcar ★ favorito (Enter lo añade)'], ['I · V', 'Imagen o video'], ['← →', 'Anterior y siguiente en la vista ampliada'], ['+  −  0', 'Acercar, alejar y ajustar la imagen en la vista ampliada'], ['F', 'Pantalla completa en la vista ampliada'], ['Esc', 'Cerrar la vista ampliada, la selección o el Estudio']]],
    ['Cerebro abierto', [['← → ↑ ↓', 'Girarlo (con Mayús, más rápido)'], ['+  −', 'Acercar y alejar'], ['0', 'Centrarlo'], ['Espacio', 'Que gire solo, o pararlo'], ['Esc', 'Cerrar la lista de la búsqueda, la ficha y luego el Cerebro']]],
    ['Calendario abierto', [['← →', 'Mes, semana o día anterior y siguiente'], ['T', 'Hoy'], ['D · W · M · A', 'Vista de día, semana, mes o agenda'], ['Clic en una hora', 'Programar algo a esa hora (semana y día)'], ['Mantener pulsada', 'En tablet o teléfono: arrastrar una tarjeta a otro día u hora']]],
    ['Vista', [['V', 'Modo para grabar: fondo neutro para grabar la pantalla', 'v']]],
  ];
  if (!SERVED) G.push(['Solo en la demo', [['W', 'Una aprobación de ejemplo', 'w']]]);
  return G;
})();
// a line of the list pressed: the same path as the key itself, after the click that closed Ajustes has finished
const runKey = k => setTimeout(() => dispatchEvent(new KeyboardEvent('keydown', keyEventInit(k))), 0); // A11-13: Ctrl only for the Ctrl+K line ('ctrl+k'), never for K (Contenido)
function showKeys() { // «?»: Ajustes opens on its shortcuts; pressed again there, it closes
  for (const w of [costsWin, bizWin]) if (w.isOpen()) w.close();
  if (settingsWin.isOpen() && settingsWin.tab() === 'atajos') settingsWin.close(); else settingsWin.open('atajos');
}
function openEstado() { // O: Ajustes opens on «Estado» (8 oct 2026: it was a window of its own); pressed again there, it closes
  for (const w of [costsWin, bizWin]) if (w.isOpen()) w.close();
  if (settingsWin.isOpen() && settingsWin.tab() === 'estado') settingsWin.close(); else settingsWin.open('estado');
}
const health = initHealth({ served: SERVED, esc }); // V4.4 (B6)
const costsWin = initCosts({ served: SERVED, esc }); // V4.4 (C1–C10)
const settingsWin = initSettings({ served: SERVED, esc, keys: KEYS, runKey, health, theme: { get: themePref, set: setTheme, systemDark: () => sysDark.matches } }); // V4.4 (J5, H1); V4.5: + Apariencia and the shortcuts
const bizWin = initBusiness({ served: SERVED, esc }); // V4.4 (J1)
initDock(); // V4.7: after the three buttons it folds exist

// camera mode: mid-tone backdrop for filming the screen (#cam=1 / V toggles)
function setCam(on) { document.body.classList.toggle('cam', !!on); }
// DARK MODE (AJ, 6 Sep 2026: "make another one in dark mode as I will show both"): #dark=1 forces it, /dark on the server
// opens in it. The chrome follows the CSS tokens; the scene re-tints its shared materials (plinths, floors, walkways),
// relights, and the Brain/wires swap ink.
// V4.5 (27 Sep 2026, the owner): the theme is chosen in Ajustes → Apariencia — Claro (the default), Oscuro or Automático
// (it follows the system and changes with it). It is remembered in this browser. The D key is gone: the calendar's D is its
// day view, and a switch with three positions is not a key. #dark=1 / #dark=0 still force it for a recording, unsaved.
let darkOn = false, themeForced = false;
const THEME_KEY = 'ao.theme', sysDark = matchMedia('(prefers-color-scheme: dark)');
function themePref() { try { const v = localStorage.getItem(THEME_KEY); return v === 'dark' || v === 'auto' ? v : 'light'; } catch { return 'light'; } }
function applyTheme(pref = themePref()) { setDark(pref === 'dark' || (pref === 'auto' && sysDark.matches)); }
function setTheme(pref) { pref = pref === 'dark' || pref === 'auto' ? pref : 'light'; try { localStorage.setItem(THEME_KEY, pref); } catch {} themeForced = false; applyTheme(pref); }
sysDark.addEventListener?.('change', () => { if (!themeForced && themePref() === 'auto') applyTheme('auto'); });
function setDark(on) {
  darkOn = !!on;
  elegirTema(darkOn); // con el Estudio abierto se queda en oscuro
  if (brain) brain.setTheme(darkOn);
}

function zoomToDept(k) { enterFocus(k); }
function zoomOut() {
  if (ini.on()) { ini.casa(); return; }
  if (focused) exitFocus();
}
/* ---------- focus rail: dept billboard + activity rows; agent CHAT & ACTIVITY slide-over ---------- */
const chatHist = {};
const rail = document.getElementById('rail');
const mMsgs = document.getElementById('mMsgs');
let modalOpen = null, modalTab = 'chat', agentSheet = null; // modalOpen = agent id open in the rail slide-over
// V3.3: the rail docks LEFT for every department — the task panel has the right side
const RAIL_SIDE = { marketing: 'left', emails: 'left', sales: 'left', ops: 'left', fin: 'left', delivery: 'left' };

function ensureChat(id) {
  if (chatHist[id]) return;
  const v = R[id].v1;
  chatHist[id] = [
    { who: 'agent', text: v.greeting },
    { who: 'work', i: '⏺', text: 'sesión conectada — trabajo en vivo aquí abajo' },
  ];
  if (FILE_GEN[id] && !(tasks && tasks.isLive())) chatHist[id].push({ who: 'file', ...FILE_GEN[id]() }); // demo-only sample file; a live office shows real deliverables
}
function chatPush(id, msg) {
  ensureChat(id);
  chatHist[id].push(msg);
  const trimmed = chatHist[id].length > 80; if (trimmed) chatHist[id].splice(2, 1);
  if (modalOpen !== id || modalTab !== 'chat') return;
  // V4.1 (audit 91): a new message is APPENDED — the log is no longer rebuilt, so a screen reader hears only the new line
  // and the rest of the chat (an open file, a note being typed) stays exactly as it was
  if (!trimmed && mMsgs.dataset.for === id && +mMsgs.dataset.n === chatHist[id].length - 1) {
    const follow = mMsgs.scrollHeight - mMsgs.scrollTop - mMsgs.clientHeight < 60 || msg.who === 'user';
    mMsgs.insertAdjacentHTML('beforeend', msgHTML(msg, chatHist[id].length - 1));
    mMsgs.dataset.n = chatHist[id].length;
    document.getElementById('mChips').hidden = chatHist[id].some(m => m.who === 'user');
    if (follow) mMsgs.scrollTop = mMsgs.scrollHeight;
    return;
  }
  renderChat(id);
}
function renderChat(id) {
  const r = R[id];
  document.getElementById('mChips').hidden = chatHist[id].some(m => m.who === 'user'); // suggestions help an empty chat, then give the room back
  // stay where the owner is reading: follow new messages only if already at the bottom (or the owner just wrote)
  const last = chatHist[id][chatHist[id].length - 1];
  const follow = mMsgs.dataset.for !== id || mMsgs.scrollHeight - mMsgs.scrollTop - mMsgs.clientHeight < 60 || (last && last.who === 'user');
  const keepTop = mMsgs.scrollTop; mMsgs.dataset.for = id;
  mMsgs.innerHTML = chatHist[id].map(msgHTML).join('');
  mMsgs.dataset.n = chatHist[id].length;
  mMsgs.scrollTop = follow ? mMsgs.scrollHeight : keepTop;
  if (noteFocus && noteFocus.id === id) { // a re-render keeps the note being typed, and the caret in it
    const ta = mMsgs.querySelector(`.m-appr[data-i="${noteFocus.i}"] .a-note`);
    if (ta) { ta.focus(); try { ta.setSelectionRange(noteFocus.a, noteFocus.b); } catch {} }
  }
}
function msgHTML(m, i) { // one chat message → its HTML (every message carries data-i: its place in chatHist)
    if (m.who === 'agent') return `<div class="m-agent" data-i="${i}"><div class="md">${mdToHtml(m.text)}</div>${entregablesHTML(m.ent)}${m.text && m.text.length > 80 ? `<button type="button" class="m-copy" data-i="${i}" aria-label="Copiar la respuesta">Copiar</button>` : ''}</div>`;
    if (m.who === 'user') return `<div class="m-user" data-i="${i}">${esc(m.text)}</div>`;
    if (m.who === 'work') return `<div class="m-work" data-i="${i}"><span class="wi">${m.i || '▸'}</span>${esc(m.text)}</div>`;
    if (m.who === 'file') return `
      <div class="m-file${m.exp ? ' exp' : ''}" data-i="${i}">
        <button type="button" class="f-head" aria-expanded="${!!m.exp}"><span aria-hidden="true">${m.icon}</span><div><div class="f-name">${esc(m.title || m.name)}</div><div class="f-meta">${m.title ? `<span class="f-file">${esc(m.name)}</span> · ` : ''}${esc(m.meta)} · ${m.exp ? 'clic para cerrar' : 'clic para leer'}</div></div></button>
        ${m.exp ? `<div class="f-body md">${mdToHtml(m.content)}</div><div class="f-acts"><button type="button" class="m-copy" data-i="${i}">Copiar</button></div>` : ''}${entregablesHTML(m.ent)}
      </div>`;
    if (m.who === 'appr') return `
      <div class="m-appr${m.pending ? '' : ' closed'}" data-i="${i}">
        <div class="a-who">${m.pending ? 'necesita tu visto bueno' : 'visto bueno'}</div>
        <div class="a-ask">${esc(m.text)}</div>
        ${m.mock ? `<div class="a-mock">${m.mock}</div>` : ''}
        ${!m.pending ? `<div class="a-done">${m.settled ? 'Ya no espera: se resolvió desde el tablero, el detalle u otra ventana' : m.approved ? '✓ Aprobado por ti' : '✗ Devuelto por ti con una nota'}</div>`
          : m.rejecting ? `<div class="a-rej"><label class="a-rl" for="aRej${i}">¿Qué debe cambiar? El agente lo rehace con tu nota y vuelve a pedirte el visto bueno.</label>
              <textarea id="aRej${i}" class="a-note" rows="2" placeholder="p. ej.: más corto, sin precios, tono más cercano">${esc(m.note || '')}</textarea>
              <div class="a-btns"><button type="button" class="a-send">DEVOLVER CON ESTA NOTA</button><button type="button" class="a-cancel">CANCELAR</button></div></div>`
          : '<div class="a-btns"><button type="button" class="a-yes">APROBAR</button><button type="button" class="a-no">RECHAZAR</button></div>'}
      </div>`;
    return `<div hidden data-i="${i}"></div>`; // an unknown kind still takes its place, so the count stays true
}
function refreshMsg(id, m) { // one message changed (a card decided): redraw that message only
  if (modalOpen !== id || modalTab !== 'chat' || mMsgs.dataset.for !== id) return;
  const i = chatHist[id].indexOf(m), node = i >= 0 && mMsgs.querySelector(`:scope > [data-i="${i}"]`);
  if (node) node.outerHTML = msgHTML(m, i); else renderChat(id);
}
// the chat's controls answer through ONE listener each (they used to be re-bound on every message)
const cardOf = el => chatHist[modalOpen] && chatHist[modalOpen][+el.closest('[data-i]').dataset.i];
mMsgs.addEventListener('click', e => {
  const id = modalOpen; if (!id) return;
  const fh = e.target.closest('.m-file .f-head'); if (fh) { const m = cardOf(fh); if (m) { m.exp = !m.exp; renderChat(id); mMsgs.querySelector(`.m-file[data-i="${chatHist[id].indexOf(m)}"] .f-head`)?.focus({ preventScroll: true }); } return; } // the open state lives on the message: a new message no longer folds it
  const yes = e.target.closest('.m-appr .a-yes'); if (yes) return resolveApproval(id, true, cardOf(yes)?.sid);
  const no = e.target.closest('.m-appr .a-no'); if (no) return resolveApproval(id, false, cardOf(no)?.sid);
  const send = e.target.closest('.m-appr .a-send'); if (send) return sendRejectNote(id, cardOf(send));
  const cancel = e.target.closest('.m-appr .a-cancel'); if (cancel) { const m = cardOf(cancel); if (m) m.rejecting = false; renderChat(id); }
});
mMsgs.addEventListener('input', e => { if (e.target.classList.contains('a-note')) { const m = cardOf(e.target); if (m) m.note = e.target.value; } });
mMsgs.addEventListener('keydown', e => {
  if (!e.target.classList.contains('a-note')) return;
  e.stopPropagation(); const id = modalOpen, m = cardOf(e.target); if (!m) return;
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendRejectNote(id, m); }
  else if (e.key === 'Escape') { m.rejecting = false; noteFocus = null; renderChat(id); }
});
let noteFocus = null;
mMsgs.addEventListener('focusin', e => { if (e.target.classList.contains('a-note')) noteFocus = { id: modalOpen, i: +e.target.closest('.m-appr').dataset.i, a: e.target.selectionStart, b: e.target.selectionEnd }; });
mMsgs.addEventListener('focusout', e => { if (e.target.classList.contains('a-note') && !e.relatedTarget?.closest?.('.m-appr')) setTimeout(() => { if (!mMsgs.contains(document.activeElement)) noteFocus = null; }, 0); });
mMsgs.addEventListener('keyup', e => { if (noteFocus && e.target.classList.contains('a-note')) { noteFocus.a = e.target.selectionStart; noteFocus.b = e.target.selectionEnd; } });
function sendRejectNote(id, m) {
  const note = String(m.note || '').trim();
  if (!note) { const ta = mMsgs.querySelector(`.m-appr[data-i="${chatHist[id].indexOf(m)}"] .a-note`); if (ta) { ta.focus(); ta.classList.add('need'); } return; }
  noteFocus = null;
  if (tasks && tasks.rejectLive(id, m.sid, note)) return;
  settleLive(id);
}
mMsgs.addEventListener('click', e => {
  const c = e.target.closest('.m-copy');
  if (c) { const m = chatHist[modalOpen] && chatHist[modalOpen][+c.dataset.i]; if (m) copyText(m.content || m.text, c); return; }
  const w = e.target.closest('.md-wiki'); if (w && brain) { if (!brain.show(w.dataset.note)) markMissing(w); } // [[a note]] in a reply opens it in the Brain
});
// V4.1 (audit 94, 65): a [[link]] anywhere (the task detail, Dimitri, a card) opens its note, with the keyboard too; one that
// points at no note says why instead of only turning grey
function markMissing(w) { w.classList.add('missing'); w.setAttribute('aria-disabled', 'true'); w.title = 'Esa nota no está en el Cerebro: se borró, se renombró o está fuera de las carpetas que lee la oficina'; if (!w.nextElementSibling || !w.nextElementSibling.classList.contains('md-miss')) w.insertAdjacentHTML('afterend', '<span class="md-miss" role="note"> (no está en el Cerebro)</span>'); }
document.addEventListener('click', e => {
  const w = e.target.closest && e.target.closest('.md-wiki'); if (!w || w.closest('#mMsgs, #bvPane') || !brain) return;
  if (w.classList.contains('missing')) return;
  if (tasks && tasks.detail && tasks.detail.isOpen()) tasks.detail.close();
  if (subger.isOpen()) subger.close();
  if (!brain.show(w.dataset.note)) markMissing(w);
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('md-wiki') && !e.target.closest('#bvPane')) { e.preventDefault(); e.target.click(); } });
function copyText(t, btn) {
  const done = () => { const o = btn.textContent; btn.textContent = 'Copiado ✓'; setTimeout(() => { btn.textContent = o; }, 1400); };
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(done, () => { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done(); } catch {} a.remove(); });
}
// ⤢ widens the chat for long answers; remembered on this browser
const railEl = document.getElementById('rail');
try { if (localStorage.getItem('ao.railWide') === '1') document.body.classList.add('railWide'); } catch {}
document.getElementById('railWide').addEventListener('click', () => {
  const on = document.body.classList.toggle('railWide');
  try { localStorage.setItem('ao.railWide', on ? '1' : '0'); } catch {}
  document.getElementById('railWide').setAttribute('aria-pressed', on);
});
function renderActivity(id) {
  const r = R[id], v = r.v1;
  const task = rnd(v.tasks || ['Revisando la cola de trabajo'])
    .replace('{co}', rnd(P.co)).replace('{person}', person()).replace('{count}', ri(3, 9));
  document.getElementById('mNow').innerHTML = `AHORA &nbsp;<b>${esc(task)}</b>`;
  document.getElementById('mStats').innerHTML = (v.stats || []).map(([l, val]) => `
    <div class="st"><div class="st-l">${esc(l)}</div><div class="st-v">${esc(String(typeof val === 'function' ? val() : val))}</div></div>`).join('');
  const chip = DEPTS[r.a.dept].chip;
  const mx = Math.max(...(v.chart || [1]));
  document.querySelector('#mChart .ch-lbl').textContent = v.chartLbl || '';
  document.querySelector('#mChart .ch-bars').innerHTML = (v.chart || []).map(n =>
    `<i style="height:${Math.round(n / mx * 100)}%;background:${chip}"></i>`).join('');
  document.getElementById('mFeed').innerHTML = r.feed.map(f => `
    <div class="fe"><span class="fi">${f.i}</span><span>${esc(f.text)}</span><span class="ft">${ago(f.ts)}</span></div>`).join('');
}
function enterFocus(k, pendingAgentId) {
  if (ini.on()) { ini.entra(k, pendingAgentId); return; }
  if (k === 'brain') { exitFocus(); return; }
  if (focused === k && !pendingAgentId) return;
  focused = k;
  if (tasks) tasks.onFocusChange(k);
  buildDeptRail(k);
  rail.className = RAIL_SIDE[k];
  rail.style.display = 'block';
  document.body.classList.toggle('railLeft', RAIL_SIDE[k] === 'left');
  // V3.4: the rail IS the chat — it opens on the department lead (or first agent) at once
  // (after the className reset above, which would otherwise drop the agentOpen state)
  const first = pendingAgentId || (AGENTS.find(x => x.dept === k && x.lead) || AGENTS.find(x => x.dept === k)).id;
  openAgentRail(first, pendingAgentId ? pendingTab : 'chat');
  pendingTab = 'chat';
  requestAnimationFrame(() => requestAnimationFrame(() => { if (focused === k) rail.classList.add('open'); }));
}
function exitFocus() {
  if (!focused) return;
  focused = null;
  modalOpen = null;
  if (tasks) tasks.onFocusChange(null);
  rail.classList.remove('open', 'agentOpen');
  document.body.classList.remove('railLeft');
  setTimeout(() => { if (!focused) rail.style.display = 'none'; }, 650);
}
function buildDeptRail(k) {
  const dept = DEPTS[k];
  const n = AGENTS.filter(a => a.dept === k).length;
  const rh = document.getElementById('railHeader');
  rh.classList.add('show'); rh.dataset.md = k;
  rh.innerHTML = `
    <div class="b-name"><span class="b-sim">${simbolo(k)}</span>${dept.name}<span class="live"></span><span class="rh-sum">${n} agentes</span><button type="button" class="rh-tog" aria-expanded="false" aria-label="Mostrar u ocultar el resumen del departamento" title="Resumen del departamento">▾</button><button type="button" class="rh-x" aria-label="Cerrar ${dept.name} y volver a la vista general" title="Cerrar (Esc)">✕</button></div>
    <p class="rh-frase">${MARCA[k].frase}</p>
    <div class="b-count"><span class="b-num">${n}</span><span class="b-lab">AGENTES</span></div>
    <div class="b-metrics">${BB_ROWS[k].map((row, i) => `
      <div class="m-row"><span class="m-lab">${row[0]}</span><span class="m-val" data-rm="${k}-${i}">${row[1]()}</span></div>`).join('')}</div>
    ${tasks ? tasks.rowHTML(k) : ''}
    <div class="b-appr" style="display:${stuckIn(k).length ? 'flex' : 'none'}">⚠ <span class="ap-n">${stuckIn(k).length}</span><span class="ap-l"> EN ESPERA DE APROBACIÓN</span></div>`;
  const trow = rh.querySelector('.b-tasks');
  if (trow) trow.addEventListener('click', () => tasks.showDept(k)); // the same as on the pod's card (audit 30)
  const tog = rh.querySelector('.rh-tog'); // the card folds to one line in the chat; the choice is remembered
  try { rh.classList.toggle('expanded', localStorage.getItem('ao.rhOpen') === '1'); } catch {}
  tog.setAttribute('aria-expanded', rh.classList.contains('expanded'));
  tog.addEventListener('click', e => { e.stopPropagation(); const on = rh.classList.toggle('expanded'); tog.setAttribute('aria-expanded', on); try { localStorage.setItem('ao.rhOpen', on ? '1' : '0'); } catch {} });
  rh.querySelector('.rh-x').addEventListener('click', e => { e.stopPropagation(); zoomOut(); }); // close the department: back to the whole office
  rh.querySelector('.b-appr').addEventListener('click', () => {
    const s = oldestFirst(stuckIn(k))[0];
    if (s) openAgentRail(s.a.id);
  });
  // V3.7 (AJ, 6 Sep): the agent-chip strip is gone — click an agent in the scene to talk to them
}
function openAgentRail(id, tab = 'chat') {
  if (agentSheet && agentSheet.isOpen() && agentSheet.current() !== id && !agentSheet.close()) return; // another agent: back to its chat — unless the owner stays to save the sheet
  const r = R[id];
  ensureChat(id);
  modalOpen = id;
  const dept = DEPTS[r.a.dept];
  { const p = document.querySelector('#railAgent .mh-dot'); p.dataset.md = r.a.dept; p.innerHTML = simbolo(r.a.dept); }
  document.querySelector('#railAgent .mh-name').innerHTML =
    (r.a.lead ? '<span class="star">★ </span>' : '') + r.a.name;
  document.querySelector('#railAgent .mh-role').textContent = `${r.v1.role} · ${dept.name}`;
  { const tag = document.querySelector('#railAgent .mh-tag'); tag.textContent = r.v1.tagline; tag.classList.remove('open'); tag.title = 'clic para ver completo'; tag.onclick = () => tag.classList.toggle('open'); }
  document.getElementById('mChips').innerHTML = (r.v1.chips || []).map(c =>
    `<button>${esc(c)}</button>`).join('');
  document.getElementById('mChips').querySelectorAll('button').forEach(b =>
    b.addEventListener('click', () => sendChat(b.textContent)));
  rail.classList.add('agentOpen');
  { const c = document.getElementById('mModelo'), keys = tasks && tasks.modelosNube && tasks.modelosNube(); c.hidden = !(keys && keys.length > 1); if (c.dataset.de !== id) { c.dataset.de = id; c.firstElementChild.innerHTML = opcionesModelo(keys || []); } } // 24 dic 2026: Muse o Claude, solo para esta conversación
  setTab(tab);
  if (tasks && tasks.railFor) tasks.railFor(id); // V3.5: the agent's routines strip
}
function railBack() { // V3.4: "back" = back to the pod view, chat stays on the lead
  if (!focused) return;
  const lead = AGENTS.find(x => x.dept === focused && x.lead) || AGENTS.find(x => x.dept === focused);
  openAgentRail(lead.id, 'chat');
}
document.getElementById('railBack').addEventListener('click', railBack);
let pendingTab = 'chat';
// compat entry point (person clicks, pills, CC export): route through focus mode
function openAgent(id, tab = 'chat') {
  if (ini.on()) { ini.habla(id, tab); return; }
  const dept = R[id].a.dept;
  if (focused === dept) { openAgentRail(id, tab); return; }
  pendingTab = tab;
  enterFocus(dept, id);
}
function setTab(tab) {
  modalTab = tab;
  document.querySelectorAll('#rail .mtabs button').forEach(b =>
    b.classList.toggle('on', b.dataset.tab === tab));
  document.getElementById('mChat').style.display = tab === 'chat' ? 'flex' : 'none';
  document.getElementById('mAct').style.display = tab === 'activity' ? 'flex' : 'none';
  if (tab === 'chat') renderChat(modalOpen); else renderActivity(modalOpen);
}
document.querySelectorAll('#rail .mtabs button').forEach(b =>
  b.addEventListener('click', () => setTab(b.dataset.tab)));
function sendChat(text) {
  const id = modalOpen;
  if (!id || !text.trim()) return;
  const r = R[id];
  chatPush(id, { who: 'user', text });
  const mInEl = document.getElementById('mIn'); mInEl.value = ''; growInput(mInEl);
  const low = text.toLowerCase();
  setTimeout(() => {
    if (r.state === 'stuck' && /\b(approve|reject|aprobar|aprobado|apruebo|rechazar|rechazo)\b/.test(low)) { // the newest card still waiting, never an older one
      const card = [...chatHist[id]].reverse().find(m => m.who === 'appr' && m.pending);
      resolveApproval(id, /(approve|aprobar|aprobado|apruebo)/.test(low), card && card.sid);
      return;
    }
    const rv = tasks && tasks.isLive() && text.match(/^\s*(?:revise|revisa|revisar|corrige|corregir|cambia)\s*[:\-–]\s*(.+)$/i); // LIVE: "revisa: …" (or "revise:", "corrige:") re-runs the last deliverable
    if (rv && tasks.revise(id, rv[1].trim())) { chatPush(id, { who: 'agent', text: 'En eso — revisando ahora. Caerá aquí cuando esté listo.' }); return; }
    const tr = tasks && tasks.handleChat(id, text); // "add task: …" / "what's on the board"
    if (tr) { chatPush(id, { who: 'agent', text: tr }); return; }
    if (tasks && tasks.isLive()) { // LIVE: a real conversation with the agent, grounded in the brain
      chatPush(id, { who: 'work', i: '…', text: `${r.a.name} está pensando` });
      fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agent: id, text, model: document.querySelector('#mModelo select').value || undefined, history: chatHist[id].filter(m => m.who === 'user' || m.who === 'agent').slice(-8) }) })
        .then(async res => { if (!res.ok) throw new Error((await res.json()).error || res.statusText); return res.json(); })
        .then(j => {
          const h = chatHist[id]; const k = h.findIndex(m => m.who === 'work' && m.text === `${r.a.name} está pensando`); if (k >= 0) h.splice(k, 1);
          chatPush(id, { who: 'agent', text: j.reply });
          if ((j.routines || j.trabajo) && tasks.refresh) tasks.refresh(); // a routine was set, paused, run or deleted in chat
          if (j.read) for (const n of j.read.slice(0, 2)) brain.readNote(id, n);
        })
        .catch(e => chatPush(id, { who: 'agent', text: `No pude contactar a Claude (${e.message}).` }));
      return;
    }
    const hit = (r.v1.chat || []).find(c => c.k.some(k => low.includes(k)));
    const reply = hit ? rnd(hit.r) : rnd(r.v1.fallback || ['En eso.']);
    chatPush(id, { who: 'agent', text: reply });
  }, tasks && tasks.isLive() ? 0 : 450 + Math.random() * 500); // the demo's canned reply «types» for a moment; a real message goes at once
}
document.getElementById('mSend').addEventListener('click', () =>
  sendChat(document.getElementById('mIn').value));
document.getElementById('mIn').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendChat(e.target.value); } // Shift+Enter: a new line
  e.stopPropagation();
});
function growInput(el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 160) + 'px'; }
document.getElementById('mIn').addEventListener('input', e => growInput(e.target));
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); } // quotes too: esc() is used inside attributes
function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? 'ahora' : m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.round(m / 60) + ' h';
}

/* ---------- approval mockups — show AJ exactly what he's approving ---------- */
function mockupFor(id) {
  const chip = DEPTS[R[id].a.dept].chip;
  const pm = profileMockup(R[id].a.dept, R[id].ask, R[id].a.name, esc); if (pm) return pm; // INDUSTRY PROFILE: the trade's own document, or a cover sheet for this ask
  switch (id) {
    case 'apay': return `<div class="mk mk-doc">
      <div class="d-brand">AUDITORÍA DE FACTURA — #218</div>
      <div class="d-title">Contratista de diseño</div>
      <div class="d-line"><span>Facturado</span><b>14 hrs × $110 = $1,540</b></div>
      <div class="d-line"><span>Tarifa de contrato</span><b>$85/hora (firmado 12 mar)</b></div>
      <div class="d-line"><span>Diferencia</span><b>+$350 ⚠</b></div>
      <div class="d-line"><span>Alcance</span><b>coincide con el brief ✓</b></div>
      <div class="d-p">Las horas y el alcance cuadran — solo la tarifa está mal, y no hay variación firmada que la cubra. Recomiendo retener el pago y aclarar la tarifa antes de pagar.</div></div>`;
    case 'piper': return `<div class="mk mk-doc">
      <div class="d-brand">AGENTS OFFICE — PROPUESTA</div>
      <div class="d-title">Ridgeline Property Group</div>
      <div class="d-line"><span>Puestos</span><b>12</b></div>
      <div class="d-line"><span>Plan</span><b>Growth</b></div>
      <div class="d-line"><span>Precio</span><b>$1,080/mes con bloqueo 12 meses</b></div>
      <div class="d-p">Prueba: roofing en Auckland — 0 → 40 llamadas rastreadas/semana en 14 días. Enlace de firma en línea incluido.</div></div>`;
    case 'bill': return `<div class="mk mk-doc">
      <div class="d-brand">VERIFICACIÓN DE REEMBOLSO</div>
      <div class="d-title">Harbour City Roofing — $680</div>
      <div class="d-line"><span>Motivo</span><b>pago doble, dos tarjetas</b></div>
      <div class="d-line"><span>Txn #1 / #2</span><b>verificada ✓ / duplicada ✓</b></div>
      <div class="d-line"><span>Cuenta</span><b>14 meses, en regla</b></div>
      <div class="d-p">Caso legítimo. Supera mi límite de $500 — se libera en cuanto apruebes.</div></div>`;
    case 'iggy': return `<div class="mk-phone">
      <div class="ph-handle"></div>
      <div class="ph-hook">"llamar antes de las 10am es una trampa"</div>
      <div class="ph-sub">la conexión casi se duplica 10:00—11:30am — en 40,000 llamadas</div>
      <div class="ph-ui"><span>♥ 2.4k</span><span>💬 118</span><span>↗ compartir</span></div></div>`;
    case 'ada': return `<div class="mk mk-ad">
      <div class="ad-head"><div class="ad-av"></div><div><div class="ad-who">sahni.ai</div><div class="ad-sp">Patrocinado</div></div></div>
      <div class="ad-text">¿Ansiedad al llamar en frío? Tus primeras 5 llamadas deciden tu día…</div>
      <div class="ad-media" style="background:linear-gradient(135deg, ${chip}55, ${chip}22)">"la regla de las 10am — llama cuando contestan"</div>
      <div class="ad-foot"><span class="ad-hl">Empieza tu prueba gratis</span><span class="ad-cta">REGÍSTRATE</span></div>
      <div class="ad-stat">CPA $29 · mejor rendimiento · escalando a $180/día</div></div>`;
    case 'newt': return `<div class="mk mk-mail">
      <div class="ml-lab">ASUNTO A</div><div class="ml-sub">llamar antes de las 10am es una trampa</div>
      <div class="ml-lab">ASUNTO B</div><div class="ml-sub">analizamos 40,000 llamadas — llama a esta hora</div>
      <div class="ml-body">  antes de las 10am ...... 11% conecta
  10:00—11:30 ...... 21% conecta
  después de las 4pm ........ 9% conecta

→ 3,400 suscriptores · CTA: responde "10AM"</div></div>`;
    case 'scout': return `<div class="mk mk-doc">
      <div class="d-brand">MEMO DE OPORTUNIDAD</div>
      <div class="d-title">CallForge sube precios +8%</div>
      <div class="d-line"><span>Ventana</span><b>2—3 semanas</b></div>
      <div class="d-line"><span>Jugada</span><b>página comparativa + retargeting</b></div>
      <div class="d-line"><span>Informados</span><b>META ADS · PROPUESTAS</b></div>
      <div class="d-p">Sus reseñas en G2 ya marcan el precio. Argumento: bloqueo de precio 12 meses.</div></div>`;
    case 'enzo': return `<div class="mk mk-doc">
      <div class="d-brand">ORDEN DE COMPRA</div>
      <div class="d-title">FullEnrich — 500 créditos</div>
      <div class="d-line"><span>Costo</span><b>$250 ($0.50/crédito)</b></div>
      <div class="d-line"><span>Saldo actual</span><b>38 créditos — se acaban mañana</b></div>
      <div class="d-line"><span>Consumo</span><b>~90/semana</b></div>
      <div class="d-p">Misma tarjeta del mes pasado. Sin créditos, el enriquecimiento se detiene y el Sales Lead se queda seco.</div></div>`;
    default: {
      // generic: render the agent's own deliverable in a document frame
      if (!FILE_GEN[id]) return '';
      const f = FILE_GEN[id]();
      return `<div class="mk mk-doc">
        <div class="d-brand">${esc(f.name)}</div>
        <div class="ml-body" style="border:0;margin:0;padding:6px 0 0">${esc(f.content.split('\n').slice(0, 9).join('\n'))}</div></div>`;
    }
  }
}

/* ---------- approvals: agent STUCK → amber billboard row → chat approval message ---------- */
function requestApproval(id, ask) {
  const r = R[id];
  if (!r || r.state !== 'working') return;
  r.state = 'stuck'; r.stuckAt = Date.now();
  r.ask = ask || APPROVAL_BY_AGENT[id] || sample(APPROVAL_ASKS[r.a.dept], 1)[0];
  const hadChat = !!chatHist[id]; // fresh chats already seed the deliverable card
  chatPush(id, { who: 'appr', text: r.ask, pending: true, mock: mockupFor(id) });
  if (FILE_GEN[id] && hadChat) chatPush(id, { who: 'file', ...FILE_GEN[id]() });
  if (tasks) tasks.onStuck(id, r.ask);
  syncApprovals();
}
// V3.5: a routine's draft is waiting for the owner's OK — the agent stands and waves like any approval; the chat already holds the draft card
// V4.1 (24 Sep 2026): a live draft is known by its task (sid). The ⚠, the counters and the chat cards follow the drafts
// that are really waiting, so two drafts from one agent never get mixed up and a decision taken anywhere
// (the chat card, the detail, the board, another window) clears the same things.
function setStuckLive(id, ask, sid) {
  const r = R[id]; if (!r) return;
  r.state = 'stuck'; r.ask = ask; r.liveAppr = true;
  syncApprovals();
}
const liveWaiting = id => tasks ? tasks.tasks.filter(t => t.live && !t.piece && t.agent === id && t.state === 'waiting') : [];
function settleLive(id) {
  const r = R[id]; if (!r || !r.liveAppr) return;
  const w = liveWaiting(id), open = new Set(w.map(t => t.sid));
  let changed = false;
  for (const m of chatHist[id] || []) if (m.who === 'appr' && m.pending && m.sid && !open.has(m.sid)) { m.pending = false; m.rejecting = false; m.settled = true; changed = true; }
  if (w.length) { r.ask = w[0].ask; if (r.state !== 'stuck') { r.state = 'stuck'; } }
  else { r.liveAppr = false; r.ask = null; if (r.state === 'stuck') r.state = 'working'; }
  if (changed && modalOpen === id && modalTab === 'chat') renderChat(id);
  syncApprovals();
}
function decidedLive(id, sid, approved) { // the owner decided on one draft, wherever: its card shows the decision, the agent reacts
  const m = (chatHist[id] || []).find(x => x.who === 'appr' && x.sid === sid && x.pending);
  if (m) { m.pending = false; m.rejecting = false; m.approved = approved; }
  const r = R[id];
  settleLive(id);
  if (m && modalOpen === id && modalTab === 'chat') renderChat(id);
}
setInterval(() => { if (document.hidden) return; for (const id in R) if (R[id].liveAppr) settleLive(id); }, 1500); // INF-08: a hidden tab does nothing // a draft approved from another window, archived, or finished on the server
function resolveApproval(id, approved, sid) {
  const r = R[id];
  if (!r || r.state !== 'stuck') return;
  if (r.liveAppr) { // live: APPROVE sends that draft; REJECT opens the note on its card (the ⚠ stays until the note goes)
    const t = tasks && tasks.waitingFor(id, sid);
    if (!t) { settleLive(id); return; }
    if (approved) { tasks.resolveLive(id, true, t.sid); return; }
    const card = (chatHist[id] || []).find(m => m.who === 'appr' && m.pending && m.sid === t.sid);
    if (card) { card.rejecting = true; if (modalOpen === id && modalTab === 'chat') { renderChat(id); const ta = mMsgs.querySelector(`.m-appr[data-i="${chatHist[id].indexOf(card)}"] .a-note`); if (ta) ta.focus(); } }
    return;
  }
  r.state = 'working';
  r.ask = null;
  const msg = chatHist[id] && [...chatHist[id]].reverse().find(m => m.who === 'appr' && m.pending);
  if (msg) { msg.pending = false; msg.approved = approved; refreshMsg(id, msg); }
  if (tasks) tasks.onResolve(id, approved);
  chatPush(id, {
    who: 'agent',
    text: approved ? '✓ Aprobado — manos a la obra. Registraré el resultado en mi actividad.'
                   : '✗ Entendido — en pausa. Lo ajustaré y volveré con una mejor versión.',
  });
  syncApprovals();
}
function stuckIn(dept) { return Object.values(R).filter(r => r.state === 'stuck' && r.a.dept === dept); }
const draftsOf = r => r.liveAppr ? Math.max(1, liveWaiting(r.a.id).length) : 1; // live: each waiting draft counts; demo: one ask per agent
const draftsIn = dept => stuckIn(dept).reduce((n, r) => n + draftsOf(r), 0);
function syncApprovals() {
  let total = 0;
  for (const k of DEPT_KEYS) {
    total += draftsIn(k);
  }
  const top = document.getElementById('topAppr');
  top.style.display = total ? 'inline-flex' : 'none';
  if (top.querySelector('span').textContent !== String(total)) {
    top.querySelector('span').textContent = total;
    const lab = `${total} ${total === 1 ? 'borrador espera' : 'borradores esperan'} tu visto bueno${total > 1 ? ' — clic para ir al siguiente' : ''}`;
    top.title = lab; top.setAttribute('aria-label', lab);
  }
  // mirror into the docked rail header + row status tags
  if (focused) {
    const n = draftsIn(focused);
    const rh = document.getElementById('railHeader');
    const ap = rh.querySelector('.b-appr');
    if (ap) { ap.style.display = n ? 'flex' : 'none'; ap.querySelector('.ap-n').textContent = n; }
  }
}
function oldestFirst(list) { // the draft that has waited longest goes first
  const since = r => { const w = r.liveAppr ? liveWaiting(r.a.id) : []; return w.length ? Math.min(...w.map(t => t.changedAt || 0)) : (r.stuckAt || 0); };
  return list.slice().sort((a, b) => since(a) - since(b));
}
function zoomToApproval(dept) {
  const s = oldestFirst(stuckIn(dept))[0];
  if (!s) { enterFocus(dept); return; }
  if (focused === dept) openAgentRail(s.a.id);
  else enterFocus(dept, s.a.id);
}
document.getElementById('topCal').addEventListener('click', () => { if (tasks && tasks.calendar) tasks.calendar.toggle(); }); // V3.2.1: the top-bar calendar button (same as P)
let apprTurn = 0; // the ⚠ in the bar: the oldest draft first, then each click the next one
document.getElementById('topAppr').addEventListener('click', () => {
  const all = oldestFirst(Object.values(R).filter(r => r.state === 'stuck'));
  if (!all.length) return;
  const s = all[apprTurn++ % all.length];
  if (focused === s.a.dept) openAgentRail(s.a.id); else enterFocus(s.a.dept, s.a.id);
});

/* ---------- event engine: weighted v1 templates → feed + chat + billboards ---------- */
function weightedEv(evs) {
  const tot = evs.reduce((s, e) => s + (e.p || 1), 0);
  let x = Math.random() * tot;
  for (const e of evs) { x -= (e.p || 1); if (x <= 0) return e; }
  return evs[0];
}
function fireAgentEvent(seedTs) {
  if (SERVED) return; // served by the owner's server = a real office: no invented activity in feeds or chats
  const ids = Object.keys(R).filter(id => R[id].v1 && R[id].v1.ev && R[id].state !== 'stuck');
  if (!ids.length) return; // la demo sin dist/v1demo.js (o sin sus personajes): nada que inventar
  const r = R[ids[Math.floor(Math.random() * ids.length)]];
  const ev = weightedEv(r.v1.ev);
  const text = ev.t();
  r.feed.unshift({ i: ev.i, text, ts: seedTs || Date.now() });
  if (r.feed.length > 30) r.feed.pop();
  if (!seedTs) {
    if (focused === r.a.dept) { // live-update the rail activity row
      const line = document.querySelector(`[data-line="${r.a.id}"]`);
      if (line) line.textContent = ev.i + ' ' + text;
    }
    if (chatHist[r.a.id]) chatPush(r.a.id, { who: 'work', i: ev.i, text });
    if (ev.kpi) { const k = KPIS.find(x => x.id === ev.kpi.id); if (k) k.val += ev.kpi.n; }
    const d = r.a.dept, roll = Math.random();
    profileTickKpi(d, roll); // INDUSTRY PROFILE: the pod's first number ticks up
    if (d === 'emails') { if (roll < 0.45) STATS.emailsSent++; else if (roll < 0.7) STATS.drafts++; }
    else if (d === 'delivery' && roll < 0.2) STATS.reports++;
    else if (d === 'sales') {
      if (roll < 0.4) STATS[rnd(['spencer', 'arwin', 'jack'])]++;
      else if (roll < 0.5) STATS.autoOnb++;
      else if (roll < 0.56) STATS.managers++;
    }
    else if (d === 'marketing') {
      if (roll < 0.18) STATS.insMkt++;
      else if (roll < 0.5) STATS.cpa = Math.max(25, STATS.cpa + (Math.random() - 0.55) * 1.2);
    }
    else if (d === 'ops' && roll < 0.22) STATS.insOps++;
    else if (d === 'fin' && roll < 0.3) STATS.billsPaid++;
    if (ev.brain || Math.random() < 0.12) { brainNotes++; brain.read(r.a.id); } // the Brain shows the read
    updateBillboards();
    if (modalOpen === r.a.id && modalTab === 'activity') renderActivity(r.a.id);
  }
}
// seed a believable history so Activity isn't empty at boot
for (let i = 0; i < 170; i++) fireAgentEvent(Date.now() - ri(2, 200) * 60000);
for (const r of Object.values(R)) r.feed.sort((a, b) => b.ts - a.ts);

/* ---------- la demo (file://): actividad y alguna aprobación de ejemplo; en la oficina servida, nada inventado ---------- */
if (!SERVED) {
  setInterval(() => { if (!document.hidden) fireAgentEvent(); }, 4500);
  setInterval(() => {
    if (document.hidden || (tasks && tasks.isLive()) || Object.values(R).filter(r => r.state === 'stuck').length > 1) return;
    const ids = Object.keys(R).filter(id => R[id].state === 'working' && !R[id].a.lead);
    if (ids.length) requestApproval(rnd(ids));
  }, 70000);
}

/* ---------- helpers ---------- */
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function sample(arr, n) {
  const out = [...arr].sort(() => Math.random() - 0.5).slice(0, n);
  return out;
}

/* ---------- V3 task boards ---------- */
function feedPush(r, i, text) {
  r.feed.unshift({ i, text, ts: Date.now() });
  if (r.feed.length > 30) r.feed.pop();
  if (focused === r.a.dept) {
    const line = document.querySelector(`[data-line="${r.a.id}"]`);
    if (line) line.textContent = i + ' ' + text;
  }
  if (modalOpen === r.a.id && modalTab === 'activity') renderActivity(r.a.id);
}
// V3.1 LIVE: the served roster (office.agents.json) renames the seats and rewrites what each
// agent says about itself; the demo's fake greetings and stat chips are wrong in a real office
/** Los nombres que el dueño les puso a los departamentos (solo la nube): en DEPTS (lo leen todas las vistas al pintar) y en la tarjeta que ya está dibujada. */
function applyDeptos(nombres) {
  window.AO_DEPTOS = nombres || {}; // lo leen los paneles de Ajustes que no pasan por este paquete (nube-conectores.js, nube-modelos.js)
  for (const k of DEPT_KEYS) {
    const n = nombres && nombres[k]; if (!n) continue;
    DEPTS[k].name = DEPTS[k].short = String(n).toUpperCase();
  }
  ini.refresca();
  if (tasks && tasks.refresh) tasks.refresh();
}
function applyRoster(agents) {
  if (!Array.isArray(agents)) return;
  for (const a of agents) {
    const r = R[a.id]; if (!r) continue;
    r.a.name = a.name;
    r.v1 = r.v1 || {};
    r.v1.role = a.role || r.v1.role || ''; r.v1.tagline = a.does || r.v1.tagline || '';
    r.v1.greeting = `${a.does || 'Soy ' + a.name + '.'} Dame una tarea en el panel de tareas (T), o pregúntame algo aquí.` +
      (a.interviewer && a.setUp === false ? ` Aún nada de este departamento es tuyo: escribe "configurar" y te haré cinco preguntas sobre cómo funciona aquí, luego lo anotaré para el equipo.` : '');
    r.v1.chips = a.interviewer && a.setUp === false ? ['configurar','¿Qué puedes hacer por mí?', '¿Qué herramientas puedes usar?'] : ['¿En qué estás trabajando?', '¿Qué puedes hacer por mí?', '¿Qué herramientas puedes usar?'];
    if (chatHist[a.id] && chatHist[a.id][0] && chatHist[a.id][0].who === 'agent') chatHist[a.id][0].text = r.v1.greeting;
    if (modalOpen === a.id) openAgentRail(a.id, modalTab);
  }
  ini.refresca();
}
tasks = initTasks({ contenido: { between: (a, b) => contenido.between(a, b), openPiece: id => contenido.openPiece(id) }, // V4.7: the calendar's «Contenido» layer (contenido is defined further down; these run on a click)
  mias: SERVED ? { between: (a, b) => fetch(`/api/tareas/mias?desde=${a}&hasta=${b}`).then(r => r.json()).then(j => j.tareas || []), open: id => tareasV.open({ tab: 'mias', tarea: id }), lista: k => tareasV.open({ tab: 'mias', lista: k || 'hoy' }), // plan D: the calendar's «Tuyas» layer (the owner's own tasks) · 8 oct 2026: the panel opens a list
    create: b => fetch('/api/tareas/mias', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async r => { const j = await r.json().catch(() => ({})); return r.ok ? { ok: true, task: j.tarea } : { ok: false, error: j.error || 'No se pudo apuntar.' }; }, () => ({ ok: false, error: 'La oficina no responde.' })) } : null, // 8 oct 2026: «PARA MÍ» in the calendar and in the panel
  
  R, RAIL_SIDE, chatPush, chatHist, feedPush, zoomToApproval, enterFocus, openAgent, esc,
  brainWrite: (id, title) => brain.write(id, title), brain,
  onLive: (h) => {
    if (mcp && mcp.setProvider) mcp.setProvider(h.provider); // the brain the agents run on: Claude's logo, or Meta's (option 2 of the .bat) — the logo alone says it
    { const br = document.querySelector('#topbar .brand'); br.innerHTML = `${LOGO_SEDA}<span class="bn">${esc(h.name)}</span>${h.name === 'Agents Office' ? '' : '<span class="bs">OFICINA</span>'}`; br.title = `Volver a la oficina · Agents Office ${h.version || ''} ${h.name === 'Agents Office' ? '' : `· la oficina de ${h.name}`}`; }
    document.title = h.name === 'Agents Office' ? h.name : `${h.name} — Agents Office`; brain.setOwner(h.name); brain.setQuiet(true); applyDeptos(h.departamentos); applyRoster(h.agents); },
  requestApproval, setStuck: setStuckLive, resolveApproval: (id, ok) => resolveApproval(id, ok), decided: (id, sid, ok) => decidedLive(id, sid, ok), settle: id => settleLive(id),
  onUsage: (u) => { if (mcp && mcp.setUsage) mcp.setUsage(u); }, // V3.6: the plan's gauge in the top bar
  getFocused: () => focused,
});
const subger = initSub({ isLive: () => tasks.isLive(), esc, DEPTS, DEPT_KEYS, findBySid: sid => tasks.findBySid(sid), openTask: t => tasks.openTask(t),
  agentName: id => (AGENTS.find(a => a.id === id) || {}).name || id, afterSend: () => tasks.refresh(),
  getContext: () => { const v = views.current(), src = { studio, cal: tasks && tasks.calendar, contenido, analiticas, brain, tareas: tareasV, anuncios }[v]; return src && src.selection ? src.selection() : v ? { view: v, label: { studio: 'El Estudio', cal: 'El calendario', contenido: 'Contenido', analiticas: 'Analíticas', brain: 'El Cerebro', tareas: 'Tareas', anuncios: 'Anuncios' }[v] || v, kind: null } : null; }, // V4.8: «Viendo: …» (the views are defined below: only called once the chat is open)
  openStudioFile: file => (studio.openFile ? studio.openFile(file) : studio.open()), openSettings: tab => settingsWin.open(tab) }); // 27 oct 2026: «con qué IA corre» → Ajustes → Modelos
{ // the task panel's switch in the dock (and T): the panel hides to give the office the whole width
  const btn = document.getElementById('topPanel');
  const VIEW_BTN = [['topDimitri', 'subOpen'], ['topStudio', 'studioOpen'], ['topCal', 'calOpen'], ['topContenido', 'ctOpen'], ['topTareas', 'tvOpen'], ['topAnaliticas', 'anOpen'], ['topAnuncios', 'anuOpen'], ['topBrain', 'brainOpen']].map(([id, c]) => [document.getElementById(id), c]);
  const sync = () => { const cl = document.body.classList, shown = !cl.contains('tpMin'); btn.setAttribute('aria-pressed', shown); btn.classList.toggle('on', shown); for (const [b, c] of VIEW_BTN) b?.setAttribute('aria-pressed', cl.contains(c)); }; // the open view's icon stays pressed
  document.getElementById('topDimitri')?.addEventListener('click', () => subger.toggle()); // A11-04: Dimitri from any view, with the mouse or a finger (only S before)
  btn.addEventListener('click', () => { if (tasks && tasks.setPanel) tasks.setPanel(document.body.classList.contains('tpMin')); sync(); });
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] }); sync();
  initPanelLado(); // 1 ene 2027: con una vista abierta el panel va al lado (o encima si no cabe), nunca debajo
}
agentSheet = initSheet({ host: document.getElementById('railAgent'), esc, isLive: () => tasks.isLive(), MODEL_KEYS: SHEET_MODELS, modelName: sheetModelName, EFFORT_KEYS: SHEET_EFFORTS,
  onSaved: a => { applyRoster([a]); const n = document.querySelector('#railAgent .mh-name'); if (n) n.innerHTML = (a.lead ? '<span class="star">★</span> ' : '') + esc(a.name); },
  openTask: sid => { const t = tasks.findBySid(sid); if (t) tasks.openTask(t); } });
document.getElementById('railSheet').addEventListener('click', () => { if (!modalOpen) return; agentSheet.isOpen() ? agentSheet.close() : agentSheet.open(modalOpen); });
{ // the connector strip folds behind «CONECTADO A · N ▾» (it filled half the bar and ran into the rest on a laptop screen)
  const tc = document.getElementById('topconn');
  let pref = null; try { pref = localStorage.getItem('ao.connFold'); } catch {}
  document.body.classList.toggle('connFold', pref === null ? innerWidth < 1600 : pref === '1');
  const count = () => { const n = tc.querySelectorAll('img').length; tc.dataset.n = n; const l = tc.querySelector('.tc-lab'); if (l) l.dataset.n = n; };
  new MutationObserver(count).observe(tc, { childList: true }); count();
  // V4: the label opens the connectors' panel (src/mcp.js); the icons share the lane between the brand and the dock:
  // they shrink to fit (27 → 16 px) instead of pushing the tools to the right
  const fit = () => {
    const bar = document.getElementById('topbar'), dock = document.getElementById('topdock'), brand = bar.querySelector('.brand'), lab = tc.querySelector('.tc-lab');
    const n = tc.querySelectorAll('img').length; if (!n || !lab) return;
    const room = bar.clientWidth - brand.offsetWidth - dock.offsetWidth - lab.offsetWidth - 90;
    tc.style.setProperty('--tcs', Math.max(16, Math.min(27, Math.floor(room / n) - 6)) + 'px');
  };
  addEventListener('resize', fit); new MutationObserver(fit).observe(tc, { childList: true }); setTimeout(fit, 400); setTimeout(fit, 3000);
}
const studio = initStudio({ isLive: () => tasks.isLive(), esc, agentName: id => (AGENTS.find(a => a.id === id) || {}).name || '', taskTitle: sid => (tasks.findBySid(sid) || {}).title || '', openTask: sid => { const t = tasks.findBySid(sid); if (t) tasks.openTask(t); }, openSettings: tab => settingsWin.open(tab), toCalendar: (file, kind, prompt) => contenido.fromMedia(file, kind, prompt), askDimitri: files => subger.open({ attach: files }) }); // V4.8: «Pedírselo a Dimitri» · V4.5: the caps chip opens Ajustes → Estudio · V4.7: «Enviar al calendario» (contenido is defined just below: it is only called on a click)
window.AO_ESTUDIO = studio; // la versión del teléfono usa este mismo Estudio (src/movil/vistas/estudio.js)
const finder = initSearch({ served: SERVED, esc, agents: AGENTS, // V4.4 (J7): Ctrl+K, everything at once
  getTasks: () => (tasks && tasks.tasks) || [], getRoutines: () => (tasks && tasks.routines) || [],
  openTask: t => tasks.openTask(t), openAgent: id => openAgent(id, 'chat'),
  openNote: name => { if (!brain.show(name)) { brain.open(); } }, openRoutine: id => tasks.calendar && tasks.calendar.openRoutine(id), openStudio: () => studio.open() });
document.getElementById('topStudio').addEventListener('click', () => studio.toggle());
const contenido = initContenido({ served: SERVED, esc, agentName: id => (AGENTS.find(a => a.id === id) || {}).name || '', business: () => document.title.replace(/ — Agents Office$/, ''), openStudio: (target, onPick) => studio.forTarget(target, onPick),
  openSettings: tab => settingsWin.open(tab) }); // V4.7
document.getElementById('topContenido').addEventListener('click', () => contenido.toggle());
const tareasV = initTareasCarga({ servida: SERVED, AGENTS, DEPTS, DEPT_KEYS, modelos: () => tasks && tasks.modelosNube(), alCambiar: () => tasks && tasks.refresh && tasks.refresh(), // plan T2: what changes there reaches the 3D office and the panel at once
  abrirEnOficina: sid => { const t = tasks && tasks.findBySid(sid); if (!t) return; tareasV.close({ quiet: true }); tasks.openTask(t); } });
document.getElementById('topTareas').addEventListener('click', () => tareasV.toggle());
const analiticas = initAnaliticas({ served: SERVED, esc, business: () => document.title.replace(/ — Agents Office$/, '') }); // V4.7 (F2)
document.getElementById('topAnaliticas').addEventListener('click', () => analiticas.toggle());
addEventListener('ao:abrir-anuncios', e => { e.preventDefault(); const d = e.detail || {}; anuncios.open(d.impulsar ? { tab: 'borradores', impulsar: d.impulsar } : { objeto: d.anuncio || d.campana }); }); // A4 (9 oct 2026): «Impulsar» desde Contenido o Analíticas abre el borrador · B1 (9 oct 2026): un comentario «en un anuncio» de la Bandeja lleva a ese anuncio en Anuncios
initMovil(); cargarDictado(); // el micrófono junto a los campos de texto
const anuncios = initAnunciosCarga({ servida: SERVED, abrirAjustes: tab => settingsWin.open(tab), agentName: id => (AGENTS.find(a => a.id === id) || {}).name || '', negocio: () => document.title.replace(/ — Agents Office$/, '').replace(/^Agents Office$/, ''), estudio: (t, onPick) => studio.forTarget({ ...t, para: 'anuncio' }, onPick) }); // Fase A1 (9 oct 2026) · A3: el Estudio «para el anuncio»
document.getElementById('topAnuncios').addEventListener('click', () => anuncios.toggle());
document.getElementById('topBrain').addEventListener('click', () => brain.toggle()); // V4.5: the Brain joins the dock (it was only the centre's tag, or G)
// V4.5 (27 Sep 2026): the top bar is the way around — one view at a time under it (src/views.js); the brand is the way home
// (27 Sep 2026, the owner: «que se viera la oficina en la vista general»): home is the whole office — the view closes, Dimitri's
// chat and a department's chat close, and the camera flies back to the overview, all in one click
document.querySelector('#topbar .brand').addEventListener('click', () => {
  const v = views.current();
  if (v === 'studio') studio.close({ quiet: true }); else if (v === 'cal') tasks.calendar.close({ quiet: true }); else if (v === 'brain') brain.close({ quiet: true }); else if (v === 'tareas') tareasV.close({ quiet: true }); else if (v === 'anuncios') anuncios.close({ quiet: true });
  if (subger.isOpen()) subger.close();
  zoomOut();
});
/* ---------- boot ---------- */
// deterministic view hooks for headless screenshots: #view=sales | #zoom=2.2
{
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('appr')) requestApproval(h.get('appr') === '1' ? 'apay' : h.get('appr'));
  if (DEPT_KEYS.includes(h.get('view'))) enterFocus(h.get('view'));
  if (h.get('cam')) setCam(h.get('cam') === '1');
  try { localStorage.removeItem('ao.dark'); } catch {} // V4.5: the old D switch's memory — the theme starts light until chosen in Ajustes
  if (h.get('dark') === '1' || document.body.classList.contains('dark')) { themeForced = true; setDark(true); } // #dark=1 or /dark: this page only, the saved choice untouched
  else if (h.get('dark') === '0') { themeForced = true; setDark(false); }
  else applyTheme();
  // typing #dark=1 into an OPEN tab is a same-document hash change (no reload) — react to it live
  addEventListener('hashchange', () => { const d = new URLSearchParams(location.hash.slice(1)).get('dark'); if (d === '1') { themeForced = true; setDark(true); } else if (d === '0') { themeForced = true; setDark(false); } });
  if (h.get('board')) { // #board=1 → company board · #board=marketing → that dept's board
    const b = h.get('board');
    if (DEPT_KEYS.includes(b)) tasks.openFor(b); else tasks.open();
  }
}
window.CC = { zoomToDept, zoomOut, zoomToApproval, requestApproval, openAgent, R, setCam, setDark, brain, chatPush,
  toggleBoard: () => tasks.toggle(), addTask: (agentId, title) => tasks.addTask(agentId, title), tasks, routines: () => tasks.routines };

// una vista a pantalla completa tapa la página de inicio, que entonces no se dibuja
const covered = () => document.documentElement.classList.contains('mv-tel') || brain.isOpen() || (tasks.calendar && tasks.calendar.isOpen())
  || ['tvOpen', 'studioOpen', 'ctOpen', 'anOpen', 'anuOpen', 'movil'].some(c => document.body.classList.contains(c));
setInterval(() => { if (!document.hidden) tasks.tick(performance.now()); }, 250);

// La página de inicio en 3D (src/inicio/): lo que necesita de la oficina. Sus conversaciones, fichas, tareas y avisos son los de siempre.
{
  const chatEl = document.getElementById('mChat'), sitio = chatEl.nextSibling, casaChat = chatEl.parentNode;
  const suelta = () => { if (chatEl.parentNode !== casaChat) casaChat.insertBefore(chatEl, sitio); modalOpen = null; };
  const pide = async (ruta) => { const r = await fetch(ruta), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `el servidor contestó ${r.status}`); return j; };
  addEventListener('ao:yo', () => ini.refresca());
  if (ini.on() && tasks.setPanel) tasks.setPanel(false); // el panel de tareas empieza plegado (T lo abre)
  ini.conecta({
    agente: id => { const r = R[id]; return { name: r.a.name, role: (r.v1 && r.v1.role) || r.a.role || '' }; },
    depto: k => ({ name: DEPTS[k].name, frase: MARCA[k].frase }),
    nombre: () => { const y = window.AO_NUBE && window.AO_NUBE.yo && window.AO_NUBE.yo(); return (y && y.nombre) || ''; },
    visible: () => !covered(),
    tema: () => pintarTema(),
    panel: on => { if (tasks && tasks.setPanel) tasks.setPanel(on); },
    hoy: async () => ((await pide('/api/tareas/mias')).listas || {}).hoy,
    misTareas: () => tareasV.open({ tab: 'mias', lista: 'hoy' }),
    ficha: id => pide('/api/agents/' + encodeURIComponent(id)),
    abreTarea: sid => { const t = tasks.findBySid(sid); if (t) tasks.openTask(t); },
    editaFicha: id => { document.body.classList.add('ini-ficha'); agentSheet.open(id); const t = setInterval(() => { if (!agentSheet.isOpen()) { clearInterval(t); document.body.classList.remove('ini-ficha'); } }, 200); },
    pensando: id => { const m = (chatHist[id] || []).at(-1); return !!m && m.who === 'work' && /pensando/.test(m.text || ''); },
    chat: { toma: id => { openAgentRail(id, 'chat'); return chatEl; }, suelta },
    dimitri: {
      nombre: () => (document.querySelector('#subOv .sb-name') || {}).textContent || 'DIMITRI',
      abierto: () => subger.isOpen(), cierra: () => subger.close(), pensando: () => subger.isOpen() && !!document.querySelector('#subOv .sb-busy'),
      abre: texto => { subger.open(texto ? { text: texto } : undefined); if (texto) subger.envia(); },
    },
  });
}
