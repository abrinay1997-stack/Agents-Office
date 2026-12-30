// Las fotos del respaldo de la página de inicio (src/inicio/foto.js): la oficina entera y cada isla de cerca, sacadas del propio 3D, y dónde queda cada
// isla y cada personaje. Córrelo si cambian los modelos:  node build.mjs && node scripts/inicio-fotos.mjs && node build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core'; import sharp from 'sharp';
import { oficina } from './movil-recorrido.mjs';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), W = 1600, H = 900, o = await oficina();
const b = await chromium.launch({ executablePath: process.env.AO_CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ctx = await b.newContext({ viewport: { width: W, height: H } }), p = await ctx.newPage(), datos = { cerca: {} };
  await ctx.addInitScript(() => localStorage.setItem('ao.inicio', 'nueva')); p.on('pageerror', e => console.log('error:', e.message));
  await p.goto(o.base + '/?inicio-quieto'); await p.waitForFunction(() => window.__inicio && document.querySelector('#inicio.lista'), null, { timeout: 60000 });
  await p.addStyleTag({ content: 'body > :not(#office), #inicio > :not(canvas) { visibility: hidden !important } #inicio > canvas { transition: none !important; opacity: 1 !important; z-index: 9 }' });
  const foto = async n => { const png = await p.locator('#inicio > canvas').screenshot(); fs.writeFileSync(path.join(ROOT, 'cloudflare/public/web', `inicio-${n}.webp`), await sharp(png).webp({ quality: 82 }).toBuffer()); };
  const lugar = k => p.evaluate(([k, W, H]) => { // en % de la foto: { id: [x, y, ancho, alto] }
    const I = window.__inicio; I.elige(k); for (let i = 0; i < 420; i++) I.paso(1 / 60); I.dibuja(); const r = {}, pc = (v, t) => +(v / t * 100).toFixed(2);
    for (const d of k ? [k] : Object.keys(I.U).filter(x => x !== 'dimitri')) {
      const P = I.U[d].g.A.map(g => { const a = I.punto(I.U[d], g, 0), c = I.punto(I.U[d], g, g.jefe ? 2.2 : 1.85), h = a.y - c.y; return { id: g.id, x: a.x, y: c.y, h, y1: a.y }; });
      if (k) for (const q of P) r[q.id] = [pc(q.x - q.h * .23, W), pc(q.y, H), pc(q.h * .46, W), pc(q.h, H)];
      else { const m = P[0].h * 1.1, x0 = Math.min(...P.map(q => q.x)) - m, x1 = Math.max(...P.map(q => q.x)) + m, y0 = Math.min(...P.map(q => q.y)) - m, y1 = Math.max(...P.map(q => q.y1)) + m * .5; r[d] = [pc(x0, W), pc(y0, H), pc(x1 - x0, W), pc(y1 - y0, H)]; }
    }
    if (!k) { const q = I.dim.p, en = h => { const v = I.cam.position.clone().set(q[0], q[1], q[2] + h).project(I.cam); return [(v.x * .5 + .5) * W, (.5 - v.y * .5) * H]; }, a = en(0), c = en(2.2), h = a[1] - c[1]; r.dimitri = [pc(a[0] - h * .3, W), pc(c[1], H), pc(h * .6, W), pc(h, H)]; }
    return r;
  }, [k, W, H]);
  datos.lejos = await lugar(null); await foto('oficina');
  for (const k of Object.keys(datos.lejos).filter(x => x !== 'dimitri')) { datos.cerca[k] = await lugar(k); await foto(k); }
  fs.writeFileSync(path.join(ROOT, 'src/inicio/foto-datos.json'), JSON.stringify(datos) + '\n'); console.log(JSON.stringify(datos.lejos));
} finally { await b.close(); o.cerrar?.(); }
process.exit(0);
