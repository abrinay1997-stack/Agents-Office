// Una D1 de mentira sobre node:sqlite con las migraciones REALES. Para lo que un doble a mano no ve: que las consultas existen en el esquema.
// node:sqlite llega con Node 22.5+. El CI de la oficina local corre Node 20: ahí estos tests se saltan (con su motivo) y
// los corre el workflow «Cloudflare · desplegar», que usa Node 22.
let DatabaseSync = null;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch { /* Node < 22.5 */ }
export const hayD1 = DatabaseSync !== null;
export const SALTAR = hayD1 ? false : 'necesita node:sqlite (Node 22.5+); lo corre el workflow de Cloudflare';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIG = join(dirname(fileURLToPath(import.meta.url)), '..', 'migraciones');
export function crearD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('pragma foreign_keys = on');
  for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(MIG, f), 'utf8'));
  // Los dos límites de D1 que SQLite de Node no tiene (y que solo rompen en producción con «Error interno»): ≤ 100 parámetros por sentencia y ≤ 5 términos en una consulta compuesta.
  const revisar = (sql, args) => {
    // y un patrón de LIKE o GLOB de más de 50 bytes («LIKE or GLOB pattern too complex»): por eso no se podía borrar ninguna imagen de nombre largo (24 dic 2026). Un texto que puede ser largo se busca con instr().
    let n = 0; for (const m of sql.matchAll(/(\blike\s*\(?|\bglob\s*)?\?/gi)) { const v = args[n++]; if (m[1] && Buffer.byteLength(String(v ?? '')) > 50) throw new Error('D1_ERROR: LIKE or GLOB pattern too complex: SQLITE_ERROR'); }
    if (args.length > 100) throw new Error(`D1: too many SQL variables (${args.length} > 100)`);
    if ((sql.match(/\bunion\b/gi) || []).length + 1 > 5) throw new Error('D1: too many terms in compound SELECT');
  };
  // `_ya` (correr sin esperas, para el lote) no se copia con `{ ...sentencia }`: el doble propio de otra prueba, que envuelve `run`, no lo hereda sin querer
  const sentencia = (sql, args = []) => Object.defineProperty(Object.defineProperty({
    bind: (...a) => sentencia(sql, a),
    first: async () => { revisar(sql, args); return db.prepare(sql).get(...args) ?? null; },
    all: async () => { revisar(sql, args); return { results: db.prepare(sql).all(...args) }; },
    run: async () => correr(sql, args),
  }, '_ya', { value: () => correr(sql, args) }), '_sql', { value: sql }); // `_sql`: para que una prueba pueda cortar justo el lote que escribe una tabla
  const correr = (sql, args) => { revisar(sql, args); const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: r.changes } }; };
  // Un lote de D1 es UNA transacción: entra todo o nada, y nadie se cuela en medio. Por eso aquí no hay ningún `await` entre `begin` y `commit`.
  const batch = async (lista) => {
    if (lista.some((x) => typeof x._ya !== 'function')) { const r = []; for (const x of lista) r.push(await x.run()); return r; } // un doble propio de otra prueba (cuenta o inyecta fallos en `run`): como antes, sentencia a sentencia
    db.exec('begin');
    try { const r = lista.map((x) => x._ya()); db.exec('commit'); return r; } catch (e) { db.exec('rollback'); throw e; }
  };
  return { prepare: (sql) => sentencia(sql), batch, _db: db };
}
export async function sembrar(d1, { email = 'dueno@panaclaw.test', clave = 'una-clave-larga-123' /* secrets-ok */, rol = 'admin' } = {}) {
  const { hashearContrasena } = await import('../worker/lib/sesion.js');
  const { salt, password_hash } = await hashearContrasena(clave);
  d1._db.prepare('insert into users (id,email,rol,password_hash,salt) values (?,?,?,?,?)').run(crypto.randomUUID(), email, rol, password_hash, salt);
  return { email, clave };
}
export const envDePrueba = (d1, extra = {}) => ({ DB: d1, ASSETS: { fetch: async (req) => new Response('ASSET:' + new URL(req.url).pathname, { headers: { 'content-type': 'text/html' } }) }, ...extra });
export const pedir = (manejar, env, ruta, { metodo = 'GET', cuerpo, cookie } = {}) =>
  manejar(new Request(`https://oficina.test${ruta}`, { method: metodo, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }), env);

/** Una D1 con latencia ALEATORIA antes y después de cada sentencia (con semilla: el mismo desorden en cada corrida). Hace que dos peticiones «a la vez» de verdad se intercalen:
 *  sin esto, node:sqlite es síncrono y una carrera entre dos `await` nunca ocurre, y un test de concurrencia pasa aunque el código esté mal. */
export function conLatencia(d1, { max = 6, semilla = 12345 } = {}) {
  let s = semilla >>> 0;
  const azar = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const espera = () => new Promise((r) => setTimeout(r, Math.floor(azar() * max)));
  const envolver = (st) => Object.defineProperty({
    bind: (...a) => envolver(st.bind(...a)),
    first: async () => { await espera(); const r = await st.first(); await espera(); return r; },
    all: async () => { await espera(); const r = await st.all(); await espera(); return r; },
    run: async () => { await espera(); const r = await st.run(); await espera(); return r; },
  }, '_ya', { value: () => st._ya() });
  // el lote tarda antes y después, nunca dentro: es una transacción
  return { ...d1, prepare: (sql) => envolver(d1.prepare(sql)), batch: async (lista) => { await espera(); const r = await d1.batch(lista); await espera(); return r; } };
}

/** Los topes «por minuto» cuentan en la ventana del reloj de pared (`Math.floor(Date.now() / 60e3)`): un test que hace N llamadas seguidas y espera que la N+1 dé 429 falla si las llamadas
 *  cruzan el cambio de minuto. Esto espera (con tope: como mucho `margenS` segundos) a que al minuto en curso le queden al menos `margenS` segundos. Llámalo ANTES de la primera llamada del test. */
export async function sinCruzarMinuto(margenS = 20) {
  const resto = () => 60 - ((Date.now() / 1000) % 60);
  for (let i = 0; i < 2 * margenS + 4 && resto() < margenS; i++) await new Promise((r) => setTimeout(r, 500));
}
