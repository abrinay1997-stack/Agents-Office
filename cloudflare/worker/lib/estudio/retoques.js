// Fase 4 D: los retoques de foto en el Worker, con los MISMOS pasos que la oficina local (imagen-local.mjs → correrPasos). Donde la local usa sharp, aquí
// va `motor-imagen.js` (JavaScript puro) y el binding `IMAGES` de Cloudflare solo abre la foto y escribe el JPEG o el WebP. Todo detrás del interruptor
// `retoquesNube` del Estudio y del binding: sin uno de los dos, lo local sigue siendo «solo en la oficina».
//
// La foto entra como PNG y no como píxeles sueltos (`rgba`): el PNG trae su propio tamaño (con la orientación EXIF ya aplicada) y se puede probar con
// `wrangler dev --local`, que no sabe devolver `rgba`.
//
// Qué NO (24 dic 2026): las LUT y «Recortar para cada red». Tampoco terminan en la oficina local: las dos LUT de fábrica no vienen con el repositorio, el
// Estudio no recibe archivos .cube, y ni la LUT guardada ni los recortes por red se guardan en la galería. La QA que mide (verificar.mjs) no corre: nunca un ✓ inventado.
import { correrPasos, mascara, mascaraDesde, medirSerie, usarSharp } from '../../../../imagen-local.mjs';
import { canalDe } from '../../../../presets-api-core.mjs';
import { cargarFabrica } from '../../../../presets/fabrica-worker.js';
import { crearMotor, decodificarPng, codificarPng, promediar } from './motor-imagen.js';

export { codificarPng };
export const MAX_LADO = 2048; // un Worker tiene CPU y 128 MB: una foto más grande se reduce (y se dice)
export const LADO_MASCARA = 1024; // qué es producto y qué es fondo se decide en una copia de este lado; el borde se afina en la foto entera
export const OPS_NUBE = new Set(['capa-sombra', 'exposicion', 'sombras', 'altas', 'contraste', 'saturacion', 'balance', 'dominante', 'temperatura', 'blanco-y-negro', 'auto-niveles', 'grano', 'transferir-color', 'fondo-blanco', 'quitar-exif',
  'encuadrar', 'extender', 'nitidez', 'ruido', 'rotar-horizonte', 'igualar-serie', 'exportar']);
const NOMBRE = { 'exportar-varios': 'recortar para cada red a la vez', lut: 'los looks con LUT', lut3d: 'aplicar un archivo .cube', 'exportar-lut': 'guardar el color como LUT' };
export const motivoOp = (op) => `${NOMBRE[op] || `«${op}»`} todavía no está en la nube.`;

/** ¿Está encendido y se puede? (flag del Estudio + binding IMAGES). */
export const hayRetoques = (env, cfg) => cfg?.retoquesNube === true && typeof env?.['IMAGES']?.input === 'function';

const opsDe = (p) => [...(Array.isArray(p?.local) ? p.local.map((o) => o?.op) : []), ...(Array.isArray(p?.post) ? p.post.map((o) => (typeof o === 'string' ? o : o?.op)) : [])].filter(Boolean);
/** Por qué un preset no se puede hacer en la nube ('' si sí). Un preset solo se activa si TODOS sus pasos están en la tabla. */
export function motivoPreset(p) {
  for (const op of opsDe(p)) if (!OPS_NUBE.has(op)) return motivoOp(op);
  return '';
}
/** Lo mismo para un plan ya compilado (sus pasos de antes y de después). */
export function motivoPlan(plan) {
  const ops = [...(plan?.local?.antes || []), ...(plan?.local?.despues || []), ...(plan?.request?.pre || []), ...(plan?.request?.post || [])];
  for (const o of ops) if (!OPS_NUBE.has(o?.op)) return motivoOp(o?.op);
  return '';
}

/* ---------- abrir la foto ---------- */
const flujo = (bytes) => new Blob([bytes]).stream();

/** bytes de una imagen → { raw: {data,width,height}, formato, reducida } con IMAGES, como mucho de `lado` px. */
export async function decodificar(env, bytes, lado = MAX_LADO) {
  const IMG = env['IMAGES'];
  let info; try { info = await IMG.info(flujo(bytes)); } catch (e) { throw new Error(`no pude leer la imagen para retocarla: ${String(e?.message || e).slice(0, 120)}`); }
  if (!info?.width || !info?.height) throw new Error('no pude saber el tamaño de la imagen para retocarla');
  const reducida = Math.max(info.width, info.height) > lado;
  let png; try { png = new Uint8Array(await (await IMG.input(flujo(bytes)).transform(reducida ? { width: lado, height: lado, fit: 'scale-down' } : {}).output({ format: 'image/png' })).response().arrayBuffer()); } catch (e) { throw new Error(`no pude abrir la imagen para retocarla: ${String(e?.message || e).slice(0, 120)}`); }
  let raw; try { raw = await decodificarPng(png); } catch (e) { throw new Error(`el retoque en la nube no pudo leer los píxeles de esta imagen (${e.message}): se queda como está`); }
  if (Math.max(raw.width, raw.height) > lado) throw new Error('el servicio de imágenes no redujo la foto: es demasiado grande para retocarla en la nube');
  return { raw, formato: String(info.format || '').replace('image/', ''), reducida };
}

/** El producto y su sombra, con poca memoria (imagen-local.mjs → mascaraDesde). */
function mascaraNube(r) {
  const k = LADO_MASCARA / Math.max(r.width, r.height);
  return k >= 1 ? mascara(r) : mascaraDesde(r, promediar(r, Math.max(1, Math.round(r.width * k)), Math.max(1, Math.round(r.height * k))));
}

// Un retoque a la vez por isolate: varios juntos pasarían de los 128 MB. Es una hora de vencimiento y no una promesa compartida: en un Worker una petición no
// puede esperar la promesa de otra, y si una petición muere a mitad su turno vence solo.
let ocupadoHasta = 0; const TURNO_MS = 60_000;
async function enTurno(fn) {
  const limite = Date.now() + 2 * TURNO_MS;
  while (ocupadoHasta > Date.now() && Date.now() < limite) await new Promise((r) => setTimeout(r, 100));
  const mio = ocupadoHasta = Date.now() + TURNO_MS;
  try { return await fn(); } finally { if (ocupadoHasta === mio) ocupadoHasta = 0; }
}

/** Corre los pasos `ops` (los del plan: `{ op, … }`) sobre `bytes`. `canal`: el id del canal del pedido. → { bytes, ext, ancho, alto, pasos, avisos, medido, sinHacer }.
 *  Lanza si algún paso no está en OPS_NUBE (nada se hace a medias). */
export async function retocar(env, bytes, ops, { leerRef = null, canal = null } = {}) {
  for (const o of ops) if (!OPS_NUBE.has(o?.op)) throw new Error(motivoOp(o?.op));
  return enTurno(async () => {
    let ref = null;
    const idRef = ops.find((o) => o?.op === 'transferir-color' && o.ref)?.ref; // copiar el color: la referencia es una imagen de la galería (de ella solo se miden sus colores)
    if (idRef && leerRef) { const b = await leerRef(idRef); if (b) ref = (await decodificar(env, b, LADO_MASCARA)).raw; }
    const idPatron = ops.find((o) => o?.op === 'igualar-serie' && o.ref)?.ref; let patron; // de la foto patrón solo se miden la luz, el tono y la línea del suelo
    if (idPatron && leerRef) { const b = await leerRef(idPatron); if (b) patron = medirSerie((await decodificar(env, b, LADO_MASCARA)).raw); }
    let foto = await decodificar(env, bytes); const { formato, reducida } = foto, lado = `${foto.raw.width}×${foto.raw.height}`;
    const entregar = () => { const x = foto.raw; foto = null; return x; }; // los píxeles de entrada (hasta 17 MB) no se quedan vivos aquí mientras corren los pasos
    const motor = crearMotor(env); usarSharp(motor);
    const entrada = formato === 'jpeg' || formato === 'jpg' ? 'jpg' : formato === 'webp' ? 'webp' : 'png';
    const E = await correrPasos(entregar(), ops.map(({ de, ...p }) => p), { canal: canalDe(cargarFabrica().canales, ops, canal), referencia: ref, patron, mascara: mascaraNube }, entrada);
    const avisos = [...new Set(E.avisos)], r = E.r;
    if (reducida) avisos.unshift(`La foto era más grande de ${MAX_LADO} px: en la nube se retoca a ${lado}.`);
    const sinHacer = E.hechos.filter((p) => p.hecho === false);
    let out, ext;
    if (E.exportado?.raw === r) { out = E.exportado.buffer; ext = E.exportado.formato; } // ya salió al tamaño, formato y peso del canal
    else {
      ext = E.formatoSalida; const img = motor(r.data, { raw: { width: r.width, height: r.height, channels: 4 } });
      // una foto JPEG vuelve a JPEG; si IMAGES no puede, se queda en PNG: nada se pierde
      try { out = await (ext === 'jpg' ? img.flatten({ background: '#ffffff' }).jpeg({ quality: 92 }) : ext === 'webp' ? img.webp({ quality: 92 }) : img.png()).toBuffer(); }
      catch (e) { if (ext === 'png') throw e; avisos.push(`No pude volver a ${ext === 'jpg' ? 'JPEG' : 'WebP'}: va como PNG.`); ext = 'png'; out = await img.png().toBuffer(); }
    }
    return { bytes: out, ext, ancho: r.width, alto: r.height, pasos: E.hechos, avisos, medido: E.medido, sinHacer: sinHacer.map((p) => p.aviso || (p.error ? `${p.op}: ${p.error}` : `${p.op}: no se hizo`)) };
  });
}
