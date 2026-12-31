// Los entregables en un navegador de verdad, contra el Worker real y la oficina construida: se abren sin salir de ella, la página web queda aislada, el texto largo llega entero y «atrás» cierra el visor.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { SALTAR as SIN_D1 } from './d1-memoria.mjs';

let chromium = null;
for (const base of [import.meta.url, 'file:///opt/node22/lib/node_modules/']) {
  try {
    ({ chromium } = createRequire(base)('playwright'));
    break;
  } catch {
    /* siguiente */
  }
}
const SALTAR =
  SIN_D1 || (!chromium ? 'Playwright no está instalado' : existsSync(new URL('../public/oficina/entregas.js', import.meta.url)) ? false : 'falta copiar la oficina (node cloudflare/scripts/copiar-oficina.mjs)');
let nav, o;
before(async () => {
  if (SALTAR) return;
  nav = await chromium.launch().catch(() => null);
  if (nav) o = await (await import('./entregas-ayudas.mjs')).oficinaConEntregas();
});
after(async () => {
  await nav?.close();
  o?.cerrar();
});
async function abrir(opciones, guardado = {}) {
  const c = await nav.newContext(opciones);
  await c.addCookies([o.cookie('admin')]);
  await c.addInitScript(
    l => {
      try {
        for (const k in l) localStorage.setItem(k, l[k]);
      } catch {
        /* el marco aislado no tiene almacén: es lo que se quiere */
      }
    },
    { 'ao.onboarded': '1', 'ao.theme': 'dark', ...guardado },
  );
  const p = await c.newPage(),
    errores = [];
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errores.push(e.message));
  return { c, p, errores };
}
const fila = (p, texto) => p.locator('.en-lista .en b', { hasText: texto });

test('TELÉFONO: la pestaña, el PDF por páginas, «atrás», el texto entero, la página aislada y lo que falta', { skip: SALTAR }, async t => {
  if (!nav) return t.skip('sin Chromium');
  const { c, p, errores } = await abrir({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await p.goto(o.base);
  await p.waitForSelector('#mvRoot .mv-tabs');
  await p.waitForFunction(() => window.AO_NUBE?.entregas && window.AO_MOVIL?.shell.activo);
  await p.evaluate(id => window.AO_MOVIL.shell.navegar('tareas', { t: id }), o.ids.catalogo);
  await p.locator('.mv-capa [data-entrega]').first().tap();
  await p.waitForSelector('dialog.en-v .en-hoja canvas');
  assert.equal(await p.textContent('.en-n'), '1 de 8');
  await p.goBack();
  await p.waitForSelector('dialog.en-v', { state: 'detached' });
  assert.ok(await p.locator('.mv-capa .en').count(), 'atrás cierra el visor y deja la tarea');
  await p.goBack();
  await p.locator('[data-tv="entregas"]').tap();
  await fila(p, 'Afiche').waitFor();
  for (const width of [320, 360, 390, 430]) {
    await p.setViewportSize({ width, height: 844 });
    assert.deepEqual(
      await p.evaluate(() => ({
        ancho: document.documentElement.scrollWidth <= innerWidth,
        chicos: [...document.querySelectorAll('.en-movil :is(button, a, select)')].filter(e => e.getBoundingClientRect().height < 44).length,
        fuera: [...document.querySelectorAll('.en-movil .en *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length,
      })),
      { ancho: true, chicos: 0, fuera: 0 },
      `${width}px`,
    );
  }
  await fila(p, 'Informe de la semana').tap();
  await p.waitForSelector('.en-t');
  assert.match(await p.textContent('.en-t'), /FIN DEL INFORME/);
  await p.locator('[data-v=x]').tap();
  await fila(p, 'Página del combo').tap();
  const e = p.frameLocator('dialog.en-v iframe').locator('#e');
  await e.filter({ hasText: 'red' }).waitFor();
  assert.equal(await e.textContent(), 'sin cookie · no ve la oficina · sin red');
  await p.locator('[data-v=x]').tap();
  await fila(p, 'Afiche').tap();
  await p.locator('.en-d', { hasText: 'Este archivo no llegó' }).waitFor();
  await p.locator('[data-v=x]').tap();
  await p.locator('[data-gr="imagenes"]').tap();
  await fila(p, 'Portada').waitFor();
  assert.equal(await p.locator('.en-lista .en li').count(), 1);
  assert.deepEqual(errores, []);
  await c.close();
});

test('COMPUTADORA: lista y visor al lado, y el entregable debajo de lo que dice el agente', { skip: SALTAR }, async t => {
  if (!nav) return t.skip('sin Chromium');
  const { c, p, errores } = await abrir({ viewport: { width: 1440, height: 900 } });
  await p.goto(o.base);
  await p.waitForFunction(() => window.AO_NUBE?.entregas && window.CC?.openAgent);
  await p.keyboard.press('h');
  await p.locator('#tvOv [data-tab="entregas"]').click();
  await fila(p, 'Catálogo de enero').click();
  await p.waitForSelector('.en-dos .en-hoja canvas');
  assert.equal(await p.locator('dialog.en-v').count(), 0, 'se abre al lado, no encima');
  assert.equal(await p.locator('.en-dos .en-c a', { hasText: 'Editar en Canva' }).getAttribute('href'), 'https://www.canva.com/design/x');
  assert.ok(await p.locator('.en-dos .en-c a', { hasText: 'Descargar' }).count());
  await p.locator('.en-dos [data-v="tarea"]').click();
  await p.locator('#tvOv .tv-det, #tvOv [class*="det"]').locator('.en').first().waitFor();
  await p.reload();
  await p.waitForFunction(() => window.AO_NUBE?.entregas && window.CC?.openAgent);
  await p.evaluate(() => window.CC.openAgent('gfx'));
  await p.locator('#mChat .en [data-entrega]').first().waitFor({ state: 'attached' });
  assert.deepEqual(errores, []);
  await c.close();
});
