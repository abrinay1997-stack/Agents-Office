// UNA llamada al modelo con herramientas (Messages API de Anthropic, o la de Meta Muse, que habla el mismo formato). El bucle (llamar, ejecutar las herramientas
// que pide, volver a llamar) lo gobierna ejecutor.js, paso a paso, para poder cortar entre una vuelta y otra y seguir en la siguiente invocación.
import { errorDeApi, esSinSaldo } from '../agentes.js';
import { modelFor, modelId, normModelNube as normModel, MODEL_KEYS_NUBE, FROM_TEXT } from '../../../../src/models.js';
import { delAjuste, buscar as buscarModelo } from '../../../../modelos-core.mjs';

const API_ANTHROPIC = 'https://api.anthropic.com/v1/messages';
const MARCA_CACHE = { type: 'ephemeral' };
const API_META = 'https://api.meta.ai/v1/messages';

/** Qué modelo corre una cosa. Precedencia: tarea > rutina > agente (campo `model` del roster) > Ajustes → Modelos (agente > departamento > función > oficina) > AI_MODELO > Ajustes «model» > Sonnet.
 *  `modelos`: el documento de Ajustes → Modelos (modelos-core.mjs); `funcion`: dimitri, redactar, resumen, enrutador, revision (sin ella y con agente, es «agentes»).
 *  → { id, meta, proveedor, caps, pick, de }: `de` dice de dónde salió, para decírselo al dueño. */
export function elegirModelo({ task = {}, agent = {}, env = {}, cfgModelo = '', modelos = null, funcion = '', depto = '' } = {}) {
  const pick = modelFor({ task: task.model, routine: task.routineModel, agent: agent.model, office: cfgModelo }, MODEL_KEYS_NUBE);
  const caps = id => { const m = buscarModelo(id, modelos); return m ? { herramientas: !!m.herramientas, vision: !!m.vision, razonamiento: !!m.razonamiento } : { herramientas: !/^muse-/i.test(id), vision: !/^muse-/i.test(id), razonamiento: false }; };
  const salida = (id, de, p = pick) => { const meta = /^muse-/i.test(id); return { id, meta, proveedor: meta ? 'meta' : 'anthropic', caps: caps(id), pick: p, de }; };
  if (pick.from !== 'office') return salida(modelId(pick.model), `${FROM_TEXT[pick.from]} (${pick.model})`);
  const aj = delAjuste(modelos, { funcion: funcion || (agent.id || depto || agent.department ? 'agentes' : ''), agente: agent.id || '', depto: depto || agent.department || '' });
  if (aj) return salida(aj.id, aj.de, { model: normModel(aj.id), from: 'ajuste' });
  const delaOficina = String(env.AI_MODELO || '').trim();
  if (/^muse-/i.test(delaOficina)) return salida(delaOficina, 'AI_MODELO (secreto del Worker)');
  const id = /^claude-/i.test(delaOficina) ? delaOficina : modelId(normModel(pick.model));
  return salida(id, /^claude-/i.test(delaOficina) ? 'AI_MODELO (secreto del Worker)' : 'el valor por defecto de la oficina');
}

/** Un modelo del catálogo por su id (para caer a uno capaz). */
export function modeloPorId(id, modelos = null, de = '') {
  const m = buscarModelo(id, modelos), meta = /^muse-/i.test(id);
  return { id, meta, proveedor: meta ? 'meta' : 'anthropic', caps: m ? { herramientas: !!m.herramientas, vision: !!m.vision, razonamiento: !!m.razonamiento } : { herramientas: !meta, vision: !meta, razonamiento: false }, pick: { model: normModel(id), from: 'ajuste' }, de };
}

/** El nombre que ve la API (a-z, 0-9, _ y -, hasta 64): `mcp__gmail__search.threads` → `mcp__gmail__search_threads`. Devuelve { alias, original }. */
export function aliasDeHerramienta(original, usados = new Set()) {
  let a = String(original).replace(/[^A-Za-z0-9_-]/g, '_');
  if (a.length > 64) a = a.slice(0, 55) + '_' + [...a].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36).slice(0, 8);
  let k = a, i = 2; while (usados.has(k)) k = a.slice(0, 60) + '_' + i++;
  usados.add(k); return k;
}

/** Muse SIEMPRE razona, y lo que piensa cuenta dentro de `max_tokens`: con el tope justo de una respuesta corta (200 a 800) contestaría vacío. Se le suma este margen. */
export const MARGEN_MUSE = 2000;
export const topeDeSalida = (modelo, maxTokens) => (/^muse-/i.test(modelo.id) ? maxTokens + MARGEN_MUSE : maxTokens);
/** Cuánto piensa Muse si nadie lo dice: Ember, poco (de fábrica usa el máximo); Spark, poco en una llamada corta y lo que él decida en el resto. */
const esfuerzoMuse = (id, maxTokens) => (/^muse-ember/i.test(id) || maxTokens <= 1000 ? 'low' : null);

/** El cuerpo y las cabeceras de la petición (puro: se prueba sin red). `herramientas`: [{ alias, descripcion, esquema }].
 *  `sinHerramientas`: este turno no puede llamar a ninguna (la última vuelta de un bucle, o lo leído traía órdenes escondidas). NUNCA se logra quitando `tools`: en Claude 5 un bloque de razonamiento (`thinking`)
 *  solo vale en la conversación exacta que lo produjo, y cambiar la lista de herramientas a mitad la invalida (HTTP 400 «Invalid signature in thinking block… bound to a different conversation»).
 *  Se deja la lista idéntica y se apaga con `tool_choice: none`, que no forma parte de lo que se compara. */
export function armarLlamada({ env, modelo, sistema, mensajes, herramientas = [], maxTokens = 4000, sinHerramientas = false, sinPensar = false, esfuerzo = null }) {
  const cuerpo = { model: modelo.id, max_tokens: topeDeSalida(modelo, maxTokens), system: sistema, messages: mensajes };
  if (sinPensar && /^claude-haiku-5/.test(modelo.id)) cuerpo.thinking = { type: 'disabled' }; // solo para clasificar; otros modelos de Claude 5 lo rechazan (HTTP 400)
  if (esfuerzo && /^claude-(haiku|sonnet|opus|fable)-5/.test(modelo.id)) cuerpo.output_config = { effort: esfuerzo }; // lo que piensa cuenta dentro de max_tokens; un modelo que no lo admite no lo recibe
  if (modelo.meta) { const e = esfuerzo || esfuerzoMuse(modelo.id, maxTokens); if (e) cuerpo.output_config = { effort: e }; }
  if (herramientas.length) {
    // `definicion`: una herramienta que ejecuta el proveedor en su servidor (internet.js); va tal cual, en copia para no tocar el original con la marca de caché
    cuerpo.tools = herramientas.map(h => h.definicion ? { ...h.definicion } : ({ name: h.alias, description: String(h.descripcion || '').slice(0, 1000), input_schema: h.esquema || { type: 'object', properties: {} } }));
    // COS-01: caché de prompt. El orden de la API es tools → system → messages; la marca va al final de lo que NO cambia entre vueltas (la última herramienta y el sistema, que en una ejecución se arma una vez
    // y se guarda). No se marca ningún mensaje: la marca de un mensaje se movería cada vuelta y el prefijo no sería idéntico (regla de razonamiento-estable). Solo si hay herramientas = bucle de varias vueltas;
    // una llamada suelta (revisión, clasificar) no relee nada y escribir caché cuesta un 25 % más. Un sistema que ya viene en bloques (Dimitri) trae su propia marca y no se toca.
    // Meta guarda en caché el prefijo repetido por su cuenta: no lleva marcas.
    if (!modelo.meta) {
      if (typeof sistema === 'string' && sistema) cuerpo.system = [{ type: 'text', text: sistema, cache_control: MARCA_CACHE }];
      cuerpo.tools[cuerpo.tools.length - 1].cache_control = MARCA_CACHE;
    }
    if (sinHerramientas) cuerpo.tool_choice = { type: 'none' };
  }
  const clave = modelo.meta ? (env.META_API_KEY || env.MODEL_API_KEY) : env.ANTHROPIC_API_KEY;
  const cab = { 'content-type': 'application/json', 'anthropic-version': '2023-06-01' };
  if (modelo.meta) cab.authorization = `Bearer ${clave}`; else cab['x-api-key'] = clave;
  return { url: modelo.meta ? API_META : API_ANTHROPIC, cabeceras: cab, cuerpo, tieneClave: !!clave, secreto: modelo.meta ? 'META_API_KEY' : 'ANTHROPIC_API_KEY' };
}

/** Lo más que se espera una respuesta: menos que el candado de una corrida (5 min), para que una llamada colgada no la deje sin dueño y se repita a la vez. */
export const TOPE_LLAMADA_MS = 4 * 60_000;
const conTope = (tope, signal) => (signal ? AbortSignal.any([signal, tope]) : tope);

/** → { content, stop_reason, usage, model }. Lanza Error con un mensaje en español (sin clave ni cuerpo crudo) y el estado HTTP entre corchetes, para que reliability lo clasifique. */
export async function llamarModelo({ env, modelo, sistema, mensajes, herramientas, maxTokens, sinHerramientas = false, sinPensar = false, esfuerzo = null, fetchFn = (...a) => fetch(...a), presupuesto = null,
  signal = null, topeMs = TOPE_LLAMADA_MS }) {
  const p = armarLlamada({ env, modelo, sistema, mensajes, herramientas, maxTokens, sinHerramientas, sinPensar, esfuerzo });
  if (!p.tieneClave) throw Object.assign(new Error(`Falta el secreto ${p.secreto} en Cloudflare.`), { fatal: true });
  presupuesto?.externa();
  const tope = AbortSignal.timeout(topeMs);
  const lento = () => new Error(`El proveedor de IA tardó más de ${Math.max(1, Math.round(topeMs / 60_000))} minutos en contestar (network).`);
  let r;
  try { r = await fetchFn(p.url, { method: 'POST', headers: p.cabeceras, body: JSON.stringify(p.cuerpo), signal: conTope(tope, signal) }); }
  catch (e) { if (tope.aborted) throw lento(); throw new Error(`No se pudo llamar al proveedor de IA (network): ${String(e?.message || '').replace(/sk-[\w-]+/g, '«clave»').slice(0, 120)}`); }
  const datos = await r.json().catch(() => null);
  if (!datos && tope.aborted) throw lento();
  if (!datos && r.ok) throw new Error('La respuesta del proveedor de IA llegó cortada (network).'); // antes pasaba por una respuesta vacía
  if (!r.ok) throw Object.assign(new Error(`${errorDeApi(r.status, datos)} [HTTP ${r.status}]`), esSinSaldo(r.status, datos) ? { sinSaldo: true } : {});
  if (datos?.stop_reason === 'refusal') throw new Error('Claude declined this request');
  return { content: Array.isArray(datos?.content) ? datos.content : [], stop_reason: datos?.stop_reason || 'end_turn', usage: datos?.usage || {}, model: datos?.model || modelo.id };
}

export const textoDe = content => (content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
export const usosDe = content => (content || []).filter(b => b.type === 'tool_use');
