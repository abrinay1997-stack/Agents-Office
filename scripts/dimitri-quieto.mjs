// La imagen quieta de Dimitri para el teléfono (src/movil/dimitri-quieto.js): se saca del propio 3D, con fondo transparente. Córrelo si cambia su
// modelo o su luz:  node build.mjs && node scripts/dimitri-quieto.mjs && node build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core'; import sharp from 'sharp';
import { oficina } from './movil-recorrido.mjs';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), o = await oficina();
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await ctx.newPage();
  await ctx.addInitScript(() => localStorage.setItem('ao.dimitri3d', 'si')); p.on('pageerror', e => console.log('error:', e.message)); p.on('console', m => m.type() === 'warning' && /Dimitri/.test(m.text()) && console.log(m.text()));
  // sin saludo: la pose con la que espera antes de recibirte, para que del dibujo quieto al 3D no se note el cambio
  await p.addInitScript(() => { let v; Object.defineProperty(window, 'AO_MOVIL_DIMITRI', { get: () => v, set: x => { v = { crear: async a => { const d = await x.crear(a); d.saluda = () => {}; return d; } }; } }); });
  await p.goto(o.base); await p.waitForSelector('.ini-dim.en3d', { timeout: 60000 }); await p.waitForFunction(() => !document.documentElement.classList.contains('mv-pronto')); await p.waitForTimeout(900);
  await p.addStyleTag({ content: '.md-halo,.ini-dim img{visibility:hidden!important} #mvRoot :is(.mv-bar,.mv-tabs,.ini-cosas){visibility:hidden!important} html,body,body *{background:transparent!important}' });
  const c = await p.evaluate(() => { const h = document.querySelector('.ini-dim').getBoundingClientRect(), l = parseFloat(getComputedStyle(document.querySelector('.ini-dim')).getPropertyValue('--l')); return { x: h.x + (h.width - l) / 2, y: h.y + (h.height - l) / 2, width: l, height: l }; });
  const png = await p.screenshot({ clip: c, omitBackground: true }), out = await sharp(png).resize(560, 560).webp({ quality: 78, alphaQuality: 85 }).toBuffer();
  fs.writeFileSync(process.argv[2] || '/tmp/quieto.webp', out);
  fs.writeFileSync(path.join(ROOT, 'src/movil/dimitri-quieto.js'), `// Generado por scripts/dimitri-quieto.mjs: Dimitri quieto, para antes del 3D o en su lugar. No se edita a mano.\nexport const DIMITRI_QUIETO = 'data:image/webp;base64,${out.toString('base64')}';\n`);
  console.log('listo', out.length, 'bytes');
} finally { await b.close(); o.cerrar(); }
