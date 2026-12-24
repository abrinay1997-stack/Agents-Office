// Fase 4 D: los retoques de foto en la nube con el binding IMAGES. El binding es una FALSIFICACIÓN hecha con sharp (imagenes-falsas.mjs):
// prueba nuestro cableado, no el binding real de Cloudflare. El motor en JavaScript (motor-imagen.js) sí se compara aquí con sharp, píxel a píxel.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { manejar } from '../worker/lib/rutas.js';
import * as estudio from '../worker/modulos/estudio.js';
import { SALTAR, crearD1, sembrar, envDePrueba, pedir } from './d1-memoria.mjs';
import { crearR2 } from './r2-memoria.mjs';
import { codificarPng, retocar, OPS_NUBE, motivoPreset, MAX_LADO, hayRetoques } from '../worker/lib/estudio/retoques.js';
import { cargarFabrica } from '../../presets/fabrica-worker.js';

import { imagenes, sharp } from './imagenes-falsas.mjs';
import * as L from '../../imagen-local.mjs';
import { crearMotor, decodificarPng, promediar } from '../worker/lib/estudio/motor-imagen.js';

const SIN = SALTAR || (sharp ? false : 'sin sharp para falsificar IMAGES');
const CLAVE = 'g-prueba-123456'; // secrets-ok: una llave inventada del doble de prueba
const foto = (w = 64, h = 48, c = { r: 90, g: 90, b: 90 }) => sharp({ create: { width: w, height: h, channels: 3, background: c } }).png().toBuffer();
const dataUrl = (buf, mime = 'image/png') => `data:${mime};base64,${buf.toString('base64')}`;
const media = async (b) => (await sharp(b).stats()).channels[0].mean;

async function montar(extra = {}, rol = 'admin') {
  const d1 = crearD1(), admin = await sembrar(d1, { rol }), R2 = crearR2();
  const env = { ...envDePrueba(d1), MEDIA: R2, ...extra };
  const r = await pedir(manejar, env, '/api/acceso', { metodo: 'POST', cuerpo: { email: admin.email, contrasena: admin.clave } });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const api = async (ruta, o = {}) => { const res = await pedir(manejar, env, ruta, { ...o, cookie }); const t = await res.text(); let j = null; try { j = JSON.parse(t); } catch { /* binario */ } return { status: res.status, j, t }; };
  return { d1, env, R2, api };
}
const encender = (api) => api('/api/media/limites', { metodo: 'PUT', cuerpo: { retoquesNube: true } });
const subir = async (api, buf, mime) => (await api('/api/media/upload', { metodo: 'POST', cuerpo: { name: 'bodega', data: dataUrl(buf, mime) } })).j.item.file;

test('el interruptor retoquesNube: apagado por defecto, solo verdadero o falso, y sin el binding IMAGES no hace nada', { skip: SIN }, async () => {
  const { api, env } = await montar({ IMAGES: imagenes() });
  assert.equal(hayRetoques(env, {}), false);
  assert.equal((await api('/api/media/limites', { metodo: 'PUT', cuerpo: { retoquesNube: 'si' } })).status, 422);
  assert.equal((await api('/api/media/limites')).j.limites.retoquesNube, undefined);
  assert.equal((await encender(api)).status, 200);
  assert.equal(hayRetoques(env, { retoquesNube: true }), true);
  assert.equal(hayRetoques({}, { retoquesNube: true }), false, 'sin IMAGES no se puede');
});

test('la lista: apagado, nada local se puede usar; encendido, todo menos las LUT y los recortes por red, que dicen por qué', { skip: SIN }, async () => {
  const { api } = await montar({ IMAGES: imagenes(), GEMINI_API_KEY: CLAVE });
  const apagado = (await api('/api/media/presets?medio=image')).j.presets;
  assert.equal(apagado.find((p) => p.id === 'luz-mas-clara').on, false);
  await encender(api);
  const l = (await api('/api/media/presets?medio=image')).j;
  const por = (id) => l.presets.find((p) => p.id === id);
  assert.equal(l.sharp, true);
  assert.equal(por('luz-mas-clara').on, true); assert.equal(por('color-bn').on, true); assert.equal(por('fondo-blanco').on, true);
  for (const id of ['enc-distancia', 'enc-enderezar', 'enc-ampliar', 'cal-nitidez', 'cal-ruido', 'sal-canal', 'cat-web-panaclaw']) assert.equal(por(id).on, true, id + ': ' + por(id).motivo);
  for (const id of ['color-pastel', 'enc-recortes-redes', 'ref-lut-aplicar']) { assert.equal(por(id).on, false, id); assert.match(por(id).motivo, /todavía no está en la nube/, id); }
  // la tabla y la lista dicen lo mismo: un preset está activo solo si TODOS sus pasos están en OPS_NUBE
  const fab = cargarFabrica();
  for (const p of fab.presets.filter((x) => x.ejecutor === 'local' && x.medios.includes('image'))) assert.equal(por(p.id).on, !motivoPreset(p), p.id);
  assert.deepEqual(fab.presets.filter((p) => motivoPreset(p)).map((p) => p.id).sort(), ['color-pastel', 'color-pelicula', 'enc-recortes-redes', 'ref-lut-aplicar', 'ref-lut-guardar'], 'los únicos que no corren en la nube');
});

test('todo local: una versión nueva de TU foto, gratis y sin IA; el original queda intacto y el trabajo queda en el historial', { skip: SIN }, async () => {
  const visto = [], g = await (async () => { const seen = []; const srv = http.createServer((q, r) => { seen.push(q.url); r.end('{}'); }); await new Promise((o) => srv.listen(0, '127.0.0.1', o)); return { seen, base: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((o) => srv.close(o)) }; })();
  try {
    const { api, R2 } = await montar({ IMAGES: imagenes(visto), GEMINI_API_KEY: CLAVE, AO_GEMINI_BASE: g.base });
    const original = await foto(); const id = await subir(api, original);
    const apagado = await api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['luz-mas-clara'], entradas: { foto: [id] } } });
    assert.equal(apagado.status, 400); assert.match(apagado.j.error, /nube/);
    await encender(api);
    const r = await api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['luz-mas-clara'], entradas: { foto: [id] } } });
    assert.equal(r.status, 200, r.t);
    const j = r.j.jobs[0]; assert.equal(j.state, 'done'); assert.equal(j.cost, 0); assert.equal(j.engineName, 'En tu máquina'.replace('tu máquina', 'tu máquina')); assert.equal(j.items.length, 1);
    const nuevo = (await api('/api/media/item/' + encodeURIComponent(j.items[0]))).j;
    assert.equal(nuevo.versionOf, id); assert.equal(nuevo.provider, 'local'); assert.equal(nuevo.preset[0].id, 'luz-mas-clara'); assert.equal(nuevo.qa, undefined, 'sin QA inventada');
    assert.ok(nuevo.post.pasos.some((p) => p.op === 'exposicion' && p.hecho));
    const bytes = Buffer.from(await R2.get(j.items[0]).then((o) => o.arrayBuffer()));
    assert.ok(await media(bytes) > await media(original) + 5, 'se ve más clara');
    assert.ok((await api('/api/media/item/' + encodeURIComponent(id))).j.versions.includes(j.items[0]), 'el original sabe de su versión');
    assert.deepEqual(Buffer.from(await R2.get(id).then((o) => o.arrayBuffer())), original, 'el original no se toca');
    assert.equal((await api('/api/media/jobs')).j.jobs.find((x) => x.id === j.id)?.state, 'done', 'queda en el historial de trabajos');
    assert.equal(g.seen.length, 0, 'no llamó a ningún motor'); assert.ok(!visto.includes('output:rgba'));
    // un retoque que IMAGES no hace: 400 con el motivo, y nada se crea
    const antes = (await api('/api/media?n=50')).j.total;
    const no = await api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['enc-recortes-redes'], entradas: { foto: [id] } } });
    assert.equal(no.status, 400); assert.match(no.j.error, /todavía no está en la nube/);
    assert.equal((await api('/api/media?n=50')).j.total, antes);
    // sin foto
    const sf = await api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['luz-mas-clara'] } }); assert.equal(sf.status, 400);
  } finally { await g.close(); }
});

test('con IA: lo de DESPUÉS (fondo blanco) lo hace el cron con IMAGES sobre lo que devuelve el modelo; si el retoque falla, va la imagen del modelo y se dice', { skip: SIN }, async () => {
  const salida = await foto(64, 48, { r: 200, g: 60, b: 60 }); // lo que «generó» el modelo: rojo liso
  const g = await (async () => { const seen = []; const srv = http.createServer((q, r) => { const ch = []; q.on('data', (d) => ch.push(d)); q.on('end', () => { seen.push(q.url); r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: salida.toString('base64') } }] } }] })); }); }); await new Promise((o) => srv.listen(0, '127.0.0.1', o)); return { seen, base: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((o) => srv.close(o)) }; })();
  try {
    const m = await montar({ IMAGES: imagenes(), GEMINI_API_KEY: CLAVE, AO_GEMINI_BASE: g.base });
    await encender(m.api);
    const id = await subir(m.api, await foto());
    const c = await m.api('/api/media/presets/compile', { metodo: 'POST', cuerpo: { pila: ['fondo-blanco'], entradas: { foto: [id] } } });
    assert.deepEqual(c.j.plan.errores, [], c.t);
    const r = await m.api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['fondo-blanco'], entradas: { foto: [id] } } });
    assert.equal(r.status, 200, r.t); assert.equal(r.j.jobs[0].state, 'queued'); assert.equal(g.seen.length, 0);
    await estudio.cadaMinuto(m.env);
    const h = (await m.api('/api/media/jobs')).j.jobs.find((x) => x.id === r.j.jobs[0].id); assert.equal(h.state, 'done', JSON.stringify(h));
    const it = (await m.api('/api/media/item/' + encodeURIComponent(h.items[0]))).j;
    assert.ok(it.post?.pasos?.some((p) => p.op === 'fondo-blanco'), 'el fondo blanco corrió en la nube: ' + JSON.stringify(it.post));
    assert.equal(it.qa, undefined);
    assert.equal(g.seen.length >= 1, true);
  } finally { await g.close(); }
});

test('codificarPng produce un PNG válido (lo lee sharp con los mismos píxeles) y retocar reduce lo que pasa de MAX_LADO y lo dice', { skip: SIN }, async () => {
  const data = Buffer.alloc(8 * 4 * 4); for (let i = 0; i < data.length; i += 4) { data[i] = i; data[i + 1] = 255 - i; data[i + 2] = 7; data[i + 3] = 255; }
  const png = await codificarPng({ data, width: 8, height: 4 });
  const { data: leido, info } = await sharp(Buffer.from(png)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 8); assert.equal(info.height, 4); assert.equal(Buffer.compare(leido, data), 0, 'los mismos píxeles');
  const grande = await sharp({ create: { width: 3000, height: 100, channels: 3, background: '#808080' } }).jpeg().toBuffer();
  const r = await retocar({ IMAGES: imagenes() }, grande, [{ op: 'exposicion', ev: 0.4 }]);
  assert.equal(r.ancho, MAX_LADO); assert.match(r.avisos[0], /más grande/); assert.equal(r.ext, 'jpg');
  await assert.rejects(() => retocar({ IMAGES: imagenes() }, grande, [{ op: 'lut' }]), /todavía no está en la nube/);
  assert.ok(OPS_NUBE.has('exportar') && !OPS_NUBE.has('exportar-varios'));
});

test('si el binding no devuelve una imagen que se pueda leer, el retoque dice por qué y no guarda nada roto', { skip: SIN }, async () => {
  const roto = { info: async () => ({ format: 'image/png', width: 4, height: 4 }), input: () => ({ transform() { return this; }, output: async () => ({ response: () => new Response(new Uint8Array(5)) }) }) };
  const chica = await foto(4, 4);
  await assert.rejects(() => retocar({ IMAGES: roto }, chica, [{ op: 'exposicion', ev: 0.4 }]), /no pudo leer los píxeles/);
});

test('POST /api/media/jobs con pasos de retoque a mano sigue en 501: el rastro del banco solo lo pone el módulo de presets', { skip: SIN }, async () => {
  const { api } = await montar({ IMAGES: imagenes() });
  await encender(api);
  const r = await api('/api/media/jobs', { metodo: 'POST', cuerpo: { prompt: 'x', kind: 'image', model: 'prueba', post: [{ op: 'fondo-blanco' }] } });
  assert.equal(r.status, 501);
});

/* ---------- el motor en JavaScript contra sharp (lo que usa la oficina local) ---------- */
const mueble = (w = 900, h = 700) => sharp(Buffer.from(`<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="#d6d2ca"/><ellipse cx="${w * .5}" cy="${h * .8}" rx="${w * .3}" ry="${h * .03}" fill="#b3aea5"/><rect x="${w * .3}" y="${h * .4}" width="${w * .4}" height="${h * .3}" rx="24" fill="#7a4a2a"/><rect x="${w * .32}" y="${h * .68}" width="${w * .03}" height="${h * .12}" fill="#3a2418"/><rect x="${w * .65}" y="${h * .68}" width="${w * .03}" height="${h * .12}" fill="#3a2418"/></svg>`)).png().toBuffer();
const crudo = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
const diferencia = (a, b) => { assert.equal(a.width, b.width); assert.equal(a.height, b.height); let d = 0; for (let i = 0; i < a.data.length; i++) d += Math.abs(a.data[i] - b.data[i]); return d / a.data.length; };

test('decodificarPng lee lo que escribe sharp: con paleta, en grises, a 16 bits, con transparencia; y un archivo cortado falla, no inventa', { skip: SIN }, async () => {
  const b = await mueble(120, 90);
  for (const [n, png] of Object.entries({ rgb: b, paleta: await sharp(b).png({ palette: true }).toBuffer(), gris: await sharp(b).greyscale().png().toBuffer(), 'rgb 16': await sharp(b).toColourspace('rgb16').png().toBuffer(),
    alfa: await sharp(b).ensureAlpha(0.5).png().toBuffer() })) assert.ok(diferencia(await decodificarPng(new Uint8Array(png)), await crudo(png)) < 0.01, n);
  await assert.rejects(() => decodificarPng(new Uint8Array(b.subarray(0, b.length >> 1))));
  await assert.rejects(() => decodificarPng(new Uint8Array(40)));
});

test('los pasos nuevos dan lo mismo que la oficina local: catálogo entero, nitidez, ruido, enderezar y ampliar', { skip: SIN }, async () => {
  const foto = await crudo(await mueble());
  const con = async (motor, ops) => { L.usarSharp(motor); return L.correrPasos({ ...foto, data: Buffer.from(foto.data) }, ops, { canal: { id: 'web', ancho: 800, alto: 800, proporcion: '1:1', formato: 'webp', pesoMaxKB: 400, fondo: '#FFFFFF' } }, 'png'); };
  try {
    for (const ops of [[{ op: 'fondo-blanco' }, { op: 'encuadrar', ocupacion: 0.6 }, { op: 'exportar' }], [{ op: 'nitidez' }], [{ op: 'ruido' }], [{ op: 'rotar-horizonte', grados: 2 }], [{ op: 'extender' }]]) {
      const a = await con(sharp, ops), b = await con(crearMotor({ IMAGES: imagenes() }), ops), nombre = ops.map((o) => o.op).join('+');
      assert.deepEqual(b.hechos.map((x) => x.hecho), a.hechos.map((x) => x.hecho), nombre);
      assert.ok(diferencia(a.r, b.r) < 0.6, `${nombre}: ${diferencia(a.r, b.r)}`);
      if (b.exportado) { assert.equal(b.exportado.formato, 'webp'); assert.ok(b.exportado.buffer.length <= 400 * 1024); }
    }
  } finally { L.usarSharp(sharp); }
});

test('la máscara con poca memoria encuentra el mismo producto que la completa', { skip: SIN }, async () => {
  const r = await crudo(await mueble(1600, 1200)), a = L.mascara(r).bbox, b = L.mascaraDesde(r, promediar(r, 1024, 768)).bbox;
  assert.ok(a && b); for (const k of Object.keys(a)) if (typeof a[k] === 'number') assert.ok(Math.abs(a[k] - b[k]) <= 12, `${k}: ${a[k]} y ${b[k]}`);
});

test('preparar para un canal sale al tamaño y formato del canal, y el pedido por la API lo aplica', { skip: SIN }, async () => {
  const { api, R2 } = await montar({ IMAGES: imagenes() });
  await encender(api);
  const id = await subir(api, await mueble());
  const r = await api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['enc-centrar', 'sal-canal'], params: { canal: 'web' }, entradas: { foto: [id] } } });
  assert.equal(r.status, 200, r.t);
  const f = r.j.jobs[0].items[0], canal = cargarFabrica().canales.find((c) => c.id === 'web');
  const m = await sharp(Buffer.from(await R2.get(f).then((o) => o.arrayBuffer()))).metadata();
  assert.equal(m.format, canal.formato); assert.equal(m.width / m.height, canal.ancho / canal.alto);
});

test('igualar a la foto patrón: lleva la luz de la patrón a tu foto (una referencia puesta a mano o la primera aprobada del lote); sin patrón lo dice', { skip: SIN }, async () => {
  const cama = (madera) => sharp(Buffer.from(`<svg width="600" height="450"><rect width="100%" height="100%" fill="#f4f3f0"/><rect x="180" y="150" width="240" height="180" fill="${madera}"/></svg>`)).png().toBuffer();
  const { api, R2 } = await montar({ IMAGES: imagenes(), GEMINI_API_KEY: CLAVE });
  await encender(api);
  const oscura = await subir(api, await cama('#4a3020')), patron = await subir(api, await cama('#8b5a34'));
  const r = await api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['ref-serie-patron'], entradas: { foto: [oscura], referencias: [patron] } } });
  assert.equal(r.status, 200, r.t);
  const file = r.j.jobs[0].items[0], it = (await api('/api/media/item/' + encodeURIComponent(file))).j;
  assert.deepEqual(it.post.pasos.map((p) => [p.op, p.hecho]), [['igualar-serie', true]], 'y no copia además todo el color de la patrón');
  const centro = async (b) => { const { data, info } = await sharp(b).raw().toBuffer({ resolveWithObject: true }); const p = (225 * info.width + 300) * info.channels; return [...data.subarray(p, p + 3)]; };
  const sale = await centro(Buffer.from(await R2.get(file).then((o) => o.arrayBuffer())));
  assert.ok(sale[0] > 0x4a + 30, 'el mueble oscuro se aclara hacia la patrón: ' + sale);
  // en un lote la patrón llega aparte y va al paso de DESPUÉS de la IA
  const plan = async (entradas) => (await api('/api/media/presets/compile', { metodo: 'POST', cuerpo: { pila: ['cat-serie-muebles'], entradas } })).j.plan;
  const paso = (p) => p.local.despues.find((o) => o.op === 'igualar-serie');
  assert.equal(paso(await plan({ foto: [oscura], patron: [patron] })).ref, patron);
  assert.equal(paso(await plan({ foto: [oscura] })).ref, undefined);
  const sin = await retocar({ IMAGES: imagenes() }, await cama('#4a3020'), [{ op: 'igualar-serie' }]);
  assert.match(sin.sinHacer[0], /foto patrón/);
});
