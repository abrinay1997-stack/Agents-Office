// Entrega R (rendimiento, 1 ene 2027): cuántas veces pide la página la lista de tareas. Navegador de verdad y una oficina temporal.
//   · escritorio: al cargar pide la lista LIGERA una vez (antes: la entera y enseguida la ligera) y lo archivado sigue ahí, con su «con error» y su vuelta a la lista con el resultado;
//   · teléfono: el panel de escritorio está escondido y no sondea (la versión móvil pide lo suyo); al abrir una vista de escritorio se pone al día en el acto.
// Se salta si no hay navegador en la máquina.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { crearTarea } from '../tareas/modelo.mjs';

const abrir = async () => { try { return await chromium.launch(); } catch { return chromium.launch({ channel: 'chrome' }); } };
let hay = true; try { const b = await abrir(); await b.close(); } catch { hay = false; }
const ROOT = new URL('..', import.meta.url).pathname;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const hasta = async (fn, ms = 8000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await espera(150)) if (await fn()) return true; return false; };

test('el sondeo de tareas: una sola lista ligera al cargar, lo archivado intacto, y en el teléfono el panel escondido no pregunta', { skip: !hay && 'no hay navegador', timeout: 100000 }, async () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: ROOT, stdio: 'ignore' }); // la página de ESTA versión del código
  const { oficina } = await import('../scripts/movil-recorrido.mjs');
  const o = await oficina({ semilla: false });
  const browser = await abrir();
  try {
    // dos tareas de un agente: una hecha y a la vista, y una ARCHIVADA que falló (su resultado es largo: la ligera no lo trae)
    const ahora = Date.now(), largo = 'RESULTADO-LARGO ' + 'x'.repeat(4000);
    fs.writeFileSync(path.join(o.data, 'tasks.json'), JSON.stringify([
      { ...crearTarea({ title: 'Informe de ventas', text: 'Informe de ventas', dept: 'sales', agent: 'piper' }, { id: 'vista001', ahora }), state: 'done', doneAt: ahora - 5000, result: 'Listo el informe.' },
      { ...crearTarea({ title: 'Cobro que falló', text: 'Cobro que falló', dept: 'sales', agent: 'piper' }, { id: 'archi001', ahora }), state: 'done', doneAt: ahora - 9000, result: largo, error: true, archived: true, archivedAt: ahora - 1000 },
      // una rutina diaria con cuatro ejecuciones hechas; las dos del medio, archivadas: el calendario no puede decir «no corrió» de ellas
      ...[4, 3, 2, 1, 0].map((d) => { const x = new Date(ahora - d * 864e5); x.setHours(8, 0, 0, 0); const at = Math.min(x.getTime(), ahora - 6e4); // la de hoy, para que el día de la prueba no salga «no corrió» por su cuenta
        return { ...crearTarea({ title: 'Revisar cobros', text: 'Revisar cobros de Ferreteria Zeta', dept: 'sales', agent: 'piper' }, { id: 'run0' + d, ahora: at }),
          state: 'done', doneAt: at + 6e4, due: at, routine: 'cobros', when: 'Cada día', result: 'ok', approved: true, ...(d === 3 || d === 2 ? { archived: true, archivedAt: ahora - 1000 } : {}) }; }),
    ]));
    fs.mkdirSync(path.join(o.brain, 'Agents Office'), { recursive: true });
    fs.writeFileSync(path.join(o.brain, 'Agents Office', 'routines.json'), JSON.stringify({ routines: [{ id: 'cobros', dept: 'sales', agent: 'piper', title: 'Revisar cobros', text: 'Revisar cobros', when: { kind: 'daily', at: '08:00' }, needsOk: true }] }));
    assert.ok(await hasta(async () => (await o.api('/api/tasks')).length === 7 && (await o.api('/api/routines')).routines.length === 1, 40000), 'serve.mjs relee el archivo y las rutinas');

    // ---- escritorio ----
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(); const pedidos = [];
      page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) pedidos.push(u.pathname + u.search); });
      await page.goto(o.base); await page.waitForSelector('#topbar');
      assert.ok(await hasta(() => pedidos.includes('/api/tasks?light=1')), 'pide la lista ligera');
      await espera(2500);
      assert.deepEqual(pedidos.filter((p) => p.startsWith('/api/tasks')), ['/api/tasks?light=1'], 'al cargar: UNA lista, la ligera (ni la entera ni dos veces)');
      assert.equal(pedidos.filter((p) => p === '/api/routines').length, 1);
      assert.ok(await hasta(() => pedidos.filter((p) => p === '/api/tasks?light=1').length >= 2, 9000), 'el sondeo de cada 6 s sigue');
      // el calendario: las ejecuciones archivadas de la rutina corrieron; ninguna sale como «no corrió»
      await page.evaluate(() => document.getElementById('topCal').click());
      assert.ok(await hasta(() => page.evaluate(() => document.querySelectorAll('#calOv .cv-ev').length > 0)), 'el calendario pinta');
      const perdidas = () => page.evaluate(() => [...document.querySelectorAll('#calOv .cv-ev.run.missed')].map((e) => e.textContent.trim().slice(0, 40)));
      await espera(800); const vistas = [await perdidas()];
      await page.evaluate(() => document.getElementById('cvPrev').click()); await espera(800); vistas.push(await perdidas()); // y el periodo anterior, por si los días archivados caen allí
      assert.deepEqual(vistas, [[], []], 'ninguna ejecución archivada sale como «no corrió»');
      await page.evaluate(() => document.getElementById('topCal').click());
      // ARCHIVADAS se busca también por las palabras del pedido (la ligera no las trae: se piden una vez, al buscar)
      const busca = await page.evaluate(async () => {
        const panel = document.querySelector('#tpanel'); [...panel.querySelectorAll('.tp-chip')].find((b) => /Archivadas/.test(b.textContent))?.click();
        const c = panel.querySelector('.tp-search'); c.value = 'ferreteria'; c.dispatchEvent(new Event('input', { bubbles: true }));
        for (let i = 0; i < 40 && !panel.querySelector('.tp-row.archived'); i++) await new Promise((x) => setTimeout(x, 150));
        const n = panel.querySelectorAll('.tp-row.archived').length; c.value = 'zeta'; c.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((x) => setTimeout(x, 600));
        const n2 = panel.querySelectorAll('.tp-row.archived').length; c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); return [n, n2];
      });
      assert.deepEqual(busca, [2, 2], 'las dos ejecuciones archivadas salen por una palabra de su pedido');
      assert.equal(pedidos.filter((p) => p === '/api/tasks').length, 1, 'y la lista entera se pidió UNA vez, al buscar');
      // lo archivado: está en ARCHIVADAS con su «con error»; al devolverlo a la lista trae su resultado entero
      const r = await page.evaluate(async () => {
        const panel = document.querySelector('#tpanel'); const chip = [...panel.querySelectorAll('.tp-chip')].find((b) => /Archivadas/.test(b.textContent));
        if (!chip) return { chip: false }; chip.click(); await new Promise((x) => setTimeout(x, 300));
        const fila = [...panel.querySelectorAll('.tp-row.archived')].find((f) => /Cobro que falló/.test(f.textContent)); const texto = fila?.textContent || '';
        fila?.querySelector('[data-act="unarchive"]')?.click(); return { chip: true, texto };
      });
      assert.ok(r.chip && /Cobro que falló/.test(r.texto) && /con error/.test(r.texto), JSON.stringify(r));
      assert.ok(await hasta(async () => (await o.api('/api/tasks')).find((t) => t.id === 'archi001')?.archived === false), 'se devolvió a la lista en el servidor');
      await page.evaluate(() => { const p = document.querySelector('#tpanel'); [...p.querySelectorAll('.tp-chip')].find((b) => /Todas/.test(b.textContent))?.click(); });
      assert.ok(await hasta(() => page.evaluate(() => { const f = [...document.querySelectorAll('#tpanel .tp-row[data-id]')].find((n) => /Cobro que falló/.test(n.textContent)); if (!f) return false; (f.querySelector('.tp-open') || f).click(); return true; })), 'vuelve a la lista');
      assert.ok(await hasta(() => page.evaluate(() => /RESULTADO-LARGO/.test(document.body.textContent))), 'al abrirla se lee su resultado entero');
      await ctx.close();
    }
    // ---- teléfono ----
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), page = await ctx.newPage(); const pedidos = [];
      page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) pedidos.push(u.pathname + u.search); });
      await page.goto(o.base); await page.waitForSelector('#mvRoot .mv-tabs');
      await espera(14000); // dos vueltas del sondeo de escritorio (6 s) y ninguna del teléfono (20 s)
      const listas = () => pedidos.filter((p) => p.startsWith('/api/tasks')).length;
      assert.deepEqual(pedidos.filter((p) => p.startsWith('/api/tasks')), ['/api/tasks?light=1'], 'en 14 s, solo la lista que pide la versión móvil');
      assert.equal(pedidos.filter((p) => p === '/api/routines').length, 1, 'y las rutinas, una vez');
      const antes = listas();
      await page.evaluate(() => document.body.classList.add('mv-esc')); // se abre una vista de escritorio dentro del teléfono
      assert.ok(await hasta(() => listas() > antes, 3000), 'al verse algo de escritorio, su panel se pone al día en el acto');
      assert.ok(await hasta(() => page.evaluate(() => /Informe de ventas/.test(document.querySelector('#tpanel')?.textContent || ''))), 'y tiene sus tareas');
      await page.evaluate(() => document.body.classList.remove('mv-esc'));
      await espera(1000); const estados = () => pedidos.filter((p) => p === '/api/status').length, quieto = [listas(), estados()]; await espera(7000); // la versión móvil pide lista y estado JUNTOS cada 20 s; el panel de escritorio, solo la lista
      assert.equal(listas() - quieto[0], estados() - quieto[1], 'al cerrarla, el panel de escritorio deja de preguntar otra vez');
      await ctx.close();
    }
  } finally { await browser.close(); o.cerrar(); }
});
