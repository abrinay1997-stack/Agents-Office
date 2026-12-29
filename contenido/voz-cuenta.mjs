// Con qué voz escribe CREADOR (28 dic 2026, pedido de Abrinay: «que no sea solo para PanaClaw»). La oficina publica en cuentas de varias marcas, y «Mejorar» usaba
// siempre la nota `voice`, que es la del negocio. Ahora manda la CUENTA elegida en la pieza:
//   · la cuenta del negocio (@pana.claw con negocio «PanaClaw»), o ninguna cuenta conocida → la nota `voice`, el contexto y las cifras, como siempre
//   · otra cuenta → su nota `voz-<cuenta>` del Cerebro (voz-bukoflow, voz-avalon-davies…); sin ella, tono neutro y se dice; nunca los datos del negocio
// Puro: lo usan serve.mjs y cloudflare/worker/lib/contenido/redaccion.js; tests/voz-cuenta.test.mjs.
import { cuentaDe, porDefecto } from '../src/contenido-cuentas.js';

const llave = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const nombres = c => [c?.usuario, c?.nombre, ...(c?.hermana ? [c.hermana.usuario, c.hermana.nombre] : [])].map(llave).filter(Boolean);
export const PREFIJO_VOZ = 'voz-';

/** La cuenta en la que sale la pieza para esa red (o la primera de sus redes que tenga cuenta conocida). null si no se sabe. */
export function cuentaDePieza(pieza, red, { cuentas = [], metaPagina = '' } = {}) {
  if (!cuentas.length) return null;
  const info = { cuentas, porDefecto: porDefecto(cuentas, metaPagina) };
  const redes = red ? [red] : ['instagram', 'facebook'].filter(r => (pieza?.redes || []).includes(r));
  for (const r of redes) { if (r !== 'instagram' && r !== 'facebook') continue; const id = cuentaDe(pieza, r, info)?.id, c = cuentas.find(x => x.id === id);
    // la página y su Instagram son la misma marca, aunque una se llame «Avalon Davies Music» y la otra @avalon_davies
    if (c && nombres(c).length) return { ...c, hermana: (c.paginaId && cuentas.find(x => x.id !== c.id && x.paginaId === c.paginaId)) || null };
  }
  return null;
}

export const esDelNegocio = (cuenta, negocio) => !cuenta || !llave(negocio) || nombres(cuenta).some(n => n.includes(llave(negocio)));

/** De los nombres de notas del Cerebro, la de la voz de esa cuenta («voz-avalon-davies» vale para @avalon_davies). '' si no hay. */
export function notaDeVoz(cuenta, notas = []) {
  const de = nombres(cuenta);
  return notas.find(n => /^voz-/i.test(n) && de.includes(llave(String(n).slice(PREFIJO_VOZ.length)))) || '';
}

const muestra = c => (c.usuario ? '@' + String(c.usuario).replace(/^@/, '') : c.nombre);
/** → { empresa, propia, nota, cuenta, aviso } : qué se le pasa a promptMejorar y qué se le dice a la persona. */
export function vozDe({ pieza, red, negocio, cuentas, metaPagina, notas }) {
  const c = cuentaDePieza(pieza, red, { cuentas, metaPagina });
  if (esDelNegocio(c, negocio)) return { empresa: negocio, propia: true, nota: 'voice', cuenta: c ? muestra(c) : '', aviso: '' };
  const nota = notaDeVoz(c, notas), cuenta = muestra(c);
  return { empresa: cuenta, propia: false, nota, cuenta, aviso: nota ? '' : `${cuenta} todavía no tiene su nota de voz en el Cerebro: lo escribí en un tono neutro.` };
}
