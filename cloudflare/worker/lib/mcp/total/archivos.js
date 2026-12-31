// Los archivos del Estudio para una IA con acceso total: MIRAR una imagen (la recibe de verdad, no su nombre) y SUBIR una desde una dirección pública o en base64.
// Bajar algo de internet a petición de una IA es delicado (podría apuntar a una red interna o mandar un secreto en la dirección): solo https, sin usuario ni clave, nunca a una IP ni a un nombre interno,
// cada redirección se vuelve a mirar, sin cookies ni cabeceras propias y con tope de tamaño leyendo por flujo. Qué tipo de archivo es lo deciden sus primeros bytes, en la misma subida de siempre.
import { prepararSubida } from '../../../../../media/formatos-imagen.mjs';
import { aJpegDeEnv } from '../../contenido/conductores.js';
import * as galeria from '../../estudio/galeria.js';
import { verImagen, aBase64 } from '../../agentes/imagenes.js';

export const TOPE_BAJADA = 12 * 1024 * 1024;
const TIPO = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4' };
const INTERNO = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|invalid|test|example|onion|arpa)$/i;

/** → { url } | { error }. */
export function direccionPublica(cruda, propio = '') {
  let u; try { u = new URL(String(cruda || '').trim()); } catch { return { error: 'La dirección del archivo no es válida.' }; }
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (u.protocol !== 'https:') return { error: 'Solo se baja por https.' };
  if (u.username || u.password || (u.port && u.port !== '443')) return { error: 'La dirección no puede llevar usuario, clave ni un puerto raro.' };
  if (h.startsWith('[') || /^[\d.]+$/.test(h) || !h.includes('.') || INTERNO.test(h)) return { error: 'Esa dirección no es de un sitio público.' };
  if (propio && h === propio.toLowerCase()) return { error: 'Ese archivo ya es de la oficina: búscalo en la galería.' };
  return { url: u };
}

export async function bajar(cruda, { propio, fetchFn, tope = TOPE_BAJADA }) {
  let v = direccionPublica(cruda, propio);
  for (let i = 0; i < 4; i++) {
    if (v.error) return v;
    let r; try { r = await fetchFn(v.url.toString(), { redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(20_000) }); } catch { return { error: 'No se pudo bajar el archivo (no contestó a tiempo).' }; }
    if (r.status >= 300 && r.status < 400) { let sig; try { sig = new URL(r.headers.get('location') || '', v.url).toString(); } catch { return { error: 'El archivo redirige a una dirección que no es válida.' }; } v = direccionPublica(sig, propio); continue; }
    if (!r.ok || !r.body) return { error: `El sitio contestó ${r.status}: no se pudo bajar.` };
    if (Number(r.headers.get('content-length')) > tope) return { error: `El archivo pasa de ${Math.round(tope / 1048576)} MB.` };
    const lector = r.body.getReader(), partes = []; let total = 0;
    for (;;) {
      const { done, value } = await lector.read(); if (done) break;
      total += value.length; if (total > tope) { try { await lector.cancel(); } catch { /* ya cortado */ } return { error: `El archivo pasa de ${Math.round(tope / 1048576)} MB.` }; }
      partes.push(value);
    }
    const bytes = new Uint8Array(total); let o = 0; for (const p of partes) { bytes.set(p, o); o += p.length; }
    return { bytes, tipo: (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), ext: (v.url.pathname.split('.').pop() || '').toLowerCase() };
  }
  return { error: 'El archivo redirige demasiadas veces.' };
}

/** Mirar una imagen de la galería. → { texto, imagenes } | { esError, texto } */
export async function mirarArchivo({ env, db }, id) {
  try {
    const v = await verImagen({ env, db, id }), i = v.imagenes[0], o = await env.MEDIA.get(i.ref);
    if (!o) return { esError: true, texto: 'Esa imagen está en la lista, pero su archivo ya no.' };
    return { texto: v.texto, imagenes: [{ data: aBase64(await o.arrayBuffer()), mimeType: i.media_type }] };
  } catch (e) { return { esError: true, texto: String(e?.message || e) }; }
}

/** Subir a la galería: `url` (pública) o `datos` (base64, con o sin «data:»). → { texto } | { esError, texto } */
export async function subirArchivo({ env, db }, { url, datos, nombre, carpeta }, { propio = '', fetchFn = env?.__pruebas?.fetchArchivo || fetch } = {}) {
  let data = '';
  if (url) {
    const b = await bajar(url, { propio, fetchFn }); if (b.error) return { esError: true, texto: b.error };
    const mime = Object.values(TIPO).includes(b.tipo) ? b.tipo : TIPO[b.ext];
    if (!mime) return { esError: true, texto: `Eso no es un archivo que el Estudio guarde (${b.tipo || 'sin tipo'}): PNG, JPG, WEBP, MP4, WEBM, MP3, WAV, FLAC o M4A.` };
    data = `data:${mime};base64,${aBase64(b.bytes)}`;
  } else if (datos) {
    const ext = String(nombre || '').split('.').pop().toLowerCase();
    data = /^data:/i.test(datos) ? datos : TIPO[ext] ? `data:${TIPO[ext]};base64,${datos}` : '';
    if (!data) return { esError: true, texto: 'Di en «nombre» cómo se llama el archivo, con su extensión (por ejemplo «afiche.png»).' };
  } else return { esError: true, texto: 'Falta el archivo: manda «url» (una dirección https pública) o «datos» (en base64).' };
  try {
    const item = await galeria.upload(env, db, await prepararSubida({ name: nombre || 'subida', data, folder: carpeta }, env['IMAGES']?.input ? aJpegDeEnv(env) : null));
    return { texto: `Guardado en la galería del Estudio con el id «${item.file || item.id}».` };
  } catch (e) { return { esError: true, texto: `No se pudo guardar: ${String(e?.message || e)}` }; }
}
