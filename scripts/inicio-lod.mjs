// Versiones ligeras de los modelos de la página de inicio (27 dic 2026). De lejos un personaje mide 45 px y llevaba el mismo detalle que de
// cerca: más de un millón de triángulos por cuadro. Este script lee assets/inicio/oficina.bin y le añade a cada pieza dos mallas más:
//   l[0] lo que se ve de lejos · l[1] el reflejo del suelo (muy difuso). La malla entera no se toca: es la que se ve de cerca.
// Solo hace falta correrlo si se vuelven a exportar los modelos de Blender:
//   npm i --no-save meshoptimizer && node scripts/inicio-lod.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptSimplifier as M, MeshoptEncoder as O } from 'meshoptimizer';

const ARCHIVO = new URL('../assets/inicio/oficina.bin', import.meta.url);
const NIVELES = [{ error: 0.009, meta: 0 }, { error: 0.04, meta: 0, tosco: 0.35 }]; // error en unidades de la escena (una persona mide 1,6)
const PESO_LUZ = 0.05; // la luz va horneada en los vértices: sin este peso, una plataforma lisa se quedaba solo con el borde, que es oscuro

const crudo = gunzipSync(readFileSync(ARCHIVO)), largo = crudo.readUInt32LE(0);
const J = JSON.parse(crudo.subarray(4, 4 + largo).toString()), D = crudo.subarray(4 + largo);

function lee(u) {
  const n = u.nv, m = u.nt * 3; let o = u.off;
  const t = k => { const r = D.subarray(o, o + k); o += k; return r; };
  const pl = t(n * 3), ph = t(n * 3), hu = t(n), ml = t(n), mh = t(n), no = t(n * 3), lu = t(n * 4), i = [t(m), t(m), t(m)];
  const P = new Uint16Array(n * 3), I = new Uint32Array(m);
  for (let c = 0; c < 3; c++) { let a = 0; for (let k = 0; k < n; k++) { a = (a + pl[c * n + k] + (ph[c * n + k] << 8)) & 65535; P[k * 3 + c] = a; } }
  let a = 0; for (let k = 0; k < m; k++) { const z = i[0][k] | i[1][k] << 8 | i[2][k] << 16; a += (z >>> 1) ^ -(z & 1); I[k] = a; }
  return { fin: o, n, P, I, hueso: hu, mat: Array.from(ml, (x, k) => x | mh[k] << 8), nor: (k, c) => no[c * n + k] << 24 >> 24, luz: (k, c) => lu[c * n + k] };
}

/** Junta los vértices que solo se repetían por la luz: misma posición, hueso y material, y casi la misma luz (queda promediada). */
function suelda(g) {
  const mapa = new Map(), de = new Uint32Array(g.n), V = [];
  for (let k = 0; k < g.n; k++) {
    const nor = [0, 1, 2].map(c => g.nor(k, c)), p = [0, 1, 2].map(c => g.P[k * 3 + c]), liso = nor.some(x => x) ? 1 : 0;
    const id = (BigInt(p[0] | p[1] << 16) & 0xffffffffn) | BigInt(p[2]) << 32n | BigInt(g.hueso[k]) << 48n | BigInt(g.mat[k]) << 56n | BigInt(liso) << 72n
      | BigInt([0, 1, 2, 3].reduce((a, c) => a * 6 + Math.round(g.luz(k, c) / 51), 0)) << 80n;
    let j = mapa.get(id); if (j === undefined) { j = V.length; mapa.set(id, j); V.push({ p, nor: [0, 0, 0], hueso: g.hueso[k], mat: g.mat[k], luz: [0, 0, 0, 0], n: 0 }); }
    V[j].n++; for (let c = 0; c < 3; c++) V[j].nor[c] += nor[c]; for (let c = 0; c < 4; c++) V[j].luz[c] += g.luz(k, c); de[k] = j;
  }
  for (const v of V) { const l = Math.hypot(...v.nor); v.nor = l ? v.nor.map(x => Math.round(x / l * 127)) : [0, 0, 0]; }
  return { V, I: g.I.map(k => de[k]) };
}

function reduce(g, u, { error, meta, tosco }) {
  const { V, I } = suelda(g), pos = new Float32Array(V.length * 3), luz = new Float32Array(V.length * 4);
  // El hueso y el material van en islas separadas del espacio: así nunca se funden dos piezas que se mueven o brillan distinto.
  V.forEach((v, k) => { for (let c = 0; c < 3; c++) pos[k * 3 + c] = u.lo[c] + v.p[c] * u.s[c]; for (let c = 0; c < 4; c++) luz[k * 4 + c] = v.luz[c] / v.n / 255; });
  const grupos = new Map();
  for (let k = 0; k < I.length; k += 3) { const v = V[I[k]], id = v.hueso + '|' + v.mat; if (!grupos.has(id)) grupos.set(id, []); grupos.get(id).push(I[k], I[k + 1], I[k + 2]); }
  const sale = [];
  for (const L of grupos.values()) {
    let [r] = M.simplifyWithAttributes(new Uint32Array(L), pos, 3, luz, 4, [PESO_LUZ, PESO_LUZ, PESO_LUZ, PESO_LUZ], null, Math.ceil(L.length * meta / 3) * 3, error, ['ErrorAbsolute', 'Prune']);
    if (tosco) [r] = M.simplifySloppy(r, pos, 3, null, Math.ceil(r.length * tosco / 3) * 3, 1);
    for (const x of r) sale.push(x);
  }
  // En el orden que mejor lee la tarjeta de video (y que mejor se comprime).
  const J2 = new Uint32Array(sale), [sitio, usados] = O.reorderMesh(J2, true, true), W = new Array(usados);
  sitio.forEach((x, k) => { if (x < usados) W[x] = V[k]; });
  return { V: W, I: J2 };
}

function escribe({ V, I }) { // de lejos bastan 16 pasos de luz y posiciones a una milésima: el archivo pesa menos. La altura va entera: una hoja de papel
  // está a menos de una milésima de la mesa y, redondeada, quedaba a la misma altura (las dos se peleaban: la mesa de IDEAS parpadeaba)
  for (const v of V) v.p = v.p.map((x, c) => c === 2 ? x : Math.min(65528, Math.round(x / 16) * 16));
  const n = V.length, m = I.length, b = [], capa = f => b.push(Uint8Array.from(V, f));
  const d = [0, 1, 2].map(c => V.map((v, k) => (v.p[c] - (k ? V[k - 1].p[c] : 0)) & 65535));
  for (let c = 0; c < 3; c++) b.push(Uint8Array.from(d[c], x => x & 255));
  for (let c = 0; c < 3; c++) b.push(Uint8Array.from(d[c], x => x >> 8));
  capa(v => v.hueso); capa(v => v.mat & 255); capa(v => v.mat >> 8);
  for (let c = 0; c < 3; c++) capa(v => v.nor[c] & 255);
  for (let c = 0; c < 4; c++) capa(v => Math.min(255, Math.round(v.luz[c] / v.n / 17) * 17));
  const z = new Uint32Array(m); for (let k = 0; k < m; k++) { const x = I[k] - (k ? I[k - 1] : 0); z[k] = (x << 1) ^ (x >> 31); }
  for (let c = 0; c < 3; c++) b.push(Uint8Array.from(z, x => x >>> (8 * c) & 255));
  return { nv: n, nt: m / 3, bytes: Buffer.concat(b) };
}

await Promise.all([M.ready, O.ready]);
let fin = 0; const G = J.u.map(u => { const g = lee(u); fin = Math.max(fin, g.fin); return g; });
const partes = [D.subarray(0, fin)]; let off = fin;
J.u.forEach((u, k) => {
  u.l = NIVELES.map(n => { const { nv, nt, bytes } = escribe(reduce(G[k], u, n)), r = { nv, nt, off }; partes.push(bytes); off += bytes.length; return r; });
  console.log(u.id.padEnd(11), u.nt, '→', u.l.map(x => x.nt).join(' · '));
});
const json = Buffer.from(JSON.stringify(J)), cab = Buffer.alloc(4); cab.writeUInt32LE(json.length);
const sal = gzipSync(Buffer.concat([cab, json, ...partes]), { level: 9 });
writeFileSync(ARCHIVO, sal); console.log('oficina.bin', sal.length);
