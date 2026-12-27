// La PÁGINA DE INICIO en 3D va en un paquete aparte (27 dic 2026): dist/inicio.js (src/inicio/ con su estilo src/css/inicio.css) y sus modelos,
// dist/inicio-datos.bin (assets/inicio/oficina.bin tal cual, ya comprimido). src/inicio-carga.js los trae solo en una computadora y con la oficina servida.
// three.js no viaja dos veces: usa el de la página (src/three-compartido.js), igual que el paquete del Estudio.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { threeDeLaPagina, threeQueSeComparte } from './build-extra.mjs';

const huella = x => createHash('sha256').update(x).digest('hex').slice(0, 12);
export const ENTRADA = 'src/inicio/index.js';
export const CSS_INICIO = ['inicio.css'];
export const MODELOS = 'assets/inicio/oficina.bin';

/** → { js, version, aparte, datos } — `datos`: los modelos (Buffer) para dist/inicio-datos.bin. */
export async function construirInicio({ cssCorto = s => s } = {}) {
  const datos = readFileSync(MODELOS);
  const r = await build({ entryPoints: [ENTRADA], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020', metafile: true, plugins: [threeDeLaPagina],
    define: { __AO_INICIO_DATOS__: JSON.stringify(huella(datos)) }, logLevel: 'silent' });
  const ins = Object.keys(r.metafile.outputs[Object.keys(r.metafile.outputs)[0]].inputs).map(f => f.replace(/\\/g, '/'));
  if (ins.some(f => f.includes('node_modules/three'))) throw new Error('three.js se coló en dist/inicio.js: la página ya lo lleva');
  const comparte = threeQueSeComparte(), usados = new Set(ins.filter(f => f.startsWith('src/')).flatMap(f => [...readFileSync(f, 'utf8').matchAll(/\bTHREE\.([A-Za-z_]\w*)/g)].map(m => m[1])));
  const faltan = [...usados].filter(n => !comparte.has(n));
  if (faltan.length) throw new Error(`la página de inicio usa THREE.${faltan.join(', THREE.')} y la página no lo comparte: añádelo a src/three-compartido.js`);
  const css = CSS_INICIO.map(f => `/* ---- src/css/${f} ---- */\n${cssCorto(readFileSync('src/css/' + f, 'utf8'))}`).join('\n');
  const estilo = `(function(){if(typeof document==="undefined"||document.querySelector("style[data-ao-inicio]"))return;var s=document.createElement("style");s.setAttribute("data-ao-inicio","");s.textContent=${JSON.stringify(css)};document.head.appendChild(s)})();\n`;
  const js = estilo + r.outputFiles[0].text;
  return { js, version: huella(js), aparte: ins.filter(f => f.startsWith('src/inicio/')), datos };
}
