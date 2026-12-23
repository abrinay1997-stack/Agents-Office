// La recepción de Dimitri en la página de verdad (escritorio y teléfono), contra el Worker con D1 en memoria y una IA de mentira:
// los botones salen, caben y se pueden tocar, y al tocarlos contesta el agente en el mismo chat.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { SALTAR as SIN_D1 } from './d1-memoria.mjs';
import { oficina6, dimitriDice, respuestaIA } from './fase6-ayudas.mjs';

let chromium = null;
for (const base of [import.meta.url, 'file:///opt/node22/lib/node_modules/']) { try { ({ chromium } = createRequire(base)('playwright')); break; } catch { /* siguiente */ } }
const dist = (f) => new URL(`../../dist/${f}`, import.meta.url);
const SALTAR = SIN_D1 || (!existsSync(dist('movil.js')) ? 'falta dist/ (node build.mjs)' : chromium ? false : 'Playwright no está instalado');
let nav;
before(async () => { if (!SALTAR) nav = await chromium.launch().catch(() => null); });
after(async () => { await nav?.close(); });

async function abrir(ancho) {
  const refiere = dimitriDice({ a: 'agentes', agentes: [{ id: 'ada', por: 'Lleva los anuncios' }, { id: 'invo', por: 'Sabe quién debe' }] });
  const o = await oficina6({ ajustes: { deputy: { recepcion: true } }, guion: [refiere, respuestaIA([{ type: 'text', text: 'Empieza con poco.' }])] });
  const movil = ancho < 820, ctx = await nav.newContext({ viewport: { width: ancho, height: 800 }, isMobile: movil, hasTouch: movil }), p = await ctx.newPage(), errores = [];
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.route('https://oficina.test/**', async (r) => {
    const req = r.request(), u = new URL(req.url()), f = u.pathname.slice(1);
    if (!f) return r.fulfill({ contentType: 'text/html', body: readFileSync(dist('command-centre-v2.html'), 'utf8') });
    if (u.pathname === '/api/live') return r.abort();
    if (f.startsWith('api/')) { const x = await o.admin(req.method(), u.pathname + u.search, req.postData() || undefined); return r.fulfill({ status: x.status, headers: { 'content-type': x.cabeceras.get('content-type') || 'application/json' }, body: x.texto }); }
    const local = dist(f.replace(/^dist\//, ''));
    return /\.js$/.test(f) && existsSync(local) ? r.fulfill({ contentType: 'text/javascript', body: readFileSync(local, 'utf8') }) : r.fulfill({ status: 404, body: 'no' });
  });
  await p.goto('https://oficina.test/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  return { o, p, ctx, errores };
}

/** Los botones caben en la pantalla y miden lo que un dedo necesita. */
const medidas = (p, sel) => p.$$eval(sel, (l) => l.map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, alto: r.height, cabe: r.left >= 0 && r.right <= innerWidth + 1 }; }));

async function recorrido({ ancho, caja, enviar, abrirChat, boton, alto }, t0) {
  if (!nav) return t0.skip('sin Chromium');
  const { o, p, ctx, errores } = await abrir(ancho);
  await abrirChat(p);
  await p.fill(caja, '¿Cuánto debería gastar en anuncios este mes?'); await p.click(enviar);
  await p.waitForSelector('[data-rc-agente="ada"]', { timeout: 20000 });
  const m = await medidas(p, boton); assert.equal(m.length, 4); assert.match(m[0].t, /^Reunirlos \(cerca de US\$0\.\d\d\)$/); assert.match(m[3].t, /Que me conteste Dimitri/);
  for (const b of m) { assert.ok(b.cabe, `cabe a ${ancho} px: ${b.t}`); assert.ok(b.alto >= alto, `${b.t}: ${b.alto} px`); }
  if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/recepcion-${ancho}.png` });
  await p.click('[data-rc-agente="ada"]');
  await p.waitForFunction(() => /Empieza con poco/.test(document.body.innerText), null, { timeout: 20000 });
  assert.equal(await p.$$eval('[data-rc-agente]', (l) => l.length), 0, 'los botones se van: esa pregunta ya se contestó');
  if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/recepcion-${ancho}-contesta.png` });
  assert.equal(o.m.registro.anthropic.length, 2); assert.deepEqual(errores, []);
  await ctx.close();
}

test('escritorio (1280 px)', { skip: SALTAR }, (t0) => recorrido({ ancho: 1280, caja: '#subOv .sb-in textarea', enviar: '#subOv .sb-send', boton: '.sb-rc-b', alto: 32,
  abrirChat: async (p) => { await p.waitForSelector('#topDimitri', { timeout: 30000 }); await p.waitForTimeout(1500); await p.evaluate(() => document.getElementById('topDimitri').click()); await p.waitForSelector('#subOv:not([hidden])'); } }, t0));

for (const ancho of [320, 390]) {
  test(`teléfono (${ancho} px)`, { skip: SALTAR }, (t0) => recorrido({ ancho, caja: '#mvDim', enviar: '.mv-enviar', boton: '.sb-rc .mv-btn', alto: 44,
    abrirChat: async (p) => { const tab = p.locator('nav button, nav a').filter({ hasText: 'Dimitri' }).first(); await tab.waitFor({ timeout: 30000 }); await tab.click(); await p.waitForSelector('.mv-saludo', { timeout: 15000 }); } }, t0));
}
