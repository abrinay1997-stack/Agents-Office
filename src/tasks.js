// Agents Office V3 — the work layer.
// V3.3 (AJ, 6 Sep 2026): a PERMANENT Task Status panel on the right — a one-line command bar
// (department dropdown + input, the office names the agent as you type) over a live feed of
// every task, newest change first, with status chips as filters. The flying tickets are gone:
// new work and handoffs simply appear in the feed (and a 📋 pops over the desk). Each status
// carries its own honest meta — backlog: how long it has waited · in progress: a real progress
// bar · waiting: minutes waiting for AJ's tick · done: the time it finished. Company-wide
// Kanban still lives on B. DOING / NEXT / DONE rows stay on every pod card.
// Session-only theatre — nothing persists (AJ's call: gauge interest first).
// V3.5 (AJ, 9 Sep 2026): ROUTINES — tasks on the office's own clock, Emails / Accounting / Sales
// only this release. Set one in the bar ("every weekday at 8am, …" or the REPEAT picker), by
// telling an agent in chat, or in <brain>/Agents Office/routines.json. Live: the server keeps the
// clock, fires and runs them page or no page; this page polls and shows the card move
// SCHEDULED → BACKLOG → IN PROGRESS → (WAITING ON APPROVAL) → DONE. A draft that needs the owner's
// OK makes the agent stand and wave; APPROVE sends it, REJECT + a note reworks it. Demo (file://):
// session-only routines fired by this tick.
// V3.2 (16 Sep 2026): AGENT TEAMS — TEAM in the bar (or "as a team" in the sentence) sends the task
// to the department lead, who splits it into pieces; the pieces appear as cards on the teammates'
// desks (↳), all IN PROGRESS at once, each teammate's finished piece lands in their own chat and
// walks back to the lead (📋), notes they leave each other pop as 💬, and the lead's card finishes
// with the combined deliverable. Live: the server does it (serve.mjs runTeam, one Claude process per
// desk); this page reads `task.team` off /api/tasks. Demo: the same theatre on a timer.
import { DEPTS, AGENTS, DEPT_KEYS } from './data.js';
import { fichaDepto } from './marca-deptos.js';
import { P, rnd, ri } from './v1base.js';
import { applyTasks, PROFILE, titleCase } from './profile.js';
import { parseWhen, parseOnce, describe, nextRun, fromPicker, untilText } from './when.js';
import { initCalendar } from './calendar.js';
import { initDetail } from './detail.js'; // the task detail drawer: every action on a task, from the list, the board and the calendar // V3.2.1 (16 Sep 2026): the calendar on P
import { MODEL_KEYS as CLAVES_LOCAL, DEFAULT_MODEL, modelName, normModel as normClave, FROM_TEXT , EFFORT_KEYS, EFFORT_NAME, normEffort, effortName, effortFor } from './models.js';
import { modal } from './modal.js'; // V4.1: the page outside an open window is inert
import { cuentas as cuentasMias } from '../tareas/dueno.mjs'; // 8 oct 2026: «Lo tuyo hoy · N» in the panel (the owner's own tasks, plan D)
import { leerRapida, limiteMio } from '../tareas/rapida.mjs'; // 8 oct 2026: «Para mí» reads «para el viernes», «!alta», «#etiqueta» like Tareas does

const SEGMENTS = ['roofing', 'HVAC', 'dental', 'logistics', 'fitness', 'property', 'landscaping', 'legal'];

// generic-business task pool per agent (AJ: generic business, not TerriTool-flavoured)
const POOL = {
  elead: ['Revisar la bandeja nocturna, derivar 40 correos', 'Revisar el tono de 6 respuestas a clientes', 'Resumen semanal de la bandeja para AJ', 'Actualizar las plantillas de respuesta', 'Escalar 2 hilos a AJ'],
  cmail: ['Responder la pregunta de alcance de {co}', 'Enviar el resumen de arranque a {co}', 'Responder 9 correos de clientes de la noche', 'Redactar el aviso de aumento de precios', 'Pedir a {co} la aprobación del brief'],
  imail: ['Clasificar 14 correos internos', 'Circular los números semanales', 'Responder al equipo sobre el plan Q3', 'Resumir el hilo de 40 mensajes', 'Agendar la revisión con el cliente en el calendario'],
  vmail: ['Resumir la revisión del SLA del proveedor', 'Responder al proveedor de SMS sobre el nivel del plan', 'Pedir una cotización al proveedor de impresión', 'Pedir al proveedor de hosting el reporte de la caída', 'Confirmar la fecha de renovación del proveedor'],
  kmail: ['Responder la consulta de factura del diseñador', 'Enviar el brief al redactor', 'Confirmar las horas semanales del contratista', 'Pedir al desarrollador la estimación', 'Responder al contratista de video sobre la fecha límite'],
  lexi:  ['Revisar el enriquecimiento nocturno antes de que lo vean los reps', 'Armar las listas de llamadas de hoy', 'Dar seguimiento a {n} negocios quietos hace 14 días', 'Preparar la revisión semanal del pipeline', 'Ajustar el ICP con Prospector'],
  enzo:  ['Enriquecer {n} registros nocturnos', 'Verificar móviles del lote AU', 'Completar tamaño de empresa en 12 leads', 'Calificar el lote matutino para el líder de ventas', 'Repetir 3 enriquecimientos fallidos'],
  ilm:   ['Calificar {n} leads entrantes del sitio web', 'Derivar 6 leads calientes a los reps', 'Responder a {co} en menos de una hora', 'Agendar una llamada de descubrimiento con {co}', 'Limpiar la cola entrante, 12 duplicados'],
  pros:  ['Buscar {n} empresas de {segment} para outbound', 'Calificar 40 prospectos contra el ICP', 'Armar la lista de llamadas en frío de mañana', 'Comparar hallazgos nuevos con clientes actuales', 'Verificar móviles del lote nuevo'],
  piper: ['Propuesta para el prospecto de 40 puestos', 'Actualizar la plantilla de propuesta del plan Growth', 'Opciones de precios para {co}', 'Paquete de seguimiento de propuesta para {co}', 'Enlace de firma en línea para la propuesta de {co}'],
  mlead: ['Revisar el contenido semanal antes de publicarlo', 'Mover $50/día al anuncio ganador', 'Definir la parrilla de reels de la próxima semana', 'Resumen semanal de marketing para AJ', 'Pedir a Research el ángulo de {segment}'],
  riley: ['Monitoreo matutino: 49 fuentes', 'Monitoreo semanal de precios de la competencia', 'Conseguir 3 datos para el newsletter', 'Brief de tendencias para el líder de ventas', 'Leer 6 reseñas de compradores para ángulos'],
  newt:  ['Redactar el newsletter de septiembre', 'Asuntos A/B para la edición 32', 'Registrar los números de la edición 31', 'Rehacer la secuencia de bienvenida, correo 2', 'Limpiar 40 suscriptores rebotados'],
  gfx:   ['Set de tarjetas de cita para la página de precios', 'Exports de historia + cuadrado, kit de marca', 'Miniatura para el reel de "la regla de las 10am"', 'Portada de carrusel, 3 opciones', 'Redimensionar la creatividad del anuncio a 4:5'],
  ada:   ['Refrescar el set de anuncios fatigado', 'Lanzar 4 variantes de "ansiedad de llamadas en frío"', 'Sacar el reporte diario de gasto', 'Mover $50/día al ganador', 'Excluir clientes actuales de la segmentación'],
  iggy:  ['Escribir el gancho del carrusel', 'Registrar el rendimiento de ganchos en el playbook', 'Programar 3 publicaciones de la semana', 'Responder 14 mensajes directos', 'Recortar el texto del reel de "la regla de las 10am"'],
  vid:   ['Renderizar el reel de "la regla de las 10am", con subtítulos', 'Cortar un teaser de 15 s de la demo', 'Re-renderizar variantes de anuncios en 4:5', 'Pasada de subtítulos al clip del webinar', 'Color + subtítulos al reel del fundador', 'Renderizar el corte demo de 45 s'],
  olead: ['Revisar los contratos y alertas de la semana', 'Dar seguimiento a {n} renovaciones abiertas de proveedores', 'Priorizar los hallazgos de Intel', 'Resumen semanal de operaciones para AJ', 'Preparar las secciones del board pack'],
  scout: ['Comparar la página de precios de la competencia', 'Revisar reseñas G2 de los 3 rivales principales', 'Memo de oportunidad: alza de precios del rival', 'Actualizar el mapa de mercado, Q3', 'Vigilar la página de lanzamiento del rival'],
  comply:['La página de regulación AU cambió, comparando', 'Auditoría de textos de consentimiento en los formularios', 'Revisión de retención de datos, 3 sistemas', 'Checklist trimestral de compliance', 'Revisión del banner de cookies'],
  report:['Board pack semanal, 6 secciones', 'Consolidado mensual de KPIs', 'Reporte de cohortes de churn para el Brain', 'Reporte de SLA de entregas', 'Resumen de actividad de los reps'],
  alead: ['Revisar la posición de caja de la semana', 'Aprobar el pago a contratistas', 'Preparar el paquete de cierre de mes', 'Revisión de tarifas de proveedores', 'Pronóstico de caja, próximas 8 semanas'],
  invo:  ['Emitir {n} facturas de la semana', 'Cobrar 3 facturas vencidas', 'Nota de crédito para {co}', 'Facturar a {co} $840', 'Recordatorio 2 de 3 a {co}'],
  apay:  ['Conciliar los cargos de tarjeta de hoy', 'Auditar la factura #218 del contratista vs contrato', 'Programar los pagos a contratistas', 'Marcar una suscripción duplicada', 'Revisar el nivel del plan del proveedor de SMS'],
  recon: ['Conciliar 14 pagos, 2 marcados', 'Conciliación bancaria de fin de mes', 'Cruzar pagos de Stripe con facturas', 'Aclarar 2 cargos sin conciliar', 'Cuadrar el estado de cuenta de la tarjeta'],
  dlead: ['Revisar 12 proyectos activos por riesgo', 'Resumen semanal de entregas para AJ', 'Replanificar el cronograma de {co}', 'Aprobar la entrega de {co}', 'Asignar personal al proyecto de {co}'],
  qa:    ['QA a la entrega del sitio de {co}', 'Revisar el paquete de reportes de {co} por errores', 'Probar el login del portal del cliente', 'Corregir el set de assets, reglas de marca', 'Pasada de regresión al formulario de reservas'],
  cass:  ['Sincronizar los assets de {co} al portal', 'Organizar la biblioteca de assets de {co}', 'Exportar el set de logos, 4 formatos', 'Archivar los archivos terminados de {co}', 'Etiquetar 60 assets por campaña'],
  dasst: ['Borrador de plantillas sociales de {co}', 'Redimensionar los banners de {co}, 6 tamaños', 'Maquetar la landing page de {co}', 'Preparar la hoja de marca de {co}', 'Diseñar la portada del reporte de {co}'],
  ona:   ['Preparar la llamada de arranque de {co}', 'Checklist de onboarding para {co}', 'Configurar el portal del cliente de {co}', 'Acompañar a {co} en su primer reporte', 'Check-in día 7 con {co}'],
};

// keywords that route a typed task to the right agent inside the chosen department
const KEYS = {
  elead: ['summary', 'template', 'escalate', 'inbox'], cmail: ['client', 'customer', 'reply', 'scope', 'kickoff'],
  imail: ['team', 'internal', 'staff', 'calendar', 'thread'], vmail: ['vendor', 'supplier', 'sla', 'renewal', 'quote'],
  kmail: ['contractor', 'freelance', 'designer', 'developer', 'copywriter'],
  lexi: ['pipeline', 'call list', 'rep', 'review', 'deal'], enzo: ['enrich', 'signup', 'verify', 'data'],
  ilm: ['inbound', 'qualify', 'route', 'website lead', 'discovery'], pros: ['prospect', 'list', 'mine', 'find', 'companies', 'icp'],
  piper: ['proposal', 'pricing', 'seat', 'quote'],
  mlead: ['content plan', 'calendar', 'budget', 'marketing summary', 'line-up'], riley: ['research', 'scan', 'trend', 'stat', 'source'], newt: ['newsletter', 'issue', 'subscriber', 'welcome'],
  gfx: ['design', 'graphic', 'thumbnail', 'image', 'creative', 'banner', 'card', 'cover'], ada: ['ad', 'ads', 'meta', 'campaign', 'spend', 'budget', 'variant'],
  iggy: ['instagram', 'post', 'hook', 'dm', 'story', 'carousel', 'schedule'], vid: ['video', 'reel', 'cut', 'render', 'edit', 'caption', 'clip', 'footage', 'teaser'],
  olead: ['renewal', 'escalate', 'board pack', 'operations summary', 'checklist'], scout: ['intel', 'competitor', 'rival', 'market', 'memo'],
  comply: ['compliance', 'regulation', 'consent', 'privacy', 'retention', 'cookie'], report: ['report', 'kpi', 'board pack', 'roll-up', 'summary'],
  alead: ['cash', 'vendor', 'forecast', 'month-end', 'approve'], invo: ['invoice', 'overdue', 'credit note'],
  apay: ['bill', 'pay', 'payable', 'charge', 'contractor', 'subscription'], recon: ['reconcile', 'bank', 'stripe', 'match', 'statement'],
  dlead: ['risk', 'timeline', 'handover', 'staff', 'summary'],
  qa: ['qa', 'test', 'check', 'proof', 'bug', 'regression'],
  cass: ['asset', 'file', 'portal', 'library', 'export', 'logo'], dasst: ['design', 'mock', 'template', 'banner', 'brand sheet', 'resize'],
  ona: ['onboard', 'kickoff', 'checklist', 'welcome'],
};

// handoff chains — one piece of work passing desk to desk (the multi-agent story)
const CHAINS = [
  [['mlead', 'Definir la parrilla de reels de la próxima semana'], ['riley', 'Investigar ángulos para la parrilla'], ['iggy', 'Escribir los ganchos de la parrilla']],
  [['riley', 'Investigar ángulos de gancho para el próximo reel'], ['iggy', 'Escribir el guion del reel desde la investigación'], ['vid', 'Cortar y renderizar el reel, con subtítulos']],
  [['gfx', 'Creatividad para el nuevo set de anuncios de {segment}'], ['ada', 'Lanzar el set de anuncios de {segment}, 4 variantes']],
  [['pros', 'Armar una lista de prospectos de {segment}'], ['ilm', 'Calificar la lista de {segment}, derivar los calientes'], ['lexi', 'Revisar los leads derivados con los reps']],
  [['enzo', 'Enriquecer los registros nocturnos'], ['ilm', 'Derivar el lote enriquecido a los reps']],
  [['ilm', 'Lead calificado: {co} quiere una cotización'], ['piper', 'Propuesta para {co}']],
  [['piper', 'Propuesta aceptada por {co}'], ['ona', 'Onboarding de {co}: llamada de arranque']],
  [['cmail', 'Solicitud de cambio de alcance de {co}'], ['dlead', 'Replanificar los hitos de {co}']],
  [['dasst', 'Borrador del set de assets de {co}'], ['qa', 'QA al set de assets de {co}'], ['cass', 'Publicar los assets de {co} en el portal']],
  [['scout', 'Cambio de precios del rival detectado, memo'], ['piper', 'Actualizar la tabla de precios de la propuesta']],
  [['invo', 'Emitir las facturas de esta semana'], ['recon', 'Cruzar los pagos con las facturas nuevas']],
  [['report', 'Consolidado mensual de KPIs'], ['alead', 'Sumar los KPIs al paquete de cierre de mes']],
  [['vmail', 'Cotización de proveedor recibida para {co}'], ['apay', 'Revisar la cotización del proveedor contra el presupuesto']],
  [['kmail', 'Consulta de factura del diseñador como contratista'], ['apay', 'Auditar la factura del contratista vs contrato']],
  [['imail', 'El equipo pide los números del Q3'], ['report', 'Reunir los números del Q3']],
];

applyTasks({ POOL, KEYS, CHAINS, SEGMENTS, AGENTS }); // INDUSTRY PROFILE (12 Sep 2026): per-industry demo file; no-op otherwise
function fill(s, v) { return s.replace('{co}', v.co).replace('{n}', v.n).replace('{segment}', v.segment); }
function vars() { return { co: rnd(P.co), n: ri(6, 40), segment: rnd(SEGMENTS) }; }
function timeStr(ts) { // today: «7:13 p. m.» · yesterday: «ayer 7:13 p. m.» · before: «lun 22 sep, 7:13 p. m.» (an old card no longer looks like today's)
  const d = new Date(ts), t = d.toLocaleTimeString('es-PA', { hour: 'numeric', minute: '2-digit' });
  const day = x => { const y = new Date(x); y.setHours(0, 0, 0, 0); return y.getTime(); };
  const k = Math.round((day(Date.now()) - day(ts)) / 864e5);
  return k <= 0 ? t : k === 1 ? 'ayer ' + t : d.toLocaleDateString('es-PA', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + t;
}
function span(ms) { // "4 min" · "1 h 12 min" · "3 h"
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return 'ahora mismo';
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
const agentOf = id => AGENTS.find(a => a.id === id);
const STATE_LABEL = { next: 'Pendientes', doing: 'En curso', waiting: 'En espera', done: 'Listo', sched: 'Programado', scheduled: 'Programado' }; // scheduled (V3.2.1): a task with a date, not yet fired

export function initTasks(ctx) {
  const { R, chatPush, chatHist, feedPush, zoomToApproval, enterFocus, openAgent,
          getFocused, esc, brainWrite, brain, onLive, requestApproval, setStuck, onUsage, resolveApproval: onResolveDemo, decided, settle } = ctx;
  // LIVE mode (served by serve.mjs): the bar routes through Claude, agents produce real
  // deliverables saved as notes in the brain, and tasks persist. Opened as a file it stays demo.
  let live = false;
  const API = '/api';
  const slug = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48); // «Panadería» → «panaderia», not «panader-a»

  const tasks = [];
  let seq = 1;
  const archived = []; // V4.1: { t, at, trashed } newest first — what ARCHIVADAS shows (live: the server's archived tasks too)
  const deleting = new Set(); // sids deleted on this page whose DELETE waits behind DESHACER: the poll must not bring them back
  // V3.5 routines. Live: the server's list (polled). Demo: session-only, fired by this tick.
  const routines = []; let rseq = 1, polling = false, railAgent = null, railExp = false;
  const RT_DEPTS = DEPT_KEYS; // every department has routines (24 Sep 2026)
  const RT_NAMES = PROFILE ? Object.fromEntries(Object.entries(PROFILE.pods).map(([k, v]) => [k, titleCase(v)])) : { emails: 'Emails', fin: 'Accounting', sales: 'Sales', marketing: 'Marketing', ops: 'Operations', delivery: 'Delivery' };
  const rtRefuse = k => `${RT_NAMES[k] || k} todavía no tiene rutinas en esta oficina.`; // every department has them since 24 Sep 2026: only an unknown one lands here
  const deptRoutines = k => routines.filter(r => r.dept === k);
  const agentRoutines = id => routines.filter(r => r.agent === id);
  const nextOf = list => list.filter(r => !r.paused && r.nextAt).sort((a, b) => a.nextAt - b.nextAt)[0];
  const byNext = (a, b) => (a.paused ? Infinity : a.nextAt || Infinity) - (b.paused ? Infinity : b.nextAt || Infinity);
  const doneCount = Object.fromEntries(DEPT_KEYS.map(k => [k, 0]));
  const board = { open: false };
  let dirty = false, lastBadge = 0, lastBar = 0, lastAgo = 0;

  /* ---------- model ---------- */
  function mk(o) {
    const a = agentOf(o.agent);
    const now = Date.now();
    const t = { id: seq++, dept: a.dept, state: 'next', progress: 0, addedAt: now, changedAt: now, ...o };
    tasks.push(t);
    return t;
  }
  const touch = (t, ev) => { t.changedAt = Date.now(); t.last = ev; dirty = true; };
  const agentTasks = (id, st) => tasks.filter(t => t.agent === id && t.state === st);
  const deptTasks = (k, st) => tasks.filter(t => t.dept === k && t.state === st);
  function visibleTitles(id) { return new Set(tasks.filter(t => t.agent === id && t.state !== 'done').map(t => t.title)); }
  function pick(id) {
    const seen = visibleTitles(id);
    for (let i = 0; i < 4; i++) { const t = fill(rnd(POOL[id]), vars()); if (!seen.has(t)) return t; }
    return fill(rnd(POOL[id]), vars());
  }
  // a fresh piece of work for an agent: sometimes the first step of a handoff chain
  function freshTask(id, extra = {}) {
    const starts = CHAINS.filter(c => c[0][0] === id);
    if (starts.length && Math.random() < 0.45) {
      const v = vars();
      const chain = rnd(starts).map(([aid, title]) => [aid, fill(title, v)]);
      return mk({ agent: id, title: chain[0][1], chain, chainI: 0, ...extra });
    }
    return mk({ agent: id, title: pick(id), ...extra });
  }
  function start(t, now) {
    t.state = 'doing'; t.startedAt = now; t.progress = 0; t.running = !!t.srv; t.ready = false; // a server-run task (routine) is never started from here
    t.dur = t.piece ? 40000 + Math.random() * 50000 : 90000 + Math.random() * 150000; // 1.5–4 min: a few completions a minute across the office (a team piece 40–90 s)
    t.pausedAt = null;
    touch(t, 'started');
  }
  function prune(k) {
    const done = tasks.filter(t => t.dept === k && t.state === 'done' && !t.live).sort((a, b) => b.doneAt - a.doneAt);
    for (const t of done.slice(14)) tasks.splice(tasks.indexOf(t), 1);
  }
  function complete(t) {
    t.state = 'done'; t.doneAt = Date.now(); t.progress = 1;
    doneCount[t.dept]++;
    const r = R[t.agent];
    feedPush(r, '✓', 'Listo: ' + t.title);
    if (chatHist[t.agent]) chatPush(t.agent, { who: 'work', i: '✓', text: 'listo — ' + t.title });
    if (t.live) deliver(t); // the real deliverable lands in the agent's chat; the server already wrote the note
    else if (t.piece) { if (R[t.leadId]) { feedPush(R[t.leadId], '📋', `Parte recibida de ${agentOf(t.agent).name}: ${t.title}`); } } // demo: the piece walks back to the lead
    // demo: finished work becomes a note in the Brain — always for tasks you added, a quarter of the rest
    else if (brainWrite && (t.by === 'you' || Math.random() < 0.25)) brainWrite(t.agent, t.title);
    touch(t, 'done');
    if (!t.live && t.routine && t.needsOk && requestApproval) requestApproval(t.agent, `"${t.title}" is ready — send it?`); // demo: a routine that needs the OK asks for it
    if (t.chain && t.chainI < t.chain.length - 1) { // hand the work to the next desk — it appears in their backlog
      const [nid, ntitle] = t.chain[t.chainI + 1];
      const nt = mk({ agent: nid, title: ntitle, chain: t.chain, chainI: t.chainI + 1, from: t.agent });
      touch(nt, 'handoff');
    }
    prune(t.dept);
  }
  function deliver(t, quiet) {
    const a = agentOf(t.agent);
    if (t.piece) { // V3.2 (16 Sep): a teammate's piece — in their own chat, then it walks back to the lead
      const L = agentOf(t.leadId), parent = tasks.find(x => x.id === t.parent);
      chatPush(t.agent, { who: 'file', icon: t.error ? '⚠' : '📄', name: slug(t.title) + '.md', title: t.title, meta: `mi parte · pasada a ${L ? L.name : 'el líder'} · ${timeStr(t.doneAt)}`, content: t.result });
      if (!t.error) chatPush(t.agent, { who: 'agent', text: `Mi parte de "${parent ? parent.title : t.title}" está lista y con ${L ? L.name : 'the lead'}${t.used && t.used.length ? `. Used ${t.used.join(', ')}` : ''}.` });
      feedPush(R[t.agent], '📄', `Parte lista → ${L ? L.name : 'el jefe'}: ${t.title}`);
      if (L && R[L.id]) { feedPush(R[L.id], '📋', `Parte recibida de ${a.name}: ${t.title}`); }
      return;
    }
    if (t.entregables?.length && !t.error && String(t.result || '').length < 1500) { chatPush(t.agent, { who: 'agent', text: t.result, ent: t }); feedPush(R[t.agent], '📄', `Entregada: ${t.title}`); return; } // dejó archivos: lo que dice y, debajo, lo que hizo
    chatPush(t.agent, { who: 'file', ent: t, icon: t.error ? '⚠' : '📄', name: (t.note || slug(t.title)) + '.md', title: t.title,
      meta: `${t.error ? 'no se pudo completar' : t.approved ? 'enviado tras tu visto bueno · guardado en tu cerebro' : 'entregado · guardado en tu cerebro'} · ${timeStr(t.doneAt)}`, content: t.result, sid: t.sid });
    if (quiet) return;
    if (!t.error) chatPush(t.agent, { who: 'agent', text: `Listo — "${t.title}"${t.routine ? ` (rutina, ${t.when}${t.late ? ', se atrasó' : ''})` : ''} está lista arriba${t.team?.members?.length ? ` — el equipo fuimos ${membersText(t)} y yo` : ''}${t.read && t.read.length ? ` (leí ${t.read.slice(0, 3).join(', ')})` : ''}${t.used && t.used.length ? `. Usé ${t.used.join(', ')}` : ''}. Di "revisa: …" y la cambio.` });
    feedPush(R[t.agent], '📄', `Entregada: ${t.title}`);
    if (brain && t.read) for (const n of t.read.slice(0, 2)) brain.readNote(t.agent, n);
  }
  function brainSend(id) { // the Brain drops a fresh job into the agent's backlog
    const t = freshTask(id, { via: 'brain' });
    touch(t, 'added');
    return t;
  }

  /* ---------- seed a believable morning ---------- */
  if (!location.protocol.startsWith('http')) { // only the file-opened demo; the owner's served office shows real work only
    const now = performance.now(), wall = Date.now();
    for (const a of AGENTS) {
      const r = R[a.id];
      { // everyone is mid-task at boot: the first frame must not be a column of "just now · 3%"
        const t = freshTask(a.id);
        start(t, now);
        const k = 0.05 + Math.random() * 0.8;
        t.startedAt = now - t.dur * k;
        t.changedAt = wall - t.dur * k;
      }
      const nNext = a.lead ? ri(1, 2) : ri(0, 2);
      for (let i = 0; i < nNext; i++) {
        const t = mk({ agent: a.id, title: pick(a.id) });
        t.addedAt = t.changedAt = wall - ri(8, 240) * 60000;
        t.last = 'added';
      }
    }
    for (const k of DEPT_KEYS) {
      const ids = AGENTS.filter(a => a.dept === k).map(a => a.id);
      const n = ri(5, 9);
      for (let i = 0; i < n; i++) {
        const id = rnd(ids), at = wall - ri(4, 300) * 60000;
        mk({ agent: id, title: pick(id), state: 'done', doneAt: at, changedAt: at, addedAt: at - ri(20, 90) * 60000, last: 'done' });
      }
      doneCount[k] = n;
    }
  }

  /* ---------- badge rows (far-zoom layer): DOING · NEXT · DONE per pod ---------- */
  // V4.1 (audit 43): the live office counts LISTO from the real list, the same way the card's ENTREGAS REALES does (the demo keeps its running count)
  const doneIn = k => live ? tasks.filter(t => t.dept === k && t.state === 'done' && t.live && !t.piece).length : doneCount[k];
  function rowHTML(k) {
    return `<div class="b-tasks" data-tkrow="${k}" title="Ver ${DEPTS[k].short} en el panel de tareas">
      <span>EN CURSO<b data-tk="${k}-doing">${deptTasks(k, 'doing').length}</b></span>
      <span>PRÓXIMO<b data-tk="${k}-next">${deptTasks(k, 'next').length}</b></span>
      <span>LISTO<b data-tk="${k}-done">${doneIn(k)}</b></span></div>`;
  }
  // V4.1 (audit 30): the row does ONE thing wherever it is — the card on the pod or the docked copy in the chat — it shows
  // that department in the task panel (the panel opens if it was folded). The docked copy used to open the company board.
  function showDept(k) { if (getFocused() !== k) enterFocus(k); setPanelMin(false); filter = 'all'; limit = PAGE; render(true); P_.rows.scrollTop = 0; panel.classList.remove('tp-flash'); void panel.offsetWidth; panel.classList.add('tp-flash'); }
  function syncBadges() {
    for (const k of DEPT_KEYS) {
      const vals = { doing: deptTasks(k, 'doing').length, next: deptTasks(k, 'next').length, done: doneIn(k) };
      for (const [s, n] of Object.entries(vals)) {
        document.querySelectorAll(`[data-tk="${k}-${s}"]`).forEach(b => {
          if (b.textContent !== String(n)) {
            b.textContent = n;
            b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
          }
        });
      }
    }
  }

  /* ---------- the TASK STATUS panel (always on, right side) ---------- */
  const panel = document.getElementById('tpanel');
  const P_ = {
    dd: panel.querySelector('.tp-dd'), ddName: panel.querySelector('.tp-dd .tp-ddn'), ddMarca: panel.querySelector('.tp-dd .tp-marca'),
    menu: panel.querySelector('.tp-menu'), input: panel.querySelector('.tp-in'), add: panel.querySelector('.tp-add'),
    hint: panel.querySelector('.tp-hint'), chips: panel.querySelector('.tp-chips'), rows: panel.querySelector('.tp-rows'),
    scope: panel.querySelector('.tp-scope'),
    rep: panel.querySelector('.tp-rep'), repRow: panel.querySelector('.tp-rep-row'), cad: panel.querySelector('.tp-cad'), at: panel.querySelector('.tp-at'), okc: panel.querySelector('.tp-okc'), next: panel.querySelector('.tp-next'),
    model: panel.querySelector('.tp-model'), effort: panel.querySelector('.tp-effort'),
    bigBtn: panel.querySelector('.tp-big-btn'), team: panel.querySelector('.tp-team'),
  };
  let setPanelMin = () => {};
  { // the panel folds into a tab on the right edge: the office gets the whole width (remembered)
    const head = panel.querySelector('.tp-head');
    const min = document.createElement('button'); min.type = 'button'; min.className = 'tp-min'; min.title = 'Minimizar el panel de tareas'; min.setAttribute('aria-label', 'Minimizar el panel de tareas');
    min.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
    head.appendChild(min);
    const tab = document.createElement('button'); tab.type = 'button'; tab.id = 'tpTab'; tab.title = 'Abrir el panel de tareas (T)'; document.body.appendChild(tab);
    P_.tab = tab;
    const setMin = (on, solo) => { // `solo`: lo pliega o lo devuelve la oficina (no cabe al lado de la vista): ni se recuerda ni mueve el foco de donde estás
      const antes = document.body.classList.contains('tpMin'), dentro = panel.contains(document.activeElement);
      document.body.classList.toggle('tpMin', on); panel.inert = on; /* folded: its controls leave Tab's reach (audit 23) */
      if (solo) { if (on && dentro) document.getElementById('topPanel')?.focus(); return; }
      try { localStorage.setItem('ao.tpMin', on ? '1' : '0'); } catch {}
      if (antes && !on) { panel.tabIndex = -1; panel.focus({ preventScroll: true }); } // entra en el panel, no en la caja: así T lo cierra y las demás teclas siguen valiendo
      else if (on && dentro) document.getElementById('topPanel')?.focus();
    };
    setPanelMin = setMin;
    addEventListener('ao:panel-cede', e => setMin(!!e.detail?.plegar, true));
    min.addEventListener('click', () => setMin(true)); tab.addEventListener('click', () => setMin(false));
    panel.addEventListener('keydown', e => { // con una vista abierta, Esc con el foco dentro lo pliega y devuelve el foco a su botón de la barra
      if (e.key !== 'Escape' || e.defaultPrevented || e.target.closest('.tp-menu, .tp-search') || document.body.classList.contains('tpFlota')) return;
      e.stopPropagation(); setMin(true); document.getElementById('topPanel')?.focus();
    }, true); // en la captura: la caja de escribir corta la tecla antes de que suba
    const pres = () => { for (const b of [P_.rep, P_.team]) b.setAttribute('aria-pressed', b.classList.contains('on')); };
    new MutationObserver(pres).observe(panel.querySelector('.tp-r2'), { attributes: true, attributeFilter: ['class'], subtree: true });
    panel.addEventListener('click', e => { // «Escribir una tarea» (lista vacía) y «Reintentar» (no se pudo leer)
      if (e.target.closest('[data-escribir]')) P_.input.focus(); else if (e.target.closest('[data-releer]')) poll();
    });
    const falla = document.createElement('div'); falla.className = 'tp-falla'; falla.setAttribute('role', 'alert'); falla.hidden = true;
    falla.innerHTML = 'No pude leer las tareas. <button type="button" class="tp-lnk" data-releer>Reintentar</button>'; P_.rows.before(falla);
    const hay = () => { const w = P_.chips.querySelector('.w'); if (w) w.toggleAttribute('data-hay', w.querySelector('b').textContent !== '0'); }; // «En espera» con su punto
    new MutationObserver(hay).observe(P_.chips, { childList: true, subtree: true, characterData: true });
    const frase = x => x.charAt(0) + x.slice(1).toLowerCase(), bajar = sel => { for (const o of sel.options) o.textContent = frase(o.textContent); }; // «SONNET» → «Sonnet»
    for (const sel of [P_.model, P_.effort]) new MutationObserver(() => bajar(sel)).observe(sel, { childList: true });
    const modo = panel.querySelector('.tp-mode');
    new MutationObserver(() => { falla.hidden = !modo.classList.contains('offline'); }).observe(modo, { attributes: true, attributeFilter: ['class'] });
    try { if (localStorage.getItem('ao.tpMin') === '1') { document.body.classList.add('tpMin'); panel.inert = true; } } catch {}
  }
  { // 8 oct 2026: «Lo tuyo hoy · N» — the owner's own tasks for today (and the overdue ones) live in Tareas → Mías, not on a desk; one line here
    // says how many and opens them. Hidden when there are none. Counted from the same list the poll already brings (tareas/dueno.mjs → cuentas).
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tp-mias'; b.hidden = true;
    P_.hint.after(b); P_.mias = b;
    b.addEventListener('click', () => ctx.mias?.lista?.('hoy'));
  }
  function paintMine(list) {
    if (!P_.mias || !MINE_ON) return;
    const n = cuentasMias(list), hoy = n.hoy || 0, venc = n.vencidas || 0;
    P_.mias.hidden = !hoy;
    if (!hoy) return;
    const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, v = venc ? ` · <span class="tp-mias-v">${venc} ${venc === 1 ? 'vencida' : 'vencidas'}</span>` : '';
    P_.mias.innerHTML = `${svg('<rect x="4.5" y="4.5" width="15" height="15" rx="4"/>')}<span>Lo tuyo hoy · <b>${hoy}</b>${v}</span>${svg('<path d="m9 5 7 7-7 7"/>')}`;
    P_.mias.setAttribute('aria-label', `Lo tuyo hoy: ${hoy} ${hoy === 1 ? 'tarea' : 'tareas'}${venc ? `, ${venc} ${venc === 1 ? 'vencida' : 'vencidas'}` : ''}. Abrir Tareas, Mías, Hoy`);
    P_.mias.title = 'Tus tareas de hoy (las haces tú, no un agente) — se abren en Tareas → Mías (H)';
  }
  { // the list's own tools: a search box and «Limpiar listas»
    const bar = document.createElement('div'); bar.className = 'tp-tools';
    bar.innerHTML = '<input class="tp-search" type="search" placeholder="Buscar tareas o agentes…" aria-label="Buscar en las tareas" autocomplete="off"><button type="button" class="tp-clear" hidden>Limpiar listas</button>';
    P_.chips.before(bar);
    P_.tools = bar; P_.search = bar.querySelector('.tp-search'); P_.clear = bar.querySelector('.tp-clear');
    P_.search.addEventListener('input', () => { query = P_.search.value.trim(); render(true); });
    P_.search.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { P_.search.value = ''; query = ''; render(true); P_.search.blur(); } });
    P_.clear.addEventListener('click', () => clearDone());
    P_.rows.addEventListener('click', e => { // V4.4 (G6): «Aprobar todas» — the first click arms it, the second approves every waiting draft in view
      const bt = e.target.closest('[data-batch]');
      if (bt) {
        e.stopPropagation();
        if (bt.dataset.batch === 'arm') { batchArmed = true; render(true); clearTimeout(batchTimer); batchTimer = setTimeout(() => { batchArmed = false; render(true); }, 5000); setTimeout(() => P_.rows.querySelector('[data-batch]')?.focus(), 0); return; }
        batchArmed = false; clearTimeout(batchTimer);
        const ts = scoped().filter(t => t.live && t.sid && !t.piece && t.state === 'waiting');
        for (const t of ts) { toDoing(t); if (decided) decided(t.agent, t.sid, true); }
        post('/tasks/approve-batch', { ids: ts.map(t => t.sid) }).then(j => { const n = j?.approved || 0; say(n ? `Aprobadas ${n}: salen en unos segundos.` : 'No se pudo aprobar: ' + (j?.error || 'sin conexión con la oficina'), n ? '' : 'err'); if (!n) for (const t of ts) backToWaiting(t, 'No se pudo aprobar en lote. Sigue esperando tu visto bueno.'); });
        render(true); return;
      }
      const m = e.target.closest('.tp-more'); if (m) { limit += PAGE; render(true); return; }
      const c = e.target.closest('.tp-lnk[data-clr]'); if (!c) return;
      if (c.dataset.clr === 'q') { P_.search.value = ''; query = ''; } else filter = 'all';
      limit = PAGE; render(true);
    });
    P_.rows.addEventListener('keydown', e => { if (e.target.closest('button')) return; const r = e.target.closest('.tp-row[role="button"]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); r.click(); } });
  }
  // V3.7: the box grows with the text (one line at rest, six at most) and the big editor mirrors it
  const big = document.getElementById('tpBig');
  const B_ = { in: big.querySelector('.tb-in'), dept: big.querySelector('.tb-dept'), marca: big.querySelector('.tb-head .tp-marca'), hint: big.querySelector('.tb-hint'), add: big.querySelector('.tb-add'), close: big.querySelector('.tb-close') };
  function grow() { P_.input.style.height = '30px'; if (!P_.input.value) return; P_.input.style.height = Math.min(118, Math.max(30, P_.input.scrollHeight)) + 'px'; } // empty: one line, even if the placeholder wraps
  function openBig() { B_.in.value = P_.input.value; B_.in.placeholder = P_.input.placeholder; big.classList.add('on'); modal.open(big); mirrorHint(); B_.in.focus(); B_.in.setSelectionRange(B_.in.value.length, B_.in.value.length); }
  function closeBig() { if (!big.classList.contains('on')) return; big.classList.remove('on'); modal.close(big); grow(); if (P_.input.value) P_.input.focus(); }
  function mirrorHint() { B_.hint.innerHTML = P_.hint.innerHTML; B_.hint.className = P_.hint.className.replace('tp-hint', 'tp-hint tb-hint'); }
  // V3.6 (D2): the model menu — Sonnet · Opus · Fable. Shows the office default; change it and it applies to this task (or this routine, with REPEAT on)
  const MODEL_KEYS = [...CLAVES_LOCAL], normModel = s => normClave(s, MODEL_KEYS); // the same array for the calendar and the task's detail: the cloud office fills it with its own (24 dic 2026)
  let officeModel = DEFAULT_MODEL, modelTouched = false, nubeModelos = null;
  const paintModels = () => { P_.model.innerHTML = (nubeModelos ? [''] : []).concat(MODEL_KEYS).map(k => `<option value="${k}">${(k ? modelName(k) : 'Habitual').toUpperCase()}</option>`).join(''); P_.model.value = officeModel; };
  paintModels();
  // in the cloud each agent has its own model (Ajustes → Modelos): '' = «el de siempre», and Muse Spark or Claude can be picked just for this task
  function modelosDeLaNube(keys) { nubeModelos = keys.slice(); MODEL_KEYS.splice(0, MODEL_KEYS.length, ...keys); officeModel = ''; modelTouched = false; paintModels(); }
  P_.model.addEventListener('change', () => { modelTouched = P_.model.value !== officeModel; P_.model.classList.toggle('set', modelTouched); updateHint(); });
  P_.model.addEventListener('keydown', e => e.stopPropagation());
  function setOfficeModel(k) { officeModel = normModel(k) || DEFAULT_MODEL; if (!modelTouched) P_.model.value = officeModel; }
  const chosenModel = () => (modelTouched ? P_.model.value : null);
  function resetModel() { modelTouched = false; P_.model.value = officeModel; P_.model.classList.remove('set'); resetEffort(); }
  const modelBit = t => t.modelUsed ? ` · ${modelName(t.modelUsed)}${t.effortUsed ? ' ' + t.effortUsed : ''}${t.modelFrom && t.modelFrom !== 'office' ? ' (' + FROM_TEXT[t.modelFrom] + ')' : ''}` : '';
  // V3.6.1: the EFFORT menu beside the model — AUTO (the model's own; Opus = high) · Low · Medium · High · Extra high · Max. Same precedence as the model.
  let officeEffort = '', effortTouched = false;
  P_.effort.innerHTML = `<option value="">AUTO</option>` + EFFORT_KEYS.map(k => `<option value="${k}">${EFFORT_NAME[k].toUpperCase()}</option>`).join('');
  P_.effort.value = officeEffort;
  P_.effort.addEventListener('change', () => { effortTouched = P_.effort.value !== officeEffort; P_.effort.classList.toggle('set', effortTouched); updateHint(); });
  P_.effort.addEventListener('keydown', e => e.stopPropagation());
  function setOfficeEffort(k) { officeEffort = normEffort(k) || ''; if (!effortTouched) P_.effort.value = officeEffort; }
  const chosenEffort = () => (effortTouched ? (P_.effort.value || 'auto') : null); // 'auto' = the owner chose the model's own over the office's
  const effortSend = () => { const e = chosenEffort(); return e && e !== 'auto' ? e : undefined; };
  function resetEffort() { effortTouched = false; P_.effort.value = officeEffort; P_.effort.classList.remove('set'); }
  const effortUsedFor = (mdl) => effortFor({ task: effortSend(), office: chosenEffort() === 'auto' ? '' : officeEffort, model: mdl }); // what a demo card will show
  const pickBit = (forWhat) => { // the hint's "Opus · High for this task"
    const bits = []; if (modelTouched) bits.push(modelName(P_.model.value)); if (effortTouched) bits.push(effortName(P_.effort.value || ''));
    return bits.length ? ` · <b>${bits.join(' · ')}</b> para esta ${forWhat}` : '';
  };
  // the REPEAT picker (B1): cadence + time; "needs my OK" defaults on (D1)
  let repeat = false;
  P_.cad.innerHTML = [['weekdays', 'Cada día hábil'], ['daily', 'Todos los días'], ['mon', 'lunes'], ['tue', 'martes'], ['wed', 'miércoles'], ['thu', 'jueves'], ['fri', 'viernes'], ['sat', 'sábados'], ['sun', 'domingos'], ['hourly', 'Cada hora, 9–5, días hábiles']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  P_.rep.setAttribute('aria-pressed', 'false'); P_.team.setAttribute('aria-pressed', 'false'); // V4.1 (audit 93): the toggles say whether they are on
  P_.rep.addEventListener('click', () => { repeat = !repeat; P_.rep.classList.toggle('on', repeat); P_.rep.setAttribute('aria-pressed', repeat); P_.repRow.hidden = !repeat; updateHint(); if (repeat) P_.input.focus(); });
  P_.cad.addEventListener('change', () => { P_.at.disabled = P_.cad.value === 'hourly'; updateHint(); });
  P_.at.addEventListener('change', updateHint);
  [P_.cad, P_.at, P_.okc].forEach(el => el.addEventListener('keydown', e => e.stopPropagation()));
  const routineIntent = text => repeat ? { when: fromPicker(P_.cad.value, P_.at.value), text, picker: true } : parseWhen(text);
  // V3.2 (16 Sep) Agent Teams: the TEAM toggle — the department lead splits the task across its desks, they work at once, the lead writes the final
  let teamOn = false, teamsCfg = { enabled: true, max: 4 };
  const teamIntent = text => /\b(as a team|team up|team this|get the (whole )?team|the (whole )?team (on|to|should|can)|with the team|(spawn|use|get) (\d+|two|three|four|five|a few|some) teammates?|\d+ teammates|split (it|this|the work) (up|across|between)|teammates|team:|whole department)\b/i.test(text);
  const asTeam = text => teamsCfg.enabled && (teamOn || teamIntent(text));
  const leadOf = k => AGENTS.find(x => x.dept === k && x.lead) || AGENTS.filter(x => x.dept === k)[0];
  P_.team.addEventListener('click', () => { teamOn = !teamOn; P_.team.classList.toggle('on', teamOn); P_.team.setAttribute('aria-pressed', teamOn); updateHint(); if (teamOn) P_.input.focus(); });
  function resetTeam() { teamOn = false; P_.team.classList.remove('on'); P_.team.setAttribute('aria-pressed', 'false'); }
  const teamBit = t => t.team?.members?.length ? ` · <span class="tp-team-chip">TEAM ${t.team.members.length + 1}</span>` : t.piece ? ' · <span class="tp-team-chip">PIECE</span>' : '';
  const membersText = t => (t.team?.members || []).map(id => agentOf(id)?.name || id).join(', ');
  let dept = 'marketing', filter = 'all';
  let mine = false; // 8 oct 2026: «Para mí» in the department menu — what is typed is the owner's own task (Tareas → Mías), no desk takes it
  let aPersona = null; // 26 oct 2026: «Para mí» can also be a person of the team (an account of the platform): the task is hers, and shows in her Mías
  const MINE_ON = !!(ctx.mias && ctx.mias.create);
  // V4.1 (audit 92): the department menu is a real menu — aria-expanded, ↑ ↓ Home End to move, Enter to pick, Esc or Tab to leave
  P_.dd.type = 'button'; P_.dd.setAttribute('aria-haspopup', 'menu'); P_.dd.setAttribute('aria-expanded', 'false'); P_.dd.setAttribute('aria-controls', 'tpMenu');
  P_.menu.id = 'tpMenu'; P_.menu.setAttribute('role', 'menu'); P_.menu.setAttribute('aria-label', 'Departamento de la tarea');
  P_.menu.innerHTML = (MINE_ON ? '<button type="button" role="menuitemradio" aria-checked="false" tabindex="-1" data-k="yo" class="tp-yo-item"><span class="dot tp-yo-dot"></span>PARA MÍ</button>' : '') + DEPT_KEYS.map(k => `<button type="button" role="menuitemradio" aria-checked="false" tabindex="-1" data-k="${k}">${fichaDepto(k)}<span>${esc(DEPTS[k].name)}</span></button>`).join('');
  const menuItems = () => [...P_.menu.querySelectorAll('button')];
  let nombresVistos = '';
  /** El nombre del dueño llega después de pintar el menú (applyDeptos): se vuelve a poner al abrirlo y al refrescar. */
  function renombrar() {
    const n = DEPT_KEYS.map(k => DEPTS[k].name).join('|'); if (n === nombresVistos) return; nombresVistos = n;
    for (const k of DEPT_KEYS) P_.menu.querySelector(`[data-k="${k}"] > span:last-child`).textContent = DEPTS[k].name;
    if (!mine) setDept(dept);
  }
  function menuOpen(on, focusWhich) {
    renombrar();
    P_.menu.classList.toggle('on', on); P_.dd.setAttribute('aria-expanded', on);
    if (!on) return;
    const on_ = mine ? (aPersona ? 'p:' + aPersona : 'yo') : dept, items = menuItems(), cur = items.findIndex(b => b.dataset.k === on_);
    items.forEach(b => b.setAttribute('aria-checked', b.dataset.k === on_));
    (items[focusWhich === 'last' ? items.length - 1 : cur >= 0 ? cur : 0]).focus();
  }
  P_.menu.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { if (b.dataset.k === 'yo') setMine(); else setDept(b.dataset.k); menuOpen(false); P_.input.focus(); }));
  // 26 oct 2026: the people of the team (accounts of the platform and Ajustes → Equipo) join the menu under «PARA MÍ»
  P_.menu.addEventListener('click', e => { const b = e.target.closest('button[data-k^="p:"]'); if (!b) return; setMine(b.dataset.k.slice(2)); menuOpen(false); P_.input.focus(); });
  async function cargarPersonas() {
    if (!MINE_ON) return;
    let j; try { j = await (await fetch(API + '/team')).json(); } catch { return; }
    const yoN = globalThis.AO_NUBE?.yo?.()?.nombre, otros = (j.people || []).filter(p => p && p.name && p.name !== 'Tú' && p.name !== yoN);
    P_.menu.querySelectorAll('button[data-k^="p:"]').forEach(b => b.remove());
    const ref = P_.menu.querySelector('.tp-yo-item');
    for (const p of otros.slice().reverse()) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', 'false'); b.tabIndex = -1; b.dataset.k = 'p:' + p.name; b.className = 'tp-yo-item'; b.innerHTML = '<span class="dot tp-yo-dot"></span>'; b.append(`${p.name}${p.usuario && p.rol === 'admin' ? ' (admin)' : ''}`); ref?.after(b); }
  }
  cargarPersonas(); addEventListener('ao:yo', cargarPersonas);
  P_.dd.addEventListener('click', (e) => { e.stopPropagation(); menuOpen(!P_.menu.classList.contains('on')); });
  P_.dd.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); menuOpen(true, e.key === 'ArrowUp' ? 'last' : null); } });
  P_.menu.addEventListener('keydown', e => {
    e.stopPropagation();
    const items = menuItems(), i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); menuOpen(false); P_.dd.focus(); }
    else if (e.key === 'Tab') menuOpen(false);
  });
  document.addEventListener('click', () => { if (P_.menu.classList.contains('on')) menuOpen(false); });
  /** El símbolo del departamento en el botón y en el editor grande; lo que es de una persona lleva su punto morado. */
  function marcar(k) { P_.ddMarca.innerHTML = B_.marca.innerHTML = fichaDepto(k) || '<span class="dot tp-yo-dot"></span>'; }
  function setMine(persona = null) { // 8 oct 2026: «Para mí» — no router, agent, model, effort, REPETIR or team: a task of yours, like Tareas → Mías · 26 oct 2026: or of a person of the team
    mine = true; aPersona = persona || null; panel.classList.add('tp-yo');
    if (repeat) P_.rep.click(); if (teamOn) resetTeam();
    const quien = aPersona ? aPersona.slice(0, 16).toUpperCase() : 'PARA MÍ';
    P_.ddName.textContent = quien; marcar('');
    P_.dd.setAttribute('aria-label', `Para quién: ${aPersona ? aPersona : 'para mí'}. Cambiar`); P_.dd.title = 'Elige para quién es (↓ abre la lista)';
    B_.dept.textContent = quien;
    P_.input.placeholder = aPersona ? `Algo para ${aPersona}… («para el viernes», «!alta»)` : 'Algo tuyo… («para el viernes», «!alta»)'; P_.input.setAttribute('aria-label', aPersona ? `Nueva tarea para ${aPersona}: Enter se la asigna; le sale en su lista de Mías` : 'Nueva tarea tuya: Enter la apunta en Tareas → Mías; «para el viernes» le pone fecha');
    updateHint();
  }
  function setDept(k) {
    dept = k; mine = false; aPersona = null; panel.classList.remove('tp-yo');
    P_.ddName.textContent = DEPTS[k].short;
    marcar(k);
    P_.dd.setAttribute('aria-label', `Departamento: ${DEPTS[k].name}. Cambiar`); P_.dd.title = 'Elige el departamento de la tarea (↓ abre la lista)';
    B_.dept.textContent = DEPTS[k].name.toUpperCase();
    P_.input.placeholder = `Nueva tarea para ${DEPTS[k].short.charAt(0) + DEPTS[k].short.slice(1).toLowerCase()}…`; P_.input.setAttribute('aria-label', `Nueva tarea para ${DEPTS[k].name}`);
    updateHint();
  }
  // routing: keywords → the right agent in the chosen dept; fallback = the dept lead (or first agent)
  function route(k, title) {
    const low = title.toLowerCase();
    const pool = AGENTS.filter(x => x.dept === k);
    let best = pool.find(x => x.lead) || pool[0], bestN = 0;
    for (const a of pool) {
      const n = (KEYS[a.id] || []).filter(w => low.includes(w)).length;
      if (n > bestN) { bestN = n; best = a; }
    }
    return { agent: best, matched: bestN > 0 };
  }
  function updateHint() {
    grow();
    const text = P_.input.value.trim();
    if (!text) { P_.hint.innerHTML = ''; P_.hint.classList.remove('on'); return; }
    if (mine) { // 8 oct 2026: what it understood, and where it goes
      const r = leerRapida(text), bits = [];
      if (r.limite) bits.push('para el ' + fechaMia(r.limite)); else if (r.at) bits.push('para el ' + fechaMia(r.at));
      if (r.prioridad) bits.push('prioridad ' + r.prioridad); if (r.etiquetas?.length) bits.push(r.etiquetas.map(e => '#' + e).join(' '));
      P_.hint.innerHTML = `<span class="tp-av tp-yo-av">☐</span><span>Tuya${bits.length ? ' · ' + esc(bits.join(' · ')) : ''} · va a <b>Tareas → Mías</b>; ningún agente la toca</span>`;
      P_.hint.className = 'tp-hint on'; return;
    }
    const rt = routineIntent(text);
    if (rt) { // a routine in the making: say the schedule back before Add is pressed
      if (!RT_DEPTS.includes(dept)) { P_.hint.innerHTML = `<span class="tp-amber">${esc(rtRefuse(dept))}</span>`; P_.hint.className = 'tp-hint on'; return; }
      const { agent: ra } = route(dept, rt.text || text);
      const need = rt.needsDay ? '¿qué día? di "cada lunes …"' : rt.needsTime ? '¿a qué hora? agrega "a las 8"' : null;
      P_.hint.innerHTML = `<span class="tp-av" style="border-color:${DEPTS[ra.dept].chip};background:${DEPTS[ra.dept].chip}55">⏱</span>Rutina · <b>${esc(describe(rt.when) || 'cada semana')}</b>` +
        (need ? ` · <span class="tp-amber">${need}</span>` : live ? ' · Claude elige al agente cuando presionas Agregar' : ` · va a <b>${ra.name}</b>`) + (rt.guessed ? ` · "${esc(rt.guessWord)}" tomado como ${rt.when.at}` : '');
      P_.hint.innerHTML += pickBit('routine');
      P_.hint.className = 'tp-hint on'; return;
    }
    if (asTeam(text)) { // a team in the making: the lead, and how many desks
      const L = leadOf(dept), chip = DEPTS[dept].chip;
      P_.hint.innerHTML = `<span class="tp-av" style="border-color:${chip};background:${chip}55">⚑</span>Equipo · <b>${L.name}</b> lo reparte en hasta ${teamsCfg.max} escritorios, trabajan al mismo tiempo, el lead escribe el final` + pickBit('task');
      P_.hint.className = 'tp-hint on'; return;
    }
    const { agent: a, matched } = route(dept, text);
    const busy = agentTasks(a.id, 'doing').length > 0 || R[a.id].state === 'stuck';
    const chip = DEPTS[a.dept].chip;
    P_.hint.innerHTML = `<span class="tp-av" style="border-color:${chip};background:${chip}55">${a.name[0]}</span>` +
      (live ? `Probablemente <b>${a.name}</b> · Claude lo confirma cuando presionas Agregar`
            : `Va a <b>${a.name}</b> · ${busy ? 'empieza después de su trabajo actual' : 'empieza de inmediato'}${matched ? '' : ' · cuenta más y elijo un especialista'}`) +
      pickBit('task');
    P_.hint.className = 'tp-hint on';
  }
  P_.input.addEventListener('input', () => { panel.querySelector('.tp-cmd').classList.toggle('typing', !!P_.input.value); grow(); updateHint(); });
  P_.input.addEventListener('blur', () => { if (!P_.input.value) panel.querySelector('.tp-cmd').classList.remove('typing'); });
  P_.input.addEventListener('keydown', (e) => { // Enter adds, Shift+Enter is a new line, ⌘⇧E opens the big editor
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
    else if (e.key === 'Escape') P_.input.blur();
    else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'e') { e.preventDefault(); openBig(); }
  });
  P_.add.addEventListener('click', submit);
  P_.bigBtn.addEventListener('click', openBig);
  B_.in.addEventListener('input', () => { P_.input.value = B_.in.value; P_.input.dispatchEvent(new Event('input', { bubbles: true })); mirrorHint(); });
  B_.in.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } else if (e.key === 'Escape') closeBig(); });
  B_.add.addEventListener('click', submit);
  B_.close.addEventListener('click', closeBig);
  big.addEventListener('click', (e) => { if (e.target === big) closeBig(); });
  const SEE_SCHED = '<button type="button" class="tp-lnk" data-f="sched">Ver en PROGRAMADAS</button>';
  function flashChip(f) { const c = P_.chips.querySelector(`.tp-chip[data-f="${f}"]`); if (c) { c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); } }
  P_.hint.addEventListener('click', e => { const m = e.target.closest('.tp-lnk[data-mias]'); if (m) { ctx.mias?.lista?.(m.dataset.mias); return; } const b = e.target.closest('.tp-lnk[data-f]'); if (b) { filter = b.dataset.f; limit = PAGE; render(true); } });
  function soltarHint(ms) { const h = P_.hint.innerHTML; setTimeout(() => { if (P_.hint.innerHTML === h) updateHint(); }, ms); } // un aviso viejo no borra el que salió después
  function say(html, cls) { P_.hint.innerHTML = html; P_.hint.className = 'tp-hint on' + (cls ? ' ' + cls : ''); grow(); if (big.classList.contains('on')) mirrorHint(); }
  const fechaMia = v => { const d = typeof v === 'number' ? new Date(v) : new Date(String(v).length > 10 ? v : v + 'T12:00'); return d.toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' }) + (typeof v === 'number' || String(v).length > 10 ? ' a las ' + d.toTimeString().slice(0, 5) : ''); };
  async function submitMine(raw) { // 8 oct 2026: «Para mí» → POST /api/tareas/mias (the same as the field of Tareas → Mías)
    const r = leerRapida(raw); if (!r.texto) { say('Escribe qué tienes que hacer.', 'amber'); return; }
    P_.input.value = ''; P_.input.disabled = true; P_.add.disabled = true; say('Apuntando…', 'busy');
    const etiquetas = [];
    for (const n of r.etiquetas || []) { try { const j = await (await fetch(API + '/tareas/etiquetas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nombre: n }) })).json(); if (j.etiqueta) etiquetas.push(j.etiqueta.id); } catch {} }
    const res = await ctx.mias.create({ title: r.texto.charAt(0).toUpperCase() + r.texto.slice(1), ...(r.prioridad ? { prioridad: r.prioridad } : {}), ...(limiteMio(r) ? { limite: limiteMio(r) } : {}), ...(etiquetas.length ? { etiquetas } : {}), ...(aPersona ? { persona: aPersona } : {}) });
    P_.input.disabled = false; P_.add.disabled = false;
    if (!res.ok) { P_.input.value = raw; say(esc(res.error), 'amber'); return; }
    const lim = res.task.limite;
    say(aPersona ? `<span>Asignada a ${esc(res.task.person || aPersona)}: <b>${esc(res.task.title)}</b>${lim ? ' · para el ' + esc(fechaMia(lim)) : ''} · <button type="button" class="tp-lnk" data-mias="delegadas">seguirla en Tareas → Mías → Delegadas</button></span>` : `<span>Apuntada para ti: <b>${esc(res.task.title)}</b>${lim ? ' · para el ' + esc(fechaMia(lim)) : ''} · <button type="button" class="tp-lnk" data-mias="${lim ? 'todas' : 'bandeja'}">verla en Tareas → Mías</button></span>`); // one span: the hint is a flex row
    P_.input.blur(); poll();
  }
  async function submit() {
    suyo = performance.now() + 2500; // lo que agregas se ve al instante aunque el ratón haya quedado sobre la lista
    let title = P_.input.value.trim().replace(/[.!]+$/, '');
    if (!title) return;
    big.classList.remove('on');
    if (mine) { await submitMine(title); return; }
    title = title.charAt(0).toUpperCase() + title.slice(1);
    const rt = routineIntent(title);
    if (rt) { await submitRoutine(rt, title); return; }
    const once = !repeat && parseOnce(title); // «el viernes a las 10 publica…» is ONE task for that date (it used to become a weekly routine)
    if (once && once.past) { say('Esa hora de hoy ya pasó. Di otra hora, o quítala para que se haga ya.', 'amber'); return; }
    if (once) {
      const text = once.text.charAt(0).toUpperCase() + once.text.slice(1);
      P_.input.value = ''; P_.input.disabled = true; P_.add.disabled = true; say(`Programando para ${new Date(once.at).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}…`, 'busy');
      const r = await createScheduled({ dept, text, at: once.at, model: chosenModel() });
      P_.input.disabled = false; P_.add.disabled = false;
      if (!r.ok) { P_.input.value = title; say(esc(r.error), 'amber'); return; }
      say(`Programada: <b>${esc(r.task.title)}</b> — ${new Date(once.at).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${once.guessed ? ' (a las 9:00; di una hora para cambiarla)' : ''}. Está en el calendario (P).`);
      render(true); return;
    }
    if (live) {
      const text = title, k = dept;
      P_.input.value = ''; P_.input.disabled = true; P_.add.disabled = true;
      const team = asTeam(text);
      say(team ? `Pasando por Claude — <b>${leadOf(k).name}</b> lo está leyendo para el equipo…` : `Pasando por Claude — ${DEPTS[k].name.toLowerCase()} lo está leyendo…`, 'busy');
      try {
        const mdl = chosenModel();
        const r = await fetch(API + '/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: k, text, model: mdl || undefined, effort: effortSend(), team: team || undefined }) });
        if (!r.ok) throw new Error((await r.json()).error || r.statusText);
        const st = await r.json();
        const t = mk({ agent: st.agent, title: st.title, text: st.text, plan: st.plan, why: st.why, by: 'you', live: true, srv: true, sid: st.id, model: st.model, modelUsed: st.model || officeModel, modelFrom: st.model ? 'task' : 'office', effort: st.effort,
          team: st.team ? { lead: st.team.lead, members: [] } : undefined });
        resetModel(); resetTeam();
        touch(t, 'added');
        say(st.team ? `Agregado — <b>${agentOf(t.agent).name}</b> lo tiene y lo está repartiendo en el equipo` : `Agregado — <b>${agentOf(t.agent).name}</b> lo tiene${st.why ? ' · ' + esc(st.why) : ''}`);
        setTimeout(() => { if (!P_.input.value) P_.hint.classList.remove('on'); }, 7000);
      } catch (e) {
        say(`No se agregó: ${esc(e.message)}. Tu texto sigue en la caja — inténtalo de nuevo.`, 'err'); // no pretend card: a live office shows only real work
        P_.input.value = text;
      }
      P_.input.disabled = false; P_.add.disabled = false; P_.input.blur(); // hand the keys back to the office
      return;
    }
    if (asTeam(title)) { // demo: the lead + two or three desks, all at once, the lead finishes when the pieces are in
      const t = addTeamDemo(dept, title);
      const mdl = chosenModel(); t.modelUsed = mdl || officeModel; t.modelFrom = mdl ? 'task' : 'office'; const ef = effortUsedFor(t.modelUsed); t.effortUsed = ef.effort || ''; t.effortFrom = ef.from;
      resetModel(); resetTeam(); P_.input.value = ''; updateHint();
      say(`Agregado — <b>${agentOf(t.agent).name}</b> lo tiene con ${esc(membersText(t))}.`); soltarHint(3200); P_.input.blur();
      return;
    }
    const { agent: a } = route(dept, title);
    const t = addTask(a.id, title, 'you');
    if (t) { const mdl = chosenModel(); t.modelUsed = mdl || officeModel; t.modelFrom = mdl ? 'task' : 'office'; const ef = effortUsedFor(t.modelUsed); t.effortUsed = ef.effort || ''; t.effortFrom = ef.from; }
    resetModel();
    P_.input.value = ''; updateHint();
    if (t) { say(`Agregado — <b>${a.name}</b> lo tiene.`); soltarHint(2600); P_.input.blur(); }
    else say(`<b>${a.name}</b> ya tiene cinco en cola — deja que termine una primero.`);
  }
  /* ---------- V3.2 (16 Sep) demo teams: the same moves on a timer ---------- */
  function addTeamDemo(k, title) {
    const L = leadOf(k), others = AGENTS.filter(x => x.dept === k && !x.lead).sort(() => Math.random() - 0.5);
    const picks = others.slice(0, Math.max(2, Math.min(3, teamsCfg.max - 1, others.length)));
    const t = mk({ agent: L.id, title, by: 'you', team: { lead: L.id, members: picks.map(p => p.id) }, teamHold: true });
    touch(t, 'added'); feedPush(R[L.id], '⚑', `Tarea en equipo: ${title} — ${picks.map(p => agentOf(p.id).name).join(', ')}`);
    for (const p of picks) {
      const c = mk({ agent: p.id, title: `${title} — ${(p.role || 'their').replace(/ Agent$/i, '').toLowerCase()} part`, by: 'team', piece: true, parent: t.id, leadId: L.id, from: L.id });
      touch(c, 'handoff'); feedPush(R[p.id], '📋', `Parte del equipo de ${L.name}: ${c.title}`);
    }
    return t;
  }
  /* ---------- V3.5 routines: set one from the bar ---------- */
  async function submitRoutine(rt, raw) {
    const k = dept;
    if (!RT_DEPTS.includes(k)) { say(`<span class="tp-amber">${esc(rtRefuse(k))}</span>`, 'err'); return; }
    if (rt.needsDay) { say('¿Qué día? Di "cada lunes …" o "lun y jue …".', 'err'); return; }
    if (rt.needsTime) { say('¿A qué hora? Agrega "a las 8" o "a las 17:30", o presiona REPETIR y elige una.', 'err'); return; }
    const text = (rt.text || raw).trim().replace(/[.!]+$/, '');
    if (!text) { say('¿Qué debe pasar? La frase tiene hora pero no tarea.', 'err'); return; }
    if (live) {
      P_.input.disabled = true; P_.add.disabled = true;
      say('Programando la rutina — Claude está eligiendo al agente…', 'busy');
      try {
        const r = await fetch(API + '/routines', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: k, text, when: rt.when, needsOk: rt.picker ? P_.okc.checked : undefined, model: chosenModel() || undefined, effort: effortSend() }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
        setRoutines([...routines.filter(x => x.id !== j.routine.id), j.routine]);
        const a = agentOf(j.routine.agent);
        say(`Rutina programada — <b>${a.name}</b> · ${esc(j.routine.desc)} · próxima ${esc(untilText(j.routine.nextAt))}${j.routine.needsOk ? ' · en espera de tu visto bueno' : ' · solo lectura'}${j.guessed ? ` · tomé «${esc(j.guessed)}» como las ${j.routine.when.at}` : ''} ${SEE_SCHED}`);
        P_.input.value = ''; resetModel(); feedPush(R[a.id], '⏱', `Rutina nueva: ${j.routine.title} (${j.routine.desc})`);
        render(true); flashChip('sched'); poll();
      } catch (e) { say(`No se pudo programar (${esc(e.message)}).`, 'err'); }
      P_.input.disabled = false; P_.add.disabled = false; P_.input.blur();
      return;
    }
    const { agent: a } = route(k, text);
    const r = addRoutine(k, a.id, text, rt.when, rt.picker ? P_.okc.checked : guessOk(text));
    r.model = chosenModel() || undefined; r.effort = effortSend(); resetModel();
    P_.input.value = ''; say(`Rutina programada — <b>${a.name}</b> · ${esc(r.desc)} · próxima ${esc(untilText(r.nextAt))}${r.needsOk ? ' · en espera de tu visto bueno' : ' · solo lectura'} ${SEE_SCHED}`);
    feedPush(R[a.id], '⏱', `Rutina nueva: ${r.title} (${r.desc})`); render(true); flashChip('sched'); P_.input.blur(); // 7 oct 2026: the hint (with «Ver en PROGRAMADAS») stays until you type again, as in the live office — wiping it after 5 s took the link away from a slow hand (and from CI)
  }
  function guessOk(text) { const t = text.toLowerCase(); return /\b(send|reply|chase|nudge|remind|post|publish|pay|book|draft|message|email)\b/.test(t) || !/\b(list|summari[sz]e|triage|tell me|what|report|match|reconcile|qualify|review|check|read|find|flag|count)\b/.test(t); }
  function addRoutine(k, agentId, text, when, needsOk) { // demo: session-only
    const title = (text.charAt(0).toUpperCase() + text.slice(1)).replace(/[.!]+$/, '').slice(0, 90);
    const r = { id: 'r' + rseq++, dept: k, agent: agentId, title, text, when, desc: describe(when), needsOk: !!needsOk, paused: false, nextAt: nextRun(when), lastAt: null, runs: 0, live: false };
    routines.push(r); dirty = true; if (railAgent === agentId) railFor(agentId);
    return r;
  }
  function setRoutines(list) { routines.length = 0; for (const r of list) routines.push({ ...r, live: true }); dirty = true; if (railAgent) railFor(railAgent); }
  function fireDemo(r, manual) {
    const t = addTask(r.agent, r.title, 'routine');
    if (t) { t.routine = r.id; t.when = r.desc; t.needsOk = r.needsOk; t.modelUsed = r.model || officeModel; t.modelFrom = r.model ? 'routine' : 'office'; feedPush(R[r.agent], '⏱', `Routine${manual ? ' (run now)' : ''}: ${r.title}`); }
    r.lastAt = Date.now(); r.runs++; r.nextAt = nextRun(r.when);
  }
  const ensayoPide = new Map(); // VAN-05: rid → cuándo se pulsó «Ensayar» la primera vez (el segundo toque, dentro de 20 s, lo hace)
  async function rtEnsayo(rid, boton) { // primero dice qué haría y lo que suele costar; solo el segundo toque lo ejecuta
    const r = routines.find(x => x.id === rid); if (!r) return;
    const antes = ensayoPide.get(rid);
    if (!antes || Date.now() - antes > 20000) {
      const p = await rtAct(rid, 'ensayo-previa');
      if (!p || !p.ok) { say(`No se pudo: ${esc(p && p.error)}`, 'amber'); return; }
      ensayoPide.set(rid, Date.now());
      if (boton) { boton.dataset.lab = boton.dataset.lab || boton.textContent; boton.textContent = 'ENSAYAR · TOCA OTRA VEZ'; setTimeout(() => { if (boton.dataset.lab) boton.textContent = boton.dataset.lab; }, 20000); }
      say(`${esc(p.previa.texto)} El ensayo NO envía nada: toca otra vez para hacerlo.`, 'amber');
      return;
    }
    ensayoPide.delete(rid);
    if (boton && boton.dataset.lab) boton.textContent = boton.dataset.lab;
    const res = await rtAct(rid, 'ensayo');
    if (res && res.ok === false) { say(`No se pudo: ${esc(res.error)}`, 'amber'); return; }
    say('Ensayo en marcha: lo verás como una entrega marcada ENSAYO. De ella no sale nada y no se puede aprobar.');
  }
  async function rtActAsk(rid, act, boton = null) { // from the panel and the chat rail: deleting a routine is asked first (the calendar asks on its own), and a failure is said
    const r = routines.find(x => x.id === rid); if (!r) return;
    if (act === 'ensayo') return rtEnsayo(rid, boton); // VAN-05
    if (act === 'delete') { // plan T0: no confirm() — it goes when the toast closes, and DESHACER keeps it (the calendar does the same)
      offerUndo(`Rutina eliminada: «${esc(short(r.title))}». Las tareas que ya hizo se quedan.`, { undo: () => true, commit: () => rtAct(rid, 'delete').then(res => { if (res && !res.ok) say(`No se pudo: ${esc(res.error)}`, 'amber'); }) });
      return;
    }
    const res = await rtAct(rid, act); if (res && !res.ok) say(`No se pudo: ${esc(res.error)}`, 'amber');
  }
  async function rtAct(rid, act) { // RUN NOW · PAUSE · RESUME · DELETE · ENSAYO (VAN-05) — from a SCHEDULED row, a board card or the rail strip
    const r = routines.find(x => x.id === rid); if (!r) return;
    if ((act === 'ensayo' || act === 'ensayo-previa') && !live) return { ok: false, error: 'el ensayo necesita la oficina abierta (npm start)' }; // VAN-05: la demo no tiene servidor
    if (act === 'ensayo-previa') { // VAN-05: «¿qué haría hoy?» — gratis, no llama a ningún modelo
      try { const j = await fetch(`${API}/routines/${encodeURIComponent(rid)}/ensayo`).then(x => x.json()); return j && !j.error ? { ok: true, previa: j } : { ok: false, error: (j && j.error) || 'no se pudo leer' }; }
      catch { return { ok: false, error: 'sin conexión con la oficina' }; }
    }
    if (live) {
      let err = null;
      if (act === 'delete') { try { const res = await fetch(`${API}/routines/${rid}`, { method: 'DELETE' }); if (!res.ok) err = (await res.json().catch(() => ({}))).error || res.statusText; } catch (e) { err = 'sin conexión con la oficina'; } }
      else { const j = await post(`/routines/${rid}/${act}`); if (!j || j.error) err = (j && j.error) || 'sin conexión con la oficina'; else if ((act === 'run' || act === 'ensayo') && j.task) reconcile(j.task); }
      if (!err && act === 'run') { feedPush(R[r.agent], '⏱', `Ejecutar ahora: ${r.title}`); }
      if (!err && act === 'ensayo') { feedPush(R[r.agent], '🎭', `Ensayo (no envía nada): ${r.title}`); }
      await poll(); return err ? { ok: false, error: err } : { ok: true };
    }
    if (act === 'delete') routines.splice(routines.indexOf(r), 1);
    else if (act === 'pause') { r.paused = true; r.nextAt = null; }
    else if (act === 'resume') { r.paused = false; r.nextAt = nextRun(r.when); }
    else if (act === 'run') fireDemo(r, true);
    dirty = true; if (railAgent) railFor(railAgent);
  }
  const post = (p, b) => fetch(API + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }).then(async r => { const j = await r.json().catch(() => ({})); return r.ok ? j : { ...j, error: j.error || r.statusText || 'error' }; }).catch(e => { console.warn('office:', e.message); return null; }); // a 4xx/5xx comes back as { error }
  function railFor(id) { // C2: the ROUTINES strip in the agent's rail — click to open, RUN NOW / PAUSE / DELETE per routine
    railAgent = id;
    const el = document.getElementById('mRt'); if (!el) return;
    const mine = agentRoutines(id).sort(byNext);
    el.hidden = !mine.length; if (!mine.length) { el.innerHTML = ''; return; }
    const n = nextOf(mine);
    el.className = 'mrt' + (railExp ? ' exp' : '');
    el.innerHTML = `<div class="mrt-h"><span>⏱ ${mine.length} rutina${mine.length > 1 ? 's' : ''}${n ? ' · próxima <b>' + esc(untilText(n.nextAt)) + '</b>' : ' · todas en pausa'}</span><span class="car">▸</span></div>
      <div class="mrt-l">${mine.map(r => `<div class="mrt-r" data-rid="${r.id}"><span>${esc(r.title)}</span><small>${esc(r.desc)} · ${modelName(r.model || officeModel)} · ${r.paused ? 'paused' : 'next ' + esc(untilText(r.nextAt))} · ${r.needsOk ? 'en espera de tu visto bueno' : 'solo lectura'}</small>
        <div class="tp-act"><button class="run" data-act="run">EJECUTAR AHORA</button><button data-act="ensayo" title="Hace lo que haría, pero nada sale: ni enviar, ni publicar, ni pagar">ENSAYAR</button><button data-act="${r.paused ? 'resume' : 'pause'}">${r.paused ? 'REANUDAR' : 'PAUSAR'}</button><button data-act="delete">ELIMINAR</button></div></div>`).join('')}</div>`;
    el.querySelector('.mrt-h').addEventListener('click', () => { railExp = !railExp; el.classList.toggle('exp', railExp); });
    el.querySelectorAll('.tp-act button').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); rtActAsk(b.closest('[data-rid]').dataset.rid, b.dataset.act, b); }));
  }
  /* ---------- V3.5 live: the page keeps up with a server that runs things on its own ---------- */
  let pollN = 0, usageDue = true, lastTasksText = '', sameN = 0, sinLista = false, lista0 = null; // sinLista: en el teléfono la primera lista se pide al verse algo de escritorio · lista0: la que acaba de llegar en la primera carga (el primer sondeo la usa: no se pide dos veces)
  // Entrega R (1 ene 2027): en el teléfono este panel está escondido y la versión móvil ya pide lo suyo (src/movil/datos.js): aquí no se pregunta hasta que se vea una vista de escritorio (mv-esc) o se salga del teléfono
  const soloTelefono = () => { const b = document.body.classList; return (b.contains('movil') || document.documentElement.classList.contains('mv-tel')) && !b.contains('mv-esc'); };
  async function pollUsage(force) { // V3.6: the plan's gauge — every 30 s, and after every run
    try { const u = await fetch(API + '/usage' + (force ? '?refresh=1' : '')).then(r => r.json()); if (onUsage) onUsage(u); } catch {}
  }
  async function poll() {
    if (!live || polling || sinLista) return; polling = true; renombrar();
    if (usageDue || ++pollN % 5 === 0) { usageDue = false; pollUsage(); }
    try {
      // Auditoría 1 oct 2026 (INF-04): the light list (archived tasks without their work), revalidated by ETag — when nothing
      // changed the browser gets a 304 and the same text, and the page skips the whole reconcile
      const [rl, tt] = await Promise.all([fetch(API + '/routines').then(r => r.json()), lista0 !== null ? [lista0, lista0 = null][0] : fetch(API + '/tasks?light=1').then(r => { if (!r.ok) throw new Error('tasks ' + r.status); return r.text(); })]);
      if (Array.isArray(rl.routines)) setRoutines(rl.routines);
      const same = tt === lastTasksText && ++sameN % 5 !== 0; lastTasksText = tt; if (!same) sameN = 0; // still a full pass every 30 s
      const tl = same ? null : JSON.parse(tt);
      if (Array.isArray(tl)) {
        paintMine(tl); // 8 oct 2026
        for (const st of tl) reconcile(st);
        const keep = new Set(tl.filter(x => !x.archived && agentOf(x.agent)).map(x => x.id)), arch = new Map(tl.filter(x => x.archived).map(x => [x.id, x]));
        for (let i = tasks.length - 1; i >= 0; i--) { const t = tasks[i]; if (t.live && t.sid && !t.piece && !keep.has(t.sid) && t.state !== 'doing') { tasks.splice(i, 1); dirty = true; if (detail.current() === t) detail.close(); if (arch.has(t.sid) && !archived.some(x => x.t.sid === t.sid)) archived.unshift({ t, at: arch.get(t.sid).archivedAt || Date.now() }); } }
        for (let i = archived.length - 1; i >= 0; i--) { const sid = archived[i].t.sid; if (sid && keep.has(sid)) { archived.splice(i, 1); dirty = true; } }
        for (const st of tl) { const t = tasks.find(x => x.live && x.sid === st.id); if (t && (t.state === 'next' || t.state === 'scheduled') && st.state === t.state && (t.agent !== st.agent || t.title !== st.title) && agentOf(st.agent)) { Object.assign(t, { agent: st.agent, dept: agentOf(st.agent).dept, title: st.title, text: st.text }); dirty = true; } }
      }
      if (calendar) calendar.refresh();
      detail.refresh();
      if (pollFails >= 3) setOffline(false);
      pollFails = 0;
    } catch (e) { console.warn('office poll:', e.message); if (++pollFails === 3) setOffline(true); }
    polling = false;
  }
  let pollFails = 0;
  function setOffline(off) { // the server went away (closed window, crash): say so instead of a green LIVE that lies
    const mode = panel.querySelector('.tp-mode'); if (!mode) return;
    mode.classList.toggle('live', !off); mode.classList.toggle('offline', off);
    mode.textContent = off ? 'SIN CONEXIÓN' : mode.dataset.on || 'LIVE · CLAUDE';
    if (off) say('Se perdió la conexión con la oficina. ¿Cerraste la ventana del servidor? Vuelve a abrir el iniciador.', 'err');
    else say('Conexión recuperada.');
  }
  const EXTRA = ['preview', 'risk', 'approvals', 'review', 'vote', 'voteReason', 'editedDraft', 'read', 'cost', 'guard', 'heldForOk', 'draft', 'person', 'handoff', 'comments', 'example', 'prioridad', 'etiquetas', 'limite', 'estimacion', 'proyecto', 'pasos', 'bloqueadaPor']; // V4.4: what the detail shows (G, D) · plan T1: the task's organisation (the calendar, the bar from the real steps)
  const extraOf = st => Object.fromEntries(EXTRA.filter(k => !['cost', 'guard', 'heldForOk', 'draft'].includes(k)).map(k => [k, st[k]])); // one list with apply() (it used to be copied here by hand)
  const fromServer = st => ({ ...extraOf(st), id: seq++, dept: agentOf(st.agent).dept, agent: st.agent, title: st.title, text: st.text, plan: st.plan, state: st.state, progress: 1, live: true, srv: true, sid: st.id,
    addedAt: st.addedAt, doneAt: st.doneAt, changedAt: st.doneAt || st.addedAt, result: st.result, read: st.read || [], note: st.note, entregables: st.entregables, tools: st.tools || [], used: st.used || [], error: !!st.error, approved: !!st.approved, routine: st.routine, when: st.when, due: st.due, late: !!st.late, guard: st.guard, heldForOk: !!st.heldForOk, cost: st.cost, last: 'done' }); // due: which routine run it was (the calendar marks past runs by it)
  function reconcile(st) { // a server task the page did not start (a routine firing, a catch-up, an approval finishing) → the same cards, the same moves
    if (!agentOf(st.agent) || st.archived || deleting.has(st.id)) return;
    let t = tasks.find(x => x.live && x.sid === st.id);
    if (!t) {
      t = mk({ agent: st.agent, title: st.title, text: st.text, plan: st.plan, by: st.by === 'routine' ? 'routine' : 'you', live: true, srv: true, sid: st.id,
        routine: st.routine, when: st.when, late: !!st.late, due: st.due, needsOk: !!st.needsOk, addedAt: st.addedAt, changedAt: st.addedAt, last: 'added',
        model: st.model, modelUsed: st.modelUsed || st.model || undefined, modelFrom: st.modelFrom || (st.model ? 'task' : undefined), effort: st.effort, effortUsed: st.effortUsed, effortFrom: st.effortFrom });
      if (st.state === 'scheduled') { t.state = 'scheduled'; t.dueAt = st.dueAt; t.needsOk = !!st.needsOk; }
      else if (st.state !== 'done') { if (st.routine) feedPush(R[t.agent], '⏱', `Rutina en marcha: ${t.title}${t.late ? ' (atrasada — tocaba a las ' + timeStr(t.due) + ')' : ''}`); else if (st.dueAt) feedPush(R[t.agent], '⏱', `Tarea programada en marcha: ${t.title}`); }
      touch(t, 'added');
    }
    apply(t, st);
  }
  function copyResult(t, st) { t.result = st.result; t.error = !!st.error; t.read = st.read || []; t.note = st.note; t.entregables = st.entregables; t.tools = st.tools || []; t.used = st.used || []; t.draft = st.draft; t.approved = !!st.approved; t.guard = st.guard; t.heldForOk = !!st.heldForOk; t.cost = st.cost; if (st.modelUsed) { t.modelUsed = st.modelUsed; t.modelFrom = st.modelFrom; t.effortUsed = st.effortUsed || ''; t.effortFrom = st.effortFrom; } }
  // V3.2 (16 Sep): the server's team state → piece cards on the teammates' desks, notes as 💬, the lead's members list
  const seenNotes = new Set();
  function syncTeam(t, st, quiet) {
    const tm = st.team; if (!tm) return;
    const pieces = tm.pieces || [];
    t.team = { lead: tm.lead, members: pieces.map(p => p.agent).filter(id => id !== tm.lead), why: tm.why };
    for (const p of pieces) {
      if (!agentOf(p.agent)) continue;
      const sid = `${st.id}:${p.agent}`;
      let c = tasks.find(x => x.live && x.sid === sid);
      if (!c) {
        c = mk({ agent: p.agent, title: p.title, text: p.text, by: 'team', live: true, srv: true, sid, piece: true, parent: t.id, leadId: tm.lead, from: tm.lead, addedAt: tm.plannedAt || Date.now(), changedAt: tm.plannedAt || Date.now(), last: 'handoff', running: true });
        if (!quiet) { feedPush(R[p.agent], '📋', `Parte del equipo de ${agentOf(tm.lead).name}: ${p.title}`); }
        touch(c, 'handoff');
      }
      if (p.state === 'doing' && c.state !== 'doing') { c.state = 'doing'; c.startedAt = performance.now() - Math.max(0, Date.now() - (p.startedAt || Date.now())); c.progress = 0; c.running = true; c.ready = false; c.changedAt = p.startedAt || Date.now(); touch(c, 'started'); }
      else if (p.state === 'done' && c.state !== 'done') {
        c.result = p.result; c.error = !!p.error; c.tools = p.tools || []; c.used = p.used || []; c.read = p.read || []; c.ready = true; c.running = true;
        if (quiet) { c.state = 'done'; c.doneAt = p.doneAt || Date.now(); c.changedAt = c.doneAt; c.progress = 1; c.last = 'done'; }
        else { complete(c); c.doneAt = p.doneAt || c.doneAt; c.changedAt = c.doneAt; }
      }
    }
    for (const m of tm.messages || []) { // a note one teammate left another (or the lead)
      const key = `${st.id}:${m.from}:${m.to}:${m.at}`; if (seenNotes.has(key)) continue; seenNotes.add(key);
      if (quiet) continue;
      const to = m.to === 'lead' ? tm.lead : m.to, toName = agentOf(to)?.name || m.to;
      if (R[m.from]) { feedPush(R[m.from], '💬', `Nota para ${toName}: ${m.text}`); chatPush(m.from, { who: 'work', i: '💬', text: `nota para ${toName}: ${m.text}` }); }
      if (R[to]) { feedPush(R[to], '📨', `Nota de ${agentOf(m.from)?.name || m.from}: ${m.text}`); chatPush(to, { who: 'work', i: '📨', text: `nota de ${agentOf(m.from)?.name || m.from}: ${m.text}` }); }
    }
  }
  function apply(t, st) {
    if (st.team) syncTeam(t, st);
    for (const k of EXTRA) if (JSON.stringify(t[k]) !== JSON.stringify(st[k])) { t[k] = st[k]; dirty = true; }
    { const q = JSON.stringify([st.queue || null, st.retryAt || null, st.attempts || 0, st.lastError || '']); if (t.qsig !== q) { t.qsig = q; t.queue = st.queue; t.retryAt = st.retryAt; t.attempts = st.attempts || 0; t.lastError = st.lastError; dirty = true; } } // V4.4 (B1, B5)
    if (st.state === 'next' && t.state === 'doing') { t.state = 'next'; t.running = false; t.progress = 0; t.addedAt = st.addedAt || Date.now(); touch(t, 'added'); } // V4.4 (B1): a failed run waits for its retry
    if (st.state === 'scheduled') { if (t.state !== 'scheduled') { t.state = 'scheduled'; t.dueAt = st.dueAt; touch(t, 'scheduled'); } else if (t.dueAt !== st.dueAt || t.title !== st.title || t.text !== st.text) { Object.assign(t, { dueAt: st.dueAt, title: st.title, text: st.text }); dirty = true; } return; }
    if (t.state === 'scheduled' && st.state !== 'scheduled') { t.state = 'next'; t.addedAt = st.addedAt || Date.now(); t.late = !!st.late; t.due = st.due; touch(t, 'added'); feedPush(R[t.agent], '⏱', `Tarea programada en marcha: ${t.title}${t.late ? ' (atrasada)' : ''}`); if (calendar) calendar.refresh(); }
    if (st.state === 'doing' && st.externo?.url && t.hilo !== st.externo.url) { t.hilo = st.externo.url; if (chatHist[t.agent]) chatPush(t.agent, { who: 'agent', text: `Voy con «${t.title}». Se lo pasé a mi Claude y ya abrió un hilo: [Ver el hilo](${t.hilo}). Te aviso aquí cuando termine.` }); } // 30 dic 2026: cada agente con su Claude
    if (st.state === 'doing' && t.state !== 'doing') {
      t.state = 'doing'; t.startedAt = performance.now() - Math.max(0, Date.now() - (st.startedAt || Date.now())); t.progress = 0; t.pausedAt = null; t.running = true; t.ready = false; t.srv = true; t.changedAt = st.startedAt || Date.now(); touch(t, 'started');
    } else if (st.state === 'waiting' && t.draftAt !== st.waitingAt) { // a new draft is waiting for the OK (the first, or a rework after REJECT)
      copyResult(t, st); t.state = 'waiting'; t.draftAt = st.waitingAt; t.ask = st.ask; t.changedAt = st.waitingAt || Date.now(); t.running = true; touch(t, 'waiting');
      askApproval(t);
    } else if (st.state === 'done' && t.state !== 'done') {
      copyResult(t, st); t.ready = true; t.running = true; usageDue = true;
      complete(t); t.doneAt = st.doneAt || t.doneAt; t.changedAt = t.doneAt; // straight to done here (the tick skips a stuck agent): the chat card, the note, the graph
      if (brain && !t.error) fetch(API + '/brain').then(r => r.json()).then(g => brain.setGraph(g)).catch(() => {});
    }
  }
  function askApproval(t) { // D1: the draft lands in the chat with APPROVE / REJECT and the agent stands and waves
    chatPush(t.agent, { who: 'file', ent: t, icon: '📝', name: slug(t.title) + '.md', title: t.title, meta: `borrador · espera tu visto bueno · ${timeStr(t.changedAt)}`, content: t.draft || t.result, sid: t.sid });
    chatPush(t.agent, { who: 'appr', text: t.ask || `"${t.title}" está lista — aprueba para enviarla, rechaza para decirme qué cambiar.`, pending: true, live: true, sid: t.sid }); // V4.1: the card knows its draft
    feedPush(R[t.agent], '⏸', `En espera de tu visto bueno: ${t.title}`);
    if (setStuck) setStuck(t.agent, t.ask, t.sid);
  }
  // V4.1 (24 Sep 2026): every decision names its draft (sid). Two drafts from one agent are two cards, and each button acts on its own.
  const waitingFor = (agentId, sid) => tasks.find(x => x.live && !x.piece && x.agent === agentId && x.state === 'waiting' && (!sid || x.sid === sid));
  const backToWaiting = (t, text) => { t.state = 'waiting'; t.running = true; touch(t, 'waiting'); chatPush(t.agent, { who: 'agent', text }); askApproval(t); }; // an answer and a fresh card, not a card stuck «doing» forever
  function resolveLive(agentId, approved, sid) { // APPROVE on a live draft (REJECT opens the note on the card: rejectLive)
    const t = waitingFor(agentId, sid); if (!t || !approved) return false;
    toDoing(t); chatPush(agentId, { who: 'agent', text: '✓ Aprobado — enviándolo ahora. Llega aquí cuando esté listo.' });
    if (decided) decided(agentId, t.sid, true);
    post(`/tasks/${t.sid}/approve`).then(j => {
      if (!j || j.error) return backToWaiting(t, `No se pudo aprobar: ${(j && j.error) || 'sin conexión con la oficina'}. Sigue esperando tu visto bueno.`);
      if (j.sendAt) offerUndo(`Aprobado: «${esc(short(t.title))}» sale en ${j.undoSeconds} s.`, { ms: Math.max(4000, j.sendAt - Date.now() - 500), undo: () => post(`/tasks/${t.sid}/undo`).then(r => { if (r && r.ok) backToWaiting(t, '↶ Deshecho: no se envió nada. Sigue esperando tu visto bueno.'); else chatPush(t.agent, { who: 'agent', text: 'Ya no se pudo deshacer: el envío había empezado.' }); }) }); // V4.4 (G7): «Deshacer envío»
    });
    return true;
  }
  function rejectLive(agentId, sid, feedback) {
    const t = waitingFor(agentId, sid); if (!t) return false;
    toDoing(t); chatPush(agentId, { who: 'agent', text: 'En eso — lo rehago con tu nota. Vuelve aquí para tu visto bueno.' });
    if (decided) decided(agentId, t.sid, false);
    post(`/tasks/${t.sid}/reject`, { feedback }).then(j => { if (!j || j.error) backToWaiting(t, `No se pudo devolver: ${(j && j.error) || 'sin conexión con la oficina'}. Sigue esperando tu visto bueno.`); });
    return true;
  }
  function toDoing(t) { t.state = 'doing'; t.startedAt = performance.now(); t.progress = 0; t.pausedAt = null; t.running = true; t.ready = false; t.srv = true; touch(t, 'started'); }
  function revise(agentId, feedback) { // "revise: …" in chat re-runs that agent's last live deliverable
    const t = [...tasks].reverse().find(x => x.live && x.agent === agentId && x.state === 'done' && !x.error);
    if (!t) return false;
    toDoing(t); t.result = ''; t.draftAt = undefined;
    post(`/tasks/${t.sid}/revise`, { feedback }).then(j => { if (!j || j.error) { t.state = 'done'; t.error = true; t.result = 'No se pudo revisar: ' + ((j && j.error) || 'sin conexión con la oficina'); touch(t, 'done'); dirty = true; } }); // the server reworks it; the poll brings it back
    return true;
  }
  async function connect() {
    if (!location.protocol.startsWith('http')) return;
    try {
      const h = await (await fetch(API + '/health')).json();
      if (!h.ok) return;
      live = true; if (h.nube && Array.isArray(h.models)) modelosDeLaNube(h.models); else setOfficeModel(h.model); setOfficeEffort(h.effort);
      if (h.teams) { teamsCfg = { enabled: h.teams.enabled !== false, max: h.teams.max || 4 }; P_.team.hidden = !teamsCfg.enabled; }
      const mode = panel.querySelector('.tp-mode');
      if (mode) { mode.hidden = false; mode.textContent = mode.dataset.on = 'LIVE · ' + (h.backend === 'anthropic-sdk' ? 'CLAUDE API' : 'CLAUDE'); mode.classList.add('live'); mode.title = `${h.name} · ${h.backend} · ${modelName(h.model)} by default · brain: ${h.brain}`; }
      if (brain) { try { brain.setGraph(await (await fetch(API + '/brain')).json()); } catch {} }
      // la primera carga pide la lista LIGERA (antes: la entera y enseguida la ligera): de lo archivado el panel solo enseña título, agente y cuándo; su trabajo llega al devolverlo a la lista (unarchive)
      const primera = async () => { polling = true; try { const tt = await (await fetch(API + '/tasks?light=1')).text(); sembrar(JSON.parse(tt)); lista0 = tt; } finally { polling = false; } };
      const sembrar = list => {
      for (const st of list) {
        if (!agentOf(st.agent)) continue;
        if (st.archived) { archived.push({ t: fromServer(st), at: st.archivedAt || st.doneAt || st.addedAt || 0 }); continue; } // out of the list and the chats (it used to come back on every load): in ARCHIVADAS

        if (st.state === 'done') {
          const t = mk({ agent: st.agent, title: st.title, text: st.text, plan: st.plan, by: 'you', live: true, sid: st.id, state: 'done',
            doneAt: st.doneAt, changedAt: st.doneAt, addedAt: st.addedAt, result: st.result, read: st.read, note: st.note, entregables: st.entregables, tools: st.tools || [], used: st.used || [], error: !!st.error, guard: st.guard, heldForOk: !!st.heldForOk, cost: st.cost, last: 'done',
            routine: st.routine, when: st.when, due: st.due, late: !!st.late, approved: !!st.approved }); // V4.2: a routine's run stays one — the calendar marks the past by it
          if (st.team) syncTeam(t, st, true);
          deliver(t, true); // quiet: the file card stays in the chat's history; no «Listo» line, feed item or brain spark on every page load
        } else reconcile(st); // next, doing (the server may be running it), waiting for your OK, scheduled for a date — pick it up again
      }
      archived.sort((a, b) => b.at - a.at);
      dirty = true;
      };
      sinLista = soloTelefono(); if (!sinLista) await primera();
      if (onLive) onLive(h);
      await poll();
      const sondear = async () => { if (document.hidden || soloTelefono()) return; if (!sinLista) return poll(); if (polling) return; try { await primera(); sinLista = false; await poll(); } catch (e) { console.warn('office poll:', e.message); } };
      // se abre una vista de escritorio en el teléfono, o la ventana crece: se pone al día en el acto
      let tel = soloTelefono(); new MutationObserver(() => { const t = soloTelefono(); if (t !== tel) { tel = t; sondear(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      setInterval(sondear, 6000); addEventListener('visibilitychange', sondear); addEventListener('ao:cambio', e => { if (e.detail?.area === 'tareas') sondear(); }); // en la nube otra persona cambió tareas o rutinas: el aviso adelanta el sondeo (nube.js); local, nunca llega // a hidden tab stops asking; back in view it catches up at once // V3.5: routines fire on the server's clock — the page keeps up
    } catch (e) { console.warn('office server not reachable — running offline:', e.message); }
  }
  connect();
  function addTask(agentId, title, by = 'you') {
    if (agentTasks(agentId, 'next').length >= 5) return null;
    const t = mk({ agent: agentId, title, by });
    touch(t, 'added');
    return t;
  }
  // chips: filters with live counts
  const CHIPS = [['all', 'Todas'], ['sched', 'Programadas'], ['next', 'Pendientes'], ['doing', 'En curso'], ['waiting', 'En espera'], ['done', 'Listas'], ['error', 'Con error'], ['archived', 'Archivadas']];
  function chipsHTML() {
    const scope = scoped();
    const cnt = st => st === 'all' ? scope.length : st === 'sched' ? scopedRoutines().length + scope.filter(t => t.state === 'scheduled').length : st === 'error' ? scope.filter(t => t.state === 'done' && t.error).length : st === 'archived' ? scopedArchived().length : scope.filter(t => t.state === st).length;
    return CHIPS.filter(([st]) => !(st === 'error' || st === 'archived') || cnt(st) || filter === st).map(([st, lab]) => `<button type="button" class="tp-chip${filter === st ? ' on' : ''}${st === 'waiting' ? ' w' : ''}${st === 'error' ? ' e' : ''}${st === 'archived' ? ' x' : ''}" data-f="${st}" aria-pressed="${filter === st}">${lab}<b>${cnt(st)}</b></button>`).join('');
  }
  P_.chips.addEventListener('click', (e) => { const b = e.target.closest('.tp-chip'); if (!b) return; filter = b.dataset.f; limit = PAGE; render(true); });
  let query = '';
  function scoped() {
    const f = getFocused();
    const fold = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const q = fold(query);
    return tasks.filter(t => (!f || f === 'brain' || t.dept === f) && (!q || fold(t.title + ' ' + (t.text || '') + ' ' + (agentOf(t.agent)?.name || '')).includes(q)));
  }
  function scopedRoutines() { const f = getFocused(); return (f && f !== 'brain') ? deptRoutines(f) : routines.slice(); }
  let pedidosArch = false; // la lista ligera no trae el pedido de lo archivado: se pide UNA vez, al buscar en ARCHIVADAS
  function scopedArchived() {
    const f = getFocused(), fold = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), q = fold(query);
    if (q && live && filter === 'archived' && !pedidosArch) { pedidosArch = true; fetch(API + '/tasks').then(r => r.json()).then(l => { const m = new Map(l.map(s => [s.id, s.text])); for (const e of archived) if (e.t.sid && !e.t.text) e.t.text = m.get(e.t.sid); render(true); }).catch(() => { pedidosArch = false; }); }
    return archived.filter(e => (!f || f === 'brain' || e.t.dept === f) && (!q || fold(e.t.title + ' ' + (e.t.text || '') + ' ' + (agentOf(e.t.agent)?.name || '')).includes(q)));
  }
  function rowHTMLx(e) { // an ARCHIVED row: what it was, who, when it left the list, and the way back
    const t = e.t, a = agentOf(t.agent);
    return `<div class="tp-row archived" data-xid="${esc(String(t.sid || t.id))}" data-dept="${t.dept}">
      <i class="tp-pt arch" title="Archivada"></i><span class="tp-st arch">Archivada</span>
      <div class="tp-body"><div class="tp-t">${esc(t.title)}</div><div class="tp-m">${a ? a.name + ' · ' + DEPTS[t.dept].short + ' · ' : ''}archivada ${timeStr(e.at)}${t.error ? ' · <span class="tp-amber">con error</span>' : ''}${e.trashed ? ' · su nota está en la papelera' : ''}</div>
      <div class="tp-act"><button type="button" data-act="unarchive">Devolver a la lista</button></div></div></div>`;
  }
  const PAGE = 60; let limit = PAGE; // V4.1: the list says when it shows only part, and shows more on request
  function emptyHTML() { // V4.1: an empty list says why — the filter, the search, or truly nothing
    const f = getFocused(), where = (f && f !== 'brain') ? ` en ${esc(DEPTS[f].name)}` : '';
    const lab = (CHIPS.find(c => c[0] === filter) || [, ''])[1];
    if (query) return `<div class="tp-empty">Nada coincide con «${esc(query)}»${filter !== 'all' ? ` en ${esc(lab)}` : ''}${where}.<button type="button" class="tp-lnk" data-clr="q">Borrar la búsqueda</button></div>`;
    if (filter === 'archived') return `<div class="tp-empty">No hay tareas archivadas${where}.</div>`;
    if (filter !== 'all') return `<div class="tp-empty">Nada en «${esc(lab)}»${where} por ahora.<button type="button" class="tp-lnk" data-clr="f">Ver todas</button></div>`;
    return `<div class="tp-empty">Nada por aquí${where}.<button type="button" class="tp-lnk" data-escribir>Escribir una tarea</button></div>`;
  }
  // V4.1: the list holds still while the mouse is on it (moved in the last 6 s) — it used to reorder under the cursor and a click opened
  // another task. The owner's own actions still show at once, and a row with the keyboard focus keeps it across a redraw.
  let hoverList = false, lastMove = 0, listStale = false, forceList = false, suyo = 0;
  P_.rows.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hoverList = true; lastMove = performance.now(); } });
  P_.rows.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { hoverList = true; lastMove = performance.now(); } });
  P_.rows.addEventListener('pointerleave', () => { hoverList = false; });
  const holdList = () => !forceList && performance.now() > suyo && hoverList && performance.now() - lastMove < 6000;
  let batchArmed = false, batchTimer = 0;
  const retryWhy = m => /usage limit|limit reached|429|rate/i.test(m) ? 'límite de uso de Claude' : /took longer|timed? ?out/i.test(m) ? 'tardó demasiado; ahora con más tiempo' : /network|ECONN|ENOTFOUND|socket|fetch failed/i.test(m) ? 'fallo de red' : /overloaded|50\d|529/i.test(m) ? 'Claude estaba saturado' : 'fallo pasajero';
  function metaFor(t) {
    const a = agentOf(t.agent), now = Date.now();
    const f = getFocused();
    const nc = t.comments?.length || 0, frase = x => x.charAt(0) + x.slice(1).toLowerCase(), nom = esc(frase(a.name)); // los nombres, en caja normal
    const who = (t.person ? `${esc(t.person)} · ` : '') + ((f && f !== 'brain') ? nom : `${nom} · ${esc(frase(DEPTS[t.dept].short))}`) + (nc ? ` · ${nc} ${nc === 1 ? 'comentario' : 'comentarios'}` : '');
    switch (t.state) {
      case 'next': {
        const src = t.piece ? `parte del equipo de ${agentOf(t.leadId)?.name || 'el líder'}` : t.routine ? `rutina · ${t.when}${t.late ? ' · <span class="tp-late">atrasada · tocaba a las ' + timeStr(t.due) + '</span>' : ''}` : t.by === 'you' ? 'la pediste tú' : t.by === 'sub' ? 'vía Dimitri' : t.last === 'handoff' && t.from ? `de ${agentOf(t.from).name}` : t.revised ? 'devuelta para revisar' : 'del Cerebro';
        const w = now - t.addedAt;
        const q = t.retryAt && t.retryAt > now ? ` · <span class="tp-retry">reintento ${t.attempts || 1} a las ${timeStr(t.retryAt)}${t.lastError ? ' (' + esc(retryWhy(t.lastError)) + ')' : ''}</span>`
          : t.queue && t.queue.why !== 'turno' ? ` · <span class="tp-queue">${t.queue.why === 'agente' ? `espera a que ${esc(a.name)} termine lo suyo` : t.queue.why === 'bloqueada' ? 'bloqueada: espera otra tarea' : t.queue.why === 'claude' ? 'espera a que se conecte su Claude' : t.queue.why === 'persona' ? 'la tiene una persona' : t.queue.why === 'presupuesto' ? 'el presupuesto del mes se acabó' : t.queue.why === 'reintento' ? 'espera su reintento' : `turno ${t.queue.pos}: todos los agentes que pueden trabajar a la vez están ocupados`}</span>` : ''; // V4.4 (B5): why it waits
        return `${who} · ${w < 60000 ? 'recién agregada' : 'en espera ' + span(w)}${q} · ${src}${teamBit(t)}${modelBit(t)}`;
      }
      case 'doing': return `${who}${t.live ? (t.approved === undefined && t.draftAt ? ' · enviando con Claude' : t.team?.members?.length ? ' · liderando el equipo con Claude' : ' · trabajando con Claude') : t.agent === 'vid' ? ' · renderizando' : t.teamHold ? ' · esperando las partes' : ''}${t.routine ? ' · rutina' : ''}${teamBit(t)}${modelBit(t)}`;
      case 'waiting': return `<span class="tp-amber">Espera tu OK hace ${span(now - t.changedAt)}</span> · ${who}${t.routine ? ' · borrador de rutina' : ''}${teamBit(t)}${modelBit(t)}`;
      case 'scheduled': return `${who} · se ejecuta ${esc(untilText(t.dueAt))} · ${new Date(t.dueAt).toLocaleDateString('es-PA', { weekday: 'short', day: 'numeric', month: 'short' })} ${timeStr(t.dueAt)}${t.needsOk ? ' · en espera de tu visto bueno' : ''}${teamBit(t)}${modelBit(t)}`;
      case 'done': return `${who} · lista ${timeStr(t.doneAt)}${t.approved ? (t.live ? ' · enviada tras tu visto bueno' : ' · aprobada') : ''}${t.late ? ' · <span class="tp-late">se atrasó</span>' : ''}${teamBit(t)}${modelBit(t)}${t.live ? (t.error ? ' · <span class="tp-amber">con error</span>' : ' · <span class="tp-res">ver resultado</span>') : ''}`;
    }
    return who;
  }
  function rowHTMLp(t) {
    const pct = Math.round(t.progress * 100);
    const pal = t.state === 'done' && t.error ? 'Con error' : STATE_LABEL[t.state], pt = `<i class="tp-pt ${t.state}${t.error ? ' error' : ''}" title="${pal}"></i>`;
    const chip = `${pt}<span class="tp-st ${t.state}">${t.state === 'doing' ? `En curso <span data-pct="${t.id}">${pct}%</span>` : pal}</span>`;
    const bar = t.state === 'doing' ? `<div class="tp-bar"><i data-bar="${t.id}" style="width:${pct}%"></i></div>` : t.state === 'scheduled' ? `<div class="tp-act"><button data-act="cancel">Cancelar</button><button data-act="calendar">Calendario</button></div>` : '';
    return `<div class="tp-row ${t.state}${t.last === 'handoff' ? ' handoff' : ''}${t.live ? ' live' : ''}${t.piece ? ' piece' : ''}" data-id="${t.id}" data-dept="${t.dept}" data-agent="${t.agent}">
      ${chip}<div class="tp-body"><div class="tp-t">${t.team?.members?.length ? '<span class="tp-sr">⚑ </span>' : ''}${esc(t.title)}</div><div class="tp-m">${metaFor(t)}</div>${bar}</div>
      <span class="tp-ago" data-ago="${t.id}">${span(Date.now() - t.changedAt)}</span></div>`;
  }
  function rowHTMLr(r) { // a SCHEDULED row: the routine itself, with its countdown and its buttons
    const a = agentOf(r.agent);
    return `<div class="tp-row sched${r.paused ? ' paused' : ''}" data-id="r:${r.id}" data-rid="${r.id}" data-dept="${r.dept}" data-agent="${r.agent}">
      <i class="tp-pt sched${r.paused ? ' paused' : ''}" title="${r.paused ? 'Rutina en pausa' : 'Rutina programada'}"></i><span class="tp-st sched">Rutina</span>
      <div class="tp-body"><div class="tp-t">${esc(r.title)}</div><div class="tp-m">${esc(r.desc)} · ${a.name} · ${modelName(r.model || officeModel)}${r.needsOk ? ' · en espera de tu visto bueno' : ' · solo lectura'}${r.lastAt ? ' · última ' + timeStr(r.lastAt) + (r.lastLate ? ' <span class="tp-late">atrasada</span>' : '') : ''}</div>
      <div class="tp-act"><button class="run" data-act="run">Ejecutar ahora</button>
        <button data-act="ensayo" title="Hace lo que haría, pero nada sale: ni enviar, ni publicar, ni pagar">Ensayar</button>
        <button data-act="${r.paused ? 'resume' : 'pause'}">${r.paused ? 'Reanudar' : 'Pausar'}</button><button data-act="delete">Eliminar</button></div></div>
      <span class="tp-ago" data-rago="${r.id}">${r.paused ? 'PAUSADA' : esc(untilText(r.nextAt))}</span></div>`;
  }
  function renderNext() { // C1: the next-up strip under the chips
    const n = nextOf(scopedRoutines());
    P_.next.hidden = !n;
    if (n) P_.next.innerHTML = `<span class="lab">PRÓXIMA</span><span class="nx">${esc(untilText(n.nextAt))}</span><span class="tt">${esc(n.title)} · ${agentOf(n.agent).name}</span>`;
  }
  function rects() {
    const m = {};
    P_.rows.querySelectorAll('.tp-row').forEach(n => { m[n.dataset.id] = n.getBoundingClientRect(); });
    return m;
  }
  function flip(before) {
    P_.rows.querySelectorAll('.tp-row').forEach(n => {
      const b = before[n.dataset.id];
      if (!b) { n.classList.add('tp-new'); return; }
      const a = n.getBoundingClientRect();
      const dy = b.top - a.top;
      if (Math.abs(dy) < 1) return;
      n.style.transition = 'none'; n.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { n.style.transition = 'transform .65s var(--ease)'; n.style.transform = ''; }));
    });
  }
  let lastChips = '', lastRows = '';
  function setChips() { // the chips stay the same elements while only their counts or the filter change: a chip replaced between press and release lost the click
    const h = chipsHTML(); if (h === lastChips) return;
    const tmp = document.createElement('div'); tmp.innerHTML = h;
    const want = [...tmp.children], have = [...P_.chips.children];
    if (want.length === have.length && want.every((w, i) => w.dataset.f === have[i].dataset.f)) {
      want.forEach((w, i) => { const c = have[i]; if (c.className !== w.className) c.className = w.className; c.setAttribute('aria-pressed', w.getAttribute('aria-pressed')); const n = w.querySelector('b').textContent, b = c.querySelector('b'); if (b.textContent !== n) b.textContent = n; });
    } else P_.chips.innerHTML = h;
    lastChips = h;
  }
  function render(structural) {
    const f = getFocused();
    P_.scope.textContent = (f && f !== 'brain') ? DEPTS[f].name : 'TODA LA OFICINA';
    setChips();
    if (P_.tab) { const all = tasks.filter(t => !t.piece), c = st => all.filter(t => t.state === st).length; P_.tab.innerHTML = `<span class="tt-l">TAREAS</span>${c('doing') ? `<b class="tt-doing">${c('doing')}</b>` : ''}${c('waiting') ? `<b class="tt-wait">${c('waiting')}</b>` : ''}${c('next') ? `<b>${c('next')}</b>` : ''}`; P_.tab.title = `${c('doing')} en curso · ${c('waiting')} esperan tu OK · ${c('next')} pendientes — clic para abrir`; }
    if (P_.tools) { const nd = scoped().filter(t => t.state === 'done').length; P_.clear.hidden = !nd; P_.clear.textContent = `Limpiar listas (${nd})`; }
    const all = filter === 'archived' ? [] : scoped().filter(t => filter === 'all' || (filter === 'error' ? t.state === 'done' && t.error : t.state === filter))
      .sort((a, b) => b.changedAt - a.changedAt);
    const list = all.slice(0, limit);
    const more = all.length > list.length ? `<button type="button" class="tp-more" data-more="1">Se ven ${list.length} de ${all.length}. Mostrar ${Math.min(PAGE, all.length - list.length)} más</button>` : '';
    const before = structural ? {} : rects();
    const fid = P_.rows.contains(document.activeElement) ? document.activeElement.closest('.tp-row')?.dataset.id : null;
    const html = filter === 'sched'
      ? ((scopedRoutines().sort(byNext).map(rowHTMLr).join('') + scoped().filter(t => t.state === 'scheduled').sort((a, b) => a.dueAt - b.dueAt).map(rowHTMLp).join('')) || (query ? emptyHTML() : `<div class="tp-empty">Sin rutinas todavía. Escribe una con hora — «cada día hábil a las 8, …» — o presiona REPETIR. Presiona <b>P</b> para el calendario.</div>`))
      : filter === 'archived' ? (scopedArchived().slice(0, limit).map(rowHTMLx).join('') + (scopedArchived().length > limit ? `<button type="button" class="tp-more" data-more="1">Se ven ${limit} de ${scopedArchived().length}. Mostrar más</button>` : '') || emptyHTML())
      : ((filter === 'waiting' && live && list.filter(t => t.live && t.sid && !t.piece).length >= 2 ? `<div class="tp-batch"><span>${list.filter(t => t.live && t.sid && !t.piece).length} esperan tu visto bueno</span><button type="button" class="tp-batch-go" data-batch="${batchArmed ? 'go' : 'arm'}">${batchArmed ? '¿Seguro? Aprobar todas' : 'Aprobar todas'}</button></div>` : '') + list.map(rowHTMLp).join('') + more || emptyHTML()); // V4.4 (G6): approve in one go, two clicks
    listStale = false; forceList = false;
    renderNext();
    if (!structural && html === lastRows) return; // nothing in the list changed: the rows stay the same elements (a click on a row that was being replaced got lost)
    P_.rows.innerHTML = lastRows = html;
    P_.rows.querySelectorAll('.tp-act button').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const row = b.closest('.tp-row'); if (row.dataset.rid) rtActAsk(row.dataset.rid, b.dataset.act, b); else if (b.dataset.act === 'unarchive') { const x = archived.find(y => String(y.t.sid || y.t.id) === row.dataset.xid); if (x) { b.disabled = true; unarchive([x.t]).then(ok => { say(ok ? `De vuelta en la lista: «${esc(short(x.t.title))}».` : 'No se pudo devolver a la lista.', ok ? '' : 'err'); render(true); }); } } else if (b.dataset.act === 'cancel') { const t = tasks.find(t => String(t.id) === row.dataset.id); if (t) offerUndo(`Cancelada: «${esc(short(t.title))}».`, { undo: () => true, commit: () => cancelScheduled(t).then(r => { if (!r.ok) say(`No se pudo cancelar: ${esc(r.error)}`, 'err'); render(true); }) }); } else if (b.dataset.act === 'calendar' && calendar) { const t = tasks.find(t => String(t.id) === row.dataset.id); calendar.openAt(t && t.dueAt); } }));
    P_.rows.querySelectorAll('.tp-row[data-id]:not([data-rid])').forEach(n => { n.addEventListener('click', () => openTask(tasks.find(t => String(t.id) === n.dataset.id))); if (n.querySelector('.tp-act button')) { const t = n.querySelector('.tp-t'); t.innerHTML = `<button type="button" class="tp-open">${t.innerHTML}</button>`; return; } n.tabIndex = 0; n.setAttribute('role', 'button'); }); // every row opens its detail; V4.3: a row with its own buttons opens from its title (a button inside a button is two controls a screen reader cannot tell apart)
    if (!structural) flip(before);
    if (fid) P_.rows.querySelector(`.tp-row[data-id="${CSS.escape(fid)}"]`)?.focus({ preventScroll: true });
  }
  function refreshBars() {
    for (const t of tasks) {
      if (t.state !== 'doing') continue;
      const bar = P_.rows.querySelector(`[data-bar="${t.id}"]`);
      if (!bar) continue;
      const pct = Math.round(t.progress * 100);
      bar.style.width = pct + '%';
      const p = P_.rows.querySelector(`[data-pct="${t.id}"]`);
      if (p) p.textContent = pct + '%';
    }
  }
  function refreshAgo() {
    const now = Date.now();
    for (const t of tasks) {
      const el = P_.rows.querySelector(`[data-ago="${t.id}"]`);
      if (el) el.textContent = span(now - t.changedAt);
    }
    for (const r of routines) { const el = P_.rows.querySelector(`[data-rago="${r.id}"]`); if (el) el.textContent = r.paused ? 'PAUSADA' : untilText(r.nextAt, now); }
    renderNext();
    // waiting / backlog metas carry a duration too — cheap to re-render those lines
    P_.rows.querySelectorAll('.tp-row.waiting .tp-m, .tp-row.next .tp-m').forEach(m => {
      const t = tasks.find(x => x.id === +m.closest('.tp-row').dataset.id);
      if (t) m.innerHTML = metaFor(t);
    });
  }
  setDept('marketing');
  render(true);

  /* ---------- the company board (B) ---------- */
  const el = document.createElement('div'); el.id = 'board'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Tablero de la empresa'); el.inert = true; document.body.appendChild(el); // closed: inert (audit 23)
  const dim = document.createElement('div'); dim.id = 'boardDim'; dim.setAttribute('data-modal-keep', ''); document.body.appendChild(dim);
  dim.addEventListener('click', close);
  el.addEventListener('click', e => { if (e.target.closest('.bd-x')) close(); });
  function cardHTML(t) {
    const a = agentOf(t.agent), chip = DEPTS[t.dept].chip;
    const pct = Math.round(t.progress * 100);
    const av = `<span class="tk-av" style="border-color:${chip};background:${chip}55">${a.name[0]}</span>`;
    let meta;
    if (t.state === 'done') meta = `<span class="tk-tick">✓</span><span>${a.name}</span><span class="tk-pct">${t.approved ? 'APROBADO · ' : ''}${t.modelUsed ? modelName(t.modelUsed).toUpperCase() + ' · ' : ''}${timeStr(t.doneAt)}</span>`;
    else if (t.state === 'waiting') meta = `${av}<span>${a.name}</span><span class="tk-chip" title="espera tu visto bueno desde hace ${span(Date.now() - t.changedAt)}">${span(Date.now() - t.changedAt)}</span>`;
    else if (t.state === 'doing') meta = `${av}<span>${a.name}</span><span class="tk-pct" data-pct="${t.id}">${t.agent === 'vid' ? 'RENDERIZANDO · ' : ''}${pct}%</span>`;
    else if (t.state === 'scheduled') meta = `${av}<span>${a.name}</span><span class="tk-pct">${esc(untilText(t.dueAt).toUpperCase())}</span>`;
    else meta = `${av}<span>${a.name}</span><span class="tk-pct" title="en pendientes desde hace ${span(Date.now() - t.addedAt)}">${span(Date.now() - t.addedAt)}</span>`;
    const drag = !t.piece && !t.isAsk && ['next', 'scheduled', 'waiting', 'done'].includes(t.state) && !(t.routine && t.state === 'next');
    return `<div class="tk ${t.state === 'scheduled' ? 'sched scheduled' : t.state}${t.revised ? ' rev' : ''}${t.error ? ' err' : ''}" data-id="${t.id}" data-dept="${t.dept}" role="button" tabindex="0"${drag ? ' draggable="true"' : ''}>
      <div class="tk-t">${t.routine || t.state === 'scheduled' ? '⏱ ' : ''}${t.team?.members?.length ? '⚑ ' : t.piece ? '↳ ' : ''}${esc(t.title)}</div><div class="tk-m">${meta}</div>
      ${t.state === 'doing' ? `<div class="tk-bar"><i data-bar="${t.id}" style="width:${pct}%"></i></div>` : ''}</div>`;
  }
  const byState = (k, st) => {
    const l = deptTasks(k, st);
    if (st === 'doing') l.sort((a, b) => b.progress - a.progress);
    else if (st === 'done') l.sort((a, b) => b.doneAt - a.doneAt);
    else l.sort((a, b) => a.id - b.id);
    return l;
  };
  function cardHTMLr(r) { // C1: a SCHEDULED card on the company board
    const a = agentOf(r.agent), chip = DEPTS[r.dept].chip;
    return `<div class="tk sched${r.paused ? ' paused' : ''}" data-rid="${r.id}" data-dept="${r.dept}" role="button" tabindex="0" aria-label="Rutina: ${esc(r.title)} — abrirla en el calendario"><div class="tk-t">⏱ ${esc(r.title)}</div>
      <div class="tk-m"><span class="tk-av" style="border-color:${chip};background:${chip}55">${a.name[0]}</span><span>${a.name} · ${modelName(r.model || officeModel).toUpperCase()}</span><span class="tk-pct">${r.paused ? 'PAUSADA' : esc(untilText(r.nextAt).toUpperCase())}</span></div></div>`;
  }
  const COLS = [['sched', 'PROGRAMADAS'], ['next', 'PENDIENTES'], ['doing', 'EN CURSO'], ['waiting', 'EN ESPERA DE APROBACIÓN'], ['done', 'LISTAS']];
  function companyHTML() {
    const tot = st => DEPT_KEYS.reduce((s, k) => s + deptTasks(k, st).length, 0);
    const doneAll = DEPT_KEYS.reduce((s, k) => s + doneIn(k), 0); // the live office counts the real list, like LISTO on the cards
    return `<div class="bd-head">
        <span class="b-name"><span class="bd-title">${esc(document.title.replace(/ — Agents Office$/, '') || 'Agents Office')}</span>Tablero de hoy · arrastra una tarjeta para cambiarla de estado o de departamento</span>
        <button type="button" class="bd-x" aria-label="Cerrar el tablero" title="Cerrar (B o Esc)">✕</button>
        <span class="bd-stats"><span>PROGRAMADAS<b>${routines.length + tot('scheduled')}</b></span><span>EN CURSO<b>${tot('doing')}</b></span><span>PENDIENTES<b>${tot('next')}</b></span><span>EN ESPERA<b>${tot('waiting')}</b></span><span>LISTAS<b>${doneAll}</b></span></span></div>
      <div class="bd-lanes"><div class="lh"></div>${COLS.map(([, lab]) => `<div class="lh">${lab}</div>`).join('')}
      ${DEPT_KEYS.map(k => {
        const d = DEPTS[k], n = AGENTS.filter(a => a.dept === k).length;
        return `<div class="ld"><span>${fichaDepto(k)} ${d.short}</span><b>${n} agentes</b></div>` +
          COLS.map(([st]) => {
            const list = st === 'sched' ? [...deptRoutines(k).sort(byNext), ...byState(k, 'scheduled').sort((a, b) => a.dueAt - b.dueAt)] : byState(k, st), open = expanded.has(k + ':' + st), show = list.slice(0, open ? 40 : 2);
            return `<div class="lc" data-dept="${k}" data-col="${st}">${show.map(x => x.state ? cardHTML(x) : cardHTMLr(x)).join('')}${list.length > 2 ? `<button type="button" class="more" data-lane="${k}:${st}">${open ? 'ver menos' : `+${list.length - 2} más`}</button>` : ''}</div>`;
          }).join('');
      }).join('')}</div>`;
  }
  const expanded = new Set(); // lanes opened with «+N más»
  let boardDrag = null;
  function renderBoard() {
    if (!board.open || boardDrag) return; // nothing re-renders under a card being dragged
    el.innerHTML = companyHTML();
    el.querySelectorAll('.tk.sched[data-rid]').forEach(n => n.addEventListener('click', () => { close(); if (calendar) calendar.openRoutine(n.dataset.rid); })); // V4.1 (audit 29): the routine itself opens, in the calendar — it used to flip the filter and fly the camera
  }
  // one listener for the whole board: a card opens its detail · «+N más» opens the lane · drag moves state or department
  el.addEventListener('click', e => {
    const more = e.target.closest('.more[data-lane]'); if (more) { const k = more.dataset.lane; expanded.has(k) ? expanded.delete(k) : expanded.add(k); renderBoard(); return; }
    const card = e.target.closest('.tk[data-id]'); if (card) openTask(tasks.find(t => String(t.id) === card.dataset.id));
  });
  el.addEventListener('keydown', e => { const c = e.target.closest('.tk[data-id], .tk[data-rid]'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); c.click(); } });
  el.addEventListener('dragstart', e => {
    const card = e.target.closest('.tk[draggable="true"]'); if (!card) return;
    boardDrag = tasks.find(t => String(t.id) === card.dataset.id); if (!boardDrag) return;
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', card.dataset.id); card.classList.add('dragging'); el.classList.add('dragging');
  });
  el.addEventListener('dragend', () => { el.querySelectorAll('.dragging, .lc.drop, .lc.nodrop').forEach(n => n.classList.remove('dragging', 'drop', 'nodrop')); el.classList.remove('dragging'); setTimeout(() => { boardDrag = null; renderBoard(); }, 0); });
  // which moves mean something: the transition → the action it runs
  function boardMove(t, toCol, toDept) {
    const from = t.state === 'scheduled' ? 'sched' : t.state;
    if (toDept !== t.dept) return (t.state === 'next' || t.state === 'scheduled') && toCol === from ? 'reassign' : null;
    if (from === toCol) return null;
    if (from === 'next' && toCol === 'sched') return 'schedule';
    if (from === 'next' && toCol === 'done') return 'done';
    if (from === 'sched' && toCol === 'next') return 'unschedule';
    if (from === 'waiting' && toCol === 'done') return 'approve';
    if (from === 'done' && toCol === 'next') return 'repeat';
    return null;
  }
  el.addEventListener('dragover', e => {
    if (!boardDrag) return; const lane = e.target.closest('.lc[data-col]'); if (!lane) return;
    const ok = !!boardMove(boardDrag, lane.dataset.col, lane.dataset.dept);
    el.querySelectorAll('.lc.drop, .lc.nodrop').forEach(n => { if (n !== lane) n.classList.remove('drop', 'nodrop'); });
    lane.classList.toggle('drop', ok); lane.classList.toggle('nodrop', !ok);
    if (ok) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }
  });
  el.addEventListener('drop', async e => {
    const lane = e.target.closest('.lc[data-col]'); const t = boardDrag; if (!lane || !t) return;
    e.preventDefault(); boardDrag = null;
    const move = boardMove(t, lane.dataset.col, lane.dataset.dept); if (!move) return renderBoard();
    // plan T0 (6 oct 2026): no confirm() / alert() (they block the page and skip modal.js) — the move happens, and the toast offers DESHACER
    let r = { ok: true }, undo = null, msg = '';
    const L = live && t.live && t.sid;
    if (move === 'reassign') { const lead = AGENTS.find(a => a.dept === lane.dataset.dept && a.lead), was = t.agent; r = await act(t, 'save', { agent: lead.id }); msg = `«${esc(short(t.title))}» pasa a ${esc(DEPTS[lane.dataset.dept].name)}: la toma ${esc(lead.name)}.`; undo = async () => (await act(t, 'save', { agent: was })).ok; }
    else if (move === 'schedule') { renderBoard(); openTask(t); setTimeout(() => { const d = document.querySelector('#tdDrawer .td-date'); if (d) { d.focus(); if (d.showPicker) try { d.showPicker(); } catch {} } }, 120); return; } // a date is needed: the detail opens on it
    else if (move === 'done') { r = await act(t, 'done'); msg = `«${esc(short(t.title))}» marcada como hecha, sin ejecutarla.`; undo = async () => { if (!L) { t.state = 'next'; t.manual = false; delete t.doneAt; touch(t, 'edited'); return true; } try { await req('POST', `/tareas/${t.sid}/estado`, { a: 'next' }); return true; } catch { return false; } }; }
    else if (move === 'approve') { r = await act(t, 'approve'); msg = `Aprobada: «${esc(short(t.title))}». ${esc(agentOf(t.agent).name)} lo envía.`; if (L) undo = async () => { try { await req('POST', `/tasks/${t.sid}/undo`, {}); return true; } catch { return false; } }; }
    else r = await act(t, move);
    renderBoard(); render(true);
    if (!r || !r.ok) say(`No se pudo: ${esc((r && r.error) || 'error')}`, 'err');
    else if (msg) offerUndo(msg, undo ? { undo } : {});
  });
  function open() {
    board.open = true; boardOpener = document.activeElement; el.inert = false; modal.open(el); el.tabIndex = -1;
    el.className = 'company';
    renderBoard();
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!board.open) return; el.classList.add('on'); dim.classList.add('on'); el.focus({ preventScroll: true }); })); // a close before this frame must win, or the board sits open with nothing to close it
  }
  let boardOpener = null;
  function close() { if (!board.open) return; board.open = false; if (el.contains(document.activeElement)) document.activeElement.blur(); modal.close(el); el.inert = true; el.classList.remove('on'); dim.classList.remove('on'); if (boardOpener && document.contains(boardOpener) && boardOpener.focus) boardOpener.focus({ preventScroll: true }); }
  function toggle() { board.open ? close() : open(); }
  const isOpen = () => board.open;
  const boardWidth = () => 0; // the dept-side board is retired — the panel is the department view
  function openFor(k) { if (getFocused() !== k) enterFocus(k); }
  function onFocusChange(k) { if (board.open) close(); if (k && k !== 'brain') setDept(k); render(true); }

  /* ---------- approvals feed the WAITING state ---------- */
  function onStuck(id, ask) {
    const d = agentTasks(id, 'doing')[0];
    if (d) d.pausedAt = performance.now();
    const w = mk({ agent: id, title: ask, state: 'waiting', isAsk: true });
    touch(w, 'waiting');
  }
  function onResolve(id, approved) {
    const d = agentTasks(id, 'doing')[0];
    if (d && d.pausedAt) { d.startedAt += performance.now() - d.pausedAt; d.pausedAt = null; }
    const w = tasks.find(t => t.agent === id && t.state === 'waiting');
    if (w) {
      if (approved) { w.state = 'done'; w.approved = true; w.doneAt = Date.now(); doneCount[w.dept]++; touch(w, 'done'); prune(w.dept); }
      else { w.state = 'next'; w.revised = true; w.addedAt = Date.now(); touch(w, 'added'); }
    }
  }

  /* ---------- chat intake still works: "add task: …" in any agent's rail ---------- */
  function handleChat(agentId, text) {
    if (!live) { // demo: "every weekday at 8am, …" · "routines" (live: the server handles these, so fall through)
      const k0 = R[agentId].a.dept, a0 = R[agentId].a;
      if (/^\s*¿?\s*(routines?|schedule|timetable|rutinas?|horario)\s*\??\s*$/i.test(text)) {
        if (!RT_DEPTS.includes(k0)) return rtRefuse(k0);
        const mine = deptRoutines(k0).sort(byNext);
        return mine.length ? `${RT_NAMES[k0]} rutinas:\n` + mine.map(r => `• ${r.title} — ${r.desc} · ${agentOf(r.agent).name}${r.paused ? ' · PAUSADA' : ''}`).join('\n') : `Nada en el horario de ${RT_NAMES[k0]} todavía. Dame una con hora — "cada día hábil a las 8, …" — y la anoto.`;
      }
      const p = parseWhen(text);
      if (p) {
        if (!RT_DEPTS.includes(k0)) return rtRefuse(k0);
        if (p.needsDay) return '¿Qué día? Dilo de nuevo con el día: "cada lunes a las 9, …".';
        if (p.needsTime) return '¿A qué hora? Dilo de nuevo con la hora, ej. "cada día hábil a las 8, …".';
        if (!p.text) return 'Tengo la hora pero no la tarea. Dilo de nuevo con lo que debe pasar.';
        const to = a0.lead ? route(k0, p.text).agent.id : agentId;
        const r = addRoutine(k0, to, p.text, p.when, guessOk(p.text));
        return `Listo. ${r.desc.charAt(0).toUpperCase() + r.desc.slice(1)}, ${to === agentId ? 'la tengo' : agentOf(to).name + ' la tiene'}. ${r.needsOk ? 'Todo lo que haya que enviar espera tu visto bueno primero.' : 'Solo lee, así que no te esperará.'} Próxima ejecución ${untilText(r.nextAt)}. Di "routines" para ver la lista.`;
      }
    }
    const m = text.match(/^\s*(?:add\s+(?:a\s+)?(?:new\s+)?task|new\s+task|task|todo|(?:agregar|agrega|añade|añadir|nueva)\s+(?:una\s+)?tarea|tarea|pendiente)\s*[:\-–—]\s*(.+)$/i);
    const k = R[agentId].a.dept;
    if (m && live) { // the real office: the task goes to the server like one typed in the bar (it used to be a page-only task with an invented progress bar)
      const title = m[1].trim().replace(/[.!]+$/, '');
      fetch(API + '/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: k, text: title.charAt(0).toUpperCase() + title.slice(1) }) })
        .then(async r => { const st = await r.json(); if (!r.ok) throw new Error(st.error || r.statusText); return st; })
        .then(st => { chatPush(agentId, { who: 'agent', text: `Anotada: «${st.title}». ${st.agent === agentId ? 'La tengo yo' : `La tiene ${agentOf(st.agent)?.name || st.agent}`}; está en el panel de tareas.` }); poll(); })
        .catch(e => chatPush(agentId, { who: 'agent', text: `No pude anotarla: ${e.message}` }));
      return 'Pasándola a la oficina…';
    }
    if (m) {
      let title = m[1].trim().replace(/[.!]+$/, '');
      title = title.charAt(0).toUpperCase() + title.slice(1);
      const { agent: a, matched } = route(k, title);
      const to = matched ? a.id : agentId;
      const t = addTask(to, title, 'you');
      if (!t) return `${agentOf(to).name} ya tiene cinco en cola — deja que termine una primero, o dásela a alguien más en ${DEPTS[k].short}.`;
      const busy = agentTasks(to, 'doing').length > 0;
      const who = to === agentId ? 'lo tengo' : `${agentOf(to).name} lo tiene`;
      return `Agregado a los pendientes de ${DEPTS[k].short} — ${who}, ${busy ? 'sigue después del trabajo actual' : 'empezando ahora'}. Está en el panel de tareas a la derecha.`;
    }
    if (/\b(board|what'?s next|next up|what are (you|we) (all )?(doing|working))\b/i.test(text)) {
      const list = st => byState(k, st).slice(0, 3).map(t => `• ${t.title} (${agentOf(t.agent).name})`).join('\n');
      const doing = list('doing'), next = list('next'), waiting = list('waiting');
      return `${DEPTS[k].name} ahora mismo:\n\nEN CURSO\n${doing || '—'}\n\nPENDIENTES\n${next || '—'}` +
        (waiting ? `\n\nEN ESPERA POR TI\n${waiting}` : '') + `\n\nListas hoy: ${doneCount[k]}. Di "add task: …" para poner algo en la lista.`;
    }
    return null;
  }

  /* ---------- per-frame ---------- */
  let simPaused = false; // Auditoría 1 oct 2026 (INF-11): npm run check freezes the demo's theatre while it counts cards (the board still renders)
  function tick(now) {
    if (!live && !simPaused) { const w = Date.now(); for (const r of routines) if (!r.paused && r.nextAt && r.nextAt <= w) fireDemo(r, false); // demo: this page is the clock
      for (const t of tasks) if (t.state === 'scheduled' && t.dueAt <= w) { t.state = 'next'; t.addedAt = w; touch(t, 'added'); feedPush(R[t.agent], '⏱', `Tarea programada en marcha: ${t.title}`); } }
    for (const id in (simPaused ? {} : R)) {
      const r = R[id];
      if (r.state === 'stuck') continue;
      const d = agentTasks(id, 'doing')[0];
      if (d && !d.live && agentTasks(id, 'next').some(t => t.live || t.piece)) { d.progress = 1; complete(d); continue; } // real work (and a team piece) never waits behind theatre
      if (d) {
        if (d.live) {
          if (!d.running) d.running = true; // the server runs it; apply() brings the result
          if (d.ready) { d.progress = 1; complete(d); }
          else if (d.pasos?.length) d.progress = Math.min(0.96, d.pasos.filter(p => p.hecho).length / d.pasos.length); // plan T1: the steps the agent marked (tareas-mcp → marcar_paso), not a guess
          else d.progress = Math.min(0.92, (now - (d.startedAt || now)) / 45000);
        } else if (d.teamHold) { // demo lead: the card fills as the pieces come in, finishes when the last one lands
          const ps = tasks.filter(x => x.parent === d.id);
          d.progress = ps.length ? Math.min(0.96, ps.reduce((s, p) => s + (p.state === 'done' ? 1 : p.progress || 0), 0) / ps.length) : Math.min(0.5, (now - d.startedAt) / d.dur);
          if (ps.length && ps.every(p => p.state === 'done')) { d.progress = 1; complete(d); }
        } else {
          d.progress = Math.min(1, (now - d.startedAt) / d.dur);
          if (d.progress >= 1) complete(d);
        }
      } else {
        const nx = agentTasks(id, 'next').filter(t => !(live && t.live)).sort((a, b) => a.addedAt - b.addedAt)[0]; // live work is started by the server
        if (nx) { start(nx, now); r.nextBrainAt = null; }
        else if (!r.nextBrainAt) r.nextBrainAt = now + 6000 + Math.random() * 16000;
        else if (now > r.nextBrainAt) { r.nextBrainAt = null; if (!location.protocol.startsWith('http')) brainSend(id); } // served: an idle agent stays idle, no invented jobs
      }
    }
    if (now - lastBadge > 400) { syncBadges(); lastBadge = now; }
    if (dirty) { renderBoard(); dirty = false; if (holdList()) { listStale = true; setChips(); } else render(false); }
    else if (listStale && !holdList()) render(false);
    else {
      if (now - lastBar > 250) { refreshBars(); lastBar = now; }
      if (now - lastAgo > 15000) { refreshAgo(); lastAgo = now; }
    }
  }

  /* ---------- V3.2.1 (16 Sep 2026): the CALENDAR (P) — tasks and routines on their days; click a day to schedule ---------- */
  async function createScheduled({ dept: k, text, at, model, effort, team, agent, title: fixedTitle, needsOk }) { // a task for a date: live → the server routes it now and runs it then; demo → session-only
    if (!(at > Date.now())) return { ok: false, error: 'Elige una hora que aún esté por venir.' };
    if (live) {
      try {
        const r = await fetch(API + '/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: k, text, at, model: normModel(model) || undefined, effort: normEffort(effort) || undefined, team: agent ? undefined : team || asTeam(text) || undefined, agent, title: fixedTitle, needsOk }) });
        const st = await r.json(); if (!r.ok) throw new Error(st.error || r.statusText);
        const t = mk({ agent: st.agent, title: st.title, text: st.text, plan: st.plan, why: st.why, by: 'you', live: true, sid: st.id, state: 'scheduled', dueAt: st.dueAt, needsOk: !!st.needsOk, model: st.model, modelUsed: st.model || officeModel, modelFrom: st.model ? 'task' : 'office', team: st.team ? { lead: st.team.lead, members: [] } : undefined });
        touch(t, 'scheduled'); feedPush(R[t.agent], '⏱', `Programada para ${new Date(at).toLocaleString('es-PA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}: ${t.title}`);
        return { ok: true, task: t };
      } catch (e) { return { ok: false, error: e.message }; }
    }
    const { agent: a } = route(k, text);
    const title = (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 90);
    const t = mk({ agent: a.id, title, text, by: 'you', state: 'scheduled', dueAt: at, needsOk: guessOk(text), modelUsed: normModel(model) || officeModel, modelFrom: model ? 'task' : 'office' });
    touch(t, 'scheduled'); feedPush(R[a.id], '⏱', `Programada para ${new Date(at).toLocaleString('es-PA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}: ${title}`);
    return { ok: true, task: t };
  }
  async function createRoutineAt({ dept: k, text, when, needsOk, model, effort }) { // a routine from a date (when.start)
    if (!RT_DEPTS.includes(k)) return { ok: false, error: rtRefuse(k) };
    if (live) {
      try {
        const r = await fetch(API + '/routines', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: k, text, when, needsOk, model: normModel(model) || undefined, effort: normEffort(effort) || undefined }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
        setRoutines([...routines.filter(x => x.id !== j.routine.id), j.routine]);
        const a = agentOf(j.routine.agent); feedPush(R[a.id], '⏱', `Rutina nueva: ${j.routine.title} (${j.routine.desc})`);
        return { ok: true, routine: routines.find(x => x.id === j.routine.id) };
      } catch (e) { return { ok: false, error: e.message }; }
    }
    const { agent: a } = route(k, text);
    const r = addRoutine(k, a.id, text, when, needsOk); r.model = normModel(model) || undefined;
    feedPush(R[a.id], '⏱', `Rutina nueva: ${r.title} (${r.desc})`);
    return { ok: true, routine: r };
  }
  async function cancelScheduled(t) {
    if (!t || t.state !== 'scheduled') return { ok: false, error: 'Ya no está programada.' };
    if (live && t.sid) { // the card leaves the screen only when the office really dropped it
      try { const r = await fetch(`${API}/tasks/${t.sid}`, { method: 'DELETE' }); if (!r.ok && r.status !== 404) throw new Error((await r.json().catch(() => ({}))).error || r.statusText); }
      catch (e) { return { ok: false, error: e.message || 'sin conexión con la oficina' }; }
    }
    tasks.splice(tasks.indexOf(t), 1); dirty = true; feedPush(R[t.agent], '✕', `Cancelada: ${t.title}`);
    return { ok: true };
  }
  // the calendar's edit and drag: move a scheduled task (at), rewrite it (text), change its model
  async function updateScheduled(t, patch) {
    if (!t || t.state !== 'scheduled') return { ok: false, error: 'Solo se edita una tarea que aún no empezó.' };
    if (patch.at !== undefined && !(patch.at > Date.now())) return { ok: false, error: 'Esa hora ya pasó — elige una que aún esté por venir.' };
    if (live && t.sid) {
      try {
        const r = await fetch(`${API}/tasks/${t.sid}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
        const st = await r.json(); if (!r.ok) throw new Error(st.error || r.statusText);
        const moved = st.agent !== t.agent;
        Object.assign(t, { title: st.title, text: st.text, dueAt: st.dueAt, needsOk: !!st.needsOk, model: st.model, modelUsed: st.model || officeModel, modelFrom: st.model ? 'task' : 'office', plan: st.plan || t.plan });
        if (moved) t.agent = st.agent;
        touch(t, 'scheduled'); dirty = true;
        feedPush(R[t.agent], '✎', `Reprogramada para ${new Date(t.dueAt).toLocaleString('es-PA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}: ${t.title}`);
        return { ok: true, task: t };
      } catch (e) { return { ok: false, error: e.message || 'sin conexión con la oficina' }; }
    }
    if (patch.at !== undefined) t.dueAt = patch.at;
    if (patch.text) { t.text = patch.text; t.title = (patch.text.charAt(0).toUpperCase() + patch.text.slice(1)).slice(0, 90); }
    if (patch.model !== undefined) { t.model = normModel(patch.model) || undefined; t.modelUsed = t.model || officeModel; }
    touch(t, 'scheduled'); dirty = true;
    return { ok: true, task: t };
  }
  async function updateRoutine(rid, patch) {
    const r = routines.find(x => x.id === rid); if (!r) return { ok: false, error: 'Esa rutina ya no existe.' };
    if (live) {
      try {
        const res = await fetch(`${API}/routines/${encodeURIComponent(rid)}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
        const j = await res.json(); if (!res.ok) throw new Error(j.error || res.statusText);
        setRoutines(j.routines); return { ok: true, routine: routines.find(x => x.id === rid) };
      } catch (e) { return { ok: false, error: e.message || 'sin conexión con la oficina' }; }
    }
    Object.assign(r, patch); if (patch.when) { r.desc = describe(r.when); r.nextAt = r.paused ? null : nextRun(r.when); }
    dirty = true; if (railAgent) railFor(railAgent);
    return { ok: true, routine: r };
  }
  /* ---------- actions on one task (the detail drawer, the board, the calendar all come here) ---------- */
  async function req(method, path, body) {
    const r = await fetch(API + path, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j;
  }
  function applyServer(t, st) { // the server's copy of an edited task → this card
    const moved = st.agent && st.agent !== t.agent;
    Object.assign(t, { title: st.title, text: st.text, agent: st.agent || t.agent, dept: agentOf(st.agent || t.agent).dept, needsOk: !!st.needsOk, model: st.model, modelUsed: st.model || t.modelUsed || officeModel, plan: st.plan || t.plan });
    if (st.state === 'scheduled') { t.state = 'scheduled'; t.dueAt = st.dueAt; }
    else if (st.state === 'next' && t.state === 'scheduled') { t.state = 'next'; delete t.dueAt; t.addedAt = Date.now(); t.srv = false; t.running = false; }
    else if (st.state === 'done') { t.state = 'done'; t.doneAt = st.doneAt || Date.now(); t.result = st.result; t.manual = !!st.manual; t.progress = 1; }
    touch(t, 'edited');
  }
  const removeLocal = t => { const i = tasks.indexOf(t); if (i >= 0) tasks.splice(i, 1); dirty = true; if (calendar) calendar.refresh(); if (settle && t.state === 'waiting') settle(t.agent); }; // an archived draft takes its ⚠ with it
  async function act(t, name, p = {}) {
    const L = live && t.live && t.sid && !t.piece;
    forceList = true; // the owner's own action shows at once, mouse on the list or not
    try {
      switch (name) {
        case 'save': case 'unschedule': case 'done': {
          const body = name === 'unschedule' ? { at: null } : name === 'done' ? { state: 'done' } : p;
          if (L) applyServer(t, await req('PATCH', `/tasks/${t.sid}`, body));
          else { // the demo: the same result, on this page only
            if (body.text) { t.text = body.text; t.title = (body.text.charAt(0).toUpperCase() + body.text.slice(1)).slice(0, 90); }
            if (body.agent) { t.agent = body.agent; t.dept = agentOf(body.agent).dept; }
            if (body.at === null) { t.state = 'next'; delete t.dueAt; } else if (body.at) { t.state = 'scheduled'; t.dueAt = body.at; }
            if (body.model !== undefined) t.model = body.model || undefined;
            if (body.state === 'done') { t.state = 'done'; t.doneAt = Date.now(); t.progress = 1; t.manual = true; t.result = 'Marcada como hecha por ti, sin ejecutarla.'; }
            touch(t, 'edited');
          }
          break;
        }
        case 'stop':
          if (L) await req('POST', `/tasks/${t.sid}/stop`);
          else { t.state = 'done'; t.doneAt = Date.now(); t.error = true; t.result = 'Detenida por ti antes de terminar.'; touch(t, 'done'); }
          if (L) { t.result = 'Deteniendo…'; }
          break;
        case 'approve': case 'reject':
          if (L) {
            await req('POST', `/tasks/${t.sid}/${name}`, name === 'reject' ? { feedback: p.feedback } : {});
            toDoing(t); chatPush(t.agent, { who: 'agent', text: name === 'approve' ? '✓ Aprobado — enviándolo ahora. Llega aquí cuando esté listo.' : 'En eso — lo rehago con tu nota. Vuelve aquí para tu visto bueno.' });
            if (decided) decided(t.agent, t.sid, name === 'approve'); // V4.1: the ⚠, the counters and the chat card follow (they used to stay)
          } else if (onResolveDemo) onResolveDemo(t.agent, name === 'approve');
          break;
        case 'repeat':
          if (L) reconcile(await req('POST', `/tasks/${t.sid}/repeat`));
          else addTask(t.agent, t.title, 'you');
          break;
        case 'archive': { // V4.1: it goes to ARCHIVADAS, and the toast offers DESHACER
          let trashed = null;
          if (L) { const j = await req('POST', `/tasks/${t.sid}/archive`, { note: !!p.note }); if (j.graph && brain) brain.setGraph(j.graph); trashed = j.trashed || null; }
          removeLocal(t); archived.unshift({ t, at: Date.now(), trashed });
          if (!p.quiet) offerUndo(`Archivada: «${esc(short(t.title))}»${trashed ? ' y su nota, a la papelera' : ''}.`, { undo: () => unarchive([t]) });
          return { ok: true, gone: true };
        }
        case 'unarchive':
          return (await unarchive([t])) ? { ok: true } : { ok: false, error: 'no se pudo devolver a la lista' };
        case 'delete': { // V4.1: it leaves the list at once; the server deletes it when DESHACER is gone (8 s), or when the page closes
          removeLocal(t); if (L) deleting.add(t.sid);
          const commit = () => { if (!L) return; fetch(`${API}/tasks/${t.sid}${p.note ? '?note=1' : ''}`, { method: 'DELETE', keepalive: true }).then(r => r.json()).then(j => { if (j.graph && brain) brain.setGraph(j.graph); }).catch(() => {}).finally(() => deleting.delete(t.sid)); };
          offerUndo(`Eliminada: «${esc(short(t.title))}»${p.note ? ' (su nota va a la papelera)' : ''}.`, { commit, undo: () => { if (L) deleting.delete(t.sid); if (!tasks.includes(t)) tasks.push(t); dirty = true; if (calendar) calendar.refresh(); if (settle && t.state === 'waiting') settle(t.agent); return true; } });
          return { ok: true, gone: true };
        }
        default: return { ok: false, error: 'acción desconocida' };
      }
      dirty = true; if (calendar) calendar.refresh();
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message || 'sin conexión con la oficina' }; }
  }
  const leaveOverlays = () => { if (calendar && calendar.isOpen()) calendar.close(); if (isOpen()) close(); document.getElementById('subOv')?.querySelector('.sb-x')?.click(); }; // «open the chat / the note» from the detail: what sat on top goes, so the destination is seen (it opened underneath)
  const detail = initDetail({ agentOf, AGENTS, DEPTS, DEPT_KEYS, esc, isLive: () => live, act, openAgent: id => { leaveOverlays(); if (openAgent) openAgent(id, 'chat'); },
    openNote: name => { leaveOverlays(); return !!(brain && brain.show(name)); }, openCalendar: ts => calendar && calendar.openAt(ts), modelName, MODEL_KEYS, officeModel: () => officeModel });
  function openTask(t) { if (t) detail.open(t); }
  // «Limpiar listas»: every finished task in view goes to ARCHIVADAS (on the server too; notes stay in the Brain) — with DESHACER, no confirm box
  async function clearDone() {
    const done = scoped().filter(t => t.state === 'done' && !t.piece);
    if (!done.length) return;
    P_.clear.disabled = true;
    const gone = []; for (const t of done) { const r = await act(t, 'archive', { quiet: true }); if (r && r.ok) gone.push(t); }
    P_.clear.disabled = false; render(true);
    if (gone.length) offerUndo(`${gone.length} ${gone.length === 1 ? 'tarea archivada' : 'tareas archivadas'}. Sus notas siguen en el Cerebro; las ves en ARCHIVADAS.`, { undo: () => unarchive(gone) });
    if (gone.length < done.length) say(`${done.length - gone.length} no se pudieron archivar.`, 'err');
  }
  /* ---------- V4.1 (24 Sep 2026): ARCHIVADAS, and DESHACER after Archivar, Limpiar listas and Eliminar ---------- */
  const short = x => { x = String(x || ''); return x.length > 48 ? x.slice(0, 46) + '…' : x; };
  async function unarchive(list) {
    let ok = true;
    for (const t of list) {
      const e = archived.find(x => x.t === t);
      try {
        if (live && t.live && t.sid) {
          const j = await req('POST', `/tasks/${t.sid}/archive`, { archived: false });
          if (j.task && t.result === undefined) { copyResult(t, j.task); Object.assign(t, extraOf(j.task), { text: j.task.text, plan: j.task.plan, routine: j.task.routine, when: j.task.when, due: j.task.due, late: !!j.task.late }); } // llegó en la lista ligera (sin su trabajo): aquí viene entera
          if (e && e.trashed) { try { const j = await req('POST', '/note/restore', { file: e.trashed }); if (j.graph && brain) brain.setGraph(j.graph); } catch {} }
        }
        if (e) archived.splice(archived.indexOf(e), 1);
        if (!tasks.includes(t)) tasks.push(t);
      } catch { ok = false; }
    }
    dirty = true; if (calendar) calendar.refresh();
    return ok;
  }
  const toast = document.createElement('div'); toast.className = 'tp-toast'; toast.hidden = true; toast.setAttribute('role', 'status'); toast.setAttribute('data-modal-keep', ''); document.body.appendChild(toast);
  let pendingUndo = null, toastTimer = 0;
  function offerUndo(html, { undo, commit, ms = 10000 }) { // one toast at a time: a new one commits the previous action
    if (pendingUndo) finishUndo(true);
    pendingUndo = { undo, commit };
    toast.innerHTML = `<span class="tt-x">${html}</span>${undo ? '<button type="button" class="tp-undo">DESHACER</button>' : ''}<button type="button" class="tp-tclose" aria-label="Cerrar el aviso">✕</button>`; // nothing to undo: no DESHACER that does nothing
    toast.hidden = false; requestAnimationFrame(() => toast.classList.add('on'));
    clearTimeout(toastTimer); toastTimer = setTimeout(() => finishUndo(true), ms);
  }
  function finishUndo(doCommit) {
    clearTimeout(toastTimer); const u = pendingUndo; pendingUndo = null;
    if (toast.contains(document.activeElement)) document.activeElement.blur();
    toast.classList.remove('on'); setTimeout(() => { if (!pendingUndo) toast.hidden = true; }, 260);
    if (u && doCommit && u.commit) u.commit();
    return u;
  }
  toast.addEventListener('click', async e => {
    if (e.target.closest('.tp-tclose')) return finishUndo(true);
    if (!e.target.closest('.tp-undo')) return;
    const u = finishUndo(false); if (!u || !u.undo) return;
    forceList = true; const ok = await u.undo(); say(ok === false ? 'No se pudo deshacer.' : 'Deshecho: la tarea volvió a la lista.', ok === false ? 'err' : ''); render(true);
  });
  // the toast waits while the pointer or the keyboard is on it (time to read and reach DESHACER)
  toast.addEventListener('pointerenter', () => clearTimeout(toastTimer));
  toast.addEventListener('pointerleave', () => { if (pendingUndo) { clearTimeout(toastTimer); toastTimer = setTimeout(() => finishUndo(true), 4000); } });
  toast.addEventListener('focusin', () => clearTimeout(toastTimer));
  addEventListener('pagehide', () => { if (pendingUndo) finishUndo(true); }); // closing the page carries the delete out (keepalive)
  const calendar = initCalendar({ contenido: ctx.contenido, mias: ctx.mias, tasks, routines, agentOf, DEPTS, DEPT_KEYS, RT_DEPTS, rtRefuse, create: createScheduled, createRoutine: createRoutineAt, cancelTask: cancelScheduled, updateTask: updateScheduled, updateRoutine, rtAct, openTask, act, skipRun: async (rid, at, on) => { try { const j = await req('POST', `/routines/${encodeURIComponent(rid)}/${on ? 'skip' : 'unskip'}`, { at }); setRoutines(j.routines); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; } }, backlog: () => tasks.filter(t => t.state === 'next' && !t.piece && !t.routine && !t.isAsk), archivedTasks: () => archived.map(x => x.t), EFFORT_KEYS, effortName, teamsOn: () => teamsCfg.enabled, openAgent: (id, tab) => openAgent && openAgent(id, tab), esc, isLive: () => live, officeModel: () => officeModel, MODEL_KEYS, modelName, business: () => document.title.replace(/ — Agents Office$/, ''), currentDept: () => dept });
  return { pauseSim: on => { simPaused = !!on; }, tick, toggle, open, close, openFor, isOpen, boardWidth, onFocusChange, onStuck, onResolve, calendar, createScheduled, cancelScheduled, detail, openTask, act,
           findBySid: sid => tasks.find(t => t.live && t.sid === sid),
           handleChat, addTask, revise, rowHTML, showDept, setDept, tasks, setPanel: show => setPanelMin(!show), panelWidth: () => document.body.classList.contains('tpMin') ? 40 : panel.offsetWidth, isLive: () => live,
           routines, addRoutine, rtAct, railFor, refresh: poll, resolveLive, rejectLive, waitingFor, officeModel: () => officeModel, modelosNube: () => nubeModelos, chosenModel, chosenEffort };
}
