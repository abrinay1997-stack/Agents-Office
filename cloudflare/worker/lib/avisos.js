// Los avisos de la oficina (serve.mjs → notice): lo que el dueño debe saber sin abrir una tarea. N0.0 (D06): este archivo es el ÚNICO que los escribe.
// Hay dos almacenes, que el semáforo y Dimitri leen juntos (`salud.avisosTodos`):
//   · filas('avisos')  — tareas, agentes, disparadores, restablecer, resumen semanal: el destino por defecto;
//   · doc `notices`    — Contenido y Anuncios (la misma forma que data/notices.json: los últimos 200).
// Lo mismo dicho dos veces en 6 horas (misma `key`) se dice una (un aviso puede pedir otra ventana con `dedupeMs`: «uno al día»). La futura tabla `notificaciones` será una proyección ADICIONAL (por persona) que cuelgue de
// emitirAvisos(); no reemplaza a estos dos: el `read` global y los ids siguen donde estaban.
import { leerDoc, mutarDoc } from './almacen.js';
import { proyectar } from './notificaciones.js';

export const VENTANA_DEDUPE_MS = 6 * 3600e3;
export const TOPE_DOC = 200;      // lo último que guarda el doc `notices`
const LOTE_CLAVES = 40;           // claves por consulta de dedupe (D1: ≤ 100 parámetros)

const idAviso = (ahora, i = '') => `${ahora.toString(36)}${i}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Emite UN aviso. → el aviso guardado, o null si era repetido.
 * @param {object} aviso { kind, text, level='info', task=null, key=null, ...resto }
 * @param {object} o { ahora, destino: 'filas'|'doc', maxTexto (solo doc), largoId (solo doc) }
 */
export async function emitirAviso(db, aviso, o = {}) {
  const r = await emitirAvisos(db, [aviso], o);
  return r[0] ?? null;
}

/** Emite varios avisos de una vez (un solo lote). Repetidos (misma `key` en 6 h, contra lo guardado o dentro de la tanda) se descartan. → los avisos guardados. */
export async function emitirAvisos(db, avisos, { ahora = Date.now(), destino = 'filas', maxTexto = 0, largoId = 12 } = {}) {
  const t = typeof ahora === 'function' ? ahora() : ahora;
  const lista = (avisos || []).filter(Boolean).map(({ kind, text, level = 'info', task = null, key = null, ...resto }) => ({ kind, level, text: maxTexto ? String(text).slice(0, maxTexto) : text, task, key, ...resto }));
  if (!lista.length) return [];
  const guardados = destino === 'doc' ? await emitirEnDoc(db, lista, t, largoId) : await emitirEnFilas(db, lista, t);
  if (guardados.length) await proyectar(db, guardados, { ahora: t }); // N0: por persona, solo con el flag encendido; atrapa sus errores (un aviso no tumba la acción)
  return guardados;
}

async function emitirEnFilas(db, lista, t) {
  const claves = [...new Set(lista.map((a) => a.key).filter(Boolean))], recientes = new Map(), ventana = Math.max(VENTANA_DEDUPE_MS, ...lista.map((a) => a.dedupeMs || 0));
  for (let i = 0; i < claves.length; i += LOTE_CLAVES) { // una consulta por tanda de claves, no una por aviso
    const trozo = claves.slice(i, i + LOTE_CLAVES);
    const { results } = await db.prepare(`select json_extract(json,'$.key') k, max(orden) o from filas where coleccion = 'avisos' and orden > ? and json_extract(json,'$.key') in (${trozo.map(() => '?').join(',')}) group by 1`).bind(t - ventana, ...trozo).all();
    for (const r of results) recientes.set(r.k, r.o);
  }
  const nuevos = [];
  for (const { dedupeMs, ...a } of lista) { // `dedupeMs`: la ventana propia de ese aviso (no se guarda)
    if (a.key && (recientes.get(a.key) > t - (dedupeMs || VENTANA_DEDUPE_MS) || nuevos.some((x) => x.key === a.key))) continue;
    const id = idAviso(t, nuevos.length ? nuevos.length : '');
    nuevos.push({ id, t, read: false, ...a });
  }
  if (!nuevos.length) return [];
  const sentencias = nuevos.map((a) => db.prepare('insert into filas (coleccion, id, json, orden, actualizado) values (?,?,?,?,?) on conflict (coleccion, id) do nothing').bind('avisos', a.id, JSON.stringify(a), t, new Date(t).toISOString()));
  if (sentencias.length === 1) await sentencias[0].run(); else await db.batch(sentencias);
  return nuevos;
}

async function emitirEnDoc(db, lista, t, largoId) {
  const guardados = [];
  await mutarDoc(db, 'notices', [], (actual) => {
    guardados.length = 0; // mutarDoc puede repetir la función si hubo un choque
    const l = Array.isArray(actual) ? actual : [];
    for (const a of lista) {
      if (a.key && l.some((x) => x.key === a.key && t - x.t < VENTANA_DEDUPE_MS)) continue;
      const n = { id: crypto.randomUUID().slice(0, largoId), t, kind: a.kind, level: a.level, text: a.text, task: a.task, key: a.key, read: false };
      l.push(n); guardados.push(n);
    }
    return l.slice(-TOPE_DOC);
  });
  return guardados;
}

/** Compatibilidad: `avisar(db, aviso, ahora)` de antes. → el aviso guardado, o null. */
export const avisar = (db, aviso, ahora = Date.now()) => emitirAviso(db, aviso, { ahora });

/** Los últimos avisos de filas('avisos'), del más nuevo al más viejo. */
export async function leerAvisos(db, limite = 30) {
  const { results } = await db.prepare("select json from filas where coleccion = 'avisos' order by orden desc limit ?").bind(limite).all();
  return results.map((r) => { try { return JSON.parse(r.json); } catch { return null; } }).filter(Boolean);
}
/** Los avisos del doc `notices` (Contenido y Anuncios), en el orden en que se guardaron. */
export async function leerAvisosDoc(db) {
  const b = (await leerDoc(db, 'notices', [])).valor;
  return Array.isArray(b) ? b : [];
}

/** Cuántos avisos hay sin leer, contados de verdad (no solo entre los últimos que se enseñan). */
export async function contarSinLeer(db) {
  const f = await db.prepare("select count(*) n from filas where coleccion = 'avisos' and coalesce(json_extract(json,'$.read'), 0) = 0").first();
  return (f?.n || 0) + (await leerAvisosDoc(db)).filter((n) => n && n.id && !n.read).length;
}

/** «Marcar todo como leído» en filas('avisos'). */
export async function marcarAvisosLeidos(db) {
  await db.prepare("update filas set json = json_set(json, '$.read', json('true')) where coleccion = 'avisos' and coalesce(json_extract(json,'$.read'), 0) = 0").run();
}
/** Los avisos «espera tu OK» y sus recordatorios de UNA tarea ya decidida: dejan de contar como pendientes, aquí y en la campanita de cada persona. → sentencias para el mismo lote. */
export function cerrarAvisosDeTarea(db, tarea, ahora = Date.now()) {
  const suyos = "from filas where coleccion = 'avisos' and json_extract(json,'$.task') = ? and json_extract(json,'$.kind') in ('espera-ok', 'remind')";
  return [
    db.prepare(`update notificaciones set leida_at = ? where leida_at is null and aviso_id in (select id ${suyos})`).bind(ahora, tarea),
    db.prepare(`update filas set json = json_set(json, '$.read', json('true')) where coleccion = 'avisos' and id in (select id ${suyos})`).bind(tarea),
  ];
}
/** «Marcar todo como leído» en el doc `notices`. */
export async function marcarAvisosDocLeidos(db) {
  await mutarDoc(db, 'notices', [], (lista) => (Array.isArray(lista) ? lista : []).map((n) => (n && !n.read ? { ...n, read: true } : n)));
}
