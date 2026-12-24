// Lo PURO de las plantillas del Estudio, sin archivos: la oficina local (plantillas.mjs, notas .md) y la nube (cloudflare/worker/lib/estudio/plantillas.js,
// notas de D1) usan lo mismo, así una plantilla vale igual en las dos.
//   limpiar(b) → plantilla          aNota(p) → md          deNota(md, archivo) → { plantilla, problemas }
import { leerCabecera } from './presets-notas.mjs';

export const CARPETA = 'Estudio/Plantillas';
const KINDS = ['image', 'video', 'audio', 'music'];
const ID = /^pl-[a-z0-9-]{1,40}$/;
const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const idDe = nombre => 'pl-' + (sinTildes(nombre).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'plantilla');
export const archivoDe = nombre => String(nombre).replace(/[\\/:*?"<>|#^[\]]/g, '').trim().slice(0, 60) + '.md';
const esIdGaleria = f => typeof f === 'string' && /^[^\0]{1,300}$/.test(f) && !/^([a-z]:|\/|\\|\.\.)/i.test(f) && !f.includes('..');

/** Lo que llega de la página, limpio. Lanza con status 400 si no se puede guardar. */
export function limpiar(b = {}) {
  const nombre = String(b.nombre ?? '').replace(/[\\/*?"<>|#^[\]\r\n]/g, '').trim().slice(0, 48);
  if (!nombre) throw Object.assign(new Error('ponle un nombre a la plantilla'), { status: 400 });
  const kind = KINDS.includes(b.kind) ? b.kind : 'image';
  const modelo = typeof b.modelo === 'string' && /^[\w.:-]{1,80}$/.test(b.modelo) ? b.modelo : '';
  const ajustes = {};
  for (const [k, v] of Object.entries(b.ajustes && typeof b.ajustes === 'object' && !Array.isArray(b.ajustes) ? b.ajustes : {})) {
    if (!/^[A-Za-z][\w]{0,40}$/.test(k)) continue;
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) ajustes[k] = v;
    else if (typeof v === 'string' && v.length <= 200) ajustes[k] = v;
  }
  const n = Math.max(1, Math.min(8, Math.round(+b.n) || 1));
  const prompt = String(b.prompt ?? '').slice(0, 4000);
  const estilo = (Array.isArray(b.estilo) ? b.estilo : []).filter(esIdGaleria).slice(0, 10);
  return { id: idDe(nombre), nombre, kind, modelo, ajustes, n, prompt, estilo };
}

export function aNota(p, { previa = '' } = {}) {
  const cab = { tipo: 'plantilla', id: p.id, nombre: p.nombre, kind: p.kind, modelo: p.modelo || null, ajustes: p.ajustes || {}, n: p.n || 1, estilo: p.estilo || [], actualizado: new Date().toISOString().slice(0, 10) };
  const notas = /^##\s+Notas\s*$/im.exec(previa) ? previa.slice(/^##\s+Notas\s*$/im.exec(previa).index) : '## Notas\n';
  const ajTxt = Object.entries(p.ajustes || {}).map(([k, v]) => `${k}: ${v}`).join(' · ');
  return `---\n${Object.entries(cab).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n# ${p.nombre}\n\nPlantilla del Estudio: ${p.modelo || 'el modelo que esté elegido'}${ajTxt ? ` · ${ajTxt}` : ''} · ${p.n} por pedido.\n\n## Prompt base\n\n${p.prompt || '(vacío: escribes la idea cada vez)'}\n\n${notas.trimEnd()}\n`;
}

export function deNota(md, archivo = '') {
  const { cab, cuerpo } = leerCabecera(md), problemas = [];
  if (!cab || cab.tipo !== 'plantilla') return { plantilla: null, problemas: ['no es una plantilla'] };
  const m = /^##\s+Prompt base\s*\n+([\s\S]*?)(?=\n##\s|\s*$)/im.exec(cuerpo);
  const prompt = m && !/^\(vacío/.test(m[1].trim()) ? m[1].trim() : '';
  try {
    const p = limpiar({ nombre: cab.nombre || String(archivo).split('/').pop().replace(/\.md$/, ''), kind: cab.kind, modelo: cab.modelo || '', ajustes: cab.ajustes, n: cab.n, prompt, estilo: cab.estilo });
    if (cab.id && ID.test(cab.id)) p.id = cab.id;
    if (cab.ajustes && cab.ajustes.__roto) problemas.push('ajustes: no se pudo leer (JSON de una línea)');
    return { plantilla: { ...p, archivo }, problemas };
  } catch (e) { return { plantilla: null, problemas: [e.message] }; }
}
