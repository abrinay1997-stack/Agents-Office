// La VERSIÓN MÓVIL va en un paquete aparte (25 oct 2026), como la vista Tareas: la página de escritorio tiene su presupuesto (check.mjs) y esto
// solo hace falta en un teléfono. build.mjs lo escribe en dist/movil.js, junto a la página; src/movil-carga.js lo trae solo si la ventana es de
// teléfono (≤ 820 px) o si el dueño lo pidió (ao.movil). Su estilo (src/css/movil.css) viaja con él. La lógica pura (tareas/*.mjs) entra aquí.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { threeDeLaPagina, threeQueSeComparte } from './build-extra.mjs';

/** La huella del contenido: va en la dirección (`movil.js?v=…`), así el teléfono guarda el paquete y solo lo baja otra vez cuando cambia. */
const huella = (js) => createHash('sha256').update(js).digest('hex').slice(0, 12);

export const ENTRADA = 'src/movil/index.js';
export const CSS_MOVIL = ['movil.css', 'movil-b.css', 'movil-c.css', 'movil-e.css', 'movil-inicio.css', 'movil-marca.css', 'movil-deptos.css'];

/** → { js, aparte } — `aparte`: los archivos que van SOLO en este paquete (la página no debe llevarlos). */
export async function construirMovil({ cssCorto = s => s, versionD = '', version3 = '' } = {}) {
  const r = await build({ entryPoints: [ENTRADA], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020', metafile: true,
    define: { __AO_MOVIL_D_VERSION__: JSON.stringify(versionD), __AO_MOVIL_3D_VERSION__: JSON.stringify(version3) }, logLevel: 'silent' });
  const ins = Object.keys(r.metafile.outputs[Object.keys(r.metafile.outputs)[0]].inputs).map(f => f.replace(/\\/g, '/'));
  const aparte = ins.filter(f => f.startsWith('src/movil/'));
  const css = CSS_MOVIL.map(f => `/* ---- src/css/${f} ---- */\n${cssCorto(readFileSync('src/css/' + f, 'utf8'))}`).join('\n');
  const estilo = `(function(){if(typeof document==="undefined"||document.querySelector("style[data-ao-movil]"))return;var s=document.createElement("style");s.setAttribute("data-ao-movil","");s.textContent=${JSON.stringify(css)};document.head.appendChild(s)})();\n`;
  const js = estilo + r.outputFiles[0].text;
  return { js, aparte, version: huella(js) };
}

// 25 oct 2026 — el paquete de Contenido, Analíticas y Anuncios (dist/movil-d.js): pesa más que todo el armazón, así que se trae la primera vez que se abre
// una de esas pantallas (src/movil/vistas/diferidas.js). Su estilo (movil-d.css) viaja dentro. Lo que ya está en movil.js (ui.js…) se repite: es poco.
export const ENTRADA_D = 'src/movil/d/index.js';
export const CSS_MOVIL_D = ['movil-d.css'];
export async function construirMovilD({ cssCorto = s => s, versionPieza = '' } = {}) {
  const r = await build({ entryPoints: [ENTRADA_D], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020', metafile: true, define: { __AO_PIEZA_VERSION__: JSON.stringify(versionPieza) }, logLevel: 'silent' });
  const ins = Object.keys(r.metafile.outputs[Object.keys(r.metafile.outputs)[0]].inputs).map(f => f.replace(/\\/g, '/'));
  const aparte = ins.filter(f => f.startsWith('src/movil/'));
  const css = CSS_MOVIL_D.map(f => `/* ---- src/css/${f} ---- */\n${cssCorto(readFileSync('src/css/' + f, 'utf8'))}`).join('\n');
  const estilo = `(function(){if(typeof document==="undefined"||document.querySelector("style[data-ao-movil-d]"))return;var s=document.createElement("style");s.setAttribute("data-ao-movil-d","");s.textContent=${JSON.stringify(css)};document.head.appendChild(s)})();\n`;
  const js = estilo + r.outputFiles[0].text;
  return { js, aparte, version: huella(js) };
}

// 29 dic 2026 — Dimitri en 3D para el inicio del teléfono (dist/movil-dimitri.js): solo ÉL, recortado de los modelos de la oficina (unos 80 KB).
export const ENTRADA_3D = 'src/movil/tresd/index.js';
const MODELOS = 'assets/inicio/oficina.bin';
/** La malla completa de Dimitri con sus huesos y los materiales, comprimida: [largo del JSON (4 bytes)][JSON { m, u }][bytes]. */
export function mallaDeDimitri() {
  const c = gunzipSync(readFileSync(MODELOS)), n = c.readUInt32LE(0), J = JSON.parse(c.subarray(4, 4 + n)), D = c.subarray(4 + n), u = J.u.find(x => x.id === 'dimitri');
  if (!u) throw new Error(`${MODELOS} no trae a Dimitri`);
  const js = Buffer.from(JSON.stringify({ m: J.m, u: { ...u, l: [], off: 0 } })), h = Buffer.alloc(4); h.writeUInt32LE(js.length);
  return gzipSync(Buffer.concat([h, js, D.subarray(u.off, u.off + u.nv * 16 + u.nt * 9)]), { level: 9 });
}
export async function construirMovil3D() {
  const malla = { name: 'malla', setup(b) {
    b.onResolve({ filter: /^ao:dimitri-malla$/ }, () => ({ path: 'malla', namespace: 'ao' }));
    b.onLoad({ filter: /.*/, namespace: 'ao' }, () => ({ contents: `export default ${JSON.stringify(mallaDeDimitri().toString('base64'))}`, loader: 'js' }));
  } };
  const r = await build({ entryPoints: [ENTRADA_3D], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020', metafile: true, plugins: [threeDeLaPagina, malla], logLevel: 'silent' });
  const ins = Object.keys(r.metafile.outputs[Object.keys(r.metafile.outputs)[0]].inputs).map(f => f.replace(/\\/g, '/'));
  if (ins.some(f => f.includes('node_modules/three'))) throw new Error('three.js se coló en dist/movil-dimitri.js: la página ya lo lleva');
  const comparte = threeQueSeComparte(), usados = new Set(ins.filter(f => f.startsWith('src/')).flatMap(f => [...readFileSync(f, 'utf8').matchAll(/\bTHREE\.([A-Za-z_]\w*)/g)].map(m => m[1])));
  const faltan = [...usados].filter(x => !comparte.has(x));
  if (faltan.length) throw new Error(`Dimitri en el teléfono usa THREE.${faltan.join(', THREE.')} y la página no lo comparte: añádelo a src/three-compartido.js`);
  const js = r.outputFiles[0].text;
  return { js, aparte: ins.filter(f => f.startsWith('src/movil/')), version: huella(js) };
}
