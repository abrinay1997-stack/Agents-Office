// El reporte semanal de todos los agentes (23 dic 2026): lo que va debajo del resumen del lunes de Dimitri. Código PURO: lo comparten la nube y la oficina local.
// Lo arma la oficina con sus propios registros (tareas y libro de costos), SIN modelo: no gasta y no puede inventar. Orden acordado con el dueño:
// lo que tiene que decidir (por persona) · alertas de dinero · los departamentos, agente por agente · agentes sin trabajo · gasto por agente.
// Los nombres salen del roster y del equipo vivos: aquí no hay ninguno escrito.
import { SEMANA_MS, causaDe } from './semana-core.mjs';

const MAX_TITULOS = 2, MAX_DECIDIR = 12, MAX_ALERTAS = 6, LARGO = 60;
const plano = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const usd = (n) => `US$${(+n || 0).toFixed(2)}`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
/** Una línea sin marcas de formato, recortada. */
const linea = (s, n = LARGO) => { const t = String(s || '').replace(/[*_`#<>[\]|]+/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };

const PARA = /^\s*(?:para|dirigido a)\s*:?\s+(.{1,60})/i;
/** A quién va una entrega, por su primera línea («Para Ana», «Para los dos»). → el nombre de la persona, 'todos' o null si no lo dice. */
export function paraQuien(texto, personas = []) {
  for (const l of String(texto || '').split('\n').map((x) => plano(x.replace(/[*_#>]+/g, ' '))).filter(Boolean).slice(0, 3)) {
    const m = PARA.exec(l); if (!m) continue;
    const son = personas.filter((p) => new RegExp(`\\b${plano(p).split(/\s+/)[0].replace(/[^a-z0-9ñ]/g, '')}\\b`).test(m[1]));
    if (son.length > 1 || /\b(los|las) dos\b|\bambos\b|\btodos\b/.test(m[1])) return 'todos';
    if (son.length === 1) return son[0];
  }
  return null;
}

/** La primera frase con contenido de una entrega (sin el «Para …» ni los títulos). */
function primeraFrase(texto, personas) {
  const l = String(texto || '').split('\n').map((x) => x.trim()).filter((x) => x && !/^(#|---|\|)/.test(x) && !(PARA.test(x.replace(/[*_]+/g, '')) && paraQuien(x, personas)));
  return linea(l[0] || '', 140);
}

const abierta = (t) => !t.archived && t.state !== 'done' && t.state !== 'idea';
const conTitulos = (l, titulo) => l.slice(0, MAX_TITULOS).map((t) => `«${titulo(t)}»`).join(', ') + (l.length > MAX_TITULOS ? ` y ${l.length - MAX_TITULOS} más` : '');

function decidir(tasks, { personas, titulo, nombre }) {
  const espera = tasks.filter((t) => t.state === 'waiting' && !t.archived && !t.person).map((t) => ({ para: paraQuien(t.result, personas), txt: `Dar o no tu OK a «${titulo(t)}» (${nombre(t.agent)})` }));
  const pedidos = tasks.filter((t) => t.person && abierta(t) && (t.deAgente || t.sugeridaPor)).map((t) => ({ para: personas.find((p) => plano(p) === plano(t.person)) || null, txt: `«${titulo(t)}», que pidió ${nombre(t.deAgente || t.sugeridaPor)}` }));
  const todas = [...espera, ...pedidos], grupos = [...personas.map((p) => [p, `Para ${p}`]), ['todos', personas.length === 2 ? 'Para los dos' : 'Para todos'], [null, 'Sin decir para quién']];
  const out = grupos.flatMap(([k, rotulo]) => { const l = todas.filter((x) => x.para === k); return l.length ? [`**${rotulo}**`, ...l.slice(0, MAX_DECIDIR).map((x) => `- ${x.txt}`), ...(l.length > MAX_DECIDIR ? [`- y ${l.length - MAX_DECIDIR} más`] : []), ''] : []; });
  return out.join('\n').trim() || 'Nada espera tu decisión.';
}

function dinero(semana, { personas, presupuesto, nombre, seguro }) {
  const p = presupuesto && ['alert', 'over'].includes(presupuesto.level) ? [`- El gasto de IA del mes va en ${usd(presupuesto.spent)} de ${usd(presupuesto.budget)}${presupuesto.level === 'over' ? ': se pasó del tope' : ''}.`] : [];
  const e = semana.filter((t) => t.dept === 'fin' && !t.error && t.result).map((t) => [t, primeraFrase(t.result, personas)]).filter(([, f]) => f).map(([t, f]) => `- ${nombre(t.agent)}: ${seguro(f)}`);
  return [...p, ...e.slice(0, MAX_ALERTAS)].join('\n') || 'Ninguna esta semana.';
}

function deUnAgente(a, { semana, tasks, titulo }) {
  const suyas = semana.filter((t) => t.agent === a.id), hizo = suyas.filter((t) => !t.error), fallo = suyas.filter((t) => t.error && !t.stopped);
  const vivas = tasks.filter((t) => t.agent === a.id && !t.person && abierta(t)), ok = vivas.filter((t) => t.state === 'waiting').length, cola = vivas.length - ok;
  const partes = [
    hizo.length && `hizo ${hizo.length} (${conTitulos(hizo, titulo)})`,
    ok && plural(ok, 'espera tu OK', 'esperan tu OK'), cola && plural(cola, 'pendiente', 'pendientes'),
    fallo.length && `${plural(fallo.length, 'falló', 'fallaron')}: ${[...new Set(fallo.map((t) => causaDe(t)).map((c) => (c.ajena ? c.texto : linea(c.texto, 100))))].slice(0, 2).join('; ')}`,
  ].filter(Boolean);
  return partes.length ? `- **${a.name}**: ${partes.join(' · ')}` : null;
}

function gasto(costos, desde, agents) {
  const por = new Map(); let total = 0;
  for (const l of costos) { if (l.t < desde) continue; const a = agents.find((x) => x.id === l.agent)?.name || 'Dimitri y la oficina'; por.set(a, (por.get(a) || 0) + (+l.usd || 0)); total += +l.usd || 0; }
  const filas = [...por].filter(([, v]) => v >= 0.005).sort((x, y) => y[1] - x[1]).map(([n, v]) => `${n} ${usd(v)}`);
  return total > 0 ? `Total ${usd(total)}.${filas.length ? ` ${filas.join(' · ')}.` : ''}` : 'No hubo gasto de IA.';
}

/**
 * `tasks`: todas las tareas · `costos`: líneas del libro ({ t, agent, usd }) · `presupuesto`: costs-core → budgetState · `personas`: nombres del equipo ·
 * `sospechoso(texto)`: safety.injectionIn (lo que escribió un tercero y trae órdenes no se repite aquí, porque Dimitri lee este chat).
 * → { corto, completo }: el corto (decidir y dinero) va en el aviso; el completo, en el chat de Dimitri.
 */
export function reporteSemana({ tasks = [], agents = [], depts = {}, personas = [], costos = [], presupuesto = null, ahora = Date.now(), sospechoso = () => null }) {
  const desde = ahora - SEMANA_MS, semana = tasks.filter((t) => t.state === 'done' && (t.doneAt || 0) >= desde && !t.person);
  const seguro = (s) => (sospechoso(s) ? 'texto oculto por seguridad' : s), titulo = (t) => seguro(linea(t.title)), nombre = (id) => agents.find((a) => a.id === id)?.name || 'la oficina';
  const ctx = { tasks, semana, personas, presupuesto, titulo, nombre, seguro };
  const filas = agents.map((a) => [a, deUnAgente(a, ctx)]), claves = [...new Set(agents.map((a) => a.department))];
  const secciones = claves.map((k) => `**${depts[k]?.name || k}**\n${filas.filter(([a, f]) => a.department === k && f).map(([, f]) => f).join('\n') || 'Sin actividad.'}`);
  const libres = filas.filter(([a, f]) => !f && String(a.brief || '').trim()).map(([a]) => a.name);
  const corto = `### Lo que tienes que decidir\n${decidir(tasks, ctx)}\n\n### Alertas de dinero\n${dinero(semana, ctx)}`;
  const resto = [`### Departamentos\n${secciones.join('\n\n')}`, `### Agentes sin trabajo\n${libres.length ? libres.join(', ') + '.' : 'Ninguno con instrucciones puestas: todos tuvieron algo.'}`, `### Gasto de IA de la semana\n${gasto(costos, desde, agents)}`];
  return { corto, completo: [corto, ...resto].join('\n\n') };
}

/** El aviso (y Telegram) lleva lo urgente en texto llano; el reporte entero queda en el chat. */
export const avisoCorto = (corto) => `${corto.replace(/^### /gm, '').replace(/\*\*/g, '').slice(0, 1800)}\n\nEl reporte de cada agente está en el chat de Dimitri.`;

/** Por qué no hay resumen escrito por la IA (la clave, el saldo o un tope), o '' si el fallo es pasajero y conviene reintentar. */
export function motivoSinResumen(error) {
  const c = causaDe({ result: String(error?.message || error || '') });
  const frase = { clave: 'el proveedor de IA rechazó la clave', saldo: 'la cuenta de IA no tiene saldo', tope: 'un tope de gasto lo frenó' }[c.id];
  return frase ? `Esta semana no hay resumen escrito porque ${frase}. El reporte de abajo sale de los registros de la oficina.` : '';
}
