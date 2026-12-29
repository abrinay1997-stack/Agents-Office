// Recorrido de navegador de INICIO en el teléfono (rehecho el 28 dic 2026). Oficina temporal (la de movil-recorrido.mjs) y un Chromium de teléfono con
// toque. Mide a 320, 360, 390 y 430 px, claro y oscuro: sin desbordes, 44 px, cabe sin rodar, los cuatro botones de arriba a la misma distancia
// (en lo PINTADO, leyendo la captura), a dónde lleva cada uno y qué hay en Ajustes.
//   node scripts/movil-inicio-recorrido.mjs [--capturas] [--3d]     (recuerda `node build.mjs` antes; AO_AXE=<axe.min.js> también pasa axe)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { oficina } from './movil-recorrido.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const espera = ms => new Promise(r => setTimeout(r, ms));
const leer = f => fs.readFileSync(path.join(ROOT, 'cloudflare', 'public', f), 'utf8');
const SHIM = `(() => { const yo = { id: 'u1', nombre: 'Abrinay', rol: 'admin' }, otra = { userId: 'u2', nombre: 'Avalon' }, esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.AO_NUBE = { esc, yo: () => yo, presentes: () => [otra], avatar: p => '<span class="nb-av" style="--c:' + (p.userId === 'u1' ? '#8A5A3C' : '#3C6E8A') + '">' + esc(p.nombre.slice(0, 2)) + '</span>', estadoDelChat: () => ({ activo: true, total: 2 }), chat: { abrir() {} }, aviso() {}, conexion: () => 'conectado',
  api: async (ruta, o = {}) => { const r = await fetch(ruta, { method: o.metodo || 'GET', headers: { 'content-type': 'application/json' }, body: o.cuerpo === undefined ? undefined : JSON.stringify(o.cuerpo) }); return r.json(); } }; })();`;

const ANCHOS = [320, 360, 390, 430];
const json = (route, cuerpo) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cuerpo) });

async function preparar(browser, { ancho, alto = 844, tema = 'light', vacio = false, tresd = false, o }) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), page = await ctx.newPage(), errores = [];
  await ctx.addInitScript(([t, d]) => { try { localStorage.setItem('ao.theme', t); if (d) localStorage.setItem('ao.dimitri3d', 'si'); } catch {} }, [tema, tresd]);
  page.on('pageerror', e => errores.push('pageerror: ' + e.message));
  const ahora = Date.now();
  const mias = [{ id: 'seed-hoy', title: 'Llamar al banco por la tarjeta', person: 'Tú', state: 'next', limite: new Date(ahora - 6e4 * new Date().getTimezoneOffset()).toISOString().slice(0, 10), prioridad: 'alta', addedAt: ahora - 864e5 }];
  await page.route('**/api/status', r => json(r, { overall: 'ok', checks: [], notices: [], unread: 0 }));
  await page.route('**/api/tasks?light=1', async r => { if (vacio) return json(r, []); const real = await (await r.fetch()).json(); json(r, [...(Array.isArray(real) ? real : real.tasks || []), ...mias]); });
  await page.route('**/api/notas-personales/entrada', r => json(r, { activo: true, notasActivas: true, notas: [], notificaciones: { noLeidas: 3 } }));
  await page.addInitScript(SHIM);
  await page.goto(o.base); await page.waitForSelector('#mvRoot.en-inicio .ini-sec:not(.ini-esq)', { timeout: 15000 });
  await page.addStyleTag({ content: leer('nube.css') }); await page.addScriptTag({ content: leer('nube-notas.js') });
  await page.waitForSelector('#nbCampana'); if (tresd) await page.waitForSelector('.ini-dim.en3d', { timeout: 40000 }); await espera(600);
  return { ctx, page, errores };
}

/** Los huecos PINTADOS de la cabecera, en px: se leen de la captura, columna por columna (no de las cajas, que miden todas 44). */
async function huecos(page) {
  const c = await page.evaluate(() => { const l = document.querySelector('.mv-bar-der'), b = document.querySelector('.mv-bar').getBoundingClientRect(); document.querySelectorAll('.mv-bar-der :is(.mv-num, .nt-n, .mv-luz)').forEach(e => { e.style.visibility = 'hidden'; }); return { x: l.getBoundingClientRect().left, w: innerWidth - l.getBoundingClientRect().left, y: b.top + 8, h: b.height - 16 }; });
  const foto = await page.screenshot({ clip: { x: c.x, y: c.y, width: c.w, height: c.h } });
  const { data, info } = await sharp(foto).greyscale().raw().toBuffer({ resolveWithObject: true }), tramos = []; let ini = -1, ult = -99;
  for (let x = 0; x < info.width; x++) { let hay = false; for (let y = 0; y < info.height && !hay; y++) hay = data[(y * info.width + x) * info.channels] > 70; if (hay) { if (ini < 0 || x - ult > 10) { if (ini >= 0) tramos.push([ini, ult + 1]); ini = x; } ult = x; } }
  if (ini >= 0) tramos.push([ini, ult + 1]);
  return { anchos: tramos.map(t => (t[1] - t[0]) / 2), huecos: tramos.slice(1).map((t, i) => (t[0] - tramos[i][1]) / 2), derecha: (info.width - tramos.at(-1)[1]) / 2 };
}

export async function correr({ capturas = false, tresd = false } = {}) {
  const res = []; let fallos = 0;
  const paso = (ok, que) => { if (!ok) fallos++; res.push({ ok: !!ok, que }); console.log(`${ok ? '✓' : '✗'} ${que}`); };
  const o = await oficina();
  let browser; try { browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); } catch { browser = await chromium.launch({ channel: 'chrome' }); }
  const OUT = path.join(ROOT, 'docs', 'capturas-movil', 'despues'), AXE = process.env.AO_AXE && fs.existsSync(process.env.AO_AXE) ? process.env.AO_AXE : null;
  const foto = async (page, n) => { if (!capturas) return; fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, `inicio-${n}.jpg`), type: 'jpeg', quality: 70 }); };
  try {
    for (const tema of ['light', 'dark']) for (const ancho of ANCHOS) {
      const { ctx, page, errores } = await preparar(browser, { ancho, tema, o }), n = `${ancho}px ${tema === 'dark' ? 'oscuro' : 'claro'}`;
      await foto(page, `${ancho}-${tema}`);
      const m = await page.evaluate(() => {
        const w = innerWidth, ve = e => { const b = e.getBoundingClientRect(); return b.width > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'; }, L = s => [...document.querySelectorAll(s)].filter(ve), t = e => e.className.toString().slice(0, 24);
        return { sale: L('#mvRoot .mv-bar *, #mvRoot [data-vista="inicio"] *, #mvRoot .mv-tabs *').filter(e => { const b = e.getBoundingClientRect(); return b.right > w + 1 || b.left < -1; }).map(t).slice(0, 4),
          chicos: L('#mvRoot .mv-bar button, #mvRoot [data-vista="inicio"] button, #mvRoot .mv-tabs button').filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map(e => `${t(e)} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`),
          letra: L('#mvRoot .mv-bar *, #mvRoot [data-vista="inicio"] *, #mvRoot .mv-tabs *').filter(e => [...e.childNodes].some(c => c.nodeType === 3 && c.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11).map(t),
          tabs: L('.mv-tab > span').map(e => e.textContent.trim()), rueda: (s => s.scrollHeight - s.clientHeight)(document.querySelector('.ini-scroll')), secciones: L('.ini-ti h2').map(e => e.textContent), fondo: getComputedStyle(document.querySelector('.mv-tabs')).backgroundColor, barra: L('.mv-bar-der button').length };
      });
      paso(!m.sale.length, `${n}: nada se sale de la pantalla${m.sale.length ? ' → ' + m.sale.join(', ') : ''}`);
      paso(!m.chicos.length, `${n}: todo lo que se toca mide 44 px o más${m.chicos.length ? ' → ' + m.chicos.join(' | ') : ''}`);
      paso(!m.letra.length, `${n}: ningún texto bajo 11 px${m.letra.length ? ' → ' + m.letra.join(', ') : ''}`);
      paso(m.rueda <= 1, `${n}: cabe entero, sin rodar (sobran ${m.rueda} px)`);
      paso(m.tabs.join() === 'Inicio,Calendario,Cerebro,Estudio,Contenido', `${n}: abajo, ${m.tabs.join(' · ')}`);
      paso(m.secciones.join() === 'Esperan tu OK,Lo tuyo hoy' && m.fondo === 'rgb(5, 6, 7)', `${n}: solo ${m.secciones.join(' y ')}, siempre oscuro`);
      const h = await huecos(page), dif = Math.max(...h.huecos) - Math.min(...h.huecos);
      paso(m.barra === 4 && h.huecos.length === 3 && dif <= 1, `${n}: los cuatro de arriba, a la misma distancia (${h.huecos.join(' · ')} px; pintan ${h.anchos.join(' · ')}; a la derecha ${h.derecha})`);
      // Las iniciales de quien no tiene foto son un dibujo, no un rótulo: el botón se llama «Avalon…» o «Ajustes…». Solo esa regla y solo en esos dos botones.
      if (AXE) { await page.addScriptTag({ path: AXE }); const v = await page.evaluate(async () => (await window.axe.run('#mvRoot', { resultTypes: ['violations'] })).violations.filter(x => ['critical', 'serious'].includes(x.impact) && !(x.id === 'label-content-name-mismatch' && x.nodes.every(n => /^<button[^>]*class="mv-foto/.test(n.html)))).map(x => x.id)); paso(!v.length, `${n}: axe sin fallos graves${v.length ? ' → ' + v.join(', ') : ''}`); }
      paso(!errores.length, `${n}: sin errores de la página${errores.length ? ' → ' + errores[0] : ''}`);
      await ctx.close();
    }
    { // lo que hace cada botón
      const { ctx, page } = await preparar(browser, { ancho: 390, o }), donde = () => page.evaluate(() => document.querySelector('#mvRoot').dataset.zona), casa = async () => { await page.tap('.mv-tab[data-tab="inicio"], .mv-atras'); await espera(450); if (await donde() !== 'inicio') { await page.tap('.mv-tab[data-tab="inicio"]'); await espera(450); } };
      for (const [que, sel, va] of [['tocar a Dimitri abre su chat', '.ini-dim', 'dimitri'], ['«Ver todas» abre las aprobaciones', '.ini-ver[data-aprob]', 'aprobaciones'], ['«Ver más» abre Tareas', '.ini-ver[data-tareas]', 'tareas'], ['la lupa abre Buscar', '.mv-buscar', 'buscar'], ['la foto de la otra persona abre el equipo', '.mv-foto[data-va="equipo"]', 'equipo'], ['tu foto abre Ajustes', '.mv-yo', 'ajustes']]) { await page.tap(sel); await espera(600); const d = await donde(); paso(d === va, `390px: ${que} (${d})`); if (d === 'ajustes') break; await casa(); }
      const filas = await page.evaluate(() => [...document.querySelectorAll('[data-vista="ajustes"] [data-ir]')].map(b => b.dataset.ir));
      paso(['@estado', '@perfil', '@equipo-cuentas', '@chat', '@negocio', '@analiticas', '@anuncios-vista', '@costos-retorno', '@conectores-vista', 'apariencia'].every(x => filas.includes(x)) && filas.at(-1) === '@salir', '390px: en Ajustes está lo que no tiene botón en el inicio, y Salir al final');
      paso(!filas.some(x => /calendario|cerebro|estudio-vista|buscar|tareas|dimitri/.test(x)), '390px: Ajustes no repite lo que ya tiene botón fuera');
      await foto(page, 'ajustes-390'); await casa();
      const antes = await page.textContent('.ini-tarea .ini-t span'); await page.route('**/api/tareas/*/estado', r => json(r, { ok: true })); await page.tap('.ini-hecha'); await espera(150); paso(await page.$('.ini-tarea.ya'), `390px: el círculo tacha «${antes.slice(0, 24)}»`);
      await ctx.close();
      const v = await preparar(browser, { ancho: 390, vacio: true, o }); const t = await v.page.innerText('.ini-cosas'); paso(/Nada espera tu OK/.test(t) && /Nada pendiente/.test(t), '390px: sin nada pendiente lo dice en una línea'); await foto(v.page, 'vacio-390'); await v.ctx.close();
      const b = await preparar(browser, { ancho: 360, alto: 600, o }); paso(await b.page.evaluate(() => document.querySelector('.ini-dim').offsetHeight >= 170), '360×600: Dimitri sigue entero en un teléfono bajo'); await foto(b.page, 'bajo-360'); await b.ctx.close();
    }
    if (tresd) { // con el 3D de verdad (tarda: sin tarjeta de video lo dibuja el procesador)
      const { ctx, page, errores } = await preparar(browser, { ancho: 390, tresd: true, o }); await foto(page, '3d-390');
      await page.tap('.ini-dim'); await page.waitForFunction(() => document.querySelector('#mvRoot').dataset.zona === 'dimitri', null, { timeout: 60000 }); paso(true, '3D: al tocarlo se acerca y se abre su chat'); await espera(1500); await foto(page, '3d-chat-390');
      await page.tap('.mv-atras'); await page.waitForFunction(() => !document.querySelector('#mvRoot').classList.contains('mv-dim3d'), null, { timeout: 60000 }); await espera(400); paso(await page.isVisible('.ini-cosas') && !errores.length, `3D: al salir vuelve a su sitio${errores.length ? ' → ' + errores[0] : ''}`); await foto(page, '3d-vuelta-390'); await ctx.close();
    }
  } finally { await browser.close(); await o.cerrar?.(); }
  console.log(`\n${res.length - fallos}/${res.length} comprobaciones`);
  return { fallos, res };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await correr({ capturas: process.argv.includes('--capturas'), tresd: process.argv.includes('--3d') });
  process.exit(r.fallos ? 1 : 0);
}
