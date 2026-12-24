// Reintentar SOLO la red que falló (24 dic 2026). Puro: lo usan la cola local y la del Worker (contenido/programador-core.mjs).
//
// Una pieza que salió en Instagram y falló en Facebook se podía repetir únicamente duplicándola. Ahora el dueño pulsa «Reintentar en
// Facebook» y sale solo ahí. Lo que no cambia: lo que ya salió no se vuelve a mandar nunca, y lo DUDOSO (Meta no contestó y no se sabe si
// salió) no se ofrece: primero se mira en la red.
//   dudosa(x)                     → ¿no se sabe si esa red la publicó?
//   reintentables(entrada)        → ['facebook', 'instagram·historia']: las que fallaron con certeza
//   pedirReintento(entrada, opts) → { ok, redes } (deja la entrada en espera con `reintento`) | { error }
//   entregasDeReintento(pieza, r) → las mismas entregas de la pieza, recortadas a esas redes, con clave y hora nuevas
//   duenoDeRed(remoto)            → Map red → clave de la última entrega que la lleva: la que dice su estado
import { entregasDe } from './entrega.mjs';

export const REINTENTO_VENTANA_MS = 30 * 60e3; // si en media hora no se pudo entregar, se deja como estaba: no sale por sorpresa más tarde
const MARGEN_METRICOOL_MS = 5 * 60e3;          // Metricool programa: necesita una hora que todavía no haya pasado
const TERMINADAS = ['parcial', 'fallo'];
const TEXTO_DUDOSO = /no sé si|no se sabe si|no quedó apuntado|no la publicó a su hora/i; // lo apuntado antes de que existiera la marca

export const nombreEnCola = (red, variante) => (variante === 'historia' ? `${red}·historia` : red);
export const dudosa = x => x?.estado === 'fallo' && (x.dudosa === true || TEXTO_DUDOSO.test(String(x.detalle || '')));

export function reintentables(e) {
  if (!e || !TERMINADAS.includes(e.estado) || e.incierto || e.sinRetirar) return [];
  return Object.entries(e.redes || {}).filter(([, x]) => x?.estado === 'fallo' && !dudosa(x)).map(([red]) => red);
}

/** Cambia la entrada `e` para que la próxima vuelta mande solo esas redes, o dice por qué no. */
export function pedirReintento(e, { redes = null, pieza = null, conductor = null, modo = 'real', ahora }) {
  if (!e) return { error: 'esa pieza no está en la cola' };
  if (!TERMINADAS.includes(e.estado)) return { error: 'todavía no terminó de salir: espera a que diga qué red falló' };
  const pueden = reintentables(e);
  if (!pueden.length) return { error: 'no hay ninguna red que se pueda reintentar con seguridad: mira en la red si salió y, si no está, duplica la pieza' };
  const pedidas = Array.isArray(redes) && redes.length ? [...new Set(redes.map(String))] : pueden;
  const mal = pedidas.filter(r => !pueden.includes(r));
  if (mal.length) return { error: `no se puede reintentar en ${mal.join(', ')}: ya salió ahí o no se sabe si salió` };
  if (!pieza || pieza.estado !== 'aprobada' || pieza.aprobada?.huella !== e.huella || pieza.cambiadaTrasAprobar) {
    return { error: 'la pieza cambió después de aprobarla: para publicarla donde faltó, duplícala con esas redes' };
  }
  if (modo === 'apagado') return { error: 'la publicación está apagada: enciéndela en Ajustes → Contenido' };
  if (conductor && conductor.id !== e.conductor) return { error: `se entregó con ${e.conductor} y ahora se publica con ${conductor.nombre || conductor.id}: duplícala con esas redes` };
  const momento = ahora + (conductor?.id === 'metricool' ? MARGEN_METRICOOL_MS : 0);
  e.reintento = { n: (e.reintentos || 0) + 1, redes: pedidas, momento, desde: ahora };
  Object.assign(e, { reintentos: e.reintento.n, intentos: 0, siguienteIntento: 0 });
  return { ok: true, redes: pedidas };
}

export function entregasDeReintento(pieza, r) {
  const out = [];
  for (const en of entregasDe(pieza)) {
    const redes = en.redes.filter(red => r.redes.includes(nombreEnCola(red, en.variante)));
    if (!redes.length) continue;
    const { cuentas, ...resto } = en;
    const suyas = Object.fromEntries(Object.entries(cuentas || {}).filter(([red]) => redes.includes(red)));
    out.push({ ...resto, clave: `r${r.n}:${en.clave}`, redes, momento: r.momento, ...(Object.keys(suyas).length ? { cuentas: suyas } : {}) });
  }
  return out;
}

export function duenoDeRed(remoto = {}) {
  const m = new Map();
  for (const [clave, r] of Object.entries(remoto || {})) for (const red of r?.redes || []) m.set(nombreEnCola(red, r.variante), clave);
  return m;
}
