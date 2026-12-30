// Agents Office v2 — Three.js isometric office with zoom-driven LOD
// Far: clean pods + agent counts (Image 1 read). Near: diorama with 3D people + holo screens (Image 2 read).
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
import { views } from './views.js'; // V4.5: the Estudio, the calendar and the Brain take turns under the top bar
import { initSub } from './sub.js'; // the Subgerente: one chat above the six departments
import { initHealth } from './health.js'; // V4.4: the office's health (O) · 8 oct 2026: the first tab of Ajustes, its light on the gear
import { initCosts } from './costs.js'; // V4.4: costs and return (U)
import { initSettings } from './settings.js'; // V4.4: the settings window (,)
import { initBusiness } from './business.js'; // V4.4: how the business is doing (N)
import { initDock } from './dock.js'; // V4.7: on a phone, Salud, Negocio and Ajustes fold into one «⋯»
import { initSearch } from './search.js'; // V4.4: search everything (Ctrl+K)
import { mdToHtml } from './md.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import './i18n.js'; // FASE 1 (20 Sep 2026): sistema i18n central (es por defecto); los textos visibles ya están traducidos directo al español, el wiring total a t() queda para fase 2
import { TOKENS, DEPTS, DEPT_KEYS, AGENTS, LAYOUT, WORKLINES, APPROVAL_ASKS, APPROVAL_BY_AGENT } from './data.js';
import { MARCA, montarMarcas, simbolo, numeroDepto } from './marca-deptos.js';
import { hasScreens, makeScreen } from './screens.js'; // live screens (14 Sep): no-op without window.SCREENS
import { P, rnd, ri, person, money } from './v1base.js';
// Fase 0.0 (29 oct 2026): los personajes, archivos de muestra y cifras de ejemplo (~135 KB) son SOLO de la demo file://: los trae dist/v1demo.js
// (un <script> sincrónico antes de la página, solo si se abre como archivo) en window.AO_V1DEMO. La oficina servida no los lleva.
const DEMO = (typeof window !== 'undefined' && window.AO_V1DEMO) || {};
const V1 = DEMO.V1 || [], FILE_GEN = DEMO.FILE_GEN || {}, KPIS = DEMO.KPIS || [];
const STATS = DEMO.STATS || new Proxy({}, { get: (o, k) => (k in o ? o[k] : 0) }); // servida: sin cifras inventadas (las cuentas reales las pone SERVED)
import { PROFILE, profileRows, profileTickKpi, profileMockup, applyTopbar } from './profile.js';
import {
  PLINTH_H, mat, rbox, makePlinth, makeFloorTitle, makeDesk, makeChair,
  makePerson, posePerson, poseWork, makePlant, makeServerRack, makeMeetingTable, makeWalkway, makeWarnSprite,
} from './builders.js';
import { initMcp } from './mcp.js';
import { loadConnectors } from './connectors.js';
import { initTasks } from './tasks.js';
import { keyEventInit } from './keys-run.js';
import { spread } from './labels.js';
import { initBrain } from './brain.js';
import { LOGO_SEDA } from './logo-seda.js'; // 26 dic 2026: la marca de la oficina, en la barra superior
import { initHero, HERO } from './hero.js';
import { cargarDictado } from './dictado-carga.js'; // fase 10 (25 oct 2026): dictar con el micrófono; el paquete suelto dist/dictado.js solo se pide si el navegador sabe dictar
import { ignorar as ignorarTecla } from './teclas1.js'; // IMG-26 (6 Oct 2026): single-key shortcuts can be turned off (Ajustes → Atajos de teclado)
if (HERO) document.body.classList.add('hero'); // the website hero: no Sahni.ai mark or licence line on top of the page that already carries them // sahni.ai/custom hero mode (16 Sep 2026): opt-in via window.HERO, no-op otherwise
const ini = initInicio({ hero: !!HERO }); // con ella puesta, la oficina clásica sigue debajo sin dibujarse
let tasks = null; // V3 task boards — initialised after the rail constants exist
const SERVED = location.protocol.startsWith('http'); // opened as a file = the demo showcase; served = the owner's real office

/* ---------- renderer / scene / camera ---------- */
const canvas = document.getElementById('scene');
// 30 dic 2026: la tarjeta de video se pide la primera vez que esta oficina se dibuja; en el teléfono y con la página de inicio en 3D, nunca.
let renderer = null;
function encenderDibujo() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth * devicePixelRatio > 2600 ? 1.5 : 2)); // 4K: antialias on 2× pixels costs more than it shows
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.autoUpdate = false; // the shadow pass (2048 VSM + blur over ~700 meshes) is redrawn every 3rd frame, not every frame (see loop)
}

const scene = new THREE.Scene();

const FR = 42; // frustum half-height at zoom 1
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -400, 800);
const ISO = new THREE.Vector3(1, 0.92, 1).normalize();
const CAM_DIST = 220;
// V3.2 overview (AJ, 5 Sep late): every dept card sits ON its own pod, over the wiring. With six
// pods the scene is pulled back to 0.86 and shifted down so the EMAILS and DELIVERY cards can
// float above their back rows instead of being shoved out to the screen edges.
// V3.3: the Task Status panel owns the right ~430px at every zoom, so the overview target slides
// along screen-right by half the panel width — the scene sits centred in what is left.
const OVERVIEW = { base: [-9, 0, -9], zoom: 0.8 }; // (-9,-9) shifts the scene straight DOWN the screen, no sideways drift
const SR_ = new THREE.Vector3(1, 0, -1).normalize();
// V4.1 (24 Sep 2026): the overview fits the room the office really has. The zoom used to follow the window's HEIGHT only,
// so a phone (tall and narrow) showed a slice of one pod; and under 900 px the panel is a sheet at the bottom, not a
// column on the right, so the scene is lifted into the top part instead of being pushed sideways.
function overviewZoom() {
  const narrow = innerWidth <= 900, sheet = narrow && !document.body.classList.contains('tpMin');
  const w = innerWidth - (narrow ? 0 : (tasks ? tasks.panelWidth() : 400) + 30), h = (sheet ? innerHeight * 0.54 : innerHeight) - 52;
  return OVERVIEW.zoom * Math.min(1, (900 * w / 1082) / innerHeight, (900 * h / 848) / innerHeight); // 1512×900 with the panel is the reference: zoom 0.8
}
function overviewPos() {
  const narrow = innerWidth <= 900, sheet = narrow && !document.body.classList.contains('tpMin');
  const ppw = overviewZoom() * innerHeight / (2 * FR);
  const pw = narrow ? 0 : (tasks ? tasks.panelWidth() : 400) + 30;
  const sh = (pw / 2) / ppw;
  let x = OVERVIEW.base[0] + SR_.x * sh, z = OVERVIEW.base[2] + SR_.z * sh;
  if (sheet) { const dy = innerHeight / 2 - (52 + innerHeight * 0.54) / 2, d = dy / (0.545 * ppw) / Math.SQRT2; x += d; z += d; } // screen-down is world (+x,+z), foreshortened by the camera's elevation
  return [x, 0, z];
}
const view = { target: new THREE.Vector3(...overviewPos()), zoom: overviewZoom(), arc: 0 };
let tween = null;
const UPV = new THREE.Vector3(0, 1, 0);
const isoWork = new THREE.Vector3();

function applyCamera() {
  const aspect = innerWidth / innerHeight;
  camera.left = -FR * aspect; camera.right = FR * aspect;
  camera.top = FR; camera.bottom = -FR;
  camera.zoom = view.zoom;
  isoWork.copy(ISO);
  if (view.arc) isoWork.applyAxisAngle(UPV, view.arc); // cinematic swing-in, settles back to locked iso
  camera.position.copy(view.target).addScaledVector(isoWork, CAM_DIST);
  camera.lookAt(view.target);
  camera.updateProjectionMatrix();
}

// house easing cubic-bezier(0.2, 0.8, 0.2, 1)
function bezier(t) {
  const cx = 3 * 0.2, bx = 3 * (0.2 - 0.2) - cx, ax = 1 - cx - bx;
  const cy = 3 * 0.8, by = 3 * (1 - 0.8) - cy, ay = 1 - cy - by;
  let u = t;
  for (let i = 0; i < 5; i++) {
    const x = ((ax * u + bx) * u + cx) * u - t;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(dx) < 1e-6) break;
    u -= x / dx;
  }
  return ((ay * u + by) * u + cy) * u;
}

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
function flyTo(targetPos, zoom, dur = 800, opts = {}) {
  if (REDUCED.matches) { dur = 1; opts = { ...opts, arc: 0 }; } // «less motion»: cut, don't fly
  tween = {
    t0: performance.now(), dur,
    fromT: view.target.clone(), toT: new THREE.Vector3(...targetPos),
    fromZ: view.zoom, toZ: zoom,
    arc: opts.arc || 0, onDone: opts.onDone,
  };
}
function tickTween(now) {
  if (!tween) return;
  const k = Math.min(1, Math.max(0, (now - tween.t0) / tween.dur)); // V4.5: a frame's time can be older than the click that started the flight — it flew backwards for a frame
  const e = bezier(k);
  view.target.lerpVectors(tween.fromT, tween.toT, e);
  view.zoom = tween.fromZ + (tween.toZ - tween.fromZ) * e;
  view.arc = Math.sin(e * Math.PI) * tween.arc;
  if (k >= 1) {
    const cb = tween.onDone;
    view.arc = 0; tween = null;
    if (cb) cb();
  }
}

/* ---------- lights: one warm key top-left + soft fill ---------- */
const hemi = new THREE.HemisphereLight(0xf9fafb, 0xd2d4d8, 0.85);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff9f1, 2.2);
key.position.set(-60, 90, 20);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -95; key.shadow.camera.right = 95;
key.shadow.camera.top = 95; key.shadow.camera.bottom = -95;
key.shadow.camera.far = 400;
key.shadow.radius = 7; key.shadow.blurSamples = 12;
key.shadow.bias = -0.0004;
scene.add(key);

// shadow catcher — makes the pods float over the cream page
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(500, 500),
  new THREE.ShadowMaterial({ opacity: 0.13 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -7;
ground.receiveShadow = true;
scene.add(ground);

/* ---------- build the office ---------- */
const hud = document.getElementById('hud');
montarMarcas(); // los símbolos y colores de los departamentos, antes de la primera tarjeta
const clickTargets = [];   // plinth meshes -> dept key
const personTargets = [];  // person meshes -> agent id
const R = {};              // runtime per agent
const deptRT = {};         // runtime per dept
const screenSets = [];

for (const [key_, L] of Object.entries(LAYOUT)) {
  const dept = DEPTS[key_];
  const g = new THREE.Group();
  g.position.set(L.pos[0], 0, L.pos[1]);
  const plinth = makePlinth(L.w, L.d, dept.floor);
  g.add(plinth);
  plinth.traverse(o => { if (o.isMesh) { o.userData.dept = key_; clickTargets.push(o); } });
  plinth.children[0].userData.part = 'plinth'; plinth.children[1].userData.part = 'floor'; plinth.children[1].userData.chip = key_ === 'brain' ? dept.chip : dept.floor; // dark mode re-tints these

  // no floor titles — the billboards name each department (AJ's call, M2.3)
  scene.add(g);
  deptRT[key_] = { group: g, L };
}

// brain centre (V4.1, 24 Sep 2026): no drawing over the pod any more — the Brain's tag and Dimitri stand
// there alone; reads and writes fire the tag's icon, G opens the full graph (src/brain.js).
let brain;
{
  const bg = deptRT.brain.group;
  brain = initBrain({ esc: (t) => esc(t) });
  const plant = makePlant(); plant.position.set(6.2, 0.12, -5.8); bg.add(plant);
}

/* the thinking sweep (M4, D): as an invisible hand passes each dept's azimuth that dept's
   billboard gets a chip-coloured glow — departments highlighted one at a time. */
const SWEEP_PERIOD = 16000; // ms per full orbit
const DEPT_AZ = {};
for (const k of DEPT_KEYS)
  DEPT_AZ[k] = Math.atan2(LAYOUT[k].pos[1], LAYOUT[k].pos[0]);
function tickSweep(now) {
  // the sweep is overview theatre — it bows out while a dept is focused
  const on = (!focused || focused === 'brain') ? 1 : 1 - focusDim;
  const theta = (now % SWEEP_PERIOD) / SWEEP_PERIOD * Math.PI * 2;
  let domDept = null, domS = 0;
  for (const [k, az] of Object.entries(DEPT_AZ)) {
    const d = Math.atan2(Math.sin(theta - az), Math.cos(theta - az));
    let s = Math.max(0, 1 - Math.abs(d) / 0.7);
    s = s * s * (3 - 2 * s) * on;
    if (s > domS) { domS = s; domDept = k; }
    const b = deptRT[k].badge;
    if (s > 0.55 && !b.classList.contains('sweepglow')) {
      b.style.setProperty('--sw', DEPTS[k].chip);
      b.classList.add('sweepglow');
    } else if (s <= 0.35 && b.classList.contains('sweepglow')) b.classList.remove('sweepglow');
  }
  // (the M4 orbiting comet is retired per AJ — the sweep now shows only as the badge glow
  //  + the brain particles leaning toward the visiting dept's colour)
  return { theta, strength: domS, col: domDept ? DEPTS[domDept].chip : '#FFFFFF' };
}

// walkways dept -> brain
for (const k of DEPT_KEYS) {
  const L = LAYOUT[k];
  const sx = Math.sign(L.pos[0]), sz = Math.sign(L.pos[1]);
  const from = [L.pos[0] - sx * (L.w / 2 - 1), L.pos[1] - sz * (L.d / 2 - 1)];
  const to = [sx * 6.5, sz * 6.5];
  const walk = makeWalkway(from, to);
  walk.userData.dept = k; walk.userData.part = 'walkway';
  scene.add(walk);
  deptRT[k].gate = new THREE.Vector3(from[0], 0, from[1]);
  deptRT[k].brainGate = new THREE.Vector3(to[0], 0, to[1]);
}
// tag remaining brain furnishings (plinth, plant) for the focus-dim pass — these DO go
// dark in galaxy mode, unlike the 'brainCore' nebula tagged above
deptRT.brain.group.traverse(o => { if ((o.isMesh || o.isSprite) && !o.userData.dept) o.userData.dept = 'brain'; });

/* (M5.3 per AJ: the bridge cables are gone — the walkways alone carry the connection;
   the brain↔dept relationship shows through the badge sweep + meetings.) */

/* desks + people per dept */
const COLS = { emails: 2, sales: 2, marketing: 2, ops: 2, fin: 2, delivery: 2 };
for (const a of AGENTS) {
  const dRT = deptRT[a.dept];
  const dept = DEPTS[a.dept];
  const L = dRT.L;
  const cols = COLS[a.dept];
  const gx = (a.grid[0] - (cols - 1) / 2) * 8.6;
  const gz = (a.grid[1] - 1) * 6.4 - 1;
  const base = new THREE.Vector3(L.pos[0] + gx, 0.12, L.pos[1] + gz);

  // whole station rotated 45° so monitor screens face the camera square-on
  const ANG = Math.PI / 4;
  const rot = (v) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), ANG);

  const station = new THREE.Group();
  station.position.copy(base);
  station.rotation.y = ANG;
  const live = hasScreens() ? makeScreen(a.id, a.name) : null;
  const { group: desk, screenSet } = makeDesk(dept.chip, live);
  station.add(desk);
  screenSets.push({ screenSet, dept: a.dept, live });
  const chair = makeChair();
  chair.position.set(0, 0, 1.75);
  station.add(chair);
  station.traverse(o => { if (o.isMesh) o.userData.dept = a.dept; }); // focus-dim tagging
  scene.add(station);

  const person = makePerson({ hair: a.hair, skin: a.skin, chip: dept.chip, lead: a.lead });
  person.position.copy(base).add(rot(new THREE.Vector3(0, 0, 1.7)));
  person.rotation.y = ANG + Math.PI; // face the monitor
  person.traverse(o => { if (o.isMesh) { o.userData.agentId = a.id; o.userData.dept = a.dept; personTargets.push(o); } });
  scene.add(person);

  const warn = makeWarnSprite();
  warn.visible = false;
  scene.add(warn);

  // name pill (HTML) — clickable, same as clicking the agent
  const pill = document.createElement('div');
  pill.className = 'pill';
  pill.innerHTML = (a.lead ? '<span class="star">★</span>' : '') + a.name;
  pill.addEventListener('click', () => openAgent(a.id, 'chat'));
  // V4.1 (audit 88): a pill is a button for the keyboard too — reachable with Tab inside its department (30 more stops at the overview would bury the rest)
  pill.setAttribute('role', 'button'); pill.tabIndex = -1; pill.setAttribute('aria-label', `${a.name}${a.lead ? ', jefe' : ''}: abrir su chat`);
  pill.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openAgent(a.id, 'chat'); } });
  hud.appendChild(pill);

  R[a.id] = {
    a, person, warn, pill, seat: person.position.clone(), seatRot: ANG + Math.PI,
    stand: person.position.clone().add(rot(new THREE.Vector3(1.5, 0, 0.15))),
    state: 'working', bob: Math.random() * 10, path: null, pathI: 0, speed: 9.5, ask: null,
    v1: V1.find(x => x.id === a.id) || { role: '', tagline: '', greeting: '', chips: [] }, feed: [], // servida: lo de cada agente lo pone applyRoster
    station, desk, screenSet, // hero mode reaches the monitor and the desk through these
  };
}

/* PERFORMANCE: the furniture never moves, so it is drawn as ONE mesh per department and material instead of ~12 per
   desk (~420 draw calls, twice over with shadows, → ~60). Screens stay their own meshes (each has its live texture);
   people stay separate (they animate). The merged meshes keep userData.dept, so the focus dim still greys a whole
   department. Hero mode moves and scales single desks, so it keeps the unmerged stations. */
if (!HERO) mergeStations();
function mergeStations() {
  const groups = new Map(); // dept|material|shadow → { material, dept, cast, geos: [] }
  const drop = [];
  for (const r of Object.values(R)) {
    r.station.updateMatrixWorld(true);
    r.station.traverse(o => {
      if (!o.isMesh || o.name === 'screen' || Array.isArray(o.material)) return;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.clearGroups(); g.applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      const key = `${r.a.dept}|${o.material.uuid}|${o.castShadow}`;
      if (!groups.has(key)) groups.set(key, { material: o.material, dept: r.a.dept, cast: o.castShadow, geos: [] });
      groups.get(key).geos.push(g); drop.push(o);
    });
  }
  let made = 0;
  for (const { material, dept, cast, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    if (!merged) continue;
    const m = new THREE.Mesh(merged, material);
    m.castShadow = cast; m.receiveShadow = true; m.userData.dept = dept; m.userData.merged = true;
    m.matrixAutoUpdate = false; // world-space already
    scene.add(m); made++;
  }
  for (const o of drop) o.parent.remove(o); // the originals leave the scene; the shared geometries stay cached
  return made;
}

/* CONNECTORS — per-dept dock of MCP logos with back-and-forth traffic (AJ's spec, 2 Aug rev 2)
   V3.1: served, the list is the user's REAL MCP servers (GET /api/mcp) — the strip waits for it.
   Opened as a file the demo list plays at once. `mcp` is a thin proxy so the rest of the office
   never cares which it got. */
let mcpImpl = null, mcpDark = false;
const mcp = {
  sprites: [],
  tick: (...a) => mcpImpl && mcpImpl.tick(...a),
  onAgentEvent: (...a) => mcpImpl && mcpImpl.onAgentEvent(...a),
  onToolsUsed: (...a) => mcpImpl && mcpImpl.onToolsUsed(...a),
  showTip: (...a) => mcpImpl && mcpImpl.showTip(...a),
  startReveal: (...a) => mcpImpl && mcpImpl.startReveal(...a),
  setDark: on => { mcpDark = on; if (mcpImpl) mcpImpl.setDark(on); },
  setUsage: u => { mcpUsage = u; if (mcpImpl) mcpImpl.setUsage(u); }, // V3.6: the plan's gauge; kept until the strip exists
  isLive: () => !!(mcpImpl && mcpImpl.live),
};
let mcpUsage = null;
loadConnectors().then(c => { mcpImpl = initMcp({ scene, hud, LAYOUT, DEPTS, FR, R, connectors: c }); if (mcpDark) mcpImpl.setDark(true); if (mcpUsage) mcpImpl.setUsage(mcpUsage); });
applyTopbar(); // INDUSTRY PROFILE (12 Sep 2026): the demo company's name beside the brand

// plants on outer corners
for (const k of DEPT_KEYS.filter(k => LAYOUT[k].hueco !== 'abajo')) {
  const L = LAYOUT[k];
  const sx = Math.sign(L.pos[0]), sz = Math.sign(L.pos[1]);
  const p = makePlant();
  p.position.set(L.pos[0] + sx * (L.w / 2 - 1.6), 0.12, L.pos[1] + sz * (L.d / 2 - 1.6));
  p.traverse(o => { if (o.isMesh) o.userData.dept = k; });
  scene.add(p);
}

/* ---------- focus dim: unfocused depts genuinely darken/desaturate in-scene ---------- */
let focusDimTarget = 0, focusDim = 0;
const dimSwapped = [];
const dimCache = new Map();
function dimTwin(m) {
  if (!dimCache.has(m.uuid)) {
    const d = m.clone();
    d.userData.baseColor = m.color.clone();
    const l = (m.color.r + m.color.g + m.color.b) / 3;
    d.userData.dimColor = new THREE.Color(l * 0.40 + 0.10, l * 0.40 + 0.10, l * 0.38 + 0.09);
    dimCache.set(m.uuid, d);
  }
  return dimCache.get(m.uuid);
}
function applySceneDim(deptKey) {
  restoreSceneDim();
  scene.traverse(o => {
    if (!(o.isMesh || o.isLine || o.isSprite) || !o.material || o.material.isShadowMaterial || !o.userData.dept) return;
    if (o.userData.dept === deptKey) return;
    if (deptKey === 'brain' && o.userData.dept === 'brainCore') return; // brain focus keeps its nebula lit
    dimSwapped.push({ mesh: o, orig: o.material });
    o.material = dimTwin(o.material);
  });
}
function restoreSceneDim() {
  for (const s of dimSwapped) s.mesh.material = s.orig;
  dimSwapped.length = 0;
}
function tickDim(dt) {
  focusDim += (focusDimTarget - focusDim) * (1 - Math.exp(-dt * 5));
  if (focusDimTarget === 0 && focusDim < 0.02 && dimSwapped.length) restoreSceneDim();
  if (Math.abs(focusDim - dimApplied) < 1e-4 && dimCache.size === dimCount) return; // settled: nothing to recolour this frame
  dimApplied = focusDim; dimCount = dimCache.size;
  for (const m of dimCache.values())
    m.color.copy(m.userData.baseColor).lerp(m.userData.dimColor, focusDim);
}
let dimApplied = -1, dimCount = -1;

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
// the Brain's icon: two hemispheres drawn in line, with synapses that fire in turn (and all at once when an agent reads a note)
const BRAIN_ICON = `<svg class="brainIc" viewBox="0 0 24 24" aria-hidden="true"><g class="bi-l"><path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/><path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4"/><path d="M17.6 6.5a3 3 0 0 0 .4-1.4M6 5.1a3 3 0 0 0 .4 1.4M6 18a4 4 0 0 1-2-.5M20 17.5A4 4 0 0 1 18 18"/></g><g class="bi-s"><circle cx="7.5" cy="9" r="1.1"/><circle cx="16.5" cy="9" r="1.1"/><circle cx="8.5" cy="15" r="1.1"/><circle cx="15.5" cy="15" r="1.1"/><circle cx="12" cy="12" r="1.1"/></g></svg>`;
for (const k of [...DEPT_KEYS, 'brain']) {
  const dept = DEPTS[k];
  const n = AGENTS.filter(a => a.dept === k).length;
  const b = document.createElement('div');
  b.className = 'badge';
  if (k !== 'brain') b.dataset.md = k;
  b.innerHTML = `<span class="b-sim">${simbolo(k)}</span>
    <div class="b-name"><span class="b-tit">${dept.short}</span><span class="live"></span></div><span class="b-ord" aria-hidden="true">${numeroDepto(k)}</span>
    <div class="b-count">${k === 'brain' ? '<span class="b-num">∞</span><span class="b-lab">CONOCIMIENTO</span>' : `<span class="b-num">${n}</span><span class="b-lab">AGENTES</span>`}</div>
    <div class="b-metrics">${BB_ROWS[k].map((row, i) => `
      <div class="m-row"><span class="m-lab">${row[0]}</span><span class="m-val" data-m="${k}-${i}">${row[1]()}</span></div>`).join('')}
    </div>
    <div class="b-appr" style="display:none">⚠ <span class="ap-n">1</span><span class="ap-l"> EN ESPERA DE APROBACIÓN</span></div>`;
  if (k !== 'brain') { b.setAttribute('role', 'button'); b.tabIndex = 0; b.title = `${dept.name} · ${n} agentes — abrir el departamento`; b.setAttribute('aria-label', `${dept.name}: abrir el departamento`); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoomToDept(k); } }); }
  if (k !== 'brain') b.addEventListener('click', (e) => {
    if (e.target.closest('.b-appr')) { zoomToApproval(k); e.stopPropagation(); }
    else if (e.target.closest('.b-tasks') && tasks) { tasks.showDept(k); e.stopPropagation(); }
    else zoomToDept(k);
  });
  if (k === 'brain') { // V4 (24 Sep 2026): the centre of the office — the Brain (an animated brain) and, beside it, Dimitri, the owner's right hand
    b.className = 'badge brainTag';
    b.innerHTML = `<button type="button" class="bt-brain" title="Abrir el Cerebro: tus notas (G)" aria-label="Abrir el Cerebro">${BRAIN_ICON}<span class="bt-tx"><span class="bt-t">EL CEREBRO</span><span class="bt-s"><b>${brain.state.notes.toLocaleString('es-PA')}</b> notas</span></span></button>` +
      `<button type="button" class="bt-dim" title="Hablar con Dimitri, tu mano derecha (S) · el punto verde: disponible" aria-label="Abrir el chat con Dimitri"><span class="bt-av" aria-hidden="true">D</span><span class="bt-tx"><span class="bt-t">DIMITRI</span><span class="bt-s">tu mano derecha</span></span></button>`;
    // V4.5 (27 Sep 2026): Dimitri's chat brings the centre closer, beside the chat (the card's own click used to zoom as well,
    // by accident, and the two buttons shrank as the office came near); the Brain opens its view
    b.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('.bt-dim')) { const opening = !subger.isOpen(); subger.toggle(); if (opening) enterFocus('brain'); } else if (e.target.closest('.bt-brain')) brain.open(); });
  }
  hud.appendChild(b);
  deptRT[k].badge = b;
  deptRT[k].vals = BB_ROWS[k].map(row => String(row[1]()));
  deptRT[k].apprRow = b.querySelector('.b-appr');
  deptRT[k].apprN = b.querySelector('.ap-n');
  // anchor just above the FIRST DESK ROW (z-9.6), not the pod edge — keeps the card-to-agents
  // gap consistent across pods of different depths. Support docks to the side instead: its
  // natural spot is off-screen at overview and the clamp used to shove it onto its agents.
  // V3.2 (AJ): every card sits ON its own pod, over the wiring — screen-tuned per pod at the
  // 0.84 overview. Standard = centred above the anchor (back corner, y clears the pills);
  // side = hangs off the pod's edge, vertically centred (fin: its back corner is the Brain;
  // ops: its back corner is the marketing pod's front row).
  const ANCHOR = { // by PLACE (LAYOUT.hueco), not by department
    izq:       [-36, 8.6, 13.4],
    arriba:    [-30, 8.6, -32.6],
    arribaDer: [0, 10.6, -57.6],   // y 10.6: the top-bar clamp otherwise lands it on the back-row pills
    der:       [48, 15.6, -32],     // over the pod's right corner — past the DELIVERY pod's desks and the Sales Lead pill
    abajoIzq:  [7.5, 4, 75],     // side LEFT
    abajo:     [43.5, 4, 17],      // side RIGHT
    brain:     [0, 0.6, 0],        // V4.1: centred ON the centre pod — the graph that stood there is gone
  };
  const hueco = LAYOUT[k].hueco || 'brain';
  deptRT[k].badgeAnchor = new THREE.Vector3(...ANCHOR[hueco]);
  if (hueco === 'abajo') deptRT[k].sideBadge = true;
  if (hueco === 'abajoIzq') { deptRT[k].sideBadge = true; deptRT[k].sideLeft = true; }
}
if (SERVED) setInterval(() => { if (!document.hidden) updateBillboards(); }, 1500); // V4.3: a hidden tab does not repaint cards nobody sees; // V4.1: the real office's card counts follow the list (they froze at page load)
function updateBillboards() {
  for (const k of Object.keys(BB_ROWS)) {
    BB_ROWS[k].forEach((row, i) => {
      const nv = String(row[1]());
      if (nv !== deptRT[k].vals[i]) {
        deptRT[k].vals[i] = nv;
        const el = deptRT[k].badge.querySelector(`[data-m="${k}-${i}"]`);
        if (!el) return; // the brain tag carries no metric rows
        el.textContent = nv;
        el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
        const rel = document.querySelector(`[data-rm="${k}-${i}"]`); // docked rail copy
        if (rel) {
          rel.textContent = nv;
          rel.classList.remove('flash'); void rel.offsetWidth; rel.classList.add('flash');
        }
      }
    });
  }
}

/* ---------- meeting bubble ---------- */
const bubble = makeBubbleSprite();
bubble.position.set(2, 5.4, 2); // meetings happen beneath the floating brain
bubble.visible = false;
scene.add(bubble);
function makeBubbleSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.font = '96px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('💬', 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.set(4, 4, 1);
  return s;
}

/* ---------- controls: wheel zoom-to-cursor, drag pan, click to fly ---------- */
const ray = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function worldAt(nx, ny) {
  ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
  const p = new THREE.Vector3();
  ray.ray.intersectPlane(groundPlane, p);
  return p;
}
let focused = null; // dept key when zoomed into a dept

addEventListener('wheel', (e) => {
  // the wheel zooms the office only over the office itself (the canvas, the cards and name pills floating on it);
  // over any panel, list, chat or window it scrolls that, like everywhere else (24 Sep 2026: it used to zoom everywhere)
  const t = e.target;
  if (!(t === canvas || (t.closest && t.closest('#hud')))) return;
  e.preventDefault();
  tween = null;
  view.arc = 0;
  const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
  const before = worldAt(nx, ny);
  view.zoom = clamp(view.zoom * Math.exp(-e.deltaY * 0.0032), Math.min(0.72, overviewZoom()), 5.2);
  applyCamera();
  const after = worldAt(nx, ny);
  if (before && after) view.target.add(before.sub(after));
  if (view.zoom < 1.6 && focused === 'brain') focused = null; // a department stays open while you zoom out (it used to close its chat mid-conversation); VISTA GENERAL, ✕ or Esc close it
  syncOverviewBtn();
}, { passive: false });

let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, moved: false };
});
addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
  if (drag.moved) {
    tween = null;
    const a = worldAt((drag.x / innerWidth) * 2 - 1, -(drag.y / innerHeight) * 2 + 1);
    const b = worldAt((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (a && b) view.target.add(a.sub(b));
    drag.x = e.clientX; drag.y = e.clientY;
  }
});
addEventListener('pointerup', (e) => {
  const wasDrag = drag && drag.moved;
  drag = null;
  if (wasDrag) return;
  if (e.target !== canvas) return; // HTML chrome handles its own clicks
  const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
  ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
  const mHits = ray.intersectObjects(mcp.sprites, false);
  if (mHits.length) { // MCP logo tile → pulse + connection tooltip
    mcp.showTip(mHits[0].object, e.clientX, e.clientY, performance.now());
    return;
  }
  const pHits = ray.intersectObjects(personTargets, false);
  if (pHits.length) {
    // clicking an agent opens its rail — a stuck agent opens straight to Chat (v1 rule)
    openAgent(pHits[0].object.userData.agentId, 'chat');
    return;
  }
  const hits = ray.intersectObjects(clickTargets, false);
  if (hits.length) {
    const dk = hits[0].object.userData.dept;
    if (dk === 'brain') { brain.open(); return; } // V3.6: the Brain opens as the graph
    if (dk !== focused) enterFocus(dk);
  }
});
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
  else if (e.key === '+' || e.key === '=') zoomStep(1.5);
  else if (e.key === '-' || e.key === '_') zoomStep(1 / 1.5);
  else if (e.key === '0') zoomOut();
  else if (key === 'x' && !SERVED) { if (!meeting) planMeeting(performance.now()); } // demo theatre: two agents walk to a meeting — never in the owner's real office
  else if (e.key >= '1' && e.key <= '6') { // jump straight to a department
    const dept = DEPT_KEYS[+e.key - 1];
    if (focused !== dept) enterFocus(dept);
  }
  else if (key === 'c') { // in a department: open its (lead) agent's chat
    if (focused && focused !== 'brain') {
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
    ['La oficina', [['1–6', 'Ir a un departamento: ' + DEPT_NAMES], ['C', 'Dentro de un departamento: el chat de su jefe'], ['+  −', 'Acercar y alejar (también la rueda sobre la oficina)'], ['0', 'Vista general', '0']]],
    ['Escribir tareas', [['Enter', 'Agregar la tarea'], ['Mayús + Enter', 'Nueva línea'], ['Ctrl + Mayús + E', 'El editor grande']]],
    ['Dictar', [['Alt + Mayús + M', 'Dictar con el micrófono en el campo donde escribes (Dimitri, los jefes, las tareas…); otra vez para parar. Chrome, Edge o Safari; Firefox no lo tiene']]],
    ['Contenido abierto', [['← →', 'Mes, semana o día anterior y siguiente'], ['T', 'Hoy'], ['W · M · A · D', 'Semana, mes, agenda o día'], ['Arrastrar una tarjeta', 'Mover la pieza a otro día (si estaba aprobada, vuelve a revisión)'], ['Esc', 'Cerrar la pieza, la lista del día o Contenido']]],
    ['Estudio abierto', [['Ctrl + Enter', 'Generar, desde la idea'], ['/', 'Buscar en la galería (al principio de la idea: abre el banco de presets)'], ['B', 'El banco de presets: buscar, apilar y combinar (imagen o video, pasa a Avanzado)'], ['L', 'Lotes: muchas fotos con la misma receta, con el costo antes de gastar (y volver a Crear)'], ['↑ ↓ · Espacio', 'En el banco: moverse entre presets y marcar ★ favorito (Enter lo añade)'], ['I · V', 'Imagen o video'], ['← →', 'Anterior y siguiente en la vista ampliada'], ['+  −  0', 'Acercar, alejar y ajustar la imagen en la vista ampliada'], ['F', 'Pantalla completa en la vista ampliada'], ['Esc', 'Cerrar la vista ampliada, la selección o el Estudio']]],
    ['Cerebro abierto', [['← → ↑ ↓', 'Girarlo (con Mayús, más rápido)'], ['+  −', 'Acercar y alejar'], ['0', 'Centrarlo'], ['Espacio', 'Que gire solo, o pararlo'], ['Esc', 'Cerrar la lista de la búsqueda, la ficha y luego el Cerebro']]],
    ['Calendario abierto', [['← →', 'Mes, semana o día anterior y siguiente'], ['T', 'Hoy'], ['D · W · M · A', 'Vista de día, semana, mes o agenda'], ['Clic en una hora', 'Programar algo a esa hora (semana y día)'], ['Mantener pulsada', 'En tablet o teléfono: arrastrar una tarjeta a otro día u hora']]],
    ['Vista', [['V', 'Modo para grabar: fondo neutro para grabar la pantalla', 'v']]],
  ];
  if (!SERVED) G.push(['Solo en la demo', [['X', 'Dos agentes se reúnen en el Cerebro', 'x'], ['W', 'Una aprobación de ejemplo', 'w']]]);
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
const DARK = { plinth: 0x2b2d30, walkway: 0x303236, ground: 0x1a1c1f };
function mix(hex, base, k) { const a = new THREE.Color(hex), b = new THREE.Color(base); return b.lerp(a, k); }
function setDark(on) {
  darkOn = !!on;
  elegirTema(darkOn); // con el Estudio abierto se queda en oscuro
  restoreSceneDim(); for (const m of dimCache.values()) if (m && m.dispose) m.dispose(); dimCache.clear(); // the dim twins cache base colours — rebuild them for the new palette
  scene.traverse(o => {
    if (!o.isMesh || !o.userData.part) return;
    const m = o.material; if (!m.userData.base) m.userData.base = m.color.clone();
    if (o.userData.part === 'plinth') m.color.set(darkOn ? DARK.plinth : m.userData.base);
    else if (o.userData.part === 'walkway') m.color.set(darkOn ? DARK.walkway : m.userData.base);
    else if (o.userData.part === 'floor') m.color.copy(darkOn ? mix(o.userData.chip, '#1a1c1f', o.userData.dept === 'brain' ? 0.07 : 0.8) : m.userData.base); // the Brain's pale sage needs a lighter touch
  });
  hemi.color.set(darkOn ? 0x8e95a3 : 0xf9fafb); hemi.groundColor.set(darkOn ? 0x14151a : 0xd2d4d8); hemi.intensity = darkOn ? 0.75 : 0.85;
  key.color.set(darkOn ? 0xe4e9f2 : 0xfff9f1); key.intensity = darkOn ? 1.5 : 2.2;
  ground.material.opacity = darkOn ? 0.35 : 0.13;
  if (focused && focused !== 'brain') applySceneDim(focused);
  if (brain) brain.setTheme(darkOn);
  mcp.setDark(darkOn);
}

// double-click empty space → straight back to overview
canvas.addEventListener('dblclick', (e) => {
  const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
  ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
  if (!ray.intersectObjects(clickTargets, false).length) zoomOut();
});

// on-screen zoom controls
function zoomStep(f) {
  if (ini.on()) return;
  flyTo([view.target.x, 0, view.target.z], clamp(view.zoom * f, Math.min(0.72, overviewZoom()), 5.2), 350);
  if (view.zoom * f < 1.6 && focused) {
    if (focused === 'brain') focused = null; else exitFocus(false);
  }
  syncOverviewBtn();
}
document.getElementById('zIn').addEventListener('click', () => zoomStep(1.5));
document.getElementById('zOut').addEventListener('click', () => zoomStep(1 / 1.5));
document.getElementById('zHome').addEventListener('click', zoomOut);

function zoomToDept(k) { enterFocus(k); }
function zoomOut() {
  if (ini.on()) { ini.casa(); return; }
  if (focused && focused !== 'brain') { exitFocus(true); return; }
  focused = null;
  flyTo(overviewPos(), overviewZoom(), 550);
  syncOverviewBtn();
}
document.getElementById('overviewBtn').addEventListener('click', zoomOut);
function syncOverviewBtn() {
  document.getElementById('overviewBtn').classList.toggle('show',
    (view.zoom > 1.45 && !(tween && tween.toZ <= overviewZoom() + 0.05)) || !!focused);
}

/* ---------- focus rail: dept billboard + activity rows; agent CHAT & ACTIVITY slide-over ---------- */
const chatHist = {};
const rail = document.getElementById('rail');
const vignette = document.getElementById('vignette');
const mMsgs = document.getElementById('mMsgs');
let modalOpen = null, modalTab = 'chat', agentSheet = null; // modalOpen = agent id open in the rail slide-over
// V3.3: the rail docks LEFT for every department — the task panel has the right side
const RAIL_SIDE = { marketing: 'left', emails: 'left', sales: 'left', ops: 'left', fin: 'left', delivery: 'left' };
const SCREEN_RIGHT = new THREE.Vector3(1, 0, -1).normalize();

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
    if (m.who === 'agent') return `<div class="m-agent" data-i="${i}"><div class="md">${mdToHtml(m.text)}</div>${m.text && m.text.length > 80 ? `<button type="button" class="m-copy" data-i="${i}" aria-label="Copiar la respuesta">Copiar</button>` : ''}</div>`;
    if (m.who === 'user') return `<div class="m-user" data-i="${i}">${esc(m.text)}</div>`;
    if (m.who === 'work') return `<div class="m-work" data-i="${i}"><span class="wi">${m.i || '▸'}</span>${esc(m.text)}</div>`;
    if (m.who === 'file') return `
      <div class="m-file${m.exp ? ' exp' : ''}" data-i="${i}">
        <button type="button" class="f-head" aria-expanded="${!!m.exp}"><span aria-hidden="true">${m.icon}</span><div><div class="f-name">${esc(m.title || m.name)}</div><div class="f-meta">${m.title ? `<span class="f-file">${esc(m.name)}</span> · ` : ''}${esc(m.meta)} · ${m.exp ? 'clic para cerrar' : 'clic para leer'}</div></div></button>
        ${m.exp ? `<div class="f-body md">${mdToHtml(m.content)}</div><div class="f-acts"><button type="button" class="m-copy" data-i="${i}">Copiar</button></div>` : ''}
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
  if (focused && focused !== 'brain') { const t = focusTarget(focused); flyTo(t.pos, t.zoom, 500); }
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
/* camera target offset so the pod sits beside the rail, not behind it */
function focusTarget(k, atPos) {
  const base = atPos ? [atPos.x, 0, atPos.z] : [LAYOUT[k].pos[0], 0, LAYOUT[k].pos[1] + 1];
  const boardW = (tasks ? tasks.panelWidth() : 400) + 30; // V3.3: the task panel is always on the right
  const zoom = atPos ? 3.3 : 2.5;
  const pxPerWorld = zoom * innerHeight / (2 * FR);
  const railW = railEl.offsetWidth || Math.min(400, innerWidth * 0.92);
  // pod sits in the middle of whatever screen is left: rail on one side, board (if open) on the other
  const shift = ((railW - boardW) / 2 + (boardW ? 0 : 30)) / pxPerWorld;
  const dir = RAIL_SIDE[k] === 'left' ? -shift : shift;
  return { pos: [base[0] + SCREEN_RIGHT.x * dir, 0, base[2] + SCREEN_RIGHT.z * dir], zoom };
}
function enterFocus(k, pendingAgentId) {
  if (ini.on()) { ini.entra(k, pendingAgentId); return; }
  pillTabs(k === 'brain' ? null : k);
  if (k === 'brain') { // the Brain keeps its plain fly-in (AJ's call)
    if (focused && focused !== 'brain') exitFocus(false); // V4.5: from a department to the centre, its chat closes (it used to stay open behind)
    focused = 'brain';
    if (tasks) tasks.onFocusChange('brain');
    flyTo(centreTarget(3.1), 3.1, 700);
    syncOverviewBtn();
    return;
  }
  if (focused === k && !pendingAgentId) return;
  if (focused && focused !== k) {
    rail.classList.remove('open', 'agentOpen'); modalOpen = null;
    // dept → dept without passing through overview: the old billboard was hidden when it flew into the
    // rail (flyBillboardIntoRail) and only exitFocus restores it — bring it back or it stays gone (AJ, 15 Sep)
    if (focused !== 'brain' && deptRT[focused] && deptRT[focused].badge) deptRT[focused].badge.style.display = '';
  }
  focused = k;
  if (tasks) tasks.onFocusChange(k);
  focusDimTarget = 1;
  applySceneDim(k);
  vignette.classList.add('on');
  const t = focusTarget(k);
  flyTo(t.pos, t.zoom, 950, {
    arc: RAIL_SIDE[k] === 'left' ? 0.10 : -0.10,
    onDone: () => { if (pendingAgentId) openAgentRail(pendingAgentId, pendingTab, true); pendingTab = 'chat'; },
  });
  buildDeptRail(k);
  rail.className = RAIL_SIDE[k];
  rail.style.display = 'block';
  document.body.classList.toggle('railLeft', RAIL_SIDE[k] === 'left'); // the Sahni.ai mark steps right of a docked-left rail
  // V3.4: the rail IS the chat — it opens on the department lead (or first agent) at once
  // (after the className reset above, which would otherwise drop the agentOpen state)
  const first = pendingAgentId || (AGENTS.find(x => x.dept === k && x.lead) || AGENTS.find(x => x.dept === k)).id;
  openAgentRail(first, pendingAgentId ? pendingTab : 'chat', false);
  document.getElementById('overviewBtn').classList.toggle('right', RAIL_SIDE[k] === 'left');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    rail.classList.add('open');
    flyBillboardIntoRail(k);
    cascadeRows();
  }));
  syncOverviewBtn();
}
// V4.5 (27 Sep 2026): the centre comes to rest in the room the page leaves it — between Dimitri's chat (#subOv, on the left,
// when it is open) and the task panel (on the right) — the way a department sits beside its own chat. The chat counts only
// when the room beside it can hold the centre (a tablet with the panel open has none: the centre stays under the chat).
let subAncho = null; // Fase 3: la medida real de Dimitri, del evento ao:sub-ancho (src/dimitri-ancho.js); chatLeft corre en cada fotograma y no lee el DOM
addEventListener('ao:sub-ancho', e => { subAncho = e.detail; });
function chatLeft(rightPx) {
  if (innerWidth < 900 || !document.body.classList.contains('subOpen') || subAncho?.ampliado) return 0;
  const l = subAncho ? subAncho.w : Math.max(340, Math.min(440, innerWidth * 0.34)); // the panel is pinned to the left, var(--subW) wide (src/css/dimitri.css)
  return innerWidth - rightPx - l >= 240 ? l : 0;
}
function centreTarget(zoom) {
  const ppw = zoom * innerHeight / (2 * FR), wide = innerWidth > 900;
  const right = wide && !document.body.classList.contains('tpMin') ? (tasks ? tasks.panelWidth() : 400) + 30 : 0;
  const left = chatLeft(right);
  const d = (left - right) / 2 / ppw; // screen px → world units along screen-right
  return [LAYOUT.brain.pos[0] - SCREEN_RIGHT.x * d, 0, LAYOUT.brain.pos[1] + 1.5 - SCREEN_RIGHT.z * d];
}
function pillTabs(k) { for (const r of Object.values(R)) r.pill.tabIndex = k && r.a.dept === k ? 0 : -1; } // only the open department's agents are Tab stops
function exitFocus(flyOut = true) {
  if (!focused) return;
  const k = focused;
  focused = null; pillTabs(null);
  modalOpen = null;
  if (tasks) tasks.onFocusChange(null);
  focusDimTarget = 0;
  vignette.classList.remove('on');
  rail.classList.remove('open', 'agentOpen');
  document.body.classList.remove('railLeft');
  setTimeout(() => { if (!focused) rail.style.display = 'none'; }, 650);
  document.getElementById('overviewBtn').classList.remove('right');
  if (k !== 'brain' && deptRT[k] && deptRT[k].badge) deptRT[k].badge.style.display = '';
  if (flyOut) flyTo(overviewPos(), overviewZoom(), 700);
  syncOverviewBtn();
}
function buildDeptRail(k) {
  const dept = DEPTS[k];
  const n = AGENTS.filter(a => a.dept === k).length;
  const rh = document.getElementById('railHeader');
  rh.classList.remove('show'); rh.dataset.md = k;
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
function cascadeRows() {
  document.querySelectorAll('#railRows .arow').forEach((el, i) => {
    el.style.transitionDelay = (280 + i * 85) + 'ms';
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.style.transitionDelay = '0ms'; }, 1600);
  });
}
/* the floating billboard physically FLIES and docks as the rail header (the hero beat) */
function flyBillboardIntoRail(k) {
  const badge = deptRT[k].badge;
  const from = badge.getBoundingClientRect();
  badge.style.display = 'none';
  const side = RAIL_SIDE[k];
  const railW = rail.offsetWidth;
  const tLeft = side === 'left' ? 18 : innerWidth - railW + 18;
  const clone = badge.cloneNode(true);
  clone.style.cssText = `position:fixed;box-sizing:border-box;left:${from.left}px;top:${from.top}px;` +
    `width:${from.width}px;margin:0;transform:none;transition:all .72s var(--ease);z-index:40;pointer-events:none;opacity:1;`;
  document.body.appendChild(clone);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    clone.style.left = tLeft + 'px';
    clone.style.top = (52 + 18) + 'px';
    clone.style.width = (railW - 36) + 'px';
  }));
  setTimeout(() => {
    clone.remove();
    document.getElementById('railHeader').classList.add('show');
  }, 740);
}
function openAgentRail(id, tab = 'chat', fly = true) {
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
  if (fly) { const t = focusTarget(r.a.dept, r.seat); flyTo(t.pos, t.zoom, 500); }
}
// V3: the board opening/closing re-centres the pod without leaving focus
function reframe() {
  if (!focused || focused === 'brain' || modalOpen) return;
  const t = focusTarget(focused);
  flyTo(t.pos, t.zoom, 600);
}
function railBack() { // V3.4: "back" = back to the pod view, chat stays on the lead
  if (!focused || focused === 'brain') return;
  const lead = AGENTS.find(x => x.dept === focused && x.lead) || AGENTS.find(x => x.dept === focused);
  openAgentRail(lead.id, 'chat', false);
  const t = focusTarget(focused);
  flyTo(t.pos, t.zoom, 500);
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
          if (j.tools && j.tools.length) mcp.onToolsUsed(id, j.tools);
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
  r.warn.visible = true;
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
  r.state = 'stuck'; r.ask = ask; r.liveAppr = true; r.warn.visible = true;
  syncApprovals();
}
const liveWaiting = id => tasks ? tasks.tasks.filter(t => t.live && !t.piece && t.agent === id && t.state === 'waiting') : [];
function settleLive(id) {
  const r = R[id]; if (!r || !r.liveAppr) return;
  const w = liveWaiting(id), open = new Set(w.map(t => t.sid));
  let changed = false;
  for (const m of chatHist[id] || []) if (m.who === 'appr' && m.pending && m.sid && !open.has(m.sid)) { m.pending = false; m.rejecting = false; m.settled = true; changed = true; }
  if (w.length) { r.ask = w[0].ask; if (r.state !== 'stuck') { r.state = 'stuck'; r.warn.visible = true; } }
  else { r.liveAppr = false; r.ask = null; r.warn.visible = false; if (r.state === 'stuck') r.state = 'working'; }
  if (changed && modalOpen === id && modalTab === 'chat') renderChat(id);
  syncApprovals();
}
function decidedLive(id, sid, approved) { // the owner decided on one draft, wherever: its card shows the decision, the agent reacts
  const m = (chatHist[id] || []).find(x => x.who === 'appr' && x.sid === sid && x.pending);
  if (m) { m.pending = false; m.rejecting = false; m.approved = approved; }
  const r = R[id];
  if (r) { const now = performance.now(); if (approved) r.cheerUntil = now + 2400; else r.slumpUntil = now + 2600; spawnEmote(r, approved ? '✅' : '❌'); }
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
  r.warn.visible = false;
  const msg = chatHist[id] && [...chatHist[id]].reverse().find(m => m.who === 'appr' && m.pending);
  if (msg) { msg.pending = false; msg.approved = approved; refreshMsg(id, msg); }
  // visible reaction in the scene: cheer + ✅, or slump + ❌
  const now = performance.now();
  if (approved) r.cheerUntil = now + 2400; else r.slumpUntil = now + 2600;
  spawnEmote(r, approved ? '✅' : '❌');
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
    const n = draftsIn(k); total += n;
    setS(deptRT[k].apprRow, 'display', n ? 'flex' : 'none');
    if (deptRT[k].apprN.textContent !== String(n)) deptRT[k].apprN.textContent = n;
  }
  const top = document.getElementById('topAppr');
  setS(top, 'display', total ? 'inline-flex' : 'none');
  if (top.querySelector('span').textContent !== String(total)) {
    top.querySelector('span').textContent = total;
    const lab = `${total} ${total === 1 ? 'borrador espera' : 'borradores esperan'} tu visto bueno${total > 1 ? ' — clic para ir al siguiente' : ''}`;
    top.title = lab; top.setAttribute('aria-label', lab);
  }
  // mirror into the docked rail header + row status tags
  if (focused && focused !== 'brain') {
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
    spawnEmote(r, ev.i); // real work events pop their icon over the desk
    mcp.onAgentEvent(r.a.id, r.a.dept, r.seat, performance.now()); // tool tile pulses + packet beam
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

/* ---------- minimal sim: work bobs, screen updates, brain meetings ---------- */
let meeting = null; // Brain meetings fire ONLY on the X hotkey (AJ's call — demo cue, not ambient)
let nextApprovalAt = performance.now() + 20000;
let nextMetricAt = performance.now() + 3000;
let nextEmoteAt = performance.now() + 2000;

function planMeeting(now) {
  const ids = Object.keys(R).filter(id => R[id].state === 'working');
  const a = R[ids[Math.floor(Math.random() * ids.length)]];
  let b = a;
  while (b.a.dept === a.a.dept) b = R[ids[Math.floor(Math.random() * ids.length)]];
  for (const [i, r] of [a, b].entries()) {
    const d = deptRT[r.a.dept];
    const stand = new THREE.Vector3(2 + (i ? 3.4 : -3.4), 0.12, 2 + 2.6);
    r.path = [r.seat.clone(), d.gate.clone().setY(0.12), d.brainGate.clone().setY(0.12), stand];
    r.pathI = 0; r.state = 'walking';
  }
  meeting = { a, b, phase: 'gather', endAt: 0 };
}

function walkStep(r, dt) {
  const cur = r.person.position, tgt = r.path[r.pathI];
  const d = new THREE.Vector3().subVectors(tgt, cur); d.y = 0;
  const dist = d.length();
  const step = r.speed * dt;
  if (dist <= step) {
    cur.copy(tgt);
    r.pathI++;
    if (r.pathI >= r.path.length) return true;
  } else {
    d.normalize();
    cur.addScaledVector(d, step);
    r.person.rotation.y = Math.atan2(d.x, d.z);
  }
  return false;
}

// desk-life variety: each agent cycles through work modes on its own clock
// no 'stretch' — AJ found the stand-up stretches annoying (1 Aug). Last entry = pick fallback.
const WORK_MODES = [
  ['type', 0.30, 4000, 7500], ['read', 0.18, 3500, 6500], ['phone', 0.16, 4000, 8000],
  ['glance', 0.17, 2000, 3500], ['sip', 0.11, 2500, 4000], ['spin', 0.08, 1400, 2000],
];
function pickWorkMode(r, now) {
  let x = Math.random();
  for (const [mode, w, dMin, dMax] of WORK_MODES) {
    x -= w;
    if (x <= 0 || mode === WORK_MODES[WORK_MODES.length - 1][0]) {
      r.workMode = mode;
      r.modeStart = now;
      r.modeUntil = now + dMin + Math.random() * (dMax - dMin);
      if (mode === 'glance')
        r.person.userData.glanceDir = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.25);
      return;
    }
  }
}
// standing modes drift the agent from the chair to a spot beside the desk, and can re-face the camera
const FACE_CAM = Math.PI / 4;
function applyStandAndFacing(r, mode, now, dt) {
  const u = r.person.userData;
  const sk = (u.cur && u.cur.standK) || 0;
  r.person.position.x = r.seat.x + (r.stand.x - r.seat.x) * sk;
  r.person.position.z = r.seat.z + (r.stand.z - r.seat.z) * sk;
  if (mode === 'spin') {
    const span = Math.max(400, (r.modeUntil - r.modeStart) || 1500);
    r.person.rotation.y = r.seatRot + ((now - r.modeStart) / span) * Math.PI * 2;
    return;
  }
  const target = (mode === 'stretch' || mode === 'cheer' || mode === 'wave') ? FACE_CAM : r.seatRot;
  let d = target - r.person.rotation.y;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  r.person.rotation.y += d * (1 - Math.exp(-dt * 6));
}
// floating emoji work-bubbles — constant visible "something is happening" at any zoom
const emoteTex = {};
function getEmoteTex(icon) {
  if (!emoteTex[icon]) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    // cream bubble disc so the icon reads at any zoom
    x.beginPath(); x.arc(64, 60, 52, 0, 7);
    x.fillStyle = 'rgba(247,247,246,0.97)'; x.fill();
    x.lineWidth = 3; x.strokeStyle = 'rgba(30,32,35,0.25)'; x.stroke();
    x.beginPath(); x.moveTo(50, 106); x.lineTo(64, 124); x.lineTo(74, 104); x.closePath();
    x.fillStyle = 'rgba(247,247,246,0.97)'; x.fill();
    x.font = '58px "Apple Color Emoji", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#1E2023';
    x.fillText(icon, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    emoteTex[icon] = t;
  }
  return emoteTex[icon];
}
const emotes = [];
function spawnEmote(r, icon) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: getEmoteTex(icon), depthTest: false, transparent: true }));
  const p = r.person.position;
  s.position.set(p.x + 0.7, p.y + 5.6, p.z);
  s.scale.set(2.9, 2.9, 1);
  scene.add(s);
  emotes.push({ s, born: performance.now() });
}
function tickEmotes(now, dt) {
  for (let i = emotes.length - 1; i >= 0; i--) {
    const e = emotes[i], age = (now - e.born) / 1700;
    if (age >= 1) {
      scene.remove(e.s); e.s.material.dispose(); emotes.splice(i, 1);
    } else {
      e.s.position.y += dt * 1.7;
      e.s.material.opacity = age < 0.15 ? age / 0.15 : 1 - (age - 0.15) / 0.85;
    }
  }
}
function tickSim(now, dt) {
  for (const r of Object.values(R)) {
    if (r.state === 'working') {
      let mode;
      if (r.cheerUntil && now < r.cheerUntil) mode = 'cheer';
      else if (r.slumpUntil && now < r.slumpUntil) mode = 'slump';
      else {
        if (!r.modeUntil) { // first pick: desync everyone so the room never moves in lockstep
          pickWorkMode(r, now);
          r.modeUntil = now + 400 + Math.random() * 4000;
        } else if (now > r.modeUntil) pickWorkMode(r, now);
        mode = r.workMode;
      }
      poseWork(r.person, mode, now + r.bob * 500, dt);
      applyStandAndFacing(r, mode, now, dt);
    } else if (r.state === 'walking' || r.state === 'returning') {
      posePerson(r.person, 'walk', now);
      if (walkStep(r, dt)) {
        if (r.state === 'walking') {
          r.state = 'atBrain';
          r.person.rotation.y = r.person.position.x < 2 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          r.state = 'working';
          r.person.position.copy(r.seat);
          r.person.rotation.y = r.seatRot;
        }
      }
    } else if (r.state === 'atBrain') {
      posePerson(r.person, 'stand', now);
    }
  }
  if (meeting) {
    const { a, b } = meeting;
    if (meeting.phase === 'gather' && a.state === 'atBrain' && b.state === 'atBrain') {
      meeting.phase = 'talk';
      meeting.endAt = now + 8000 + Math.random() * 6000;
      bubble.visible = true;
    }
    if (meeting.phase === 'talk') {
      bubble.scale.setScalar(4 + Math.sin(now / 300) * 0.3);
      if (now > meeting.endAt) {
        bubble.visible = false;
        for (const r of [a, b]) {
          r.path = [...r.path].reverse(); r.path[r.path.length - 1] = r.seat.clone();
          r.pathI = 0; r.state = 'returning';
        }
        meeting = null;
      }
    }
  }
  // stuck agents STAND, face the camera and WAVE under their pulsing ⚠ (AJ's spec)
  for (const r of Object.values(R)) {
    if (r.state === 'stuck') {
      poseWork(r.person, 'wave', now + r.bob * 500, dt);
      applyStandAndFacing(r, 'wave', now, dt);
      const p = r.person.position;
      r.warn.position.set(p.x, p.y + 5.9, p.z);
      const k = 2.6 + Math.sin(now / 240) * 0.5;
      r.warn.scale.set(k, k, 1);
    }
  }
  // ambient emoji work-bubbles pop over random desks every beat or two
  if (now > nextEmoteAt) {
    const ids = Object.keys(R).filter(id => R[id].state === 'working');
    if (ids.length) spawnEmote(R[ids[Math.floor(Math.random() * ids.length)]],
      rnd(['💬', '✉️', '📈', '💡', '✓', '📞', '🔍', '📎']));
    nextEmoteAt = now + 1200 + Math.random() * 1800;
  }
  tickEmotes(now, dt);
  tickSweep(now);
  // schedule a new approval request now and then — capped so a long unattended demo
  // never ends up with half the office stuck waving (v1 demo-safety rule)
  if (now > nextApprovalAt && !(tasks && tasks.isLive())) { // V3.5: a live office's approvals are real (routine drafts) — no theatre ones
    const pending = Object.values(R).filter(r => r.state === 'stuck').length;
    if (pending < 2) {
      const ids = Object.keys(R).filter(id => R[id].state === 'working' && !R[id].a.lead);
      if (ids.length) requestApproval(ids[Math.floor(Math.random() * ids.length)]);
    }
    nextApprovalAt = now + 50000 + Math.random() * 40000;
  }
  // agent events drive everything — feed, chat streams, billboard metrics (nothing is static)
  if (now > nextMetricAt) {
    fireAgentEvent();
    nextMetricAt = now + 2600 + Math.random() * 3800;
  }
  // live screens: every monitor plays its own session; slower cadence when the camera is far away
  if (hasScreens()) {
    const slow = view.zoom < 1.4;
    for (const ss of screenSets) if (ss.live) ss.live.tick(now, slow);
  }
  // rotate desk screen content — a couple of screens refresh every beat so the room reads busy
  else if (Math.floor(now / 1800) !== Math.floor((now - dt * 1000) / 1800)) {
    const n = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const ss = screenSets[Math.floor(Math.random() * screenSets.length)];
      ss.screenSet.draw(sample(WORKLINES[ss.dept], 3).map(l => l.slice(0, 28)));
      ss.screenSet.tex.needsUpdate = true;
    }
  }
}

/* ---------- zoom LOD + HTML overlay projection ---------- */
const v3 = new THREE.Vector3();
function toScreen(p) {
  v3.copy(p).project(camera);
  return [(v3.x * 0.5 + 0.5) * innerWidth, (-v3.y * 0.5 + 0.5) * innerHeight];
}
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// sizes are read once and then only when an element actually resizes (ResizeObserver): reading offsetWidth right after
// writing a transform forced a layout per billboard per frame. Styles are written only when their value changes.
const sizeOf = new WeakMap();
const sizeRO = new ResizeObserver(es => { for (const e of es) sizeOf.set(e.target, [e.target.offsetWidth, e.target.offsetHeight]); });
function box(el) { let s = sizeOf.get(el); if (!s) { s = [el.offsetWidth, el.offsetHeight]; sizeOf.set(el, s); sizeRO.observe(el); } return s; }
function setS(el, k, v) { const c = el._st || (el._st = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } }
const px = n => Math.round(n * 2) / 2;
// V4.1 (24 Sep 2026): when the office has little room (a laptop with the panel open, a tablet, a phone) the department
// cards fold to one line — name, agents, ⚠ — instead of piling on top of each other and of the pods
let compactCards = null;
function syncCompact(panelW) {
  const area = innerWidth <= 900 ? innerWidth : innerWidth - (document.body.classList.contains('tpMin') ? 40 : panelW + 26);
  const on = area < 1000 || innerHeight < 660;
  if (on !== compactCards) { compactCards = on; document.body.classList.toggle('cardsCompact', on); }
}
function tickLOD() {
  const z = view.zoom;
  const panelW = tasks ? tasks.panelWidth() : 400; // one read per frame, before any write
  syncCompact(panelW);
  const detail = smooth(1.75, 2.5, z);
  const pillA = smooth(1.45, 1.85, z); // pills stay on at near — they name the agents
  // billboards persist at every zoom (v1 rule) — slightly larger when far, compact when near
  const badgeScale = 1.02 - 0.3 * smooth(1.2, 2.6, z);
  // V4.5 (27 Sep 2026, the owner): the Brain and Dimitri GROW as the office comes closer, like the agents' names — they used to
  // shrink with the department cards (which fold into the chat when you go in). Capped to the room between Dimitri's chat and the panel.
  const tagScale = 1.02 + 0.33 * smooth(1.2, 2.8, z);
  // V4.1: under 900 px the panel is a sheet at the BOTTOM, not a column on the right — the cards keep clear of it there
  // (they used to be pinned to the left edge, and half of them hid under the sheet)
  const narrow = innerWidth <= 900, sheet = narrow && !document.body.classList.contains('tpMin');
  const rightEdge = narrow ? innerWidth - 8 : innerWidth - (panelW + 26), bottomEdge = sheet ? innerHeight * 0.54 - 24 : innerHeight - 12;
  const placedBadges = [];
  for (const [k, d] of Object.entries(deptRT)) {
    if (focused === k && k !== 'brain') continue; // this billboard is docked in the rail
    let [sx, sy] = toScreen(d.badgeAnchor);
    // keep billboards fully on screen (camera-readability rule)
    const [bw0, bh0] = box(d.badge);
    const chatL = k === 'brain' ? chatLeft(innerWidth - rightEdge) : 0, leftEdge = chatL ? chatL + 10 : 8; // beside Dimitri's chat when it fits there
    const sc = k === 'brain' ? Math.max(0.6, Math.min(tagScale, (rightEdge - leftEdge - 8) / Math.max(1, bw0))) : badgeScale;
    const bh = bh0 * sc, bw = bw0 * sc;
    let xf;
    if (d.sideBadge) { // anchored by an edge, vertically centred (emails/sales/fin/delivery)
      sy = clamp(sy, 64 + bh / 2, bottomEdge - bh / 2 + 4);
      if (d.sideLeft) { sx = clamp(sx, bw + 8, rightEdge); xf = 'translate(-100%,-50%)'; }
      else { sx = clamp(sx, 8, rightEdge - bw); xf = 'translate(0,-50%)'; }
    } else if (k === 'brain') { // the Brain and Dimitri sit centred on the centre pod
      sy = clamp(sy, bh / 2 + (focused && focused !== 'brain' ? 110 : 64), bottomEdge - bh / 2); // dentro de un departamento, por debajo de «Vista general»
      sx = clamp(sx, leftEdge + bw / 2, rightEdge - bw / 2);
      xf = 'translate(-50%,-50%)';
    } else {
      sy = clamp(sy, bh + 64, bottomEdge);
      sx = clamp(sx, bw / 2 + 8, rightEdge - bw / 2);
      xf = 'translate(-50%,-100%)';
    }
    // the visual centre (the scale works around the element's own centre): for the overlap pass below
    const cx = xf === 'translate(-100%,-50%)' ? sx - bw0 / 2 : xf === 'translate(0,-50%)' ? sx + bw0 / 2 : sx, cy = xf === 'translate(-50%,-100%)' ? sy - bh0 / 2 : sy;
    placedBadges.push({ k, d, sx, sy, xf, sc, cx, cy, w: bw, h: bh, fixed: k === 'brain' });
  }
  // Auditoría 1 oct 2026 (A11-16): the cards are pushed apart where they would overlap (src/labels.js) — on a phone, and also on a wide
  // screen with Dimitri's chat open, where the room left between his chat and the panel put his tag on VENTAS. Cards that do not touch never move.
  const dys = placedBadges.length > 1 ? spread(placedBadges, { top: 60, bottom: bottomEdge, gap: 3 }) : null;
  placedBadges.forEach(({ k, d, sx, sy, xf, sc }, i) => {
    setS(d.badge, 'transform', `translate(${px(sx)}px,${px(sy + (dys ? dys[i] : 0))}px) ${xf} scale(${sc.toFixed(3)})`);
    // 27 dic 2026: dentro de un departamento las otras placas se van del todo: a medias tapaban a los agentes
    const op = k === 'brain' ? 1 : 1 - focusDim;
    setS(d.badge, 'visibility', op < 0.02 ? 'hidden' : 'visible');
    setS(d.badge, 'opacity', op.toFixed(3)); // unfocused boards recede with the scene; V4.3: the Brain and Dimitri are reachable from every view, so they stay legible (at 33% their text fell to 1.1:1)
    setS(d.badge, 'pointerEvents', 'auto');
  });
  placedBadges.length = 0;
  // name pills stay on at EVERY zoom (AJ's call) — smaller when far, full-size when near
  const pillScale = 0.62 + 0.38 * smooth(1.2, 2.4, z);
  for (const r of Object.values(R)) {
    const p = r.person.position;
    const [sx, sy] = toScreen(v3.set(p.x, p.y + 5.9 * (r.a.lead ? 1.12 : 1), p.z));
    setS(r.pill, 'display', z < 0.6 ? 'none' : 'block'); // V4.1: a phone's overview (zoom ≈ 0.3) made them 4-px noise
    setS(r.pill, 'transform', `translate(${px(sx)}px,${px(sy)}px) translate(-50%,-100%) scale(${pillScale.toFixed(3)})`);
    const dimmed = focused && focused !== 'brain' && r.a.dept !== focused;
    setS(r.pill, 'opacity', dimmed ? (1 - 0.85 * focusDim).toFixed(3) : '1');
  }
}

/* the clock left the top bar (24 Sep 2026): the seconds made the bar twitch, and the time is on the owner's taskbar */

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
    const b = deptRT[k] && deptRT[k].badge, tit = b && b.querySelector('.b-tit'); if (!tit) continue;
    tit.textContent = DEPTS[k].short;
    b.title = b.title.replace(/^[^·]+·/, `${DEPTS[k].name} ·`); b.setAttribute('aria-label', `${DEPTS[k].name}: abrir el departamento`);
  }
  ini.refresca();
  if (tasks && tasks.refresh) tasks.refresh();
}
function applyRoster(agents) {
  if (!Array.isArray(agents)) return;
  for (const a of agents) {
    const r = R[a.id]; if (!r) continue;
    r.a.name = a.name;
    r.pill.innerHTML = (r.a.lead ? '<span class="star">★</span>' : '') + esc(a.name); r.pill.setAttribute('aria-label', `${a.name}${r.a.lead ? ', jefe' : ''}: abrir su chat`);
    r.v1 = r.v1 || {};
    r.v1.role = a.role || r.v1.role || ''; r.v1.tagline = a.does || r.v1.tagline || '';
    r.v1.greeting = `${a.does || 'Soy ' + a.name + '.'} Dame una tarea en el panel de tareas (T), o pregúntame algo aquí.` +
      (a.interviewer && a.setUp === false ? ` Aún nada de este departamento es tuyo: escribe "configurar" y te haré cinco preguntas sobre cómo funciona aquí, luego lo anotaré para el equipo.` : '');
    r.v1.chips = a.interviewer && a.setUp === false ? ['configurar','¿Qué puedes hacer por mí?', '¿Qué herramientas puedes usar?'] : ['¿En qué estás trabajando?', '¿Qué puedes hacer por mí?', '¿Qué herramientas puedes usar?'];
    if (chatHist[a.id] && chatHist[a.id][0] && chatHist[a.id][0].who === 'agent') chatHist[a.id][0].text = r.v1.greeting;
    if (modalOpen === a.id) openAgentRail(a.id, modalTab, false);
  }
  if (tasks && tasks.syncPills) tasks.syncPills(); // the pills were rebuilt — put the clock chips back
  ini.refresca();
}
tasks = initTasks({ contenido: { between: (a, b) => contenido.between(a, b), openPiece: id => contenido.openPiece(id) }, // V4.7: the calendar's «Contenido» layer (contenido is defined further down; these run on a click)
  mias: SERVED ? { between: (a, b) => fetch(`/api/tareas/mias?desde=${a}&hasta=${b}`).then(r => r.json()).then(j => j.tareas || []), open: id => tareasV.open({ tab: 'mias', tarea: id }), lista: k => tareasV.open({ tab: 'mias', lista: k || 'hoy' }), // plan D: the calendar's «Tuyas» layer (the owner's own tasks) · 8 oct 2026: the panel opens a list
    create: b => fetch('/api/tareas/mias', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async r => { const j = await r.json().catch(() => ({})); return r.ok ? { ok: true, task: j.tarea } : { ok: false, error: j.error || 'No se pudo apuntar.' }; }, () => ({ ok: false, error: 'La oficina no responde.' })) } : null, // 8 oct 2026: «PARA MÍ» in the calendar and in the panel
  
  hud, R, deptRT, RAIL_SIDE, spawnEmote, chatPush, chatHist, feedPush, zoomToApproval, enterFocus, openAgent, esc,
  brainWrite: (id, title) => brain.write(id, title), brain,
  onLive: (h) => {
    if (mcp && mcp.setProvider) mcp.setProvider(h.provider); // the brain the agents run on: Claude's logo, or Meta's (option 2 of the .bat) — the logo alone says it
    { const br = document.querySelector('#topbar .brand'); br.innerHTML = `${LOGO_SEDA}<span class="bn">${esc(h.name)}</span>${h.name === 'Agents Office' ? '' : '<span class="bs">OFICINA</span>'}`; br.title = `Volver a la oficina · Agents Office ${h.version || ''} ${h.name === 'Agents Office' ? '' : `· la oficina de ${h.name}`}`; }
    if (h.deputy) { const t = document.querySelector('.brainTag .bt-dim'); if (t) { t.querySelector('.bt-t').textContent = String(h.deputy).toUpperCase(); t.querySelector('.bt-av').textContent = String(h.deputy).charAt(0).toUpperCase(); t.title = `Hablar con ${h.deputy}, tu mano derecha (S)`; t.setAttribute('aria-label', `Abrir el chat con ${h.deputy}`); } const d = document.getElementById('topDimitri'); if (d) { d.setAttribute('aria-label', `${h.deputy}, tu mano derecha`); d.title = `${h.deputy}, tu mano derecha (S)`; d.dataset.tip = `${h.deputy} (S)`; const av = d.querySelector('.tb-dav'); if (av) av.textContent = String(h.deputy).charAt(0).toUpperCase(); } }
    document.title = h.name === 'Agents Office' ? h.name : `${h.name} — Agents Office`; brain.setOwner(h.name); brain.setQuiet(true); applyDeptos(h.departamentos); applyRoster(h.agents); },
  onTools: (agentId, keys) => mcp.onToolsUsed(agentId, keys),
  requestApproval, setStuck: setStuckLive, resolveApproval: (id, ok) => resolveApproval(id, ok), decided: (id, sid, ok) => decidedLive(id, sid, ok), settle: id => settleLive(id),
  onUsage: (u) => { if (mcp && mcp.setUsage) mcp.setUsage(u); }, // V3.6: the plan's gauge in the top bar
  getFocused: () => focused, getZoom: () => view.zoom, getFocusDim: () => focusDim,
  toScreen: (p) => toScreen(p), reframe,
});
view.target.set(...overviewPos());
addEventListener('resize', () => { if (!focused && !tween && !HERO) { const atOverview = view.zoom <= 0.82; view.target.set(...overviewPos()); if (atOverview) view.zoom = overviewZoom(); } }); // V4.1: a resized (or rotated) window re-fits the overview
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
const hero = HERO ? initHero({ scene, R, AGENTS, deptRT, LAYOUT, DEPTS, DEPT_KEYS, view, camera, spawnEmote, isBusy: () => !!focused || !!tween || !!drag }) : null;
if (HERO && HERO.target) { view.target.set(...HERO.target); view.zoom = HERO.zoom || view.zoom; }

/* ---------- boot ---------- */
function resize() {
  if (renderer) renderer.setSize(innerWidth, innerHeight);
  applyCamera();
}
addEventListener('resize', resize);
resize();

// deterministic view hooks for headless screenshots: #view=sales | #zoom=2.2
{
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('zoom')) view.zoom = parseFloat(h.get('zoom')) || 1;
  if (h.get('appr')) requestApproval(h.get('appr') === '1' ? 'apay' : h.get('appr'));
  if (h.get('view') && LAYOUT[h.get('view')]) enterFocus(h.get('view'));
  if (h.get('cam')) setCam(h.get('cam') === '1');
  try { localStorage.removeItem('ao.dark'); } catch {} // V4.5: the old D switch's memory — the theme starts light until chosen in Ajustes
  if (h.get('dark') === '1' || document.body.classList.contains('dark')) { themeForced = true; setDark(true); } // #dark=1 or /dark: this page only, the saved choice untouched
  else if (h.get('dark') === '0') { themeForced = true; setDark(false); }
  else applyTheme();
  // typing #dark=1 into an OPEN tab is a same-document hash change (no reload) — react to it live
  addEventListener('hashchange', () => { const d = new URLSearchParams(location.hash.slice(1)).get('dark'); if (d === '1') { themeForced = true; setDark(true); } else if (d === '0') { themeForced = true; setDark(false); } });
  if (h.get('board')) { // #board=1 → company board · #board=marketing → that dept's board
    const b = h.get('board');
    if (LAYOUT[b] && b !== 'brain') tasks.openFor(b); else tasks.open();
  }
  syncOverviewBtn();
}
window.CC = { hero, flyTo, zoomToDept, zoomOut, zoomToApproval, requestApproval, openAgent, view, applyCamera, R, emotes,
  setCam, setDark, brain, chatPush, get renderer() { return renderer; }, connectorReveal: () => mcp.startReveal(performance.now()),
  toggleBoard: () => tasks.toggle(), addTask: (agentId, title) => tasks.addTask(agentId, title), tasks, routines: () => tasks.routines };

let last = performance.now(), lastFrame = 0, frameN = 0, lastInput = performance.now();
for (const ev of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true });
// a full-screen view hides the office (Tareas too, 6 Oct 2026: it drew the 3D office behind it at full rate) · con la página de inicio en 3D la escena clásica tampoco se dibuja
const covered = (soloVistas) => document.documentElement.classList.contains('mv-tel') || (!soloVistas && ini.on()) || (brain && brain.isOpen()) || (tasks && tasks.calendar && tasks.calendar.isOpen()) || document.body.classList.contains('tvOpen')
  || ['studioOpen', 'ctOpen', 'anOpen', 'anuOpen', 'movil'].some(c => document.body.classList.contains(c));
// Frame budget: full rate while the camera flies or the owner is moving the pointer; 30 fps when the office just lives;
// 5 fps of simulation and NO drawing while the Brain or the calendar covers it. The tab hidden → the browser stops rAF.
function loop(now) {
  requestAnimationFrame(loop);
  const gap = covered() ? 200 : (tween || now - lastInput < 1500) ? 0 : 1000 / 30 - 3;
  if (now - lastFrame < gap) return;
  lastFrame = now;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tickTween(now);
  applyCamera();
  tickDim(dt);
  tickSim(now, dt);
  if (hero) hero.tick(now, dt);
  tickLOD();
  tasks.tick(now);
  mcp.tick(now, dt, view, camera, focused, focusDim);
  syncOverviewBtn();
  if (covered()) return;
  if (!renderer) encenderDibujo();
  if (++frameN % 3 === 0 || tween) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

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
    visible: () => !covered(true),
    tema: () => pintarTema(),
    panel: on => { if (tasks && tasks.setPanel) tasks.setPanel(on); },
    hoy: async () => ((await pide('/api/tareas/mias')).listas || {}).hoy,
    misTareas: () => tareasV.open({ tab: 'mias', lista: 'hoy' }),
    ficha: id => pide('/api/agents/' + encodeURIComponent(id)),
    abreTarea: sid => { const t = tasks.findBySid(sid); if (t) tasks.openTask(t); },
    editaFicha: id => { document.body.classList.add('ini-ficha'); agentSheet.open(id); const t = setInterval(() => { if (!agentSheet.isOpen()) { clearInterval(t); document.body.classList.remove('ini-ficha'); } }, 200); },
    pensando: id => { const m = (chatHist[id] || []).at(-1); return !!m && m.who === 'work' && /pensando/.test(m.text || ''); },
    chat: { toma: id => { openAgentRail(id, 'chat', false); return chatEl; }, suelta },
    dimitri: {
      nombre: () => (document.querySelector('#subOv .sb-name') || {}).textContent || 'DIMITRI',
      abierto: () => subger.isOpen(), cierra: () => subger.close(), pensando: () => subger.isOpen() && !!document.querySelector('#subOv .sb-busy'),
      abre: texto => { subger.open(texto ? { text: texto } : undefined); if (texto) subger.envia(); },
    },
    clasica: { entra: enterFocus, casa: zoomOut, habla: openAgent },
  }, () => { suelta(); applyCamera(); });
}
