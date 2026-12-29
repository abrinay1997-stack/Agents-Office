// Herramienta de desarrollo (no entra en `npm run check`): el EDITOR NUEVO de una pieza de Contenido (C1, 8 oct 2026) en el navegador, con la
// oficina de verdad (temporal: cerebro copiado, datos aparte, Claude simulado, sin keys). Recorre lo que se le pidió tras compararlo con
// Metricool: el formato de cada red, el cuadro de escribir con emoji, hashtags y textos guardados, «Editar por red», «✨ Mejorar con
// Marketing», los archivos dentro del cuadro, «N problemas» con su arreglo, cuándo sale, la vista previa en teléfono o computadora y
// «Publicar ya» desde «Aprobar ▾». Mide objetivos (24 px), letra (10,5 px), que nada se salga a lo ancho y, con AO_AXE=<axe.min.js>, axe.
//   node scripts/editor-contenido-recorrido.mjs   → ✓/✗ por paso y capturas en data/capturas/editor-contenido/ (1512, 1024 y 390, claro y oscuro)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'data', 'capturas', 'editor-contenido'); fs.mkdirSync(OUT, { recursive: true });
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const pedidos = [];
const claude = http.createServer((rq, rs) => { let b = ''; rq.on('data', d => { b += d; }); rq.on('end', () => {
  const body = JSON.parse(b || '{}'); pedidos.push(body);
  const sys = JSON.stringify(body.system || ''), text = /mejores el TEXTO/.test(sys) ? JSON.stringify({ texto: 'Tu examen visual, gratis todo octubre. Agenda hoy y sal con tus lentes en 40 minutos.', porque: 'Más corto y con el gancho primero.' }) : '{}';
  rs.writeHead(200, { 'content-type': 'application/json' });
  rs.end(JSON.stringify({ id: 'msg', type: 'message', role: 'assistant', model: 'claude-sonnet-4-5', stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 10, output_tokens: 10 } }));
}); });
const cport = await listen(claude);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-editor-')), data = path.join(dir, 'data'), brain = path.join(dir, 'brain');
fs.mkdirSync(data, { recursive: true }); fs.cpSync(path.join(ROOT, 'brain'), brain, { recursive: true });
fs.mkdirSync(path.join(brain, '20-Brand'), { recursive: true }); fs.writeFileSync(path.join(brain, '20-Brand', 'voice.md'), '# Voz\nCercana, clara y sin tecnicismos.\n');
const mes = new Date().toISOString().slice(0, 7), mdir = path.join(brain, 'Agents Office', 'media', mes); fs.mkdirSync(mdir, { recursive: true });
for (const [n, bg, w, h] of [['lentes', '#e66a2f', 1080, 1350], ['tienda', '#2f7be6', 1080, 1080]]) {
  fs.writeFileSync(path.join(mdir, `${n}.jpg`), await sharp({ create: { width: w, height: h, channels: 3, background: bg } }).jpeg().toBuffer());
  fs.writeFileSync(path.join(mdir, `${n}.json`), JSON.stringify({ file: `${mes}/${n}.jpg`, kind: 'image', model: 'upload', prompt: `Foto de ${n}`, w, h, at: Date.now(), by: 'dueno' }));
}
const local = path.join(dir, 'local.json'); fs.writeFileSync(local, JSON.stringify({ contenido: { modo: 'simulacro', redes: ['instagram', 'facebook'] } }));
const probe = http.createServer(), port = await listen(probe); await new Promise(r => probe.close(r));
const env = { ...process.env, PORT: String(port), AO_DATA: data, AO_BRAIN: brain, AO_LOCAL_CONFIG: local, CLAUDE_BIN: path.join(dir, 'no-claude.exe'), ANTHROPIC_API_KEY: 'no-real', ANTHROPIC_BASE_URL: `http://127.0.0.1:${cport}`, TELEGRAM_BOT_TOKEN: '', META_ACCESS_TOKEN: '', METRICOOL_USER_TOKEN: '', METRICOOL_USER_ID: '', METRICOOL_BLOG_ID: '', GEMINI_API_KEY: '', HF_KEY: '', FAL_KEY: '' };
const srv = spawn(process.execPath, ['serve.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 120; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
const api = async (m, p, b) => (await fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })).json();
for (const t of ['#optica #lentes', '#optica #panama']) await api('POST', '/api/contenido/piezas', { titulo: 'Vieja', texto: 'Una de antes', hashtags: t, redes: ['instagram'] });

let fails = 0; const step = (ok, what) => { if (!ok) fails++; console.log(`${ok ? '✓' : '✗'} ${what}`); };
const medir = page => page.evaluate(() => {
  const panel = document.querySelector('.ct-panel:not([hidden])'); if (!panel) return { small: -1 };
  const vis = e => e.offsetParent && e.getBoundingClientRect().width > 0;
  const small = [...panel.querySelectorAll('button, summary, select, input:not([type="checkbox"]):not([type="radio"]), [role="tab"]')] /* una casilla o un radio: su objetivo es la etiqueta entera */.filter(vis).map(b => ({ b, r: b.getBoundingClientRect() })).filter(({ r }) => r.height < 24 || r.width < 24).map(({ b }) => b.className + ':' + (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 20));
  const tiny = [...panel.querySelectorAll('*')].filter(e => vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 10.5).map(e => e.className);
  return { small: small.filter(t => !t.startsWith('pv-mas')) /* enlace dentro del texto */, tiny, hscroll: document.documentElement.scrollWidth > innerWidth + 1 };
});
let browser;
try {
  try { browser = await chromium.launch(); } catch { try { browser = await chromium.launch({ channel: 'chrome' }); } catch { browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); } }
  for (const [w, h] of [[1512, 900], [1024, 768], [1366, 768]]) for (const tema of ['light', 'dark']) {
    const tag = `${w}-${tema}`, full = tag === '1512-light';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: tema, reducedMotion: 'reduce' }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(t => { try { localStorage.setItem('ao.theme', t); localStorage.setItem('ao.onboarded', '1'); } catch {} }, tema === 'dark' ? 'dark' : 'light');
    await page.goto(base + '/'); await page.waitForTimeout(1500);
    await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('k'); await page.waitForSelector('#ctOv .ct-mode', { state: 'visible' }); await page.waitForTimeout(500);
    await page.click('#ctNew'); await page.waitForTimeout(300);
    const menu0 = await page.$('.ct-newmenu:not([hidden]) button'); if (menu0) { await menu0.click(); await page.waitForTimeout(300); }
    await page.waitForSelector('.ct-panel:not([hidden]) .pz-comp', { timeout: 5000 });
    const P = '.ct-panel:not([hidden]) ';
    const F = '.pz-float ', main = P + '.pz-ta.pz-main';
    const flotante = async sel => { await page.click(sel); await page.waitForSelector('.pz-float'); };
    // 1. las redes con su formato, en una ventanita que sale de su propio botón
    const formato = red => page.textContent(`${P}[data-red="${red}"] small`);
    step(/post/i.test(await formato('instagram')) && /post/i.test(await formato('facebook')), `${tag}: cada red con su formato`);
    await flotante(P + '[data-red="instagram"]');
    step(/Sin Meta conectada: saldrá por la cuenta de Ajustes/.test(await page.textContent('.pz-float')), `${tag}: sin Meta, lo dice en la red`);
    const fila = await page.evaluate(() => [...document.querySelectorAll('.pz-float .pz-fm')].at(-1).textContent);
    step(/No publicar en Instagram/.test(fila), `${tag}: quitar la red va de último`);
    await page.click(F + '[data-fx="fmt:reel"]'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    step(/reel/i.test(await formato('instagram')) && /post/i.test(await formato('facebook')), `${tag}: reel en Instagram y post en Facebook, cada uno el suyo`);
    step(await page.evaluate(() => !document.querySelector('.ct-panel').hidden), `${tag}: Escape cierra la ventanita, no la publicación`);
    // 2. los archivos: Importar ofrece dos caminos y en la computadora nunca dice «Cámara»
    await flotante(P + '[data-a="importar"]'); const imp = await page.textContent('.pz-float');
    step(/Del Estudio/.test(imp) && /Importar/.test(imp) && !/c[áa]mara/i.test(imp), `${tag}: Importar ofrece «Del Estudio» e «Importar», sin «Cámara»`);
    await page.click(F + '[data-fx="estudio"]'); await page.waitForSelector('.ct-pick .ct-pk', { timeout: 5000 });
    await page.click('.ct-pick .ct-pk >> nth=0'); await page.click('.ct-pick .ct-pk >> nth=1'); await page.click('.ct-pick [data-a="ok"]'); await page.waitForTimeout(500);
    const orden = () => page.evaluate(() => [...document.querySelectorAll('.pz-m')].map(m => m.title.split(' ')[1]).join(','));
    const orden0 = await orden(); step(orden0.split(',').length === 2, `${tag}: dos archivos puestos (${orden0})`);
    // 3. un reel lleva música y portada en Instagram; un post, no
    const detalles = await page.textContent(P + '.pz-dets');
    step(/Música/.test(detalles) && /Portada/.test(detalles) && /Ubicación/.test(detalles) && /Etiquetar personas/.test(detalles) && /Colaboradores/.test(detalles), `${tag}: los cinco detalles de Instagram a la vista`);
    await page.screenshot({ path: path.join(OUT, `${tag}-editor.png`) });
    if (full) {
      await page.dragAndDrop(P + '.pz-m >> nth=1', P + '.pz-m >> nth=0'); await page.waitForTimeout(400); const orden1 = await orden();
      step(orden0.split(',').reverse().join(',') === orden1, `${tag}: arrastrar cambia el orden (${orden0} → ${orden1})`);
      // 4. escribir: texto, emoji, hashtags
      await page.fill(main, 'Examen visual gratis en octubre.'); await page.waitForTimeout(200);
      await page.click(P + '[data-pop="emoji"]'); await page.click(P + '.pz-emo button >> nth=0'); await page.waitForTimeout(200);
      step(/octubre\.😊$/.test(await page.inputValue(main)), `${tag}: el emoji entra donde estaba el cursor`);
      await page.click(P + '[data-pop="hash"]'); await page.waitForSelector(P + '[data-tag]', { timeout: 4000 }); await page.click(P + '[data-tag="#optica"]'); await page.waitForTimeout(300);
      step((await page.inputValue(P + '[data-f="hashtags"]')).includes('#optica'), `${tag}: un clic pone un hashtag de los que más usas`);
      // 5. un texto para cada red (Más opciones)
      await flotante(P + '[data-a="opciones"]'); await page.click(F + '[data-a="por-red"]'); await page.waitForTimeout(300);
      await page.click(P + '[data-ttab="facebook"]'); await page.waitForTimeout(200); await page.fill(P + '.pz-ta[data-f="textoFacebook"]', 'En Facebook: agenda tu examen gratis.'); await page.waitForTimeout(300);
      step(/texto propio/.test(await page.getAttribute(P + '[data-ttab="facebook"]', 'aria-label')), `${tag}: la pestaña de Facebook dice que lleva su texto`);
      await page.click(P + '[data-ttab=""]'); await page.waitForTimeout(200);
      // 6. «Mejorar» propone y tú decides
      await page.click(P + '[data-pop="mejorar"]'); await page.click(P + '[data-pide="Más corto"]'); await page.waitForSelector(P + '.pz-prop', { timeout: 8000 });
      const pedido = pedidos.find(q => /mejores el TEXTO/.test(JSON.stringify(q.system || '')));
      step(!!pedido && /Más corto/.test(JSON.stringify(pedido.messages)), `${tag}: «Mejorar» manda lo que pides`);
      step(/Examen visual/.test(await page.inputValue(main)), `${tag}: la propuesta no toca tu texto hasta que la aceptas`);
      await page.click(P + '[data-a="usar-prop"]'); await page.waitForTimeout(300);
      step((await page.inputValue(main)).startsWith('Tu examen visual, gratis todo octubre'), `${tag}: «Usar este texto» lo pone`);
      // 7. el pie avisa que un reel necesita video; se vuelve carrusel desde la red
      step(/reel/i.test(await page.textContent(P + '.pz-foot')) || /problema/i.test(await page.textContent(P + '.pz-foot')), `${tag}: el pie dice qué falta`);
      await flotante(P + '[data-red="instagram"]'); await page.click(F + '[data-fx="fmt:carrusel"], .pz-float [data-fx="fmt:post"]'); await page.waitForTimeout(500); await page.keyboard.press('Escape');
      // 8. cuándo sale
      await page.click(P + '[data-a="cuando"]'); await page.waitForSelector(P + '.pz-cuando .pz-qd');
      await page.click(P + '.pz-cuando .pz-qd >> nth=1'); await page.click(P + '.pz-cuando [data-qh="18:00"]'); await page.waitForTimeout(400);
      step(/18:00/.test(await page.textContent(P + '[data-a="cuando"]')), `${tag}: el botón del pie dice cuándo sale`);
      // 9. vista previa y «Publicar ya», que pide otro clic
      await page.click(P + '[data-dev="pc"]'); await page.waitForTimeout(300);
      step(await page.evaluate(() => document.querySelector('.pz-preview').classList.contains('pv-pc')), `${tag}: la vista previa cambia a computadora`);
      await page.screenshot({ path: path.join(OUT, `${tag}-computadora.png`) }); await page.click(P + '[data-dev="tel"]'); await page.waitForTimeout(200);
      await page.click(P + '[data-a="menu"]'); await page.waitForSelector(P + '.pz-menu:not([hidden])'); await page.screenshot({ path: path.join(OUT, `${tag}-menu.png`) });
      await page.click(P + '[data-a="ya"]'); await page.waitForTimeout(150); step(/otra vez/i.test(await page.textContent(P + '[data-a="ya"]')), `${tag}: «Publicar ya» pide un segundo clic`);
      await page.click(P + '[data-a="ya"]'); await page.waitForTimeout(1200);
      const { piezas } = await api('GET', '/api/contenido?sin_fecha=1'), pz = piezas.find(x => x.estado === 'aprobada');
      const falta = pz ? new Date(`${pz.fecha}T${pz.hora}:00`).getTime() - Date.now() : 0;
      step(pz && falta > 3 * 60e3 && falta < 7 * 60e3 && pz.textoFacebook && pz.medios.length === 2, `${tag}: queda aprobada para dentro de unos minutos, con su texto de Facebook y sus dos archivos`);
    }
    const r = await medir(page);
    step(r.small?.length === 0, `${tag}: los controles miden 24 px o más${r.small?.length ? ': ' + r.small.slice(0, 4).join(' | ') : ''}`);
    step(r.tiny?.length === 0, `${tag}: ningún texto baja de 10,5 px${r.tiny?.length ? ': ' + r.tiny.slice(0, 4).join(' | ') : ''}`);
    step(!r.hscroll, `${tag}: la página no se desplaza a lo ancho`);
    if (process.env.AO_AXE && full) {
      await page.addScriptTag({ path: process.env.AO_AXE });
      const v = await page.evaluate(async () => (await window.axe.run(document.querySelector('.ct-panel'), { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(x => `${x.id} (${x.nodes.length})`));
      step(!v.length, `${tag}: axe sin fallos en el panel${v.length ? ': ' + v.join(', ') : ''}`);
    }
    await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    step(!errs.length, `${tag}: sin errores de la página${errs.length ? ': ' + errs[0] : ''}`);
    await ctx.close();
  }
  // la cuenta de cada red, en la demo (file://), que trae dos marcas y un Instagram sin página; con Dimitri abierto y sin él
  for (const [w, h, tema, dimitri] of [[1512, 900, 'light', false], [1366, 768, 'dark', true]]) {
    const tag = `demo-${w}-${tema}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: tema, reducedMotion: 'reduce' }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(t => { try { localStorage.setItem('ao.theme', t); localStorage.setItem('ao.onboarded', '1'); } catch {} }, tema);
    await page.goto(pathToFileURL(path.join(ROOT, 'dist', 'command-centre-v2.html')).href); await page.waitForTimeout(1500);
    await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('k'); await page.waitForSelector('#ctOv .ct-mode', { state: 'visible' }); await page.waitForTimeout(500);
    if (dimitri) { await page.keyboard.press('s'); await page.waitForTimeout(800); await page.evaluate(() => document.activeElement?.blur()); }
    await page.click('#ctNew'); await page.waitForTimeout(300);
    const m0 = await page.$('.ct-newmenu:not([hidden]) button'); if (m0) { await m0.click(); await page.waitForTimeout(300); }
    const P = '.ct-panel:not([hidden]) '; await page.waitForSelector(P + '[data-red="instagram"]', { timeout: 8000 });
    await page.click(P + '[data-red="instagram"]'); await page.waitForSelector('.pz-float [data-fx^="cta:"]', { timeout: 4000 });
    const ops = await page.evaluate(() => [...document.querySelectorAll('.pz-float [data-fx^="cta:"]')].map(e => ({ t: e.textContent, on: e.getAttribute('aria-checked') === 'true', off: e.getAttribute('aria-disabled') === 'true' })));
    step(ops.length === 3 && /@pana\.claw/.test(ops.find(o => o.on)?.t || '') && /página/.test(ops.find(o => o.off)?.t || ''), `${tag}: las tres cuentas; la que no puede publicar lo dice (${ops.map(o => o.t).join(' | ')})`);
    await page.click('.pz-float .pz-fm:has-text("@bukoflow")'); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    step(/bukoflow/.test(await page.textContent(P + '.pz-preview')) && /bukoflow/.test(await page.textContent(P + '[data-red="instagram"]')), `${tag}: el botón y la vista previa salen con @bukoflow`);
    await page.screenshot({ path: path.join(OUT, `${tag}-publicar.png`) });
    const r = await medir(page);
    step(r.small?.length === 0, `${tag}: los controles miden 24 px o más ${(r.small || []).slice(0, 4).join(' | ')}`); step(r.tiny?.length === 0, `${tag}: ningún texto baja de 10,5 px ${(r.tiny || []).slice(0, 4).join(' | ')}`);
    step(!r.hscroll && !errs.length, `${tag}: sin desbordes ni errores ${errs[0] || ''}`); await ctx.close();
  }
} catch (e) { fails++; console.log('✗ ' + e.message.split('\n')[0]); }
finally { await browser?.close(); srv.kill(); claude.close(); fs.rmSync(dir, { recursive: true, force: true }); }
console.log(fails ? `✗ ${fails} paso(s) fallaron · capturas en ${path.relative(ROOT, OUT)}` : `✓ todo bien · capturas en ${path.relative(ROOT, OUT)}`);
if (fails && process.env.AO_LOG) console.log(log.slice(-3000));
process.exit(fails ? 1 : 0);
