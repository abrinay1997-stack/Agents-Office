// Los entregables de un trabajo (31 dic 2026) — lo PURO, para el Worker y la página: qué archivos se guardan, cómo se reconocen y cómo se dicen en una línea. Sin imports.
// Cuatro clases y ninguna por conector: ARCHIVO (pdf, imagen, web…), TEXTO (el resultado escrito), ENLACE (dónde se edita: Canva, Notion, Drive…) y COMPROBANTE (lo que se hizo afuera).

const T = (tipo, mime, nombre, magia = null) => Object.freeze({ tipo, mime, nombre, magia });
const con = (...b) => (a) => b.every((x, i) => a[i] === x), en = (i, s) => (a) => [...s].every((c, k) => a[i + k] === c.charCodeAt(0));
const PK = con(0x50, 0x4b), mp4 = en(4, 'ftyp');
/** Extensión → qué es. `magia`: sus primeros bytes; sin ella es texto y se comprueba que lo sea. */
export const FORMATOS = Object.freeze({
  pdf: T('pdf', 'application/pdf', 'PDF', en(0, '%PDF-')),
  png: T('imagen', 'image/png', 'Imagen', con(0x89, 0x50, 0x4e, 0x47)), jpg: T('imagen', 'image/jpeg', 'Imagen', con(0xff, 0xd8, 0xff)), jpeg: T('imagen', 'image/jpeg', 'Imagen', con(0xff, 0xd8, 0xff)),
  gif: T('imagen', 'image/gif', 'Imagen', en(0, 'GIF8')), webp: T('imagen', 'image/webp', 'Imagen', en(8, 'WEBP')), svg: T('imagen', 'image/svg+xml', 'Imagen'),
  mp4: T('video', 'video/mp4', 'Video', mp4), mov: T('video', 'video/quicktime', 'Video', mp4), webm: T('video', 'video/webm', 'Video', con(0x1a, 0x45, 0xdf, 0xa3)),
  mp3: T('audio', 'audio/mpeg', 'Audio', (a) => en(0, 'ID3')(a) || (a[0] === 0xff && (a[1] & 0xe0) === 0xe0)), wav: T('audio', 'audio/wav', 'Audio', en(0, 'RIFF')), m4a: T('audio', 'audio/mp4', 'Audio', mp4),
  html: T('web', 'text/html', 'Página web'), htm: T('web', 'text/html', 'Página web'),
  md: T('texto', 'text/markdown', 'Texto'), txt: T('texto', 'text/plain', 'Texto'), csv: T('hoja', 'text/csv', 'CSV'), json: T('texto', 'application/json', 'Datos'),
  docx: T('documento', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word', PK), xlsx: T('hoja', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel', PK),
  pptx: T('documento', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PowerPoint', PK), zip: T('documento', 'application/zip', 'ZIP', PK),
});
export const LISTA_FORMATOS = Object.keys(FORMATOS).filter((x) => !['jpeg', 'htm'].includes(x)).join(', ');
export const MAX_ARCHIVO = 25 * 1024 * 1024, MAX_POR_TRABAJO = 20;
/** Los grupos del filtro de «Entregas». */
export const GRUPOS = Object.freeze({ documentos: ['pdf', 'texto', 'hoja', 'documento'], imagenes: ['imagen', 'video', 'audio'], paginas: ['web'], enlaces: ['enlace', 'comprobante'] });
export const NOMBRE_GRUPO = Object.freeze({ documentos: 'Documentos', imagenes: 'Imágenes', paginas: 'Páginas', enlaces: 'Enlaces' });

export const extension = (nombre) => /\.([a-z0-9]{2,5})$/i.exec(String(nombre || '').trim())?.[1].toLowerCase() || '';
/** Un nombre que se puede enseñar y guardar: una línea, sin rutas ni signos de control. */
export const limpiarNombre = (n) => String(n ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff<>"]/g, '').replace(/[\\/]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
export const sinExtension = (n) => (Object.hasOwn(FORMATOS, extension(n)) ? String(n).replace(/\.[a-z0-9]{2,5}$/i, '') : String(n));

/** ¿Los bytes son de lo que dice la extensión? → null o el motivo, en palabras. */
export function revisarBytes(ext, bytes) {
  const f = Object.hasOwn(FORMATOS, ext) ? FORMATOS[ext] : null;
  if (!f) return `Ese tipo de archivo no se guarda. Valen: ${LISTA_FORMATOS}.`;
  if (!bytes?.length) return 'El archivo llegó vacío.';
  if (bytes.length > MAX_ARCHIVO) return 'El archivo pasa de 25 MB.';
  if (f.magia) return f.magia(bytes) ? null : `Lo que llegó no es un ${ext.toUpperCase()} de verdad (quizá es una página de acceso o de error).`;
  try { if (bytes.subarray(0, 4096).includes(0)) throw 0; new TextDecoder('utf-8', { fatal: true }).decode(bytes); return null; } catch { return `Lo que llegó no es un ${ext.toUpperCase()} de texto.`; }
}
/** Cuántas páginas dice un PDF, si se lee a simple vista (si va comprimido, no se inventa). */
export function paginasDe(bytes) {
  let n = 0; const s = new TextDecoder('latin1').decode(bytes.subarray(0, 4_000_000));
  for (const m of s.matchAll(/\/Type\s*\/Pages\b[^>]{0,400}?\/Count\s+(\d{1,5})|\/Count\s+(\d{1,5})[^>]{0,400}?\/Type\s*\/Pages\b/g)) n = Math.max(n, +(m[1] || m[2]));
  return n || null;
}
export const peso = (b) => (!b ? '' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
/** La línea gris: «PDF · 8 páginas · 2,4 MB». */
export function detalleDe(x) {
  if (x.falta) return 'Falta el archivo';
  if (x.tipo === 'enlace') return x.copia ? 'Enlace · con copia aquí' : 'Enlace · sin copia';
  if (x.tipo === 'comprobante') return 'Comprobante';
  if (x.lectura) return `Texto · ${x.lectura} min de lectura`;
  return [FORMATOS[x.ext]?.nombre || 'Archivo', x.paginas ? `${x.paginas} ${x.paginas === 1 ? 'página' : 'páginas'}` : '', x.w && x.h ? `${x.w} × ${x.h}` : '', peso(x.bytes)].filter(Boolean).join(' · ');
}
export const minutosDeLectura = (t) => Math.max(1, Math.round(String(t || '').split(/\s+/).length / 200));
/** Lo que la tarea lleva de cada entregable (nunca dónde está guardado ni su billete de subida). */
export const enLaTarea = (x) => Object.fromEntries(['id', 'tipo', 'nombre', 'ext', 'at', 'bytes', 'paginas', 'w', 'h', 'url', 'falta', 'tardia', 'dice'].filter((k) => x[k] !== undefined && x[k] !== null && x[k] !== '').map((k) => [k, x[k]]));
/** Una dirección que se puede enseñar como botón: solo https, sin usuario ni clave. */
export function enlaceValido(u) { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' && !x.username && !x.password && x.hostname.includes('.') ? x.toString().slice(0, 2000) : null; } catch { return null; } }
