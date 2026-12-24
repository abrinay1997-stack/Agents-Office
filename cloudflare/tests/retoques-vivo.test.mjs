// Fase 4 D con workerd de verdad (wrangler dev --local): el Worker arranca con los retoques importados y un retoque todo-local corre de punta a punta con el
// binding IMAGES que wrangler simula. Ese binding NO es el de producción: si contesta que no sabe, el test lo apunta (no falla). Se salta sin wrangler.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { hayWrangler, levantar, entrar } from './vivo-ayudas.mjs';

const SALTAR = hayWrangler();
let sharp = null; try { sharp = (await import('sharp')).default; } catch { /* sin sharp */ }
const ANA = { id: 'aaaaaaaa-0000-4000-8000-000000000001', email: 'ana@panaclaw.test', rol: 'admin', nombre: 'Ana', color: '#1E6FD9' };
let o, c;
const api = (ruta, { metodo = 'GET', cuerpo } = {}) => fetch(o.base + ruta, { method: metodo, headers: { cookie: c, ...(cuerpo ? { 'content-type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => null) }));
before(async () => { if (SALTAR || !sharp) return; o = await levantar({ usuarios: [ANA] }); c = await entrar(o.base, ANA.email); }, { timeout: 240000 });
after(async () => { await o?.cerrar(); });

test('el Worker real arranca con los retoques importados; encendido, lista los que sí y un retoque todo-local corre (o dice por qué no)', { skip: SALTAR || (sharp ? false : 'sin sharp para hacer la foto de prueba'), timeout: 200000 }, async (t) => {
  assert.equal((await api('/api/media/limites', { metodo: 'PUT', cuerpo: { retoquesNube: true } })).status, 200);
  const l = await api('/api/media/presets?medio=image');
  assert.equal(l.status, 200);
  const clara = l.j.presets.find((p) => p.id === 'luz-mas-clara'); assert.equal(clara.on, true, 'con el interruptor y el binding IMAGES de wrangler, el preset está disponible');
  assert.equal(l.j.presets.find((p) => p.id === 'enc-recortes-redes').on, false);
  const png = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#555555' } }).png().toBuffer();
  const up = await api('/api/media/upload', { metodo: 'POST', cuerpo: { name: 'bodega', data: 'data:image/png;base64,' + png.toString('base64') } });
  assert.equal(up.status, 200, JSON.stringify(up.j));
  const r = await api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['luz-mas-clara'], entradas: { foto: [up.j.item.file] } } });
  if (r.status !== 200) { t.diagnostic('HALLAZGO: el binding IMAGES de wrangler dev --local no sirvió para retocar: ' + JSON.stringify(r.j).slice(0, 300)); assert.match(String(r.j?.error), /imagen|píxeles|retocar/i); return; }
  assert.equal(r.j.jobs[0].state, 'done');
  // el camino largo: fondo, encuadre y salida para un canal, con una foto grande
  const grande = await sharp(Buffer.from('<svg width="3000" height="2250"><rect width="100%" height="100%" fill="#d6d2ca"/><rect x="900" y="900" width="1200" height="700" fill="#7a4a2a"/></svg>')).jpeg().toBuffer();
  const u2 = await api('/api/media/upload', { metodo: 'POST', cuerpo: { name: 'mueble', data: 'data:image/jpeg;base64,' + grande.toString('base64') } });
  const t0 = Date.now(), r2 = await api('/api/media/presets/apply', { metodo: 'POST', cuerpo: { pila: ['enc-centrar', 'sal-canal'], params: { canal: 'web' }, entradas: { foto: [u2.j.item.file] } } });
  assert.equal(r2.status, 200, JSON.stringify(r2.j).slice(0, 400)); assert.match(r2.j.jobs[0].items[0], /\.webp$/);
  t.diagnostic(`encuadrar y exportar una foto de 3000 px: ${Date.now() - t0} ms`);
});
