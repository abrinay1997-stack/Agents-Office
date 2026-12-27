// El roster en la nube: los 30 puestos, con las mismas reglas que la oficina local (roster-core.mjs). Las fuentes, de la más floja a la más fuerte,
// igual que en roster.mjs:  lo de fábrica (office.agents.json, empaquetado con el Worker)  ←  el cerebro (agents.json del Cerebro, que sube la migración)
// ←  lo del dueño (editado desde la ficha del agente en la página). Los dos últimos viven en D1 (docs).
import fabrica from '../../../../office.agents.json' with { type: 'json' };
import { fusionar, defaults, validate, EDITABLE } from '../../../../roster-core.mjs';
import { DEPTS } from '../../../../src/data.js';
import { leerDoc, mutarDoc } from '../almacen.js';

export const DOC_CEREBRO = 'agentes.cerebro';
export const DOC_LOCAL = 'agentes.local';
export const DOC_DEPTOS = 'departamentos'; // { nombres: { emails: 'DIRECCIÓN', … } }: solo el nombre que se ve; la clave, los puestos y los permisos no cambian
export const CLAVES_DEPTO = Object.freeze(['emails', 'ops', 'sales', 'marketing', 'delivery', 'fin']);
export const NOMBRE_DEPTO_MAX = 20; // lo que cabe en la tarjeta de la oficina 3D
export { DEPTS };

const limpiarNombre = n => String(n ?? '').replace(/[\s<>]+/g, ' ').trim();
const parecido = n => limpiarNombre(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Los nombres que el dueño puso, solo los que puso: { emails: 'DIRECCIÓN' }. */
export async function nombresDeptos(db) {
  const n = (await leerDoc(db, DOC_DEPTOS, null)).valor?.nombres || {};
  return Object.fromEntries(CLAVES_DEPTO.filter(k => typeof n[k] === 'string' && n[k].trim()).map(k => [k, n[k].trim()]));
}
/** DEPTS con los nombres del dueño encima (copia: el de fábrica no se toca). */
export async function cargarDeptos(db) {
  const n = await nombresDeptos(db), out = { ...DEPTS };
  for (const [k, v] of Object.entries(n)) out[k] = { ...DEPTS[k], name: v, short: v };
  return out;
}
/** Cambia el nombre de UN departamento; vacío = el de fábrica. → { ok, antes, nombre } o { problems } */
export async function guardarDepto(db, clave, nombre) {
  if (!CLAVES_DEPTO.includes(clave)) return { problems: [`«${String(clave).slice(0, 20)}» no es uno de los seis departamentos`] };
  const n = limpiarNombre(nombre).toUpperCase(); // en mayúsculas siempre, como los nombres de los agentes (Abrinay, 2026-12-22)
  if (n.length > NOMBRE_DEPTO_MAX) return { problems: [`el nombre de un departamento es de ${NOMBRE_DEPTO_MAX} letras como mucho`] };
  const hoy = await cargarDeptos(db), nuevo = n || DEPTS[clave].name;
  const otro = CLAVES_DEPTO.find(k => k !== clave && parecido(hoy[k].name) === parecido(nuevo));
  if (otro) return { problems: [`ya hay un departamento que se llama «${hoy[otro].name}»`] };
  await mutarDoc(db, DOC_DEPTOS, { nombres: {} }, d => {
    const nombres = { ...(d.nombres || {}) }; if (n) nombres[clave] = n; else delete nombres[clave];
    return { ...d, nombres };
  });
  return { ok: true, antes: hoy[clave].name, nombre: nuevo };
}

export async function cargarRoster(db) {
  const [cerebro, local] = await Promise.all([leerDoc(db, DOC_CEREBRO, null), leerDoc(db, DOC_LOCAL, null)]);
  const fuentes = [{ etiqueta: 'office.agents.json', doc: fabrica }];
  if (cerebro.valor) fuentes.push({ etiqueta: 'brain/Agents Office/agents.json', doc: cerebro.valor });
  if (local.valor) fuentes.push({ etiqueta: 'office.agents.local.json', doc: local.valor });
  const r = fusionar(fuentes);
  return { ...r, files: fuentes.map(f => f.etiqueta) };
}

export const lider = (agents, dept) => agents.find(a => a.department === dept && a.lead) || agents.find(a => a.department === dept);
const setUp = (agents, dept) => agents.some(a => a.department === dept && a.brief); // sin skills todavía (fase 4): basta con que un puesto tenga su brief

/** La forma de cada agente en /api/agents (serve.mjs → agentsOut). Las skills y las lecciones llegan con la fase 4: por ahora, vacías. */
export function agentesSalida(agents) {
  return agents.map(a => ({ id: a.id, name: a.name, role: a.role, does: a.does, tools: a.tools, brief: a.brief || '', model: a.model || '', effort: a.effort || '', skills: [], lessons: 0, department: a.department, lead: a.lead,
    interviewer: lider(agents, a.department)?.id === a.id, setUp: setUp(agents, a.department) }));
}

/** Guarda lo que el dueño editó de UN agente (solo los campos editables, validado con las mismas reglas). → { problems } o { ok: true } */
export async function guardarAgente(db, id, patch) {
  const base = defaults(); if (!base.some(a => a.id === id)) return { problems: [`"${id}" is not one of the office's seats`] };
  const e = { id }; for (const k of EDITABLE) if (patch[k] !== undefined) e[k] = patch[k];
  const problems = validate({ agents: [e] }, base).problems;
  if (problems.length) return { problems };
  await mutarDoc(db, DOC_LOCAL, { agents: [] }, d => {
    const lista = Array.isArray(d.agents) ? d.agents : [];
    const i = lista.findIndex(a => a && a.id === id); if (i < 0) lista.push(e); else lista[i] = { ...lista[i], ...e };
    return { ...d, agents: lista };
  });
  return { ok: true, problems: [] };
}
