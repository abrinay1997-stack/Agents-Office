// Cada agente con su Claude (30 dic 2026; decisiones en docs/plan-claudes-por-agente-2026-12-30.md, lo puro en claudes-core.mjs).
//   · «api»: el ejecutor de siempre (ejecutor.js). Aquí no pasa nada.
//   · «ronda»: la tarea se queda en la cola hasta que su Claude, ChatGPT o Grok entra por el conector y la toma (lib/mcp/dominios/trabajo.js).
//   · «momento»: el reloj aparta la tarea y dispara la tarea programada de ese agente, que abre un hilo.
// La tarea es la verdad; el disparo solo dice «hay trabajo». En él viajan el id de la tarea y nada más.
// NUNCA SE REPITE UN DISPARO SOLO: Claude no tiene cómo saber que es el mismo y abriría otro hilo que haría el trabajo dos veces. Si se sabe que NO arrancó (400, 401, 403, 404, 429) la tarea vuelve a la cola;
// si no se sabe (sin respuesta, 5xx), se da por arrancado y, si nadie entrega, el dueño decide.
// Con el interruptor `agentes.claudes` apagado, todos trabajan por API como siempre.
import { RECHAZO, cuentasDe, direccionDe, necesitaSi, paraReserva, pedidoDe, rehace, tieneSi, tokenValido } from '../../../../claudes-core.mjs';
import { guessNeedsOk } from '../../../../routines-core.mjs';
import { overLimit } from '../../../../approvals.mjs';
import { planear, sinEntrar } from '../../../../tareas/cola.mjs';
import { EXTERNO, TRABAJO, MARCAS_DE_INTENTO, hiloVivo, intentoVale, pedirSiNuevo, porQueNoVale, refDe, soltarIntento } from '../../../../tareas/trabajo-externo.mjs';
import { cerrarEntrega } from '../../../../tareas/cierre.mjs';
import { nadaQueEnviar } from '../../../../agente-core.mjs';
import { pedidoSospechoso } from '../../../../tareas/expediente.mjs';
import { cifrar, descifrar } from '../cifrado.js';
import { limitesDe } from '../limites.js';
import { altaCon, conSesion, guardasDeReparto, TOCADAS, TAREAS } from '../tareas/sesion.js';
import { puedePasarA, repartir } from '../../../../tareas/reparto.mjs';
import { leerFila } from '../almacen.js';
import { draftFacts } from './aprobaciones.js';

export { tieneSi };
export const BETA = 'experimental-cc-routine-2026-04-01';
const contexto = (agente) => `claude-de:${agente}`;
const dia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const encendido = (ajustes) => ajustes?.agentes?.claudes === true;

/** Las fichas que hay → Map(agente → fila). Sin la tabla (migración sin aplicar), ninguna: todos por API. */
export async function leerFichas(db) {
  try { return new Map((await db.prepare('select * from agente_claude').all()).results.map((f) => [f.agente, f])); }
  catch (e) { if (/no such table/i.test(String(e?.message ?? e))) return new Map(); throw e; } // otro fallo NO es «todos por API»: gastaría saldo de quien trabaja con su Claude; se corta y se reintenta
}
/** Los agentes que NO trabajan por API → Map(agente → fila); vacío con el interruptor apagado. */
export async function fichasExternas(db, ajustes) {
  if (!encendido(ajustes)) return new Map();
  return new Map([...(await leerFichas(db))].filter(([, f]) => f.forma !== 'api'));
}
/** Lo que ve la pantalla: nunca el token, solo si hay uno. */
export const fichaVista = (f) => ({
  forma: f?.forma || 'api', cuenta: f?.cuenta || '', direccion: f?.trig ? direccionDe(f.trig) : '', hayToken: !!f?.token_cifrado, modeloClaude: f?.modelo_claude || '', modeloChat: f?.modelo_chat || '',
  pideSi: f ? f.pide_si !== 0 : true, rechazo: f?.rechazo || '', prueba: f?.prueba_at ? { at: f.prueba_at, contesto: f.probada_at >= f.prueba_at ? f.probada_at : null } : null,
});

const COLUMNAS = ['forma', 'cuenta', 'trig', 'token_cifrado', 'modelo_claude', 'modelo_chat', 'pide_si'];
/** Guarda lo que cambió (`cambios`: lo que devolvió validarFicha). → { ok } | { error } */
export async function guardarFicha({ env, db, agente, cambios, ahora = Date.now() }) {
  const antes = (await leerFichas(db)).get(agente) || null, c = { ...cambios };
  if (c.token) { c.token_cifrado = await cifrar(env, c.token, contexto(agente)); }
  else if (c.quitarToken) c.token_cifrado = null;
  delete c.token; delete c.quitarToken; delete c.modelo;
  const queda = { forma: 'api', cuenta: '', trig: null, token_cifrado: null, modelo_claude: '', modelo_chat: '', pide_si: 1, ...antes, ...c };
  if (queda.forma === 'momento' && !(queda.trig && queda.token_cifrado)) return { error: 'Para «Claude al momento» hacen falta la dirección de su tarea programada y su token.' };
  if (queda.forma !== 'api' && !queda.cuenta) return { error: 'Di con qué cuenta entra este agente: el nombre de su conexión en Ajustes → Conectar Claude.' };
  // guardar es volver a empezar: se borra el rechazo anterior y la espera
  await db.prepare(`insert into agente_claude (agente, ${COLUMNAS.join(', ')}, rechazo, espera_hasta, actualizado) values (?,${COLUMNAS.map(() => '?').join(',')},null,0,?)
    on conflict (agente) do update set ${COLUMNAS.map((k) => `${k} = excluded.${k}`).join(', ')}, rechazo = null, espera_hasta = 0, actualizado = excluded.actualizado`)
    .bind(agente, ...COLUMNAS.map((k) => queda[k] ?? null), ahora).run();
  return { ok: true };
}

/** necesitaSi y, además, la regla de la oficina: un importe mayor que el tope espera el OK siempre, también con «Pedirme el sí» apagado. */
const pideAntes = (t, f, C) => necesitaSi(t, f.pide_si !== 0) || (!tieneSi(t) && !rehace(t) && overLimit(`${t.title || ''} ${t.text || ''}`, C.aprobaciones.amountLimit).length > 0);
/** Lo que se entrega, ¿espera el OK? Si lo dice su Claude, si rehízo algo devuelto o si alguien lo marcó así a mano; no si ya llevaba el sí. */
/** Un callado que tuvo permiso y entrega tarde ya pudo haber actuado: se cierra como hecho, nunca vuelve a pedir el sí.
 *  Cuenta el permiso de ESE hilo (`externo.podia`): `quizaSalio` puede venir de un intento anterior, y el que rehízo sin permiso algo devuelto sí tiene que pedir el OK. */
const tardiaConPermiso = (t) => !!t.quizaSalio && t.externo?.estado === EXTERNO.CALLADO && t.externo.podia === true;
export const esperaAlEntregar = (t, dice) => !tardiaConPermiso(t) && (dice === true || rehace(t) || (!tieneSi(t) && t.needsOk === true && !t.okDeducido && t.by !== 'mcp'));
/** Lo que el cierre (tareas/cierre.mjs) necesita saber de lo que entrega su IA: si espera el OK, si era el envío de un borrador aprobado, qué corrección rehízo, y si trabajó sin permiso y sin jefe. */
export function alEntregar(t, dice) {
  const tarde = tardiaConPermiso(t), si = tieneSi(t) || (tarde && !!t.draft && !t.previa), pideOk = esperaAlEntregar(t, dice); // el callado que llevaba el sí y entrega tarde: su sí ya se gastó, pero lo que entrega ES el envío de ese borrador
  return { pideOk, dice: pideOk && dice === true, aprobado: si && !pideOk && t.draft ? String(t.draft) : '', feedback: !si && t.correccion ? String(t.correccion) : null, sinJefe: !si && !tarde };
}

/* ---------- el disparo ---------- */
/** Dispara la tarea programada de un agente. → { ok, url } | { no: motivo, estado } (seguro que no arrancó) | { duda: motivo } (puede haber arrancado). No lanza nunca y no escribe el token en ningún sitio. */
export async function disparar({ env, ficha, texto, fetchFn }) {
  const token = ficha.token_cifrado ? await descifrar(env, ficha.token_cifrado, contexto(ficha.agente)) : null;
  if (!ficha.trig || !token || !tokenValido(token)) return { no: 'Falta su token o ya no se puede leer: pégalo otra vez en su ficha.', estado: 401 };
  let r;
  try {
    r = await fetchFn(direccionDe(ficha.trig), {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(TRABAJO.DISPARO_MS),
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'anthropic-version': '2023-06-01', 'anthropic-beta': BETA }, body: JSON.stringify({ text: texto }),
    });
  } catch { return { duda: 'Claude no contestó a tiempo.' }; }
  if (r.status === 200) {
    const j = await r.json().catch(() => ({})), url = String(j?.claude_code_session_url || '');
    return { ok: true, url: /^https:\/\/claude\.ai\/[^\s"'<>]{1,300}$/.test(url) ? url : '' };
  }
  try { await r.body?.cancel?.(); } catch { /* el cuerpo del error no se guarda */ }
  if (r.status === 429) { const s = Number(r.headers.get('retry-after')); return { no: 'Esa cuenta de Claude llegó a su tope por ahora. Se intenta otra vez cuando lo permita.', estado: 429, esperar: Math.min(TRABAJO.RECHAZO_MAX_MS, Math.max(TRABAJO.RECHAZO_MIN_MS, Number.isFinite(s) && s > 0 ? s * 1000 : TRABAJO.RECHAZO_MS)) }; }
  if (RECHAZO[r.status]) return { no: RECHAZO[r.status], estado: r.status };
  return { duda: `Claude contestó con un error (${r.status}).` };
}

const apuntarDisparo = (db, agente, ahora) => db.prepare('update agente_claude set disparos = case when dia = ? then disparos + 1 else 1 end, dia = ? where agente = ?').bind(dia(ahora), dia(ahora), agente).run();
const cupo = (f, tope, ahora) => (f.dia === dia(ahora) ? f.disparos : 0) < tope;

/** «Probar ahora»: abre un hilo que solo contesta que está. */
export async function probar({ env, db, agente, fetchFn, ahora = Date.now() }) {
  const f = (await leerFichas(db)).get(agente);
  if (!f?.trig || !f.token_cifrado) return { error: 'Guarda antes la dirección de su tarea programada y su token.' };
  const puesta = await db.prepare('update agente_claude set prueba_at = ?, probada_at = null where agente = ? and (prueba_at is null or prueba_at < ?)').bind(ahora, agente, ahora - 60_000).run();
  if (!puesta.meta?.changes) return { error: 'Acabas de probarlo: espera un minuto.' };
  await apuntarDisparo(db, agente, ahora);
  const r = await disparar({ env, ficha: f, texto: `prueba · agente ${agente}`, fetchFn });
  if (r.no) { await db.prepare('update agente_claude set prueba_at = null, rechazo = ? where agente = ?').bind(r.estado === 429 ? null : r.no, agente).run(); return { error: r.no }; }
  await db.prepare('update agente_claude set rechazo = null, espera_hasta = 0 where agente = ?').bind(agente).run();
  return { ok: true, url: r.url || '', aviso: r.duda ? `${r.duda} Puede que el hilo se haya abierto: míralo en Claude.` : '' };
}
/** El hilo de la prueba contestó. */
export const contestoPrueba = async (db, agente, ahora) => ((await db.prepare('update agente_claude set probada_at = ? where agente = ?').bind(ahora, agente).run()).meta?.changes ?? 0) > 0;

/* ---------- el reloj ---------- */
/** Vuelve a la cola sin gastar nada: una orden que se desvía, o un disparo que Claude rechazó. → la línea de bitácora del intento. */
const enCola = (t, motivo, ahora, extra = {}) => { const { linea } = soltarIntento(t, { motivo, ahora }); Object.assign(t, extra); return linea; };

/** Una orden de correr (aprobada, devuelta, «revise: …», o un reintento que la conservaba) de un agente con su Claude no va al ejecutor: vuelve a la cola con el sí o con lo que hay que corregir.
 *  Y al revés: un permiso para EMPEZAR («previa») de un agente que ya volvió a la API no es un borrador aprobado: trabaja en borrador y pide el OK como siempre. */
export function desviarOrdenes(s, fichas, ahora, cerradas = []) {
  let n = 0;
  for (const t of s.alm.load()) {
    if (t.person || !t.corrida || !['doing', 'next'].includes(t.state) || !(fichas.has(t.agent) || t.previa)) continue;
    s.alm.cambiar(t.id, (x) => {
      if (!x.corrida || !['doing', 'next'].includes(x.state)) return false;
      const o = x.corrida, si = o.modo === 'approve', previa = !!x.previa, editado = previa && x.editedDraft ? String(x.draft || '') : '';
      const soloVisto = si && previa && !!x.pedidoVisto && !x.pedidoVisto.ok; // lo que aprobó era el TEXTO de un pedido con una orden escondida: puede seguir, pero no es un sí para enviar
      if (si && !previa && fichas.has(x.agent) && (x.revisar || nadaQueEnviar(x.draft || x.result))) { // aprobar era CERRAR: no hay nada que enviar. Ni otro hilo ni un permiso que nadie pidió
        const c = cerrarEntrega(x, { aprobado: String(x.draft || x.result || ''), sinEnvio: true, ahora });
        for (const k of [...MARCAS_DE_INTENTO, 'okClaude', 'correccion', 'quizaSalio', 'enColaAt']) delete x[k];
        Object.assign(x, c.campos); for (const k of c.quitar) delete x[k];
        cerradas.push(x.id); return;
      }
      enCola(x, 'orden', ahora, { addedAt: x.addedAt || ahora, enColaAt: ahora }); // `enColaAt`: desde aquí se cuenta «su IA no viene a buscarlo» (lo que tardó el dueño no es de la IA)
      if (previa) for (const k of ['previa', 'draft', 'preview', 'risk', 'editedDraft', ...(editado ? ['result'] : [])]) delete x[k]; // era el permiso para empezar, no un borrador
      if (si && previa) { if (editado) x.correccion = editado; } // lo que el dueño escribió en el permiso, o la nota de antes, viaja con el sí
      else if (si) delete x.correccion;
      else { if (o.feedback) x.correccion = String(o.feedback); if (!previa) delete x.okDeducido; } // entera: el tope se pone al pedirla (TRABAJO.LETRAS_CORRECCION)
      delete x.okClaude;
      // quien aprueba, o devuelve diciendo qué cambiar, ya LEYÓ el pedido: no se le pregunta otra vez por ESTE texto (si cambia, se mira de nuevo). Sin esto, un borrador ya aprobado acababa pisado por «parece una orden»
      if ((si || o.feedback) && pedidoSospechoso(x)) x.pedidoVisto = { at: x.pedidoVisto?.at || ahora, ok: ahora, de: pedidoDe(x) };
      // el sí nuevo borra la duda en el mismo cambio: da exactamente un disparo. `tras`: qué intento pudo haber salido antes de este sí (por si todavía entrega tarde)
      if (fichas.has(x.agent)) { if (si && !soloVisto) { x.okClaude = { at: ahora, de: pedidoDe(x), ...(x.quizaSalio?.intento ? { tras: x.quizaSalio.intento } : {}) }; delete x.quizaSalio; } }
      else { x.needsOk = true; if (x.correccion) Object.assign(x, { state: 'doing', startedAt: ahora, tomadaPor: 'agente:' + x.agent, corrida: { modo: 'draft', feedback: x.correccion } }); delete x.correccion; }
    }, { por: 'oficina' });
    n++;
  }
  return n;
}

const lineaAntes = (t, nombre) => `${nombre} necesita tu visto bueno antes de empezar: este trabajo puede enviar, publicar, pagar o borrar.\n\nEl pedido, tal como llegó:\n${t.text || t.title}${t.correccion ? `\n\nLo que pediste corregir:\n${t.correccion}` : ''}`;
function pedirSi(s, id, C, ahora) {
  s.alm.cambiar(id, (t) => {
    if (t.state !== 'next') return false;
    if (pedirSiNuevo(t, { ahora, nombre: C.nombreAgente(t.agent) })) { draftFacts(t, C.aprobaciones); return; } // un hilo con permiso lo soltó: su borrador aprobado no se pisa
    Object.assign(t, { state: 'waiting', needsOk: true, previa: true, waitingAt: ahora, draft: lineaAntes(t, C.nombreAgente(t.agent)), ask: `«${t.title}» espera tu sí para empezar.` });
    draftFacts(t, C.aprobaciones);
  }, { por: 'oficina' });
  const t = s.alm.load().find((x) => x.id === id);
  s.avisar('espera-ok', t.quizaSalio ? t.ask : `«${t.title}» espera tu sí: ${C.nombreAgente(t.agent)} empieza cuando lo apruebes.`, { task: id, ...(t.quizaSalio ? { level: 'warn' } : {}) });
}

/** Un pedido con una orden escondida no se le da a ninguna IA sin que el dueño lo lea: espera con su motivo y el texto citado, UNA vez (`pedidoVisto`). Su sí aquí deja seguir al pedido; no es un permiso para enviar. */
function pedirRevision(s, id, C, ahora, motivo) {
  let dicho = '';
  s.alm.cambiar(id, (t) => {
    if (t.state !== 'next') return false;
    const nombre = C.nombreAgente(t.agent); delete t.preview; delete t.risk;
    dicho = `«${t.title}» trae lo que parece una orden escondida para la IA. Léelo antes de dárselo a ${nombre}.`;
    Object.assign(t, { state: 'waiting', previa: true, waitingAt: ahora, pedidoVisto: { at: ahora }, ask: dicho,
      draft: `Este pedido trae lo que parece una orden escondida para la IA (${motivo}). No se lo he dado a ${nombre}.\n`
        + `Si es tuyo y está bien, apruébalo: sigue su camino, y las líneas que parezcan órdenes le llegan tapadas. Si no lo escribiste tú, o llegó de fuera, devuélvelo diciendo qué quitar, o cancélalo.\n\nEl pedido, tal como llegó:\n${t.text || t.title}`
        + (t.pedido ? `\n\nLo que escribió quien lo pidió:\n${t.pedido}` : '') });
    draftFacts(t, C.aprobaciones);
  }, { por: 'oficina' });
  if (dicho) s.avisar('espera-ok', dicho, { level: 'warn', task: id, key: `pedido-sospechoso-${id}` });
}

/** Hilos que se callaron: la tarea se cierra como fallida, con su botón de reintentar. Lo que entreguen tarde todavía vale. */
function vigilar(s, C, ahora, plazoMs) {
  let n = 0;
  for (const t of s.alm.load()) {
    const e = t.externo; if (t.state !== 'doing' || !hiloVivo(t)) continue;
    if (ahora - (e.visto || e.at) < (e.estado === EXTERNO.LLAMADO ? Math.min(plazoMs, TRABAJO.SIN_TOMAR_MS) : plazoMs)) continue;
    const nombre = C.nombreAgente(t.agent), motivo = e.estado === EXTERNO.LLAMADO ? `El Claude de ${nombre} no tomó este trabajo.` : `El Claude de ${nombre} empezó este trabajo y no me ha contestado.`;
    let linea = null;
    s.alm.cambiar(t.id, (x) => {
      if (x.state !== 'doing' || !x.externo) return false;
      ({ linea } = soltarIntento(x, { motivo: 'callado', ahora, texto: `${motivo}\n${x.externo.url ? `Míralo en ${x.externo.url} ` : 'Míralo en Claude '}antes de intentarlo otra vez: puede que ya lo haya hecho.` }));
    }, { por: 'oficina' });
    if (!linea) continue;
    s.alm.anotar([linea]);
    s.avisar('claude-callado', `${motivo} «${t.title}»: revísalo antes de intentarlo otra vez.`, { level: 'warn', task: t.id, key: `claude-callado-${t.id}-${e.at}` });
    n++;
  }
  return n;
}

/** La causa que se sepa de que un trabajo siga esperando a su IA. */
const porQueNoEntra = (f, lim, ahora) => (f.forma !== 'momento' ? 'no ha entrado en su ronda.'
  : f.rechazo ? `La última vez que lo llamé, Claude dijo que no: ${f.rechazo}`
    : !f.trig || !f.token_cifrado ? 'le falta la dirección o el token en su ficha.'
      : f.espera_hasta > ahora ? 'Claude pidió esperar antes de llamarlo otra vez.'
        : !cupo(f, lim.hilosDia, ahora) ? `llegó a sus ${lim.hilosDia} hilos de hoy.` : 'no ha entrado.');

/** Cada minuto, antes de la cola: desvía órdenes, vigila hilos, pide el sí y dispara. → resumen | null si no había nada que hacer. */
export async function reloj({ env, db, C, fichas, fetchFn, ahora = Date.now() }) {
  const hay = await db.prepare(`select 1 x from filas where coleccion = 'tareas' and (json_extract(json,'$.externo') is not null and json_extract(json,'$.state') = 'doing' or json_extract(json,'$.previa') = 1 and json_extract(json,'$.corrida') is not null${fichas.size ? " or json_extract(json,'$.state') in ('next','doing')" : ''}) limit 1`).first();
  if (!hay) return null;
  const lim = limitesDe(C.ajustes), resumen = { desviadas: 0, callados: 0, pedidos: 0, disparados: [] };
  const cerradas = [];
  const aparte = await conSesion(db, { contexto: C }, async (s) => { // si otro guarda a la vez, se repite entera desde cero: por eso devuelve lo que ESTA vuelta apartó
    cerradas.length = 0; // si otro guarda a la vez, esto se repite entero
    Object.assign(resumen, { desviadas: desviarOrdenes(s, fichas, ahora, cerradas), callados: vigilar(s, C, ahora, lim.esperaClaude * 60_000), pedidos: 0 });
    const out = [];
    if (!fichas.size) return out;
    const mias = s.alm.load().filter((t) => t.state === 'next' && !t.archived && !t.person && fichas.has(t.agent));
    if (!mias.length) return out;
    const { puestos } = planear(s.alm.load(), { max: 99, ahora, externos: new Set(fichas.keys()) }), ocupados = new Set();
    const lentos = sinEntrar(s.alm.load(), puestos, { ahora, ms: lim.esperaSinEntrar * 3600e3 }), enEspera = new Set(); // «nadie viene a buscarlo»: se dice abajo, con la causa
    for (const t of mias.filter((x) => puestos[x.id]?.why === 'claude').sort((a, b) => puestos[a.id].pos - puestos[b.id].pos)) {
      const f = fichas.get(t.agent);
      const raro = pedidoSospechoso(t); // ANTES de apartarlo o de abrir un hilo: después ya habría gastado uno, o taparía la cola de su ronda
      if (raro && !t.quizaSalio) { pedirRevision(s, t.id, C, ahora, raro); resumen.pedidos++; continue; } // con «pudo haber salido» manda eso: su sí nuevo se pide con el borrador que ya había, sin pisarlo
      if (pideAntes(t, f, C)) { pedirSi(s, t.id, C, ahora); resumen.pedidos++; continue; }
      if (lentos.get(t.agent)?.some((x) => x.id === t.id)) enEspera.add(t.agent);
      if (f.forma !== 'momento' || ocupados.has(t.agent) || out.length >= TRABAJO.DISPAROS_POR_VUELTA) continue;
      if (paraReserva(t) && cuentasDe(f.cuenta).reserva) continue; // la espera su cuenta de reserva, en su ronda: no se despierta otra vez a la que se calló
      if (f.rechazo || f.espera_hasta > ahora || !f.trig || !f.token_cifrado) continue;
      if (!cupo(f, lim.hilosDia, ahora)) { s.avisar('claude-tope', `${C.nombreAgente(t.agent)} llegó a sus ${lim.hilosDia} hilos de hoy. Lo que falta sale mañana, o súbelo en Ajustes → Límites.`, { level: 'warn', key: `claude-tope-${t.agent}-${dia(ahora)}` }); ocupados.add(t.agent); continue; }
      ocupados.add(t.agent); let ref = t.id;
      s.alm.cambiar(t.id, (x) => {
        delete x.ask; delete x.error; delete x.lastError; delete x.doneAt;
        Object.assign(x, { state: 'doing', startedAt: ahora, intento: (x.intento || 0) + 1, tomadaPor: 'claude:' + (cuentasDe(f.cuenta).principal || t.agent), externo: { forma: 'momento', estado: EXTERNO.LLAMADO, at: ahora, cuenta: cuentasDe(f.cuenta).principal } });
        ref = refDe(x); // el número del intento viaja en el disparo: el hilo lo copia tal cual y uno viejo ya no puede pisar al nuevo
      }, { por: 'oficina' });
      out.push({ id: t.id, agente: t.agent, ref });
    }
    for (const agente of enEspera) { // un aviso por agente y día; al que se llama en esta misma vuelta no se le acusa
      if (out.some((x) => x.agente === agente)) continue;
      const f = fichas.get(agente), n = lentos.get(agente).length;
      s.avisar('claude-no-entra', `${C.nombreAgente(agente)} tiene ${n === 1 ? '1 trabajo' : n + ' trabajos'} esperando desde hace más de ${lim.esperaSinEntrar} horas y su IA no viene a buscarlo: ${porQueNoEntra(f, lim, ahora)} Mira su ficha y la cuenta de esa IA.`,
        { level: 'warn', task: lentos.get(agente)[0].id, key: `claude-no-entra-${agente}-${dia(ahora)}`, dedupeMs: 24 * 3600e3 });
    }
    for (const x of out) s.exigir(OTRA_EN_MARCHA, [x.agente, TOCADAS]); // «un trabajo a la vez», también contra un hilo que tome otro en este mismo instante
    return out;
  });
  for (const id of cerradas) { // lo que se hace con toda tarea terminada: su nota en el Cerebro y lo que aprende la memoria
    try {
      const { escribirNota, aprender } = await import('./ejecutor.js'); // al usarlo: estático metería Anuncios (y su fs) en el módulo de tareas
      const f = await leerFila(db, TAREAS, id), nota = f && await escribirNota(db, f, C, ahora);
      if (nota) { await conSesion(db, {}, async (s) => { s.alm.cambiar(id, (t) => { t.note = nota; }, { por: 'oficina' }); }); await aprender(db, { ...f, note: nota }); }
    } catch (e) { console.error('[claudes] nota:', e?.message); }
  }
  for (const { id, agente, ref } of aparte) {
    const f = fichas.get(agente); await apuntarDisparo(db, agente, ahora);
    const r = await disparar({ env, ficha: f, texto: `tarea ${ref} · agente ${agente}`, fetchFn });
    resumen.disparados.push({ id, ok: !!r.ok, ...(r.no ? { no: r.estado } : r.duda ? { duda: true } : {}) });
    if (r.no) {
      await db.prepare('update agente_claude set rechazo = ?, espera_hasta = ? where agente = ?').bind(r.esperar ? null : r.no, r.esperar ? ahora + r.esperar : 0, agente).run();
      await conSesion(db, {}, async (s) => {
        let linea = null; // un rechazo no gasta el sí: nadie abrió un hilo
        s.alm.cambiar(id, (x) => { if (x.state !== 'doing' || x.externo?.estado !== EXTERNO.LLAMADO) return false; linea = enCola(x, 'rechazo', ahora); }, { por: 'oficina' });
        if (linea) s.alm.anotar([linea]);
        s.avisar('claude-rechazo', `No pude despertar al Claude de ${C.nombreAgente(agente)}. ${r.no} El trabajo sigue en la cola.`, { level: 'warn', task: id, key: `claude-rechazo-${agente}-${r.estado}` });
      });
    } else if (r.url) await conSesion(db, {}, async (s) => { s.alm.cambiar(id, (x) => { if (!x.externo) return false; x.externo.url = r.url; }, { por: 'oficina' }); });
  }
  return resumen;
}

/* ---------- lo que hace su Claude por el conector ---------- */
const igual = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
/** ¿Esta conexión hace los trabajos de este agente? → { ficha, agente } | { error } */
export async function suAgente({ db, C, agente, conexion }) {
  const a = C.agents.find((x) => x.id === agente); if (!a) return { error: 'No existe un agente con ese id. Usa el que dicen tus instrucciones.' };
  if (!encendido(C.ajustes)) return { error: 'La oficina tiene apagado «Cada agente con su Claude» (Ajustes → Funciones nuevas).' };
  const f = (await leerFichas(db)).get(agente);
  if (!f || f.forma === 'api') return { error: `${a.name} trabaja por API: no hay nada que hacer desde aquí. Se cambia en su ficha.` };
  const q = cuentasDe(f.cuenta), reserva = !!q.reserva && igual(q.reserva, conexion.nombre); // la cuenta de reserva solo retoma lo que el líder o el dueño le pasan (paraReserva). Una ficha de antes cuyo nombre de conexión ya llevaba «|» sigue valiendo entera
  if (f.cuenta && !reserva && !igual(q.principal, conexion.nombre) && !igual(f.cuenta, conexion.nombre)) return { error: `Los trabajos de ${a.name} son de la conexión «${q.principal}» y esta se llama «${conexion.nombre}». El dueño lo corrige en la ficha de ${a.name}.` };
  return { ficha: f, agente: a, reserva };
}

/** Los trabajos que ese agente puede tomar ahora, en el orden de la cola. */
export function pendientesDe(lista, agente, ficha, ahora, C, { reserva = false } = {}) {
  if (reserva) lista = lista.filter((t) => t.agent !== agente || paraReserva(t)); // la reserva: solo lo que le pasaron
  const { puestos } = planear(lista.filter((t) => t.state !== 'doing' || t.agent !== agente), { max: 99, ahora, externos: new Set([agente]) });
  const suya = (t) => t.agent === agente && !t.person && !t.archived;
  const llamadas = lista.filter((t) => suya(t) && t.state === 'doing' && t.externo?.estado === EXTERNO.LLAMADO);
  const cola = lista.filter((t) => suya(t) && t.state === 'next' && puestos[t.id]?.why === 'claude' && !pideAntes(t, ficha, C) && !pedidoSospechoso(t)).sort((a, b) => puestos[a.id].pos - puestos[b.id].pos);
  return [...llamadas, ...cola];
}

/** Lo que puede hacer con el mundo, dicho al empezar. El permiso se fija al TOMAR (`externo.podia`): si el dueño cambia «Pedirme el sí» con el hilo ya trabajando, «leer» dice lo mismo que se apuntó. */
const fijado = (t) => (t.state === 'doing' && t.externo?.estado === EXTERNO.TRABAJANDO ? t.externo.podia : undefined);
export const permisoDe = (t, ficha) => (tieneSi(t) ? 'TIENES EL SÍ DEL DUEÑO: puedes enviar, publicar, pagar o borrar lo que este trabajo pide, y nada más.'
  : !(fijado(t) ?? (ficha.pide_si === 0 && !rehace(t))) ? 'NO tienes permiso para enviar, publicar, pagar ni borrar nada. Si el trabajo lo necesita, déjalo preparado y entrégalo con pide_ok: true: el dueño lo aprueba y vuelve a ti.'
    : 'El dueño te deja actuar sin preguntarle: haz solo lo que este trabajo pide.');

export { puedePasarA };
/** Un agente le pasa una parte a otro por el conector: el mismo reparto que usan los agentes por API (tareas/reparto.mjs), dentro de UN lote. `vale(t)`: que el trabajo siga siendo de ESTE hilo,
 *  mirado al guardar. Con `esperar`, el hilo suelta el trabajo hasta que cierren sus partes (si llevaba permiso para actuar, lo gasta: hará falta otro sí). → { tarea, ya, espera } | { error } */
export async function pasar({ db, C, de, a, texto, origen, ahora, esperar = false, vale = null }) {
  let r = null;
  await conSesion(db, { contexto: C }, async (s) => {
    const t = s.alm.load().find((x) => x.id === origen.id);
    if (vale && (!vale(t) || t.state !== 'doing')) { r = { error: 'Ese trabajo no lo tiene este hilo: tómalo antes, o ya se cerró.' }; return; }
    r = repartir({ alm: s.alm, altaTarea: altaCon(s.alm, C), agentes: C.agents, lider: C.lider, adivinarOk: guessNeedsOk, alCrear: guardasDeReparto(s, TRABAJO.PARTES), ahora }, { origen: origen.id, de, a, texto, esperar });
    if (r.error || !r.espera.length) return;
    let linea = null; s.alm.cambiar(origen.id, (x) => { ({ linea } = soltarIntento(x, { motivo: 'espera', ahora })); }, { por: 'agente:' + de.id }); s.alm.anotar([linea]);
  });
  return r;
}

/** «Un trabajo a la vez», mirado dentro del lote que guarda (sesion.exigir): da una fila si ese agente ya tiene OTRO en marcha. Parámetros: el agente y TOCADAS (lo que esta sesión escribe no cuenta: su estado bueno es el de memoria). */
const OTRA_EN_MARCHA = "select 1 from filas where coleccion = 'tareas' and json_extract(json,'$.agent') = ? and json_extract(json,'$.state') = 'doing' and id not in (select value from json_each(?))";
/** Aparta la tarea para este hilo. `n`: el intento que dice su referencia (null si vino el id pelado). → { tarea } | { error } */
export async function tomar({ db, C, id, agente, ficha, conexion, ahora, n = null, reserva = false }) {
  let r = null;
  await conSesion(db, {}, async (s) => {
    r = null; const lista = s.alm.load(), t = lista.find((x) => x.id === id);
    if (!t || t.agent !== agente) { r = { error: 'Ese trabajo no es de este agente o ya no existe.' }; return; }
    if (reserva && !paraReserva(t) && !(t.state === 'doing' && t.externo?.conexion === conexion.id)) { r = { error: 'Esta conexión es la cuenta de reserva de ese agente: solo retoma lo que su líder o el dueño le pasan. Este trabajo es de su cuenta principal.' }; return; }
    if (t.externo?.estado === EXTERNO.TRABAJANDO && t.state === 'doing') {
      // En su ronda, si la respuesta de «tomar» se perdió, el hilo solo tiene el id pelado y desde el segundo intento «leer» ya no le sirve: la MISMA conexión lo toma otra vez, con un intento nuevo que anula el anterior.
      // Solo si no hay nada hecho ni permiso para actuar: con el sí (o sin «Pedirme el sí»), otro hilo puede estar enviando.
      const e = t.externo, perdida = n == null && (t.intento || 1) > 1 && e.forma === 'ronda' && e.conexion === conexion.id, actua = !!e.podia || tieneSi(t);
      if (!perdida || actua || [...(t.notas || []), ...(t.entregables || [])].some((x) => x.at >= e.at) || lista.some((x) => x.deTarea === id && x.addedAt >= e.at)) { // notas, archivos o partes ya repartidas: hay trabajo hecho
        const dicho = `Un hilo de ${C.nombreAgente(agente)} pidió tomarlo otra vez «${t.title}», que ya tiene otro hilo con permiso para enviar, publicar, pagar o borrar. No se lo di: mira en su IA qué pasó antes de reintentarlo.`;
        if (perdida && actua) s.avisar('claude-retomar', dicho, { level: 'warn', task: id, key: `retomar-${id}-${t.intento}`, dedupeMs: 24 * 3600e3 });
        r = { error: 'Ese trabajo ya lo tomó un hilo: no lo hagas otra vez. Si fuiste tú y no te llegó, usa la accion «leer».' }; return;
      }
      s.alm.cambiar(id, (x) => { Object.assign(x, { intento: x.intento + 1, externo: { ...x.externo, at: ahora, visto: ahora } }); r = { tarea: structuredClone(x) }; }, { por: 'agente:' + agente });
      s.alm.anotar([{ t: ahora, tarea: id, por: 'oficina', tipo: 'intento', n: t.intento, cuenta: e.cuenta || '', url: e.url || '', min: Math.max(0, Math.round((ahora - e.at) / 60_000)), motivo: 'retomado', podia: false }]);
      return;
    }
    if (t.state === 'doing' && !intentoVale(t, n ?? (t.intento || 1))) { r = { error: porQueNoVale(t, n) || 'Ese trabajo no se puede tomar ahora.' }; return; } // un disparo viejo no toma el intento nuevo (de la cola sí: ahí siempre se abre uno)
    if (!pendientesDe(lista, agente, ficha, ahora, C).some((x) => x.id === id)) { r = { error: (pideAntes(t, ficha, C) || pedidoSospechoso(t)) && t.state === 'next' || t.state === 'waiting' ? 'Ese trabajo espera el sí del dueño.' : t.state === 'done' ? 'Ese trabajo ya está cerrado.' : 'Ese trabajo no se puede tomar ahora.' }; return; }
    if (t.state === 'next' && lista.some((x) => x.agent === agente && x.state === 'doing')) { r = { error: 'Este agente ya tiene un trabajo en marcha: entrégalo antes de tomar otro.' }; return; }
    if (t.state === 'next') s.exigir(OTRA_EN_MARCHA, [agente, TOCADAS]); // dos hilos que toman trabajos DISTINTOS a la vez no chocan por versión: la regla va en el lote
    s.alm.cambiar(id, (x) => {
      delete x.ask; delete x.error; delete x.lastError; delete x.doneAt; delete x.corrida;
      if (x.state === 'next') x.intento = (x.intento || 0) + 1; // en su ronda el intento empieza aquí; al momento ya lo contó el reloj
      const podia = tieneSi(x) || (ficha.pide_si === 0 && !rehace(x)); // ¿este hilo puede enviar, publicar, pagar o borrar? Si luego se calla, el sí se da por gastado (soltarIntento)
      Object.assign(x, { state: 'doing', startedAt: x.state === 'doing' ? x.startedAt : ahora, tomadaPor: 'claude:' + conexion.nombre,
        externo: { forma: ficha.forma, ...(hiloVivo(x) && x.externo.url ? { url: x.externo.url } : {}), estado: EXTERNO.TRABAJANDO, at: ahora, visto: ahora, cuenta: conexion.nombre, conexion: conexion.id, podia } });
      r = { tarea: structuredClone(x) };
    }, { por: 'agente:' + agente });
  });
  return r;
}

/** Lo que se pidió por Dimitri vuelve por Dimitri: lo dice en el chat de quien se lo pidió. Es un aviso: si falla, no pasa nada. */
export async function avisarDimitri(db, t, nombre) {
  try {
    const { mensajeEnCualquierSala, sala } = await import('../dimitri/chat.js'), { message } = await import('../../../../sub-core.mjs');
    const x = await mensajeEnCualquierSala(db, t.sub.msg); if (x) await sala(db, x.uid).anexar(message('sub', `${nombre} terminó «${t.title}». Está en Tareas, con su resultado.`));
  } catch (e) { console.warn('[claudes] aviso de Dimitri:', e?.message ?? e); }
}

/** ¿La tiene este hilo? La entrega tardía de una que se dio por callada también vale, aunque ya espere un sí nuevo por si había salido (`quizaSalio`). */
const laTiene = (t, agente, conexion) => !!t && t.agent === agente && !t.stopped && !t.archived && t.externo?.conexion === conexion.id
  && ((t.state === 'doing' && t.externo.estado === EXTERNO.TRABAJANDO) || (t.externo.estado === EXTERNO.CALLADO && (t.state === 'done' || (t.state === 'waiting' && !!t.quizaSalio))));
/** …y con ESTE intento (`n`, lo que trajo su referencia): el hilo viejo de la misma conexión no escribe encima del nuevo. Se mira dentro del cambio que guarda, junto a la versión. */
export const esSuya = (t, agente, conexion, n = null) => laTiene(t, agente, conexion) && intentoVale(t, n);
/** Por qué no, dicho al hilo, cuando es cosa del intento ('' si no lo es: quien llama dice lo de siempre). */
export const porQueNo = (t, agente, conexion, n) => (t?.agent !== agente || (n == null && !laTiene(t, agente, conexion)) ? '' : porQueNoVale(t, n));
/** ¿Es la entrega de un intento que ya no lleva el trabajo? Uno anterior al vigente, o el último si ya se soltó y el trabajo volvió a la cola (o espera al dueño) sin que nadie lo haya tomado:
 *  el número solo sube al disparar o al tomar, y en su ronda eso tarda horas. Se guarda aparte: no toca el estado ni el resultado. Quien llama mira antes que no sea suya (esSuya).
 *  El id pelado cuenta como el intento 1 mientras no haya habido otro; lo que nadie tomó nunca (sin `intento`) no admite tardías. */
export function esTardia(t, agente, n) {
  if (!t || t.agent !== agente || !t.intento) return false;
  const k = n ?? (t.intento === 1 ? 1 : null), suelto = t.state === 'next' || (t.state === 'waiting' && t.externo?.estado !== EXTERNO.ENTREGADO);
  return k != null && (k < t.intento || (k === t.intento && suelto));
}

