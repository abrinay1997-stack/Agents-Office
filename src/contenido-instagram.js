// Agents Office (29 dic 2026) — los detalles de Instagram de una pieza: música, portada, ubicación, etiquetas y colaboradores. PURO: lo usan
// la nota de la pieza (contenido/piezas-core.mjs), las reglas, el conductor Meta, el editor de la computadora y el del teléfono.
//
// Lo que deja Meta (documentación leída el 29 dic 2026; sin probar con la cuenta real):
//   · música: SOLO en reels (/ig_audio y `audio_configuration`); volúmenes de 1 a 100. Sin escuchar la mezcla antes.
//   · portada: SOLO en reels: un cuadro del video (`thumb_offset`, en milisegundos) o una imagen (`cover_url`, que gana).
//   · ubicación: post, carrusel (en el padre) y reel; es el id de una página de Facebook con dirección.
//   · etiquetas: en una foto van con su sitio (x, y de 0 a 1); en un reel, solo el nombre. En un carrusel, foto por foto.
//   · colaboradores: hasta 3. En una historia no va nada de esto.
export const MAX_ETIQUETAS = 20, MAX_COLAB = 3;
const USUARIO = /^[a-z0-9._]{1,30}$/i;
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
const txt = (v, n) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
const id = v => (/^\d{1,30}$/.test(String(v ?? '').trim()) ? String(v).trim() : '');
const de0a1 = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000 : 0.5; };
const vol = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(100, Math.max(1, n)) : 100; };
/** «@Pana.Claw » → «pana.claw»; lo que no puede ser un usuario de Instagram → ''. */
export const usuarioIG = v => { const u = String(v ?? '').trim().replace(/^@+/, '').toLowerCase(); return USUARIO.test(u) ? u : ''; };

/** Lo que llega (la nota, la pantalla) → los detalles limpios, o null si no queda nada. */
export function limpiarInstagram(v) {
  if (!obj(v)) return null;
  const out = {};
  if (obj(v.musica) && id(v.musica.id)) out.musica = { id: id(v.musica.id), titulo: txt(v.musica.titulo, 120), artista: txt(v.musica.artista, 120), volVideo: vol(v.musica.volVideo ?? 100), volMusica: vol(v.musica.volMusica ?? 100) };
  if (obj(v.portada)) {
    if (txt(v.portada.medio, 200)) out.portada = { medio: txt(v.portada.medio, 200), ...(txt(v.portada.base, 200) ? { base: txt(v.portada.base, 200) } : {}), ...(Number.isFinite(v.portada.y) ? { y: de0a1(v.portada.y) } : {}) }; // `base` e `y`: de qué imagen salió y qué parte se eligió
    else if (Number.isFinite(Number(v.portada.ms)) && v.portada.ms !== null && Number(v.portada.ms) >= 0) out.portada = { ms: Math.round(Number(v.portada.ms)) };
  }
  if (obj(v.lugar) && id(v.lugar.id)) out.lugar = { id: id(v.lugar.id), nombre: txt(v.lugar.nombre, 120) };
  if (Array.isArray(v.etiquetas)) {
    const l = [], ya = new Set();
    for (const e of v.etiquetas) { const usuario = usuarioIG(e?.usuario), medio = txt(e?.medio, 200), k = `${usuario} ${medio}`; if (!usuario || ya.has(k)) continue; ya.add(k); l.push({ usuario, x: de0a1(e.x ?? 0.5), y: de0a1(e.y ?? 0.5), ...(medio ? { medio } : {}) }); }
    if (l.length) out.etiquetas = l.slice(0, MAX_ETIQUETAS);
  }
  const co = [...new Set((Array.isArray(v.colaboradores) ? v.colaboradores : []).map(usuarioIG).filter(Boolean))].slice(0, MAX_COLAB);
  if (co.length) out.colaboradores = co;
  return Object.keys(out).length ? out : null;
}

/** Los campos del formulario que esa forma de publicar admite (`como`: imagen · carrusel · reel · historia). */
export function admite(como) {
  const feed = como !== 'historia', reel = como === 'reel';
  return { musica: reel, portada: reel, lugar: feed, etiquetas: feed, colaboradores: feed };
}

/** Solo lo que sale con esa forma: lo demás se queda guardado en la pieza, pero no viaja a Meta. */
export function detallesQueSalen(v, como) {
  const d = limpiarInstagram(v), si = admite(como); if (!d) return null;
  const out = Object.fromEntries(Object.entries(d).filter(([k]) => si[k]));
  return Object.keys(out).length ? out : null;
}

/** Las etiquetas de un archivo: en una foto con su sitio; en un reel, solo quién. Las que no dicen de qué foto son van en la primera. */
export function etiquetasDe(d, medio, { indice = 0, conSitio = true } = {}) {
  return (d?.etiquetas || []).filter(e => (e.medio ? e.medio === medio : indice === 0)).map(e => (conSitio ? { username: e.usuario, x: e.x, y: e.y } : { username: e.usuario }));
}

/** Milisegundos → «0:03». */
export const tiempoDe = ms => { const s = Math.max(0, Math.round(Number(ms || 0) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Cada detalle en una línea, para la pantalla y las tarjetas; '' si no se eligió. */
export function resumenDetalle(v, k) {
  const d = limpiarInstagram(v); if (!d?.[k]) return '';
  if (k === 'musica') return [d.musica.titulo, d.musica.artista].filter(Boolean).join(' · ') || 'Elegida';
  if (k === 'portada') return d.portada.medio ? 'Otra imagen' : `Cuadro del segundo ${tiempoDe(d.portada.ms)}`;
  if (k === 'lugar') return d.lugar.nombre || 'Elegida';
  return (k === 'etiquetas' ? [...new Set(d.etiquetas.map(e => e.usuario))] : d.colaboradores).map(u => '@' + u).join(', ');
}
/** La imagen de portada de una pieza, si es un archivo del Estudio (también es un archivo que la pieza usa). → [id] o [] */
export const portadaDe = p => (p?.instagram?.portada?.medio ? [p.instagram.portada.medio] : []);
/** Quita las etiquetas de fotos que ya no están en la pieza. */
export function sinHuerfanas(v, medios = []) {
  if (!v?.etiquetas) return v || null;
  return limpiarInstagram({ ...v, etiquetas: v.etiquetas.filter(e => !e.medio || medios.includes(e.medio)) });
}
