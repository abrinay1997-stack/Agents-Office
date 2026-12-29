// Borrar un archivo del Estudio que está en una pieza de Contenido (24 dic 2026, pedido del dueño: «si ya se publicaron, se debería poder borrar»).
// Puro: lo usan la oficina local (serve.mjs) y la nube (cloudflare/worker/modulos/estudio.js). Antes, CUALQUIER pieza que lo nombrara lo impedía, también las
// que ya habían salido, y no había forma de borrarlo nunca. Ahora manda si a la red todavía le hace falta el archivo:
//   · publicada  → no estorba: Instagram o Facebook ya tiene su copia y la cola no vuelve a mandar esa pieza. El archivo se va; la pieza queda como historia.
//   · pendiente  → todavía puede salir: se avisa y, si la persona insiste (`quitar`), se quita de la pieza (una aprobada vuelve a revisión).
//     Lo «publicado» en simulacro cuenta como pendiente: no salió de verdad.
//   · saliendo   → se está publicando en este momento: hay que esperar unos minutos. Es lo único que no se puede forzar.
import { portadaDe } from '../src/contenido-instagram.js';
export const ANTES_MS = 3 * 60e3;        // desde aquí ya puede estar saliendo
export const DESPUES_MS = 45 * 60e3;     // Meta directo publica como mucho 30 min tarde; pasado esto, el archivo ya no se usa
const OLVIDADA_MS = 2 * 864e5;           // la cola olvida lo terminado a los 60 días: una aprobada con su día ya pasado no va a salir

/** Qué le pasa a la pieza `p` con su `salida` (lo que dice la cola, o null). → 'publicada' | 'pendiente' | 'saliendo' */
export function claseDeUso(p = {}, salida = null, ahora = Date.now()) {
  const e = salida?.estado;
  if ((salida?.conductor || p.entregada?.conductor) === 'simulacro' && e !== 'entregando') return 'pendiente'; // el simulacro dice «publicada» sin que nada saliera: ninguna red tiene copia
  if (e === 'publicada' || e === 'parcial') return 'publicada';
  if (e === 'entregando') return 'saliendo';
  if (e === 'en_red' && Number.isFinite(salida.momento)) {
    if (ahora > salida.momento + DESPUES_MS) return 'publicada';
    if (ahora >= salida.momento - ANTES_MS) return 'saliendo';
  }
  if (!e && p.estado === 'aprobada' && p.fecha) { const t = Date.parse(`${p.fecha}T${p.hora || '23:59'}:00`); if (Number.isFinite(t) && ahora > t + OLVIDADA_MS) return 'publicada'; }
  return 'pendiente';
}

export const usaMedio = (p, file) => (p?.medios || []).includes(file) || (p?.historias || []).includes(file) || portadaDe(p).includes(file);

/** Las piezas que impiden borrar `file` (las publicadas no están): [{ id, titulo, clase }]. `piezas` puede ser cualquier lista; `salidaDe(id)` es síncrona. */
export function estorban(piezas, file, salidaDe, ahora = Date.now()) {
  return piezas.filter(p => usaMedio(p, file)).map(p => ({ id: p.id, titulo: p.titulo || '', clase: claseDeUso(p, salidaDe(p.id), ahora) })).filter(u => u.clase !== 'publicada');
}

const nombres = l => l.slice(0, 3).map(u => '«' + (u.titulo || u.id) + '»').join(', ') + (l.length > 3 ? ` y ${l.length - 3} más` : '');
/** La respuesta 409 de «no lo borro todavía»: qué lo usa y si se puede insistir (`puedeQuitar`). */
export function respuestaEnUso(usos) {
  const ya = usos.filter(u => u.clase === 'saliendo');
  if (ya.length) return { error: `${nombres(ya)} se está publicando ahora mismo con este archivo: espera unos minutos y vuelve a intentarlo`, saliendo: true, piezas: usos };
  return { error: `Este archivo está en ${usos.length === 1 ? 'una pieza' : usos.length + ' piezas'} de Contenido que todavía no ${usos.length === 1 ? 'ha salido' : 'han salido'} (${nombres(usos)})`, puedeQuitar: true, piezas: usos };
}

/** Quita `file` de las piezas `usos` con el almacén de siempre (una aprobada pierde el OK y la cola la retira sola). → { error } | { quitadas: [{ id, titulo, soltada }] } */
export async function quitarDePiezas(almacen, file, usos) {
  const quitadas = [];
  for (const u of usos) {
    const p = await almacen.leer(u.id); if (!p || !usaMedio(p, file)) continue;
    const r = await almacen.guardar(u.id, { medios: (p.medios || []).filter(m => m !== file), historias: (p.historias || []).filter(m => m !== file), ...(portadaDe(p).includes(file) ? { instagram: { portada: null } } : {}) });
    if (r.error) return { error: `no pude quitarlo de «${p.titulo || p.id}»: ${r.error}`, quitadas };
    quitadas.push({ id: u.id, titulo: p.titulo || '', soltada: !!r.soltada });
  }
  return { quitadas };
}
