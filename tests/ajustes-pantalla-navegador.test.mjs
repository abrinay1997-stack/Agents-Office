// 1 ene 2027 — Ajustes es una PANTALLA (pedido del dueño: «pantalla completa, moderna, limpia, bien organizada y rápida»).
// Chromium real contra el serve.mjs real, a 1512, 1024 y 390 px, en claro y en oscuro. Se salta sin Chromium.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let chromium = null;
for (const b of [import.meta.url, 'file:///opt/node22/lib/node_modules/']) { for (const m of ['playwright', 'playwright-core']) { try { ({ chromium } = createRequire(b)(m)); break; } catch { /* siguiente */ } } if (chromium) break; }
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SALTAR = chromium ? false : 'sin Playwright';
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
let nav = null, srv = null, base = '', dir = '';
before(async () => {
  if (SALTAR) return; nav = await chromium.launch().catch(() => null); if (!nav) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-ajustes-')); fs.mkdirSync(path.join(dir, 'data')); fs.cpSync(path.join(ROOT, 'brain'), path.join(dir, 'brain'), { recursive: true });
  const probe = http.createServer(), port = await listen(probe); await new Promise(r => probe.close(r));
  const sitio = { PORT: String(port), AO_DATA: path.join(dir, 'data'), AO_BRAIN: path.join(dir, 'brain'), AO_LOCAL_CONFIG: path.join(dir, 'local.json'), CLAUDE_BIN: path.join(dir, 'no-claude') };
  const env = { ...process.env, ...sitio, ANTHROPIC_API_KEY: 'test-key-not-real', TELEGRAM_BOT_TOKEN: '', META_ACCESS_TOKEN: '', GEMINI_API_KEY: '', HF_KEY: '', FAL_KEY: '' }; // secrets-ok
  srv = spawn(process.execPath, ['serve.mjs'], { cwd: ROOT, env, stdio: 'ignore' }); base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 160; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch { /* aún */ } await new Promise(r => setTimeout(r, 250)); }
});
after(async () => { await nav?.close(); srv?.kill(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

/** Una página con la oficina arrancada y los ajustes ya pedidos en reposo (lo hace sola); `gets` cuenta los GET /api/settings. */
async function pagina(ancho, tema = 'light') {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: ancho > 600 ? 900 : 844 }, colorScheme: tema }), p = await ctx.newPage(); p.setDefaultTimeout(+process.env.AO_ESPERA || 120000);
  await p.addInitScript(t => { try { localStorage.setItem('ao.movil', 'escritorio'); localStorage.setItem('ao.theme', t); } catch { /* sin almacenamiento */ } }, tema);
  const cuenta = { gets: 0, errores: [] }; p.on('pageerror', e => cuenta.errores.push(e.message));
  p.on('request', r => { if (r.method() === 'GET' && new URL(r.url()).pathname === '/api/settings') cuenta.gets++; });
  const primera = p.waitForResponse(r => new URL(r.url()).pathname === '/api/settings' && r.request().method() === 'GET');
  await p.goto(base + '/'); await p.waitForSelector('#topbar'); await primera; await p.waitForTimeout(300); // la pide sola, en reposo, sin abrir Ajustes
  return { p, ctx, cuenta };
}
const abrir = async p => { await p.keyboard.press(','); await p.waitForSelector('#setOv.on'); };

for (const ancho of [1512, 1024, 390]) for (const tema of ['light', 'dark']) {
  test(`${ancho} px (${tema}): cubre la ventana entera, no falta ninguna sección, la columna de lectura mide 680 px o menos y nada se sale`, { skip: SALTAR }, async (t) => {
    if (!nav) return t.skip('sin Chromium'); const { p, ctx, cuenta } = await pagina(ancho, tema);
    assert.equal(await p.$eval('#setOv', e => e.hidden), true); assert.equal(cuenta.gets, 1, 'los ajustes se piden una vez, antes de abrir');
    await abrir(p);
    const m = await p.evaluate(async () => {
      const ov = document.getElementById('setOv'), r = ov.getBoundingClientRect(), cs = getComputedStyle(ov), j = await (await fetch('/api/settings')).json();
      const esperadas = [...j.groups.map(g => g[0]), 'cifras', 'voz', 'empresa', 'estado', 'apariencia', 'atajos', ...(window.AO_AJUSTES_EXTRA || []).filter(x => !x.oculta).map(x => x.key)];
      const hay = [...ov.querySelectorAll('.sg-tabs [role=tab]')].map(b => b.dataset.tab), gr = ov.querySelector('.sg-gr'), g = getComputedStyle(gr);
      return { caja: [r.left, r.top, r.width, r.height], ventana: [innerWidth, innerHeight], fondo: cs.backgroundColor, opaco: cs.opacity, faltan: esperadas.filter(k => !hay.includes(k)), n: hay.length,
        grupos: [...ov.querySelectorAll('.sg-gr:not(.sg-sep)')].map(x => x.textContent), rotulo: [g.textTransform, g.letterSpacing, parseFloat(g.fontSize)],
        titulo: ov.querySelector('.sg-tit')?.textContent, volver: ov.querySelector('.sg-x').textContent.trim(), borde: getComputedStyle(ov.querySelector('.sg-box')).borderRadius };
    });
    assert.deepEqual(m.caja, [0, 0, ...m.ventana], 'ocupa toda la ventana'); assert.equal(m.opaco, '1'); assert.equal(m.borde, '0px');
    assert.equal(m.fondo, tema === 'dark' ? 'rgb(19, 20, 22)' : 'rgb(247, 247, 246)', 'el fondo es el del tema, sin velo');
    assert.deepEqual(m.faltan, [], 'ninguna sección desaparece'); assert.ok(m.n >= 15, `${m.n} secciones`);
    assert.deepEqual(m.grupos, ['La oficina', 'Agentes y control', 'Contenido', 'Conexiones', 'Personas y respaldo', 'Esta oficina']); // «Tu cuenta» solo existe en la nube
    assert.deepEqual(m.rotulo.slice(0, 2), ['none', 'normal'], 'los rótulos de grupo van en caja normal'); assert.ok(m.rotulo[2] >= 12);
    assert.equal(m.titulo, 'General'); assert.equal(m.volver, 'Volver');
    for (const k of ['general', 'costos', 'seguridad', 'estudio', 'equipo', 'apariencia', 'atajos', 'cifras']) {
      await p.click(`#setOv .sg-tabs [data-tab="${k}"]`); if (k === 'cifras') await p.waitForSelector('#sgp [data-a="add-cifra"]');
      const s = await p.evaluate(() => {
        const ov = document.getElementById('setOv'), pane = ov.querySelector('.sg-pane'), ancho = e => Math.round(e.getBoundingClientRect().width);
        const chicos = [...pane.querySelectorAll('button, input, select, textarea')].filter(e => e.offsetParent).map(e => (e.closest('.sg-depts label, .sg-k1, .sg-th') || e).getBoundingClientRect())
          .filter(r => r.height < 24 || r.width < 24).length;
        const letra = [...pane.querySelectorAll('*')].filter(e => !e.children.length && e.textContent.trim() && e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize)).filter(x => x < 10.5).length;
        return { lectura: Math.max(0, ...[...pane.querySelectorAll(':scope > .sg-f, :scope > .sg-lead')].map(ancho)), todo: Math.max(0, ...[...pane.children].map(ancho)), tit: pane.firstElementChild.className,
          fuera: pane.scrollWidth > pane.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1, chicos, letra };
      });
      assert.ok(s.lectura <= 680, `${k}: la columna de lectura mide ${s.lectura}`); assert.ok(s.todo <= 960, `${k}: lo más ancho mide ${s.todo}`);
      assert.equal(s.tit, 'sg-tit', `${k}: el título de la sección es lo primero`); assert.equal(s.fuera, false, `${k}: algo se sale a lo ancho`);
      assert.deepEqual([s.chicos, s.letra], [0, 0], `${k}: objetivos de menos de 24 px o letra de menos de 10,5`);
    }
    if (ancho < 700) { // escritorio forzado en un teléfono: la lista es una franja y Guardar va fijo abajo, a 44 px
      await p.click('#setOv .sg-tabs [data-tab="costos"]');
      const f = await p.evaluate(() => { const b = document.querySelector('#setOv [data-a="save"]').getBoundingClientRect(), l = document.querySelector('#setOv .sg-tabs'), c = document.querySelector('#sgp input');
        return { alto: b.height, abajo: innerHeight - b.bottom, franja: getComputedStyle(l).flexDirection, campo: parseFloat(getComputedStyle(c).fontSize), altoCampo: c.getBoundingClientRect().height }; });
      assert.ok(f.alto >= 44 && f.abajo >= 0 && f.abajo <= 40, JSON.stringify(f)); assert.equal(f.franja, 'row'); assert.ok(f.campo >= 16 && f.altoCampo >= 44, JSON.stringify(f));
    } else {
      const l = await p.evaluate(() => { const a = document.querySelector('#setOv .sg-lado').getBoundingClientRect(), s = document.querySelector('#setOv [role=tab][aria-selected=true]'), c = getComputedStyle(s);
        return { lado: a.width, alto: a.bottom, fondo: c.backgroundColor, peso: c.fontWeight, barra: c.boxShadow }; });
      assert.equal(l.lado, ancho > 1100 ? 248 : 208); assert.equal(l.fondo, 'rgba(0, 0, 0, 0)', 'la elegida no es un bloque invertido'); assert.equal(l.peso, '600'); assert.match(l.barra, /inset/);
    }
    assert.deepEqual(cuenta.errores, []); await ctx.close();
  });
}

test('rapidez: abrir pinta de memoria, cambiar de sección no va a la red ni rehace la lista, y la segunda apertura no espera a la red', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium'); const { p, ctx, cuenta } = await pagina(1512);
  let lento = false; await p.route('**/api/settings', async r => { if (lento && r.request().method() === 'GET') await new Promise(x => setTimeout(x, 2000)); r.continue().catch(() => {}); });
  lento = true; // desde aquí la red tarda 2 s: nada de lo que sigue puede esperarla
  const t0 = Date.now(); await p.keyboard.press(','); await p.waitForSelector('#sgp [data-p="office.name"], #sgp .sg-f'); const ms = Date.now() - t0;
  assert.ok(ms < 1500, `la primera apertura pintó los campos en ${ms} ms con la red a 2 s`); assert.equal(await p.$('#sgp .sg-fan'), null, 'sin líneas de espera: ya estaba en memoria');
  await p.evaluate(() => { window.__b = document.querySelector('#setOv .sg-tabs [role=tab]'); window.__n = document.querySelectorAll('#setOv .sg-tabs [role=tab]').length; });
  const antes = cuenta.gets;
  for (const k of ['costos', 'seguridad', 'apariencia', 'atajos', 'estudio', 'general']) {
    await p.click(`#setOv .sg-tabs [data-tab="${k}"]`);
    assert.equal(await p.$eval('#setOv [role=tab][aria-selected=true]', b => b.dataset.tab), k); assert.equal(await p.$$eval('#setOv [role=tab][aria-selected=true]', l => l.length), 1);
    assert.equal(await p.$eval('#setOv .sg-tit', e => e.textContent), await p.$eval(`#sgt-${k}`, e => e.textContent), 'el título es el de la sección');
  }
  assert.equal(cuenta.gets, antes, 'cambiar de sección no pide /api/settings');
  assert.equal(await p.evaluate(() => window.__b === document.querySelector('#setOv .sg-tabs [role=tab]') && window.__b.isConnected && window.__n === document.querySelectorAll('#setOv .sg-tabs [role=tab]').length), true, 'los botones de la lista son los mismos nodos');
  assert.deepEqual(await p.$$eval('#setOv .sg-tabs [role=tab]', l => l.filter(b => b.tabIndex === 0).map(b => b.dataset.tab)), ['general'], 'solo la elegida entra en el orden de Tab');
  await p.keyboard.press('Escape'); await p.waitForFunction(() => document.getElementById('setOv').hidden);
  const t1 = Date.now(); await p.keyboard.press(','); await p.waitForSelector('#sgp .sg-f'); const ms2 = Date.now() - t1;
  assert.ok(ms2 < 1500, `la segunda apertura pintó en ${ms2} ms con la red retenida 2 s`); assert.equal(await p.$('#sgp .sg-fan'), null);
  assert.deepEqual(cuenta.errores, []); await ctx.close();
});

test('el buscador: «tope» + Enter abre Costos y enfoca el campo; Esc lo vacía sin cerrar Ajustes; «/» lo enfoca; sin resultados lo dice', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium'); const { p, ctx, cuenta } = await pagina(1512); await abrir(p);
  await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('/');
  assert.equal(await p.evaluate(() => document.activeElement.className), 'sg-busca', '«/» lleva al buscador');
  await p.keyboard.type('tópe');
  const r = await p.$$eval('#setOv .sg-res button', l => l.map(b => [b.dataset.ir, b.querySelector('span').textContent, b.querySelector('small')?.textContent]));
  assert.ok(r.length >= 2 && r.length <= 12, `${r.length} resultados`); assert.deepEqual(r[0], ['costos', 'Tope de cada agente al día (US$)', 'Costos']); assert.ok(r.some(x => x[0] === 'estudio'));
  assert.equal(await p.$eval('#setOv .sg-tabs', e => getComputedStyle(e).display), 'none', 'con texto, la lista deja su sitio a los resultados');
  await p.keyboard.press('Enter');
  const f = await p.evaluate(() => ({ foco: document.activeElement.id, tab: document.querySelector('#setOv [role=tab][aria-selected=true]').dataset.tab, busca: document.querySelector('.sg-busca').value,
    realce: !!document.activeElement.closest('.sg-hi'), lista: getComputedStyle(document.querySelector('#setOv .sg-tabs')).display, res: document.querySelector('#setOv .sg-res').hidden }));
  assert.deepEqual(f, { foco: 'sg-costs-perAgentDay', tab: 'costos', busca: '', realce: true, lista: 'flex', res: true });
  await p.waitForFunction(() => !document.querySelector('#setOv .sg-hi'), null, { timeout: 4000 }); // el realce dura 1,2 s
  await p.fill('#setOv .sg-busca', 'zzzzqq'); assert.equal(await p.$eval('#setOv .sg-res', e => e.textContent), 'Nada con ese nombre.');
  await p.keyboard.press('Escape'); assert.deepEqual(await p.evaluate(() => [document.querySelector('.sg-busca').value, document.getElementById('setOv').hidden]), ['', false], 'Esc vacía el buscador y Ajustes sigue abierto');
  await p.fill('#setOv .sg-busca', 'atajos'); await p.click('#setOv .sg-res button'); assert.equal(await p.$eval('#setOv .sg-tit', e => e.textContent), 'Atajos de teclado');
  await p.keyboard.press('Escape'); await p.waitForFunction(() => document.getElementById('setOv').hidden); assert.deepEqual(cuenta.errores, []); await ctx.close();
});

test('Guardar confirma con la respuesta del POST, antes de que acabe la revalidación; la sección con cambios lleva su punto y lo guardado queda en memoria', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium'); const { p, ctx, cuenta } = await pagina(1512); await abrir(p); await p.waitForTimeout(400); // que acabe la revalidación de abrir
  let posts = 0, getsTras = 0, acabados = 0;
  await p.route('**/api/settings', async r => { const m = r.request().method(); if (m === 'POST') posts++;
    if (m === 'GET' && posts) { getsTras++; await new Promise(x => setTimeout(x, 2500)); acabados++; } r.continue().catch(() => {}); });
  await p.click('#setOv .sg-tabs [data-tab="costos"]'); await p.fill('#sg-costs-monthlyBudget', '80');
  assert.match(await p.$eval('#setOv .sg-st', e => e.textContent), /Sin guardar/); assert.equal(await p.$eval('#sgt-costos', b => b.hasAttribute('data-sucia')), true, 'Costos lleva el punto de «sin guardar»');
  await p.click('#setOv .sg-tabs [data-tab="general"]'); assert.equal(await p.$eval('#sgt-costos', b => b.hasAttribute('data-sucia')), true, 'el punto sigue al cambiar de sección');
  await p.click('#setOv .sg-tabs [data-tab="costos"]'); assert.equal(await p.inputValue('#sg-costs-monthlyBudget'), '80', 'lo escrito se conserva');
  await p.click('#setOv [data-a="save"]'); await p.waitForFunction(() => /Guardado/.test(document.querySelector('#setOv .sg-st').textContent));
  assert.deepEqual([posts, getsTras, acabados], [1, 1, 0], '«Guardado» sale con la revalidación todavía en camino');
  assert.equal(await p.inputValue('#sg-costs-monthlyBudget'), '80'); assert.equal(await p.$eval('#sgt-costos', b => b.hasAttribute('data-sucia')), false);
  assert.match(await p.$eval('#setOv .sg-msg', e => e.textContent), /Guardado/);
  await p.waitForFunction(() => true); while (!acabados) await p.waitForTimeout(100); await p.waitForTimeout(200); // al volver la red, nada cambia a la vista
  assert.equal(await p.inputValue('#sg-costs-monthlyBudget'), '80'); assert.equal(await p.$eval('#setOv .sg-st', e => /Sin guardar/.test(e.textContent)), false);
  assert.equal((await (await fetch(base + '/api/settings')).json()).values['costs.monthlyBudget'], 80, 'llegó al servidor');
  // cerrar con cambios: la barra de aviso sale abajo, en la columna de lectura, con sus tres botones
  await p.fill('#sg-costs-monthlyBudget', '90'); await p.keyboard.press('Escape'); await p.waitForSelector('#setOv .sg-warn');
  const w = await p.evaluate(() => { const a = document.querySelector('#setOv .sg-warn').getBoundingClientRect(), f = document.querySelector('#sgp .sg-f').getBoundingClientRect();
    return { izq: Math.round(a.left - f.left), abajo: innerHeight - a.bottom, botones: [...document.querySelectorAll('#setOv .sg-warn [data-a]')].map(b => b.dataset.a) }; });
  assert.deepEqual(w.botones, ['warn-save', 'warn-drop', 'warn-stay']); assert.equal(w.izq, 0, 'alineada con la columna de lectura'); assert.ok(w.abajo >= 8 && w.abajo <= 40, JSON.stringify(w));
  await p.click('[data-a="warn-drop"]'); await p.waitForFunction(() => document.getElementById('setOv').hidden); assert.deepEqual(cuenta.errores, []); await ctx.close();
});

// ── Lo que halló el revisor (1 ene 2027) ──
const api = async (ruta, cuerpo) => (await fetch(base + ruta, cuerpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) } : undefined)).json();
const ir = (p, k) => p.click(`#setOv .sg-tabs [data-tab="${k}"]`);

test('Cifras y Voz no se quedan viejas: lo que cambió en el servidor con Ajustes abierto se ve al entrar, y Guardar no lo borra', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium'); await api('/api/cifras', { items: [] }); await api('/api/voice', { text: 'voz de antes' });
  const { p, ctx, cuenta } = await pagina(1512); await abrir(p); await p.waitForTimeout(400); // Ajustes ya leyó cifras y voz: las de antes
  await api('/api/cifras', { items: [{ name: 'Combo', value: '25', unit: 'US$', note: '' }, { name: 'Horario', value: '9 a 5', unit: '', note: '' }] }); await api('/api/voice', { text: 'VOZ NUEVA' });
  await ir(p, 'cifras'); await p.waitForFunction(() => document.querySelectorAll('#sgp .sg-cif tbody tr').length === 2);
  assert.deepEqual(await p.$$eval('#sgp [data-c="name"]', l => l.map(i => i.value)), ['Combo', 'Horario'], 'la pantalla enseña lo que hay AHORA en el servidor');
  await p.click('#sgp [data-a="add-cifra"]'); await p.keyboard.type('Nueva'); await p.keyboard.press('Tab'); await p.keyboard.type('3'); await p.click('#setOv [data-a="save"]'); await p.waitForFunction(() => /Guardad/.test(document.querySelector('#setOv .sg-st').textContent));
  assert.deepEqual((await api('/api/cifras')).items.map(c => c.name), ['Combo', 'Horario', 'Nueva'], 'no se perdió ninguna cifra');
  await ir(p, 'voz'); await p.waitForFunction(() => document.querySelector('#sgVoice')?.value.trim() === 'VOZ NUEVA');
  // cerrar y volver a abrir también vuelve a leer (otra pantalla pudo cambiarlas)
  await p.keyboard.press('Escape'); await p.waitForFunction(() => document.getElementById('setOv').hidden);
  await api('/api/voice', { text: 'OTRA VOZ' }); await abrir(p); await p.waitForFunction(() => document.querySelector('#sgVoice')?.value.trim() === 'OTRA VOZ');
  // lo que se está escribiendo no lo pisa una lectura que llega tarde
  await p.fill('#sgVoice', 'la mía'); await api('/api/voice', { text: 'DE OTRO' }); await ir(p, 'general'); await ir(p, 'voz'); await p.waitForTimeout(500);
  assert.equal(await p.inputValue('#sgVoice'), 'la mía'); assert.equal(await p.$eval('#sgt-voz', b => b.hasAttribute('data-sucia')), true);
  await p.keyboard.press('Escape'); await p.click('[data-a="warn-drop"]'); await p.waitForFunction(() => document.getElementById('setOv').hidden);
  assert.deepEqual(cuenta.errores, []); await ctx.close(); await api('/api/cifras', { items: [] });
});

test('un 503 de paso no deja pegado el aviso «todavía no están en esta oficina de la nube»', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium'); const { p, ctx, cuenta } = await pagina(1512);
  let malo = 0; await p.route('**/api/settings', r => (malo-- > 0 && r.request().method() === 'GET' ? r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"despliegue"}' }) : r.continue()));
  const aviso = () => p.$eval('#setOv .sg-msg', e => /todavía no están/.test(e.textContent));
  const vuelta = async () => { const r = p.waitForResponse(x => new URL(x.url()).pathname === '/api/settings'); await abrir(p); await r; await p.waitForTimeout(150); const a = await aviso(), n = await p.$$eval('#sgp .sg-f', l => l.length);
    await p.keyboard.press('Escape'); await p.waitForFunction(() => document.getElementById('setOv').hidden); return [a, n > 0]; };
  malo = 1; assert.deepEqual(await vuelta(), [false, true], 'con los ajustes ya en memoria, un 503 no es «aquí no existen»');
  assert.deepEqual(await vuelta(), [false, true]); assert.deepEqual(cuenta.errores, []); await ctx.close();
  // y si lo que falla es la PRIMERA lectura, la siguiente buena quita el aviso
  const c2 = await nav.newContext({ viewport: { width: 1512, height: 900 } }), q = await c2.newPage(); await q.addInitScript(() => localStorage.setItem('ao.movil', 'escritorio'));
  let n = 0; await q.route('**/api/settings', r => (r.request().method() === 'GET' && n++ === 0 ? r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }) : r.continue()));
  const una = q.waitForResponse(x => new URL(x.url()).pathname === '/api/settings'); await q.goto(base + '/'); await q.waitForSelector('#topbar'); await una; await q.waitForTimeout(200);
  await q.keyboard.press(','); await q.waitForSelector('#sgt-general'); await q.waitForTimeout(150); // la lista se completa sin sacar a nadie de donde está
  assert.equal(await q.$eval('#setOv .sg-msg', e => e.textContent), '', 'la lectura buena borra el aviso'); await c2.close();
});

test('guardar una sección guarda también las cifras pendientes; y lo escrito mientras se guarda ni se borra ni se da por guardado', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium'); await api('/api/cifras', { items: [{ name: 'Combo', value: '25', unit: '', note: '' }] });
  const { p, ctx, cuenta } = await pagina(1512); await abrir(p); await ir(p, 'cifras'); await p.waitForSelector('#sgp [data-c="value"]');
  await p.fill('#sgp [data-c="value"]', '777'); await ir(p, 'costos'); assert.equal(await p.$eval('#sgt-cifras', b => b.hasAttribute('data-sucia')), true);
  await p.fill('#sg-costs-monthlyBudget', '61'); await p.click('#setOv [data-a="save"]'); await p.waitForFunction(() => /Guardado/.test(document.querySelector('#setOv .sg-st').textContent));
  assert.equal(await p.$eval('#sgt-cifras', b => b.hasAttribute('data-sucia')), false); assert.match(await p.$eval('#setOv .sg-msg', e => e.textContent), /las cifras y los ajustes/);
  assert.equal((await api('/api/cifras')).items[0].value, '777', 'el punto se apaga porque las cifras SÍ se guardaron'); assert.equal((await api('/api/settings')).values['costs.monthlyBudget'], 61);
  // el POST tarda: lo que se escribe entretanto sigue en pantalla y queda «Sin guardar»
  await p.waitForTimeout(500); let lento = true;
  await p.route('**/api/settings', async r => { if (lento && r.request().method() === 'POST') await new Promise(x => setTimeout(x, 1200)); r.continue().catch(() => {}); });
  await p.fill('#sg-costs-monthlyBudget', '62'); await p.click('#setOv [data-a="save"]'); await p.waitForSelector('#setOv [data-a="save"][aria-busy="true"]'); await p.fill('#sg-costs-hourlyRate', '12');
  await p.waitForFunction(() => document.querySelector('#setOv [data-a="save"]').getAttribute('aria-busy') !== 'true'); await p.waitForTimeout(150);
  assert.equal(await p.inputValue('#sg-costs-hourlyRate'), '12', 'lo escrito mientras guardaba sigue ahí'); assert.match(await p.$eval('#setOv .sg-st', e => e.textContent), /Sin guardar/);
  assert.equal(await p.$eval('#sgt-costos', b => b.hasAttribute('data-sucia')), true); const v = (await api('/api/settings')).values; assert.equal(v['costs.monthlyBudget'], 62); assert.notEqual(v['costs.hourlyRate'], 12);
  lento = false; await p.click('#setOv [data-a="save"]'); await p.waitForFunction(() => /Guardado/.test(document.querySelector('#setOv .sg-st').textContent)); assert.equal((await api('/api/settings')).values['costs.hourlyRate'], 12);
  await p.keyboard.press('Escape'); await p.waitForFunction(() => document.getElementById('setOv').hidden); assert.deepEqual(cuenta.errores, []); await ctx.close(); await api('/api/cifras', { items: [] });
});

test('colocación: la etiqueta de Voz va encima de su campo a 1512; a 390 las personas y las cifras caben; en oscuro los controles nativos son oscuros', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium'); await api('/api/cifras', { items: [{ name: 'Combo de apertura', value: '25', unit: 'US$', note: 'con envío' }] });
  await api('/api/settings', { changes: { 'team.people': [{ name: 'Beto', telegram: '123456789', depts: [] }] } });
  { const { p, ctx } = await pagina(1512, 'dark'); await abrir(p); await ir(p, 'voz'); await p.waitForSelector('#sgVoice');
    const m = await p.evaluate(() => { const l = document.querySelector('label[for=sgVoice]').getBoundingClientRect(), c = document.querySelector('#sgVoice').getBoundingClientRect(), t = document.querySelector('#setOv .sg-tit').getBoundingClientRect();
      return { encima: l.bottom <= c.top, izq: [Math.round(l.left - t.left), Math.round(c.left - t.left)], ancho: c.width, esquema: getComputedStyle(document.getElementById('setOv')).colorScheme }; });
    assert.equal(m.encima, true, 'la etiqueta queda encima del cuadro'); assert.deepEqual(m.izq, [0, 0], 'alineados con el título'); assert.ok(m.ancho <= 680); assert.equal(m.esquema, 'dark');
    await p.keyboard.press('Tab'); await ir(p, 'atajos'); await p.keyboard.press('ArrowUp'); // el anillo de foco de la lista va por dentro: no lo recorta la lista
    assert.equal(await p.$eval('#setOv [role=tab][aria-selected=true]', b => parseFloat(getComputedStyle(b).outlineOffset)), -2); await ctx.close(); }
  { const { p, ctx } = await pagina(390); await abrir(p);
    const fuera = () => p.evaluate(() => [...document.querySelectorAll('#sgp input, #sgp select, #sgp button')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).filter(r => r.right > innerWidth + 1 || r.left < -1).length);
    await ir(p, 'equipo'); await p.waitForSelector('#sgp .sg-person'); assert.equal(await fuera(), 0, 'Personas para tareas: nada se sale a 390');
    await ir(p, 'cifras'); await p.waitForSelector('#sgp [data-c="name"]'); assert.equal(await fuera(), 0, 'Cifras: nada se sale a 390');
    assert.ok(await p.$eval('#sgp [data-c="name"]', i => i.getBoundingClientRect().width) >= 240, 'cada cifra es un bloque: el nombre ocupa su fila');
    const g = await p.evaluate(() => { const r = [...document.querySelectorAll('#setOv .sg-tabs > *')].slice(0, 6).map(e => { const x = e.getBoundingClientRect(); return Math.round(x.top + x.height / 2); }); return Math.max(...r) - Math.min(...r); });
    assert.ok(g <= 1, `los rótulos de grupo y las secciones van a la misma altura en la franja (${g} px)`); await ctx.close(); }
  await api('/api/cifras', { items: [] }); await api('/api/settings', { changes: { 'team.people': [] } });
});
