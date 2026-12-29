// La barra recogida en un solo botón (28 dic 2026, pedido del dueño): «<» despliega las herramientas en su orden y «>» las guarda. Se salta sin Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

let nav = null; try { nav = await chromium.launch(); } catch { /* sin Chromium */ }
test.after(() => nav?.close());
const ORDEN = ['topStudio', 'topContenido', 'topBrain', 'topCal', 'topTareas', 'topPanel', 'topAnaliticas', 'topAnuncios', 'topBiz'];

test('la barra: cerrada al entrar, se abre con «<» en el orden del dueño, se cierra con «>», y Dimitri queda siempre a la vista', { skip: !nav && 'no hay Chromium', timeout: 60000 }, async () => {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem('ao.barra', 'cerrada'); } catch { /* */ } });
  await p.goto(new URL('../dist/command-centre-v2.html', import.meta.url).href); await p.waitForSelector('#topPlegar[aria-expanded]');
  const ve = () => p.$$eval('#topdock > *', (l) => l.filter((e) => e.offsetWidth).map((e) => [e.id, e.getBoundingClientRect().x]).sort((a, b) => a[1] - b[1]).map((e) => e[0]));
  const herr = async () => (await ve()).filter((id) => ORDEN.includes(id));
  assert.deepEqual(await herr(), [], 'recogida al entrar'); assert.ok((await ve()).includes('topDimitri'));
  assert.equal(await p.getAttribute('#topPlegar', 'aria-expanded'), 'false');
  await p.click('#topPlegar'); assert.deepEqual(await herr(), ORDEN); assert.equal(await p.getAttribute('#topPlegar', 'aria-expanded'), 'true');
  const v = await ve(); assert.ok(v.indexOf('topPlegar') > v.indexOf('topBiz'), 'se despliegan hacia la izquierda del botón');
  await p.click('#topPlegar'); assert.deepEqual(await herr(), []);
  await ctx.close();
});
