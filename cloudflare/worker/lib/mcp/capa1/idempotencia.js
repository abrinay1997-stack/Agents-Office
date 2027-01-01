// Idempotencia de las escrituras del conector (plan MCP §14.11): los clientes MCP reintentan, y una tarea o un cambio no debe duplicarse.
// Con `clave_idempotencia` la PRIMERA llamada reclama la clave (insert-if-absent: `guardarDoc(..., { espera: 0 })`, atómico en D1), hace el trabajo y apunta su resultado; la misma clave después
// devuelve ese resultado sin repetir el efecto, y si era un error, vuelve COMO error. Si se cayó a medias (queda «corriendo»), NO se rehace sola: podría haberse hecho.
// Lo que la herramienta DEVUELVE como error se recuerda y no se repite (plan del puente, E3), salvo que diga que no hizo nada con `sinEfecto: true` (una validación previa:
// «Falta resultado»): solo entonces se suelta la clave. Lo que LANZA sigue soltándola, como siempre (así dicen «no» casi todos los dominios, antes de tocar nada), menos un estado 5xx:
// ese es dudoso (la ruta pudo hacer algo antes de caerse), se recuerda como error y no se repite solo.
// Quien pasa `args` guarda su huella: la misma clave con OTROS datos es un error claro. Las claves guardadas antes (sin huella) valen como están.
// Sin clave, no hay nada que recordar. Cada clave vive en `docs` bajo `mcp.idem:<conexión>:<herramienta>:<clave>` y se poda a los 2 días (aquí mismo, de paso).
import { guardarDoc, leerDoc } from '../../almacen.js';

export const PREFIJO_IDEM = 'mcp.idem:';
const DOS_DIAS = 2 * 864e5;
const CORRIENDO_MS = 120_000;

async function podar(db) {
  try { await db.prepare("delete from docs where clave >= 'mcp.idem:' and clave < 'mcp.idem;' and actualizado < ?").bind(new Date(Date.now() - DOS_DIAS).toISOString()).run(); } catch { /* la poda nunca tumba una llamada */ }
}

const orden = (v) => (Array.isArray(v) ? v.map(orden) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, orden(v[k])])) : v);
/** Huella corta de los argumentos (sin la propia clave y sin importar el orden de los campos). No es un secreto: solo dice «son los mismos datos». */
export function huellaDe(args) {
  if (!args || typeof args !== 'object') return null;
  const { clave_idempotencia: _, ...resto } = args, t = JSON.stringify(orden(resto));
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + t.length.toString(36);
}
const dudoso = (e) => e?.status >= 500 && e?.sinEfecto !== true;
const ROTO = 'Esa llamada falló por dentro y puede que haya hecho algo.';

/** `fn()` → texto o { texto, esError?, sinEfecto? }. Devuelve siempre { texto, … } (sin `sinEfecto`). `args`: los argumentos de la llamada, para comparar su huella. */
export async function conIdempotencia(db, { conexionId, herramienta, clave, ms, fn, args = null }) {
  const normal = async () => { const r = await fn(); return typeof r === 'string' ? { texto: r } : (r || { texto: '' }); };
  const limpio = ({ sinEfecto: _, ...r }) => r;
  if (!clave) return limpio(await normal());
  const k = `${PREFIJO_IDEM}${conexionId}:${herramienta}:${clave}`, huella = huellaDe(args);
  const soltar = async () => { try { await db.prepare('delete from docs where clave = ?').bind(k).run(); } catch { /* la clave caduca sola */ } };
  try { await guardarDoc(db, k, { estado: 'corriendo', at: ms, ...(huella ? { huella } : {}) }, { espera: 0 }); }
  catch (e) {
    if (!e?.conflicto) throw e;
    const { valor } = await leerDoc(db, k);
    if (huella && valor?.huella && valor.huella !== huella) return { esError: true, texto: `La clave «${clave}» ya se usó con otros datos: no hice nada. Para una llamada distinta usa otra clave.` };
    if (valor?.estado === 'hecho') return { ...(valor.esError ? { esError: true } : {}), texto: `${valor.texto}\n\n(Esta misma llamada ya se había hecho con la clave «${clave}»: no se repitió.)` };
    if (valor?.estado === 'corriendo' && ms - (valor.at || 0) < CORRIENDO_MS) return { texto: 'Esa misma llamada sigue en curso: espera un momento y pregunta otra vez, sin repetirla.' };
    return { texto: `Una llamada anterior con la clave «${clave}» se interrumpió a medias. No la repito por si ya se hizo: mira la oficina y, si hace falta, usa otra clave.` };
  }
  const apuntar = async (texto, esError) => {
    try { await guardarDoc(db, k, { estado: 'hecho', at: ms, texto: String(texto ?? '').slice(0, 6000), ...(esError ? { esError: true } : {}), ...(huella ? { huella } : {}) }); }
    catch (e) { console.warn('[mcp] no se pudo apuntar la clave de idempotencia:', e?.message ?? e); }
  };
  let r;
  try { r = await normal(); }
  catch (e) { if (!dudoso(e)) await soltar(); else await apuntar(`${ROTO} No la repito: mira la oficina y, si hace falta, usa otra clave.`, true); throw e; }
  if (r.sinEfecto === true) { await soltar(); return limpio(r); }
  // el efecto YA ocurrió (o pudo ocurrir): si apuntar «hecho» falla, no se falla la llamada ni se suelta la clave (queda «corriendo» y un reintento no repite nada)
  await apuntar(r.texto, r.esError === true);
  await podar(db);
  return limpio(r);
}
