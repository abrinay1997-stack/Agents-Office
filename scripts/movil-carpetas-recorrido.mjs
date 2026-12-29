// Recorrido de navegador del ESTUDIO en el teléfono (29 dic 2026; antes, solo sus carpetas): pestañas, iconos, «atrás», elegir con el dedo puesto, carpetas,
// papelera, el aviso de precio, Publicar desde la foto y DESHACER, en Chromium de teléfono con toque, contra una oficina temporal (la de scripts/movil-recorrido.mjs) y el motor gratis «Prueba».
// Falla si algo no se cumple: objetivos táctiles ≥ 44 px, campos ≥ 16 px, sin desbordes a 320/360/390/430, y que el servidor quede como se ve en pantalla.
//   node scripts/movil-carpetas-recorrido.mjs [--capturas]     → ✓/✗ por paso y, con --capturas, docs/capturas-movil/despues/carpetas-*.jpg
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { oficina } from './movil-recorrido.mjs';
import { abrirVista } from './movil-abrir.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'docs', 'capturas-movil', 'despues');
const espera = ms => new Promise(r => setTimeout(r, ms));

export async function correr({ capturas = false } = {}) {
  const res = []; let fallos = 0;
  const paso = (ok, que) => { if (!ok) fallos++; res.push({ ok: !!ok, que }); console.log(`${ok ? '✓' : '✗'} ${que}`); };
  const o = await oficina();
  let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: 'chrome' }); }
  try {
    for (const p of ['un gato sobre un sofá azul', 'taza de café en una mesa de madera', 'logo de una panadería', 'paisaje al atardecer', 'zapatos deportivos blancos']) await o.api('/api/media/jobs', 'POST', { prompt: p, n: 1, kind: 'image', model: 'prueba', settings: {}, media: {}, by: 'you', wait: 15000 });
    await espera(800);
    const total = async () => (await o.api('/api/media?n=0')).total;
    const carpetas = async () => (await o.api('/api/media?n=0')).folders || [];
    const n0 = await total(); paso(n0 >= 5, `semilla: ${n0} imágenes en el Estudio`);

    const errores = [];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), page = await ctx.newPage();
    page.setDefaultTimeout(6000); page.on('pageerror', e => errores.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/i.test(m.text())) errores.push(m.text()); });
    if (process.env.DEPURAR) { page.on('console', m => console.log('consola:', m.type(), m.text())); await page.addInitScript(() => addEventListener('unhandledrejection', e => console.log('RECHAZO', e.reason && (e.reason.stack || e.reason.message || e.reason)))); }
    await page.goto(o.base); await page.waitForSelector('#mvRoot .mv-tabs'); await page.waitForSelector('[data-vista="inicio"] .ini-sec:not(.ini-esq)', { timeout: 15000 }); await espera(400);
    let toques = 0; const tocar = async sel => { toques++; await page.locator(sel).first().tap(); await espera(300); };
    const foto = async n => { if (!capturas) return; fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, 'carpetas-' + n + '.jpg'), type: 'jpeg', quality: 50 }); };
    const medir = async nombre => {
      const r = await page.evaluate(() => {
        const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden],[inert]') && !e.closest('.mv-capa.saliendo'); };
        const malos = [], chicos = [], sinNombre = [];
        for (const e of document.querySelectorAll('#mvRoot button, #studioOv :is(button, select, textarea, input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]))')) {
          if (!vis(e)) continue; const r = e.getBoundingClientRect();
          if (r.height < 43.5 || r.width < 43.5) malos.push(`${e.tagName.toLowerCase()}.${(e.className || '').toString().split(' ')[0]} ${Math.round(r.width)}×${Math.round(r.height)} «${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24)}»`);
          if (/INPUT|TEXTAREA|SELECT/.test(e.tagName) && parseFloat(getComputedStyle(e).fontSize) < 16) chicos.push(e.id || e.className);
          if (!(e.getAttribute('aria-label') || e.textContent || '').trim() && !(e.id && document.querySelector(`label[for="${e.id}"]`)) && !e.getAttribute('placeholder')) sinNombre.push(e.className);
        }
        return { malos, chicos, sinNombre };
      });
      paso(!r.malos.length, `${nombre}: ningún objetivo táctil < 44 px${r.malos.length ? ' → ' + r.malos.slice(0, 5).join(' | ') : ''}`);
      paso(!r.chicos.length && !r.sinNombre.length, `${nombre}: campos de 16 px y todo con nombre`);
    };
    const desborda = async nombre => {
      const r = await page.evaluate(() => { const w = innerWidth; const sobran = [...document.querySelectorAll('#mvRoot *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > w + 1 || b.left < -1) && !e.closest('.mv-chips, .mv-capa:not(.entrando)'); }).map(e => e.className).slice(0, 4); return { ancho: document.documentElement.scrollWidth <= innerWidth + 1, sobran }; });
      paso(r.ancho && !r.sobran.length, `${nombre}: sin desplazamiento horizontal${r.sobran.length ? ' → ' + r.sobran.join(', ') : ''}`);
    };
    const V = '#studioOv.st-tel', T = n => page.locator(`${V} .st-card[data-f]`).nth(n), icono = async n => { await page.locator('.mv-acc button').nth(n).tap(); await espera(350); };
    const toast = () => page.locator(`${V} .st-toast`).innerText().catch(() => '');
    const esperarToast = re => page.waitForFunction(([r]) => new RegExp(r, 'i').test(document.querySelector('#studioOv .st-toast:not([hidden])')?.innerText || ''), [re.source], { timeout: 6000 }).then(() => true, () => false);
    const dedoPuesto = async n => { const b = await T(n).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await espera(560); await page.mouse.up(); await espera(300); };
    const visible = s => page.locator(`${V} ${s}`).first().isVisible();
    page.on('dialog', d => d.accept());

    // ---- las dos pestañas y los iconos de la cabecera ----
    await abrirVista(page, 'estudio', tocar); await page.waitForSelector(`${V} .st-card[data-f]`, { timeout: 15000 }); await espera(400);
    paso(await page.evaluate(() => document.getElementById('studioOv').getBoundingClientRect().bottom <= document.querySelector('.mv-tabs').getBoundingClientRect().top + 1), 'Estudio: queda entre la cabecera y la barra de abajo');
    const pest = (await page.locator(`${V} .st-ptabs button:visible`).allInnerTexts()).map(t => t.replace(/[\d\s.]+$/, '').trim()); paso(pest.join('|') === 'Galería|Crear', `Estudio: dos pestañas, Galería y Crear (${pest.join(', ')})`);
    const ics = await page.locator('.mv-acc button').evaluateAll(l => l.map(b => b.getAttribute('aria-label'))); paso(ics.join('|') === 'Filtrar|Carpetas|Importar|Más', `Estudio: iconos arriba: ${ics.join(', ')}`);
    await foto('galeria'); await medir('Galería');

    // ---- filtrar y Más ----
    await icono(0); paso(await visible('.st-pfiltrar'), 'Filtrar abre su menú'); await medir('Filtrar'); await foto('filtrar');
    await icono(3); paso(!(await visible('.st-pfiltrar')) && await visible('.st-binbtn'), 'Más cierra Filtrar y se abre');
    paso((await page.locator(`${V} .st-popw .st-pop:visible [role="menuitem"]:visible`).allInnerTexts()).at(-1)?.trim() === 'Papelera', 'Más: Papelera es la última'); await medir('Más');
    await page.locator('.mv-tit, .mv-bar h1, .mv-bar').first().tap(); await espera(200); paso(!(await visible('.st-binbtn')), 'Tocar fuera cierra el menú');

    // ---- atrás cierra lo que está encima, una cosa cada vez ----
    await icono(3); await page.locator(`${V} .st-histbtn`).tap(); await espera(400); paso(await visible('.st-hist'), 'Historial abre a pantalla completa'); await medir('Historial');
    await page.goBack(); await espera(500); paso(!(await visible('.st-hist')) && await visible('.st-card'), 'Atrás cierra el Historial y sigues en el Estudio');
    await T(0).locator('img').tap(); await espera(700); paso(await visible('.st-light'), 'Un toque abre la foto'); await foto('visor'); await medir('Foto abierta');
    const orden = await page.locator(`${V} .st-light .st-lacts .st-la:visible`).allInnerTexts(); paso(orden.length > 2, `Foto abierta: ${orden.map(t => t.trim()).join(', ')}`);
    await page.goBack(); await espera(500); paso(!(await visible('.st-light')) && await visible('.st-card'), 'Atrás cierra la foto y sigues en la galería');

    // ---- elegir con el dedo puesto, y las acciones de abajo ----
    await dedoPuesto(0); paso(await visible('.st-selpie') && !(await visible('.st-light')), 'Dejar el dedo puesto elige y no abre la foto');
    await T(1).tap(); await espera(300); paso(/\(2\)/.test(await page.locator(`${V} .st-seln`).innerText()), 'Con algo elegido, un toque elige otra: «Elegidas (2)»'); await foto('seleccion'); await medir('Elegidas');
    const pie = await page.locator(`${V} .st-selpie > *`).evaluateAll(l => l.map(x => (x.querySelector('button span, select') || x.querySelector('span') || x)).map(x => (x.tagName === 'SELECT' ? 'Mover' : x.textContent).trim()));
      paso(pie.at(-1) === 'Papelera', `Abajo: ${pie.join(', ')} (Papelera de último)`);
    await page.goBack(); await espera(500); paso(!(await visible('.st-selpie')) && await visible('.st-card'), 'Atrás suelta lo elegido y sigues en el Estudio');

    // ---- carpetas: crear, mover, ver, deshacer, eliminar ----
    await icono(1); await page.locator(`${V} .st-fdnew`).tap(); await espera(200); await page.locator(`${V} .st-fdin`).fill('Navidad'); await page.keyboard.press('Enter'); await espera(800);
    paso((await carpetas()).some(f => f.name === 'Navidad'), 'Carpetas: «Navidad» quedó creada en el servidor'); await medir('Carpetas'); await foto('carpetas');
    await page.locator('.mv-bar').first().tap(); await espera(200);
    const id = (await carpetas()).find(f => f.name === 'Navidad')?.id, dentro = async () => (await o.api('/api/media?n=50&folder=' + id)).items.length;
    await dedoPuesto(0); await T(1).tap(); await espera(200); await page.locator(`${V} .st-mv`).selectOption(id); await esperarToast(/Navidad|movid/); await espera(500);
    paso(await dentro() === 2, `Mover: las 2 quedan en «Navidad» (${(await toast()).split('\n')[0]})`);
    await page.locator(`${V} .st-toast button`).first().tap(); await espera(900); paso(await dentro() === 0, 'Mover: DESHACER las devuelve');
    if (await visible('.st-selpie')) { await page.goBack(); await espera(500); }
    await dedoPuesto(0); await page.locator(`${V} .st-mv`).selectOption(id); await espera(900); if (await visible('.st-selpie')) { await page.goBack(); await espera(500); }
    await icono(1); await page.locator(`${V} .st-folders [data-fd="${id}"]`).tap(); await espera(900);
    paso(await page.locator(`${V} .st-card[data-f]`).count() === 1 && !(await visible('.st-folders')), 'Carpetas: elegir una la abre y cierra el menú'); await foto('carpeta-abierta');
    await icono(1); await page.locator(`${V} .st-folders [data-fd="all"]`).tap(); await espera(900); paso(await page.locator(`${V} .st-card[data-f]`).count() >= 5, 'Carpetas: «Todas» vuelve a la galería entera');

    // ---- papelera con DESHACER ----
    const n1 = await total(); await dedoPuesto(0); await page.locator(`${V} [data-b="del"]`).tap(); await espera(1200); paso(await total() === n1 - 1, 'Papelera: la elegida sale de la galería');
    await page.locator(`${V} .st-toast button`).first().tap(); await espera(1200); paso(await total() === n1, 'Papelera: DESHACER la recupera');
    if (await visible('.st-selpie')) { await page.goBack(); await espera(500); }

    // ---- crear: nada se genera sin el aviso ----
    let pedidos = 0; page.on('request', r => { if (/\/api\/media\/jobs$/.test(r.url()) && r.method() === 'POST') pedidos++; });
    await tocar(`${V} .st-ptabs [data-pt="gen"]`); await page.locator(`${V} .st-prompt`).fill('una casa blanca'); await espera(400); await foto('crear'); await medir('Crear');
    await tocar(`${V} .st-go`); await espera(400); paso(pedidos === 0 && await page.locator('.ao-precio:visible').count() === 1, 'Crear: Generar primero avisa del precio y todavía no pide nada'); await foto('aviso');
    paso(await page.evaluate(() => { const c = document.querySelector('.ao-precio-c').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth; }), 'Crear: el aviso cabe en la pantalla');
    await page.locator('.ao-precio button', { hasText: 'Cancelar' }).tap(); await espera(300); paso(pedidos === 0, 'Crear: Cancelar no pide nada');
    await tocar(`${V} .st-go`); await page.locator('.ao-precio button', { hasText: /generar/i }).last().tap(); await espera(1500); paso(pedidos === 1, 'Crear: con el sí, un solo pedido');
    await tocar(`${V} .st-ptabs [data-pt="gal"]`); for (let i = 0; i < 20 && await total() < n1 + 1; i++) await espera(400); paso(await total() === n1 + 1, 'Crear: lo creado llega a la galería');

    // ---- publicar desde la foto, y volver ----
    await T(0).locator('img').tap(); await espera(700); await page.locator(`${V} .st-light button:visible`, { hasText: 'Publicar' }).last().tap(); await page.waitForSelector('[data-vista="crear"]:not([hidden]) .pz-telefono, #mvRoot .pz-telefono', { timeout: 12000 }); await espera(1200);
    paso(!(await page.locator(`${V}`).count()), 'Publicar: el Estudio se quita de encima'); paso(await page.locator('#mvRoot .pz-telefono img[src*="/media/"], #mvRoot .pz-telefono video').count() >= 1, 'Publicar: se abre con esa foto puesta'); await foto('publicar');
    await page.goBack(); await espera(900); paso(await page.locator(`${V} .st-card[data-f]`).count() >= 5, 'Atrás desde Publicar vuelve al Estudio');

    // ---- anchos, oscuro, y de teléfono a computadora ----
    const cabe = async n => { const r = await page.evaluate(() => { const w = innerWidth; return [...document.querySelectorAll('#studioOv *')].filter(e => { const b = e.getBoundingClientRect();
      return b.width > 0 && b.height > 0 && (b.right > w + 1 || b.left < -1) && getComputedStyle(e).visibility !== 'hidden'; }).map(e => String(e.className?.baseVal ?? e.className)).slice(0, 4); }); paso(!r.length, `${n}: nada se sale${r.length ? ' → ' + r.join(' | ') : ''}`); };
    for (const w of [320, 360, 430, 390]) { await page.setViewportSize({ width: w, height: 800 }); await espera(300); await cabe(`${w} px · Galería`); await tocar(`${V} .st-ptabs [data-pt="gen"]`); await cabe(`${w} px · Crear`); await tocar(`${V} .st-ptabs [data-pt="gal"]`);
      await dedoPuesto(0); await cabe(`${w} px · Elegidas`); await page.goBack(); await espera(400); }
    await page.evaluate(() => window.CC?.setDark(true)); await espera(300); await foto('oscuro');
    if (process.env.AO_AXE) { await page.addScriptTag({ path: process.env.AO_AXE }); for (const osc of [true, false]) { await page.evaluate(x => window.CC?.setDark(x), osc); for (const pt of ['gal', 'gen']) { await tocar(`${V} .st-ptabs [data-pt="${pt}"]`);
      const v = await page.evaluate(async () => (await window.axe.run('#studioOv')).violations.filter(x => /critical|serious/.test(x.impact)).map(x => `${x.id}: ${x.nodes[0].html.slice(0, 120)}`));
      paso(!v.length, `axe ${osc ? 'oscuro' : 'claro'} ${pt}${v.length ? ' → ' + v.join(' | ') : ''}`); } } }
    await page.evaluate(() => window.CC?.setDark(false)); await page.setViewportSize({ width: 1280, height: 800 }); await espera(900);
    paso(await page.evaluate(() => { const e = document.getElementById('studioOv'); return !e.classList.contains('st-tel') && !!e.querySelector('.st-selbar [data-b="del"]'); }), 'Al ensanchar la ventana, el Estudio vuelve a su forma de computadora');
    paso(!errores.length, `sin errores de JavaScript en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`);
    await ctx.close();
  } finally { await browser.close(); o.cerrar(); }
  console.log(`\n${fallos ? fallos + ' paso(s) fallaron' : 'todo en orden'} (${res.length} comprobaciones)`);
  return { fallos, res };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await correr({ capturas: process.argv.includes('--capturas') });
  process.exit(r.fallos ? 1 : 0);
}
