// Ayudas de los dominios CONTENIDO y BANDEJA del conector MCP (P5, carril 3). Nada de aquí toca el servidor del conector: solo arma el `office` en proceso con la persona del token (patrón de capa1),
// pagina el texto con un cursor y dice los fallos esperados en palabras.
import { limpiarSecretos } from '../../secretos.js';
import { conIdempotencia } from '../capa1/idempotencia.js';
import { guardarDoc } from '../../almacen.js';
import { restringir } from '../capa1/restringir.js';

export const ID_PIEZA = /^[a-z0-9-]{1,60}$/;
export const ID_MENSAJE = /^[A-Za-z0-9:_.-]{1,120}$/;
export const PAGINA = 15_000; // por debajo del tope de salida del servidor (20.000): deja sitio al aviso y al cursor

/** Un fallo esperado vuelve como texto claro (isError); lo inesperado, además, se registra. Nunca lleva un secreto. */
export function fallo(nombre, e) {
  console.error(`[mcp:${nombre}]`, e?.message ?? e);
  return { texto: `No se pudo: ${limpiarSecretos(String(e?.message || e)).replace(/\s+/g, ' ').slice(0, 300)}`, esError: true };
}
/** `permitidas`: lo que ESA llamada puede pedirle a la oficina (ver capa1/restringir.js: 'GET' o 'MÉTODO /ruta exacta'). */
export async function conOficina(ctx, permitidas) {
  const { crearOficinaMcp } = await import('../capa1/oficina.js');
  return restringir(await crearOficinaMcp({ env: ctx.env, db: ctx.db, usuario: ctx.usuario, ahoraMs: ctx.ahoraMs }), permitidas);
}
export const idem = (ctx, herramienta, fn) => conIdempotencia(ctx.db, { conexionId: ctx.conexion.id, herramienta, clave: ctx.claveIdempotencia, ms: ctx.ahoraMs, fn });

/** Parte un texto largo en páginas por líneas completas. cursor = el desplazamiento (un número en texto). → { texto, siguiente? } */
export function paginar(texto, cursor) {
  const t = String(texto ?? ''), ini = Math.max(0, Math.min(t.length, parseInt(cursor, 10) || 0));
  if (t.length - ini <= PAGINA) return { texto: t.slice(ini) };
  let fin = ini + PAGINA; const corte = t.lastIndexOf('\n', fin); if (corte > ini + PAGINA / 2) fin = corte + 1;
  return { texto: t.slice(ini, fin), siguiente: String(fin) };
}
/** Solo los campos con valor y dentro de la lista (lo demás no llega a la oficina). */
export function tomar(args, campos) { const o = {}; for (const c of campos) if (args[c] !== undefined && args[c] !== null && args[c] !== '') o[c] = args[c]; return o; }

/** Un tope por minuto y por conexión para lo que llama al modelo (gasta): reserva uno de `max` cupos (insert-if-absent, atómico en D1). → true si había cupo. Los cupos viven bajo `mcp.idem:` (se podan solos). */
export async function reservarCupo(ctx, herramienta, max) {
  const minuto = Math.floor(ctx.ahoraMs / 60000);
  for (let n = 0; n < max; n++) {
    try { await guardarDoc(ctx.db, `mcp.idem:${ctx.conexion.id}:cupo-${herramienta}:${minuto}:${n}`, { estado: 'hecho', at: ctx.ahoraMs, texto: 'cupo' }, { espera: 0 }); return true; }
    catch (e) { if (!e?.conflicto) throw e; }
  }
  return false;
}

// ── La CUENTA de un borrador (16 dic 2026). Pedido del dueño: por MCP todo salía en la cuenta «de siempre» y no se podía elegir otra (p. ej. @avalon_davies).
const RED_NOMBRE = { instagram: 'Instagram', facebook: 'Facebook' };
const plano = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const quienEs = (c) => (c.usuario ? '@' + c.usuario : c.nombre || c.id);
/**
 * Resuelve `pedidas` ({ instagram?, facebook? }: el id «instagram:<id>», el «@usuario» o el nombre, sin mayúsculas ni tildes) contra `info` = lo que da GET /api/contenido/cuentas.
 * Solo vale una cuenta CONECTADA en la oficina, de esa red y que pueda publicar; si se sabe en qué redes sale la pieza (`redes`), la red tiene que estar entre ellas.
 * Un valor vacío deja esa red en la de siempre. Puro. → { cuentas: { red: id } } | { error }
 */
export function resolverCuentas(pedidas, info, redes) {
  if (!pedidas || typeof pedidas !== 'object' || Array.isArray(pedidas)) return { error: 'campos.cuentas va como { "instagram": "…", "facebook": "…" }.' };
  const lista = Array.isArray(info?.cuentas) ? info.cuentas : [];
  const out = {};
  for (const [red, valor] of Object.entries(pedidas)) {
    if (!RED_NOMBRE[red]) return { error: `«${String(red).slice(0, 20)}»: solo se elige cuenta para Instagram y Facebook.` };
    const v = String(valor ?? '').trim();
    if (!v) { out[red] = ''; continue; }
    if (!lista.length) return { error: 'la oficina todavía no tiene cuentas de Meta conectadas (el dueño pulsa «Comprobar conexión» en Contenido). Sin «cuentas», la pieza sale en la de siempre.' };
    const de = lista.filter((c) => c.red === red), b = plano(v).replace(/^@/, '');
    const c = lista.find((x) => x.id === v) || de.find((x) => plano(x.usuario) === b) || de.find((x) => plano(x.nombre) === b) || de.find((x) => plano(x.id.split(':')[1]) === b);
    const hay = de.map((x) => `${x.id} (${quienEs(x)})`).join(', ') || 'ninguna';
    if (!c) return { error: `«${v.slice(0, 80)}» no es una cuenta de ${RED_NOMBRE[red]} conectada en la oficina. Las que hay: ${hay}.` };
    if (c.red !== red) return { error: `${quienEs(c)} es de ${RED_NOMBRE[c.red] || c.red}, no de ${RED_NOMBRE[red]}. Las de ${RED_NOMBRE[red]}: ${hay}.` };
    if (!c.puedePublicar) return { error: `no se puede publicar en ${quienEs(c)}: ${c.motivo || 'Meta no lo permite'}.` };
    if (Array.isArray(redes) && redes.length && !redes.includes(red)) return { error: `la pieza no sale en ${RED_NOMBRE[red]}: añade «${red}» a campos.redes o quita esa cuenta.` };
    out[red] = c.id;
  }
  return { cuentas: out };
}
/** « · sale en Instagram @x, Facebook Y (la de siempre)»: la cuenta efectiva de cada red de la pieza (la elegida o la de siempre). '' si no se pidió cuenta. */
export function cuentasDichas(pieza, info) {
  if (!info) return '';
  const lista = Array.isArray(info.cuentas) ? info.cuentas : [];
  const l = (pieza?.redes || []).filter((r) => RED_NOMBRE[r]).map((r) => {
    const elegida = pieza.cuentas?.[r], id = elegida || info.porDefecto?.[r];
    if (!id) return '';
    const c = lista.find((x) => x.id === id);
    return `${RED_NOMBRE[r]} ${c ? quienEs(c) : id}${elegida ? '' : ' (la de siempre)'}`;
  }).filter(Boolean);
  return l.length ? ` · sale en ${l.join(', ')}` : '';
}
