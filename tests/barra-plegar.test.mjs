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
  const abierta = (si) => p.waitForFunction((si) => document.getElementById('topdock').classList.contains('plegado') !== si && !document.getElementById('topPlegar').style.transform, si);
  const x = () => p.$eval('#topPlegar', (e) => e.getBoundingClientRect().x), sola = await x();
  await p.click('#topPlegar'); assert.ok(sola - await x() < 200, 'la flecha corre, no salta'); await abierta(true); assert.deepEqual(await herr(), ORDEN); assert.equal(await p.getAttribute('#topPlegar', 'aria-expanded'), 'true');
  const v = await ve(); assert.equal(v[0], 'topPlegar', 'la flecha, a la izquierda de todos');
  await p.click('#topPlegar'); assert.ok((await herr()).length, 'al guardar se ocultan a su paso'); await abierta(false); assert.deepEqual(await herr(), []); assert.ok(Math.abs(await x() - sola) < 1, 'vuelve a quedar sola en su sitio');
  await p.evaluate(() => { const b = document.getElementById('topPlegar'); b.click(); setTimeout(() => b.click(), 120); }); await p.waitForTimeout(160); await abierta(false); // dos toques seguidos: da la vuelta sin quedar a medias
  assert.deepEqual(await herr(), []); assert.equal(await p.$eval('#topStudio', (e) => e.style.opacity), '');
  await p.emulateMedia({ reducedMotion: 'reduce' }); await p.click('#topPlegar'); assert.deepEqual(await herr(), ORDEN, 'con «reducir movimiento», al instante');
  await ctx.close();
});
