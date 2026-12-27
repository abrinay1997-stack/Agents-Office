// El informe del lunes de Dimitri (serve.mjs → weeklyReport): cómo fue la semana y qué decidir. Los datos son los de la semana (tareas, costos, calidad, indicadores,
// proyectos); la redacción, una llamada al modelo. Sale al chat de Dimitri y a los avisos (y de ahí a Telegram). Se apaga en Ajustes (`deputy.weekly`).
import * as sub from '../../../../sub-core.mjs';
import * as costsCore from '../../../../costs-core.mjs';
import { lineasSemana, anunciosSemana } from '../../../../semana-core.mjs';
import { reporteSemana, motivoSinResumen, avisoCorto } from '../../../../reporte-core.mjs';
import { injectionIn } from '../../../../safety.mjs';
import * as business from '../../../../business.mjs';
import { resumenTareas } from '../../../../tareas/resumen.mjs';
import { progresoProyecto } from '../../../../tareas/progreso.mjs';
import { leerContexto } from '../tareas/contexto.js';
import { cargarTareas } from '../tareas/sesion.js';
import { leerCfg } from '../ajustes.js';
import { leerKpis } from '../negocio.js';
import * as costos from '../agentes/costos.js';
import { avisar } from '../avisos.js';
import { mutarDoc, leerDoc } from '../almacen.js';
import * as chat from './chat.js';
import { preguntar } from './modelo.js';
import { DOC_PROYECTOS } from './datos.js';
import { oficinaDelDueno } from './ops.js';

export const DOC_SEMANA = 'dimitri.semanal';
export const CADUCA_MS = 10 * 60 * 1000; // quien lo está escribiendo tiene este rato: si el Worker se cae a mitad, otro lo retoma y la semana no se pierde
export const ESPERA_FALLO_MS = 15 * 60 * 1000; // tras un fallo de la IA, el reloj (que pasa cada minuto) espera un cuarto de hora antes de reintentar
/** El número de la semana como lo cuenta serve.mjs (para no mandar dos informes en la misma). */
export const claveSemana = (now = new Date()) => `${now.getFullYear()}-${Math.ceil(((now - new Date(now.getFullYear(), 0, 1)) / 864e5 + new Date(now.getFullYear(), 0, 1).getDay() + 1) / 7)}`;

async function tareasSemana(db, l, C) {
  try {
    const desde = Date.now() - 7 * 864e5;
    const { results } = await db.prepare('select json from tarea_bitacora where t >= ? order by n desc limit 4000').bind(desde).all();
    const lineas = results.reverse().map((r) => { try { return JSON.parse(r.json); } catch { return null; } }).filter((x) => x && ['estado', 'creada'].includes(x.tipo));
    const r = resumenTareas({ tareas: l, lineas, desde, nombre: C.nombreAgente, depts: C.depts });
    const min = (m) => (m == null ? 'sin datos' : m < 60 ? `${m} min` : `${Math.round(m / 6) / 10} h`);
    const proy = (await leerDoc(db, DOC_PROYECTOS, { lista: [] })).valor?.lista || [];
    const atr = proy.filter((p) => p.estado === 'activo').map((p) => ({ p, g: progresoProyecto(p, l) })).filter((x) => x.g.atrasado);
    return `Tareas (7 días): ${r.hechas.valor} hechas, ${r.fallidas.valor} fallaron, ${r.tarde.valor} tarde de ${r.tarde.de} con fecha límite; de pedido a hecha ${min(r.cicloMin.valor)}; tu OK tarda ${min(r.esperaOkMin.valor)}; ahora ${r.vencidas.valor} vencidas, ${r.bloqueadas.valor} bloqueadas, ${r.esperanOk.valor} esperan tu OK.${atr.length ? ` Proyectos atrasados: ${atr.map((x) => `«${x.p.nombre}» (${x.g.hechas}/${x.g.total})`).join(', ')}.` : ''}`;
  } catch (e) { return `Tareas: no las pude resumir (${e.message}).`; }
}

/** Escribe el informe (si es lunes, desde las 8, no se mandó esta semana y `deputy.weekly` no está apagado; con `force`, siempre). → el texto, o null si no tocaba. */
export async function informeSemanal({ env, db, force = false, ahora = new Date(), fetchFn = null, uids = null, modulos = null }) {
  const cfg = await leerCfg(db), wk = claveSemana(ahora);
  if (!force && (ahora.getDay() !== 1 || ahora.getHours() < 8 || !(cfg.deputy?.weekly ?? true))) return null;
  if (force) return repartir({ db, uids, ...await redactar({ env, db, cfg, ahora, fetchFn, modulos }) });
  // se aparta la semana ANTES de pensar, con la versión del documento como condición: dos relojes (o dos instancias) a la vez no mandan dos informes.
  // La semana solo queda «hecha» cuando ya se repartió; lo redactado se guarda antes, así que retomarlo no vuelve a pagar la llamada.
  const t = ahora.getTime();
  let mio = false, listo = null;
  await mutarDoc(db, DOC_SEMANA, {}, (ya) => {
    mio = !(ya.week === wk || t - (ya.fallo || 0) < ESPERA_FALLO_MS || (ya.enCurso?.week === wk && ya.enCurso.hasta > t));
    if (!mio) return ya;
    listo = ya.listo?.week === wk ? ya.listo : null;
    return { ...ya, enCurso: { week: wk, hasta: t + CADUCA_MS, at: t } };
  });
  if (!mio) return null;
  try {
    if (!listo) {
      listo = { week: wk, ...await redactar({ env, db, cfg, ahora, fetchFn, modulos }) };
      await mutarDoc(db, DOC_SEMANA, {}, (ya) => ({ ...ya, listo }));
    }
    const text = await repartir({ db, uids, ...listo });
    await mutarDoc(db, DOC_SEMANA, {}, ({ enCurso, listo: _, fallo, ...ya }) => ({ ...ya, week: wk, at: t }));
    return text;
  }
  catch (e) { // la IA falló (sin saldo, saturada, sin red): se SUELTA la semana, o el informe del lunes se perdería hasta el siguiente (el reloj lo reintenta cada minuto)
    await mutarDoc(db, DOC_SEMANA, {}, (ya) => (ya.enCurso?.at === t ? { ...ya, enCurso: null, fallo: t } : ya)).catch(() => {});
    throw e;
  }
}
/** Lo que la oficina leyó de Meta (gasto, campañas, resultados), por la misma puerta que la página. Solo lectura; un fallo se dice y no tumba el resumen. */
async function publicidad({ env, db, modulos }) {
  if (!modulos) return '';
  try { return anunciosSemana(await oficinaDelDueno({ env, db, usuario: { id: 'oficina', email: 'oficina' }, modulos })('/api/anuncios?rango=7d')); }
  catch (e) { return anunciosSemana(null, e?.message || 'sin detalle'); }
}
async function redactar({ env, db, cfg, ahora, fetchFn, modulos }) {
  const [C, l, k] = [await leerContexto(db), await cargarTareas(db), await leerKpis(db)];
  const libro = await costos.leer(db, Date.now() - 70 * 864e5), c = costsCore.report(libro, l, C.agents, cfg.costs);
  const facts = [`Estado: ${sub.statusText(l, C.agents, C.depts)}`, ...lineasSemana(l, C.agents, ahora.getTime()), `Costo del mes: US$${c.usd.toFixed(2)}${c.budget.budget ? ' de US$' + c.budget.budget : ''}; horas ahorradas ${c.hours.toFixed(1)}`,
    `Indicadores: ${k.defs.map((d) => { const x = business.summary(d, k.values[d.id]); return `${d.name}: ${x.value ?? 'sin dato'}${x.change !== null ? ` (${Math.round(x.change * 100)} %)` : ''}`; }).join('; ') || 'ninguno definido'}`,
    `Sugerencias de costo: ${c.suggestions.map((x) => x.text).join(' | ') || 'ninguna'}`, await tareasSemana(db, l, C), await publicidad({ env, db, modulos })].filter(Boolean).join('\n');
  const nombre = sub.nameOf(cfg);
  // sin clave, sin saldo o con un tope puesto, reintentar no sirve: el reporte sale igual (no usa IA) y dice por qué falta el resumen. Un fallo pasajero sí se reintenta
  const resumen = preguntar({ env, db, cfg, fetchFn }, sub.informeSistema(nombre, cfg.name || 'Agents Office'), sub.informePedido(facts), { maxTokens: 600, tipo: 'informe', model: 'sonnet' });
  const text = await resumen.then((r) => r.text, (e) => { const porque = motivoSinResumen(e); if (!porque) throw e; return porque; });
  const reporte = reporteSemana({ tasks: l, agents: C.agents, depts: C.depts, personas: sub.nombresDe(C.personas), costos: libro, ahora: ahora.getTime(), sospechoso: injectionIn,
    presupuesto: costsCore.budgetState(libro, costsCore.config(cfg.costs), ahora.getTime()) });
  // a cada administrador le llega en SU chat (cada cuenta tiene el suyo): es el mismo texto, una sola llamada al modelo
  const m = sub.message('sub', `📋 Resumen de la semana\n\n${text}\n\n${reporte.completo}`, { mode: 'analisis' });
  return { m, text, aviso: `📋 Resumen de la semana de ${nombre}:\n${text}\n\n${avisoCorto(reporte.corto)}` };
}
/** A cada administrador, en SU chat, y a los avisos. Repetirlo no duplica nada en el chat: el mensaje lleva siempre el mismo id. */
async function repartir({ db, uids, m, text, aviso }) {
  for (const uid of uids || await chat.uidsAdmins(db)) await chat.sala(db, uid).anexar({ ...m, id: m.id + '-' + uid.slice(0, 8) });
  await avisar(db, { kind: 'weekly', text: aviso });
  return text;
}
