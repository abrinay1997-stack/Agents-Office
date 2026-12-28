// Cómo se cuentan las tareas y las rutinas al modelo: líneas cortas, sin volcar el objeto entero. Puro (sin imports).
const una = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const dos = (n) => String(n).padStart(2, '0');
/** La hora de la oficina con su zona («2026-12-24T09:00-05:00»): se lee como la dice la persona y sigue siendo un ISO exacto. */
export const f = (ms) => {
  if (!(Number.isFinite(+ms) && +ms > 0)) return '';
  const d = new Date(+ms), z = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}${z < 0 ? '-' : '+'}${dos(Math.floor(Math.abs(z) / 60))}:${dos(Math.abs(z) % 60)}`;
};
export const TROZO_ENTREGA = 15000;
/** La entrega (o el borrador) ENTERA, por partes y con sus renglones. El cursor es la letra por la que va. */
export function entrega(t, campo, cursor) {
  const k = campo === 'borrador' ? 'draft' : campo === 'resultado' ? 'result' : t.result ? 'result' : 'draft', todo = String(t[k] || '');
  if (!todo) return { texto: `«${una(t.title, 110)}» todavía no tiene ${k === 'draft' ? 'borrador' : 'resultado'}.` };
  const desde = Math.max(0, Math.min(todo.length, parseInt(cursor, 10) || 0)); let hasta = Math.min(todo.length, desde + TROZO_ENTREGA);
  if (hasta < todo.length) { const s = todo.lastIndexOf('\n', hasta); if (s > desde + TROZO_ENTREGA / 2) hasta = s + 1; }
  return { texto: `${k === 'draft' ? 'Borrador' : 'Resultado'} de «${una(t.title, 110)}» (letras ${desde + 1} a ${hasta} de ${todo.length}):\n${todo.slice(desde, hasta)}`, ...(hasta < todo.length ? { siguiente: String(hasta) } : {}) };
}
/** El comienzo de un texto largo, y cuánto falta. */
const inicio = (s, n = 800) => { const x = String(s || '').trim(); return x.length > n ? `${x.slice(0, n)}\n…(hay ${x.length - n} letras más: léelo entero con accion «entrega»)` : x; };
export const ESTADOS = ['idea', 'scheduled', 'next', 'doing', 'waiting', 'done'];
export const PAGINA = 30;
/** Un texto largo se recorta con aviso: ninguna lectura pasa de ~15.000 letras (el servidor corta en 20.000). */
export const corta = (t, n = 15000) => (String(t).length > n ? `${String(t).slice(0, n)}\n…(recortado: pide algo más concreto)` : String(t));

/** De quién es la tarea, en palabras. */
export function dequien(t) { return t.person ? `persona ${t.person}` : t.agent ? `agente ${t.agent}` : t.dept ? `área ${t.dept}` : 'sin dueño'; }

export function lineaTarea(t) {
  const extra = [t.prioridad && t.prioridad !== 'media' ? `prioridad ${t.prioridad}` : '', t.limite ? `límite ${una(t.limite, 16)}` : '', t.dueAt ? `arranca ${f(t.dueAt)}` : '', t.proyecto ? `proyecto ${una(t.proyecto, 40)}` : '', t.archived ? 'archivada' : ''].filter(Boolean).join(' · ');
  return `${t.id} [${t.state}] «${una(t.title, 110)}» · ${dequien(t)}${extra ? ' · ' + extra : ''}`;
}

/** Filtra y ordena la lista ligera de /api/tasks. `q`: { estado, dept, agente, quien, texto, archivadas }. */
export function filtrar(lista, q = {}) {
  const txt = una(q.texto, 80).toLowerCase(), quien = una(q.quien, 80).toLowerCase();
  const l = (Array.isArray(lista) ? lista : []).filter((t) => t && t.id
    && (q.archivadas || !t.archived) && (!q.estado || t.state === q.estado) && (!q.dept || t.dept === q.dept) && (!q.agente || t.agent === q.agente)
    && (!quien || String(t.person || '').toLowerCase() === quien || (quien === 'yo' && t.person === 'Tú'))
    && (!txt || `${t.title || ''} ${t.text || ''}`.toLowerCase().includes(txt)));
  return l.sort((a, b) => (a.state === 'done') - (b.state === 'done') || (b.addedAt || 0) - (a.addedAt || 0));
}

/** Una página de la lista: { texto, siguiente? }. El cursor es un número (cuántas ya se vieron). */
export function pagina(lista, cursor) {
  const desde = Math.max(0, Math.min(lista.length, parseInt(cursor, 10) || 0)), trozo = lista.slice(desde, desde + PAGINA);
  const sig = desde + PAGINA < lista.length ? String(desde + PAGINA) : undefined;
  return { texto: `${lista.length} tareas${desde ? ` (desde la ${desde + 1})` : ''}:\n${trozo.map(lineaTarea).join('\n') || '(ninguna)'}`, siguiente: sig };
}

/** La ficha de UNA tarea con su bitácora (lo último). `r` = respuesta de GET /api/tareas/:id; `lineas` = la bitácora. */
export function fichaTarea(r, lineas = []) {
  const t = r?.tarea || {}, p = (t.pasos || []).map((x) => `  ${x.hecho ? '[x]' : '[ ]'} ${una(x.texto, 120)}`);
  const com = (t.comments || []).slice(-5).map((c) => `  ${f(c.at)} ${una(c.by, 40)}: ${una(c.text, 240)}`), notas = (t.notas || []).slice(-5).map((c) => `  ${f(c.at)} ${una(c.por, 40)}: ${una(c.texto, 240)}`);
  const bit = (lineas || []).slice(-15).map((x) => `  ${f(x.t)} ${una(x.por, 30)} ${una(x.tipo, 20)} ${una(x.campo ?? x.a ?? '', 40)}`);
  return [lineaTarea(t), r?.visible ? `Estado visible: ${una(r.visible?.etiqueta || r.visible?.k || JSON.stringify(r.visible), 60)}` : '', t.needsOk !== undefined ? `Pide el OK del dueño: ${t.needsOk ? 'sí' : 'no'}` : '',
    t.text ? `Texto: ${una(t.text, 800)}` : '', t.result ? `Resultado: ${inicio(t.result)}` : '', t.draft && t.draft !== t.result ? `Borrador: ${inicio(t.draft)}` : '', p.length ? `Pasos:\n${p.join('\n')}` : '',
    (r?.bloquean || []).length ? `Espera a: ${r.bloquean.map((d) => `${d.id} «${una(d.title, 60)}»`).join(', ')}` : '', com.length ? `Comentarios:\n${com.join('\n')}` : '', notas.length ? `Notas de trabajo:\n${notas.join('\n')}` : '',
    bit.length ? `Bitácora (lo último):\n${bit.join('\n')}` : ''].filter(Boolean).join('\n');
}

const dias = (d) => (Array.isArray(d) && d.length ? d.map((x) => 'DLMXJVS'[x] ?? x).join('') : '');
const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const ORDEN = { 1: 'primer', 2: 'segundo', 3: 'tercer', 4: 'cuarto', 5: 'quinto', '-1': 'último' };
/** «lunes y jueves 09:00» a partir del `when` de una rutina. */
export function cuando(w = {}) {
  const hora = w.at ? ` ${w.at}` : '';
  switch (w.kind) {
    case 'daily': return `cada día${hora}`; case 'weekdays': return `de lunes a viernes${hora}`; case 'weekly': return `semanal ${dias(w.days)}${hora}`;
    case 'monthly': return `mensual, ${w.nth ? `el ${ORDEN[w.nth] || `${w.nth}.º`} ${SEMANA[w.weekday] || '(día sin definir)'}` : +w.day === -1 ? 'el último día' : `el día ${w.day}`}${hora}`;
    case 'hourly': return `cada ${w.every || 1} h${w.from ? ` de ${w.from} a ${w.to}` : ''}`; case 'minutes': return `cada ${w.every} min`; default: return una(JSON.stringify(w), 80);
  }
}
const EN_ESTADO = { idea: 'idea', scheduled: 'programada', next: 'en cola', doing: 'en curso', waiting: 'esperando el OK', done: 'hecha' };
/** Minutos en palabras: «45 min», «3 h 20 min», «2 d 4 h». Sin dato no es cero. */
function rato(min) {
  if (min === null || min === undefined || !Number.isFinite(+min)) return 'sin datos';
  const n = Math.round(+min), y = (v, u) => (v ? ` ${v} ${u}` : '');
  if (n < 1) return 'menos de 1 min'; // un paso que pasó al instante: «0 min» parecía un dato que falta
  if (n < 60) return `${n} min`;
  return n < 1440 ? `${Math.floor(n / 60)} h${y(n % 60, 'min')}` : `${Math.floor(n / 1440)} d${y(Math.floor((n % 1440) / 60), 'h')}`;
}
/** «PANACLAW (marketing)»: el nombre que puso el dueño y la clave que aceptan los filtros. */
const conClave = (d) => { const nombre = una(d.nombre, 40), clave = una(d.dept, 40); return !clave ? nombre || 'sin departamento' : nombre && nombre !== clave ? `${nombre} (${clave})` : clave; };
/** Las medidas de GET /api/tareas/resumen, en palabras. Los ids van solo donde hay algo que atender. */
export function resumenTexto(r = {}) {
  const n = (c) => c?.valor ?? 0, usd = (v) => (v ? ` · US$${Number(v).toFixed(2)}` : '');
  const atender = (que, c) => { const ids = c?.ids || []; return `${que}: ${n(c)}${ids.length ? ` (${ids.slice(0, 10).join(', ')}${ids.length > 10 ? ` y ${ids.length - 10} más` : ''})` : ''}`; };
  const lista = (titulo, l, linea) => (l?.length ? `${titulo}:\n${l.slice(0, 40).map((x) => `- ${linea(x)}`).join('\n')}` : '');
  const conLimite = n(r.aTiempo) + n(r.tarde);
  return corta([`Resumen de tareas, del ${f(r.desde)} al ${f(r.hasta)}:`,
    `Hechas: ${n(r.hechas)}${conLimite ? ` · con fecha límite: ${n(r.aTiempo)} a tiempo y ${n(r.tarde)} tarde` : ''} · devueltas: ${n(r.devueltas)}`,
    atender('Fallidas', r.fallidas), atender('Esperan el OK', r.esperanOk), atender('Bloqueadas', r.bloqueadas), atender('Vencidas', r.vencidas),
    `De crearla a terminarla (mediana): ${rato(r.cicloMin?.valor)} · esperando el OK (mediana): ${rato(r.esperaOkMin?.valor)}`,
    lista('Tiempo en cada estado (mediana)', Object.entries(r.tiempoEnEstado || {}), ([k, v]) => `${EN_ESTADO[k] || una(k, 20)}: ${rato(v?.mediana)} (${v?.n ?? 0} casos)`),
    lista('Abiertas, por quien las tiene', r.carga, (x) => `${una(x.quien, 60) || 'sin asignar'}${x.persona ? ' (persona)' : ''}: ${x.abiertas}`),
    lista('Terminadas, por departamento', r.porDept, (d) => `${conClave(d)}: ${d.hechas} hechas${d.fallidas ? `, ${d.fallidas} fallidas` : ''}${usd(d.costo)}`),
    lista('Por proyecto, desde que empezó (no solo estos días)', r.porProyecto, (p) => `${una(p.proyecto, 60)}: ${p.hechas} de ${p.tareas} hechas${usd(p.costo)}`)].filter(Boolean).join('\n'));
}
export function lineaRutina(r) {
  const e = [r.paused ? 'EN PAUSA' : '', r.autonomous ? 'AUTÓNOMA' : '', r.needsOk === false ? 'sin OK' : 'pide OK', r.team ? 'en equipo' : '', r.terminada ? 'terminada' : ''].filter(Boolean).join(' · ');
  return `${r.id} «${una(r.title, 90)}» · ${r.dept}/${r.agent || '?'} · ${cuando(r.when)}${r.nextAt ? ` · próxima ${f(r.nextAt)}` : ''}${r.lastAt ? ` · última ${f(r.lastAt)}` : ''} · ${e}`;
}
