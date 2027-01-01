// 1 ene 2027: los remates de Contenido (src/css/contenido-z-remate.css). En Contenido los filtros y los conmutadores van en caja normal y sin
// letras espaciadas; en el Calendario de tareas, que comparte esas clases, todo sigue como estaba. Se salta si no hay navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';

const abrir = async () => { try { return await chromium.launch(); } catch { return chromium.launch({ channel: 'chrome' }); } };
let hay = true; try { const b = await abrir(); await b.close(); } catch { hay = false; }
const ROOT = new URL('..', import.meta.url).pathname;

test('Contenido: filtros y conmutadores en caja normal y sin borde negro; el Calendario de tareas no cambia', { skip: !hay && 'no hay navegador', timeout: 80000 }, async () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: ROOT, stdio: 'ignore' });
  const browser = await abrir();
  try {
    for (const tema of ['light', 'dark']) {
      const c = await browser.newContext({ viewport: { width: 1512, height: 900 }, colorScheme: tema });
      await c.addInitScript((tema) => { localStorage.setItem('ao.onboarded', '1'); localStorage.setItem('ao.theme', tema); localStorage.setItem('ao.tpMin', '1'); }, tema);
      const page = await c.newPage(); await page.goto('file://' + ROOT + 'dist/command-centre-v2.html'); await page.waitForSelector('#topContenido'); await page.waitForTimeout(1000);
      const piel = (raiz) => page.evaluate((raiz) => {
        const de = (sel) => { const e = document.querySelector(`${raiz} ${sel}`), g = e && getComputedStyle(e); return g && { esp: g.letterSpacing, caja: g.textTransform, borde: g.borderTopColor, tinta: g.color, texto: e.textContent.trim() }; };
        return { chip: de('.cv-chip[data-e]'), on: de('.cv-chip.on'), seg: de(raiz === '#ctOv' ? '.cv-seg button' : '.cv-seg button.on'), hoy: de(raiz === '#ctOv' ? '#ctToday' : '#cvToday'), crear: raiz === '#ctOv' ? de('#ctNew') : null, tinta: getComputedStyle(document.querySelector(raiz)).color };
      }, raiz);
      await page.click('#topContenido'); await page.waitForSelector('#ctOv .cv-chip'); await page.waitForTimeout(300);
      const ct = await piel('#ctOv');
      for (const k of ['chip', 'on', 'seg', 'hoy']) assert.equal(ct[k].esp, 'normal', `Contenido (${tema}): ${k} sin letras espaciadas`);
      assert.equal(ct.chip.caja, 'none'); assert.equal(ct.chip.texto.slice(1), 'Idea', `Contenido (${tema}): el filtro de estado dice «Idea», como «Instagram» a su lado (ni IDEA ni idea)`);
      assert.equal(ct.seg.caja, 'none'); assert.equal(ct.seg.texto, 'Calendario', `Contenido (${tema}): el conmutador dice «Calendario»`);
      assert.equal(ct.crear.esp, 'normal', `Contenido (${tema}): «Crear» sin letras espaciadas`); assert.equal(ct.crear.caja, 'none', `Contenido (${tema}): «Crear» en caja normal`);
      assert.match(ct.hoy.texto, /^Hoy$/, `Contenido (${tema}): «Hoy»`);
      assert.notEqual(ct.on.borde, ct.on.tinta, `Contenido (${tema}): el filtro encendido no lleva el borde del color del texto (era el «borde negro»)`);
      assert.equal(await page.evaluate(() => document.querySelector('#ctOv .cv-brand').firstChild.textContent.trim()), 'Contenido');
      await page.click('#topCal'); await page.waitForFunction(() => document.body.classList.contains('calOpen')); await page.waitForSelector('#calOv .cv-seg button.on'); await page.waitForTimeout(300);
      const cal = await piel('#calOv');
      assert.ok(parseFloat(cal.seg.esp) > 1 && parseFloat(cal.hoy.esp) > 1, `Calendario (${tema}): sus conmutadores siguen como antes ${JSON.stringify(cal.seg)}`);
      if (cal.chip || cal.on) assert.ok(parseFloat((cal.chip || cal.on).esp) > 1, `Calendario (${tema}): sus filtros siguen como antes`);
      await c.close();
    }
  } finally { await browser.close(); }
});
