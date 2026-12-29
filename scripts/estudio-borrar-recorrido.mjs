// Recorrido de navegador de BORRAR en el Estudio (24 dic 2026), en escritorio y en el teléfono, contra una oficina temporal: un archivo que usa una publicación
// que aún no sale (avisa, y al insistir se quita de ella), una carpeta en árbol con todo lo suyo y su DESHACER, y la papelera hasta borrar para siempre.
//   node build.mjs && node scripts/estudio-borrar-recorrido.mjs [--capturas]     → ✓/✗ por paso y docs/capturas-movil/despues/borrar-*.jpg
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { oficina } from './movil-recorrido.mjs';
import { abrirVista } from './movil-abrir.mjs';
import { estudioFacil } from './estudio-abrir.mjs';

const OUT = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'docs', 'capturas-movil', 'despues');
const espera = ms => new Promise(r => setTimeout(r, ms));

export async function correr({ capturas = false } = {}) {
  const res = []; let fallos = 0;
  const paso = (ok, que) => { if (!ok) fallos++; res.push({ ok: !!ok, que }); console.log(`${ok ? '✓' : '✗'} ${que}`); };
  const o = await oficina({ semilla: false, config: { estudio: { carpetasArbol: true } } });
  let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: 'chrome' }); }
  const hasta = async f => { for (let i = 0; i < 40; i++) { if (await f()) return true; await espera(200); } return false; };
  const galeria = async () => (await o.api('/api/media?n=100')).items, papelera = async () => (await o.api('/api/media/trash')).items;
  const sembrar = async pre => { // una suelta que usa una publicación pendiente y una carpeta con dos archivos
    const sube = async (n, folder) => (await o.api('/api/media/upload', 'POST', { name: `${pre} ${n}.png`, data: PNG, ...(folder ? { folder } : {}) })).item.file;
    const usada = await sube('usada en la de mañana'), id = (await o.api('/api/media/folders', 'POST', { name: `Mayo ${pre}` })).folder.id; await sube('uno', id); await sube('dos', id);
    const pieza = (await o.api('/api/contenido/piezas', 'POST', { titulo: `La de mañana ${pre}`, texto: 'Hola', redes: ['instagram'], fecha: '2099-01-02', hora: '10:00', medios: [usada] })).pieza.id;
    return { usada, id, pieza };
  };
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', errores = [];
  const vigila = page => { page.setDefaultTimeout(8000); page.on('pageerror', e => errores.push(e.message)); return page; };
  const foto = async (page, n) => { if (!capturas) return; fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, `borrar-${n}.jpg`), type: 'jpeg', quality: 55 }); };
  try {
    { // ---- escritorio ----
      const s = await sembrar('pc'), page = vigila(await browser.newPage({ viewport: { width: 1440, height: 900 } })), dichos = []; let decir = false;
      page.on('dialog', d => { dichos.push(d.message()); return decir ? d.accept() : d.dismiss(); });
      await page.goto(o.base); await espera(1500); await page.keyboard.press('e'); await page.waitForSelector('#studioOv .st-card', { timeout: 15000 }); await espera(500);
      const tarjeta = page.locator(`#studioOv .st-card[data-f="${s.usada}"]`).first();
      const borrar = async () => { await tarjeta.hover(); await tarjeta.locator('.st-more').first().click(); await page.locator('.st-menu [data-a="del"]').first().click(); await espera(700); };
      await borrar(); paso(/«La de mañana pc»/.test(dichos[0] || '') && (await galeria()).some(i => i.file === s.usada), 'PC: avisa qué publicación la usa y, si dices que no, no toca nada');
      decir = true; await borrar(); paso(await hasta(async () => !(await galeria()).some(i => i.file === s.usada)), 'PC: al aceptar, se borra');
      paso(!(await o.api('/api/contenido/piezas/' + s.pieza)).pieza.medios.length, 'PC: y se quitó de la publicación');
      await page.locator('#studioOv [data-pop="carpetas"]').click(); await page.locator(`#studioOv [data-fdm="${s.id}"]`).first().click(); await page.locator('[data-fda="remove"]').first().click();
      paso(await hasta(async () => !(await o.api('/api/media?n=0')).folders.length) && (await papelera()).length === 3, 'PC: la carpeta se borra con sus dos archivos'); paso(/2 archivos/.test(dichos.at(-1)), 'PC: antes dijo cuántos: ' + dichos.at(-1).slice(0, 90));
      await page.evaluate(() => fetch('/api/media/trash/purge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"all":true}' })); await page.close();
    }
    { // ---- teléfono: el mismo Estudio; se elige dejando el dedo puesto y la Papelera va de última abajo ----
      const s = await sembrar('tel'), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = vigila(estudioFacil(await ctx.newPage())), dichos = []; let decir = false;
      page.on('dialog', d => { dichos.push(d.message()); return decir ? d.accept() : d.dismiss(); });
      const t = async sel => { await page.locator(sel).first().tap(); await espera(400); };
      await page.goto(o.base); await page.waitForSelector('#mvRoot .mv-tabs', { timeout: 15000 }); await espera(800); await abrirVista(page, 'estudio', t);
      const tarjeta = page.locator(`#studioOv .st-card[data-f="${s.usada}"] .st-thumb`).first(); await tarjeta.waitFor({ timeout: 10000 }); await espera(500);
      const elegir = async () => {
        const c = await tarjeta.boundingBox(); await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
        await page.mouse.down(); await espera(560); await page.mouse.up(); await espera(300);
      };
      await elegir(); await t('#studioOv [data-b="del"]'); await espera(500);
      paso(/«La de mañana tel»/.test(dichos[0] || '') && (await galeria()).some(i => i.file === s.usada), 'Teléfono: avisa qué publicación la usa y, si dices que no, no toca nada');
      await foto(page, 'telefono'); decir = true;
      if (!(await page.locator('#studioOv .st-selpie').isVisible())) await elegir();
      await t('#studioOv [data-b="del"]');
      paso(await hasta(async () => !(await galeria()).some(i => i.file === s.usada)), 'Teléfono: al aceptar, se borra');
      paso((await papelera()).some(i => /usada/.test(i.file)), 'Teléfono: y queda en la papelera'); await ctx.close();
    }
    paso(!errores.length, 'sin errores de JavaScript ' + errores.slice(0, 3).join(' | '));
  } finally { await browser.close(); o.cerrar(); }
  console.log(`\n${fallos ? fallos + ' paso(s) fallaron' : 'todo en orden'} (${res.length} comprobaciones)`);
  return { fallos, res };
}
if (import.meta.url === `file://${process.argv[1]}`) { const r = await correr({ capturas: process.argv.includes('--capturas') }); process.exit(r.fallos ? 1 : 0); }
