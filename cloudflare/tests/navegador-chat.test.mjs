// C1: el chat interno en un navegador de verdad, contra el Worker real (D1 en memoria). Apagado no pinta nada; encendido: lista, no leídos, hilo, escapado, enviar, directos, canales, silenciar,
// privacidad (un administrador no ve el canal privado ajeno), quien solo lee no escribe, y el teléfono a pantalla completa sin desborde. Se salta si no hay Chromium.
// 1 ene 2027 (pedido del dueño: «bonito, instantáneo y fluido», «no me permite ver el chat»): botón propio en la barra, envío al instante, el panel se pinta
// por partes, memoria de conversaciones solo en la página y la piel nueva (nube-chat.css). El hilo vive en nube-chat-hilo.js: nube-chat.js trae los dos.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { manejar } from '../worker/lib/rutas.js';
import { abrirSesion } from '../worker/lib/sesion.js';
import { guardarConfig } from '../worker/lib/chat/chat.js';
import { SALTAR as SIN_D1, crearD1, sembrar, envDePrueba } from './d1-memoria.mjs';

let chromium = null;
for (const base of [import.meta.url, 'file:///opt/node22/lib/node_modules/']) { try { ({ chromium } = createRequire(base)('playwright')); break; } catch { /* siguiente */ } }
const SALTAR = SIN_D1 || (chromium ? false : 'Playwright no está instalado');
const leer = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
let nav;
before(async () => { if (!SALTAR) nav = await chromium.launch().catch(() => null); });
after(async () => { await nav?.close(); });
const SHIM = (rol) => `window.AO_NUBE = { esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), yo: () => ({ rol: '${rol}' }), aviso() {}, estadoChat(e) { window.__chat = e; },
  api: async (ruta, { metodo = 'GET', cuerpo } = {}) => { const r = await fetch(ruta, { method: metodo, headers: { 'content-type': 'application/json' }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'falló'); return d; } };`;

async function mundo() {
  const d1 = crearD1(), c = await sembrar(d1, { email: 'ana@panaclaw.test' }), env = envDePrueba(d1);
  const nueva = (email, rol, nombre) => { const id = crypto.randomUUID(); d1._db.prepare("insert into users (id,email,rol,password_hash,salt) values (?,?,?,'x','x')").run(id, email, rol); d1._db.prepare('insert into perfiles (user_id, nombre) values (?,?)').run(id, nombre); return id; };
  const ana = d1._db.prepare('select id from users where email = ?').get(c.email).id; d1._db.prepare('insert into perfiles (user_id, nombre) values (?,?)').run(ana, 'Ana');
  return { d1, env, ana, beto: nueva('beto@panaclaw.test', 'editor', 'Beto'), carla: nueva('carla@panaclaw.test', 'lectura', 'Carla'), dani: nueva('dani@panaclaw.test', 'editor', 'Dani') };
}
async function pagina(o, quien, rol, opciones = {}) {
  const { ancho = 1280, activo = true, lento = 0, falla = false, reducido = false, cuerpo = '<main>oficina</main>', clase = '', oscuro = false, tactil = false } = opciones;
  if (activo) await guardarConfig(o.d1, { activo: true });
  const cookie = `__Host-sesion=${await abrirSesion(o.d1, quien)}`, errores = [], peticiones = [], ajuste = { lento, falla, lentoGet: 0 };
  const ctx = await nav.newContext({ viewport: { width: ancho, height: 800 }, ...(reducido ? { reducedMotion: 'reduce' } : {}), ...(tactil ? { hasTouch: true, isMobile: true } : {}) }), p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  const TEMA = oscuro ? '--ink:#F7F7F6;--cream:#1A1C1F;--hairline:#3A3D42;--grey:#A7ACB2;--focus:#F7F7F6' : '--ink:#111;--cream:#fff;--hairline:#ddd;--grey:#555;--focus:#06c';
  await p.route('https://oficina.test/**', async (r) => {
    const req = r.request(), u = new URL(req.url());
    const CABEZA = '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
    if (u.pathname === '/') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: `${CABEZA}<style>:root{${TEMA}}body{background:var(--cream);color:var(--ink)}${leer('nube.css')}</style></head><body class="${clase}${oscuro ? ' dark' : ''}">${cuerpo}</body></html>` });
    if (u.pathname === '/shim.js') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: SHIM(rol) });
    if (/^\/nube-chat(-hilo)?\.js$/.test(u.pathname)) return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: leer(u.pathname.slice(1)) });
    if (u.pathname === '/nube-chat.css') return r.fulfill({ status: 200, headers: { 'content-type': 'text/css' }, body: leer('nube-chat.css') });
    const esMensajes = /\/mensajes$/.test(u.pathname);
    if (ajuste.lento && req.method() === 'POST' && esMensajes) await new Promise((r) => setTimeout(r, ajuste.lento));
    if (ajuste.lentoGet && req.method() === 'GET' && esMensajes) await new Promise((r) => setTimeout(r, ajuste.lentoGet));
    peticiones.push(req.method() + ' ' + u.pathname);
    if (ajuste.falla && req.method() === 'POST' && esMensajes) return r.fulfill({ status: 500, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'sin red de mentira' }) });
    const resp = await manejar(new Request(u.href, { method: req.method(), headers: { 'content-type': 'application/json', cookie }, body: req.postData() || undefined }), o.env);
    return r.fulfill({ status: resp.status, headers: { 'content-type': 'application/json' }, body: await resp.text() });
  });
  await p.goto('https://oficina.test/'); await p.addScriptTag({ url: '/shim.js' }); await p.addScriptTag({ url: '/nube-chat.js' });
  await p.waitForFunction(() => !!window.AO_NUBE.chatHilo && [...document.styleSheets].some((h) => /nube-chat\.css/.test(h.href || '')));
  return { p, ctx, errores, peticiones, ajuste };
}
const llamar = async (o, quien, ruta, metodo = 'GET', cuerpo) => { const r = await manejar(new Request(`https://oficina.test${ruta}`, { method: metodo, headers: { cookie: `__Host-sesion=${await abrirSesion(o.d1, quien)}`, 'content-type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }), o.env); return { status: r.status, j: await r.json().catch(() => null) }; };
const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test('apagado: no hay botón de chat', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); const { p, ctx, errores } = await pagina(o, o.beto, 'editor', { activo: false });
  await p.waitForTimeout(500); assert.equal(await p.locator('#nbChatBtn').count(), 0); assert.deepEqual(errores, []); await ctx.close();
});

test('lista, no leídos, hilo con el texto escapado, enviar con Enter, directo, canal nuevo y silenciar', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const dir = (await llamar(o, o.dani, '/api/chat/directo', 'POST', { con: o.beto })).j.id; await llamar(o, o.dani, `/api/chat/canales/${dir}/mensajes`, 'POST', { cuerpo: 'te escribo aparte' });
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: '<img src=x onerror=window.__xss=1> hola https://ejemplo.test/a' });
  const { p, ctx, errores } = await pagina(o, o.beto, 'editor');
  await p.waitForSelector('#nbChatBtn .ch-n'); assert.match(await p.getAttribute('#nbChatBtn', 'aria-label'), /2 sin leer/);
  await p.click('#nbChatBtn'); await p.waitForSelector('.ch-fila');
  // en la computadora no queda un hueco: se abre sola la conversación con algo sin leer (la más reciente); la otra conserva su número
  assert.match(await p.textContent('.ch-fila'), /#general/); await p.waitForSelector('.ch-m'); assert.equal(await p.locator('.ch-elige').count(), 0, '«Elige una conversación» ya no existe');
  assert.equal((await p.textContent('#ch-directos .ch-bad')).trim(), '1'); assert.match(await p.textContent('.ch-nuevos'), /Nuevos/);
  await p.click('.ch-fila'); await p.waitForSelector('.ch-m');
  assert.equal(await p.evaluate(() => window.__xss), undefined, 'el mensaje se escapa'); assert.match(await p.textContent('.ch-txt'), /<img src=x/); assert.equal(await p.getAttribute('.ch-txt a', 'rel'), 'noopener noreferrer');
  await p.fill('#ch-texto', 'Buen día, equipo'); await p.press('#ch-texto', 'Enter'); await p.waitForFunction(() => document.querySelectorAll('.ch-m').length === 2);
  assert.ok((await p.textContent('.ch-m.mio')).includes('Buen día, equipo'));
  await p.waitForFunction(() => !document.querySelector('#ch-canales .ch-bad'), null, { timeout: 5000 }); // lo leído deja de contar
  // directo
  await p.click('[data-a=x]'); await p.click('#nbChatBtn'); await p.click('[data-a=nuevo]'); await p.waitForSelector('.ch-der [data-a=directo]');
  await p.click('.ch-der [data-a=directo]'); await p.waitForFunction(() => /Ana|Carla|Dani/.test(document.querySelector('.ch-der .ch-cab h2')?.textContent || '')); await p.waitForSelector('#ch-texto');
  // canal nuevo privado con Dani
  await p.click('[data-a=nuevo]'); await p.click('[data-k=canal]'); await p.fill('#ch-nom', 'Equipo Secreto'); await p.check('#ch-priv'); await p.locator('input[name=m]').first().check();
  await p.click('.ch-nuevo [type=submit]'); await p.waitForFunction(() => /Equipo Secreto/.test(document.querySelector('.ch-der .ch-cab h2')?.textContent || ''));
  await p.click('[data-a=silenciar]'); await p.waitForFunction(() => document.querySelector('[data-a=silenciar]')?.getAttribute('aria-pressed') === 'true');
  assert.deepEqual(errores, []); await ctx.close();
});

test('privacidad: un administrador no ve (ni en el DOM) el canal privado ajeno ni un directo ajeno; quien solo lee no tiene caja de escribir', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const priv = (await llamar(o, o.beto, '/api/chat/canales', 'POST', { nombre: 'Despidos Reservados', privado: true, miembros: [o.dani] })).j.id;
  await llamar(o, o.beto, `/api/chat/canales/${priv}/mensajes`, 'POST', { cuerpo: 'secreto-absoluto' });
  const dir = (await llamar(o, o.beto, '/api/chat/directo', 'POST', { con: o.dani })).j.id; await llamar(o, o.beto, `/api/chat/canales/${dir}/mensajes`, 'POST', { cuerpo: 'directo-secreto' });
  const adm = await pagina(o, o.ana, 'admin'); await adm.p.click('#nbChatBtn'); await adm.p.waitForSelector('.ch-fila');
  const html = await adm.p.content(); assert.ok(!html.includes('Despidos Reservados') && !html.includes('secreto-absoluto') && !html.includes('directo-secreto'), 'nada del privado en la página de un administrador');
  await adm.ctx.close();
  const lee = await pagina(o, o.carla, 'lectura'); await lee.p.click('#nbChatBtn'); await lee.p.click('.ch-fila'); await lee.p.waitForSelector('.ch-solo');
  assert.equal(await lee.p.locator('#ch-texto').count(), 0); await lee.ctx.close();
});

// 31 oct 2026, el dueño: «la burbuja del chat se ve horrible, está puesta al azar y se superpone encima de otras cosas»: el botón no flota.
// 1 ene 2027, el dueño: «no me permite ver el chat»: en la computadora tiene SU botón en la barra, siempre a la vista (fuera de «<»), con su número;
// en el teléfono va en la cabecera, junto a la lupa. Esto lo vigila.
const DOCK = '<div id="topbar" data-shell><div id="topdock" class="plegado" role="toolbar" aria-label="Herramientas" style="display:flex"><button id="topPlegar" class="tb-ic" type="button">&gt;</button>'
  + '<button id="topStudio" class="tb-ic" type="button">E</button><button id="topDimitri" class="tb-ic" type="button">D</button></div>'
  + '<div id="nubeBarra"><button id="nubeYo" type="button">A</button></div></div><main>oficina</main>';
const PLEGADO = '<style>@media (min-width: 441px) { #topdock.plegado > :not(#topPlegar, #topDimitri, #topSettings) { display: none !important; } }</style>'; // la regla de src/css/dock.css
const foto = (n) => `<button type="button" class="mv-foto${n ? ' mv-yo' : ''}" style="width:44px;height:44px;flex:none;padding:0;border:0">${n ? 'A<b class="mv-num">3</b>' : 'B'}</button>`;
const CABECERA = '<div id="mvRoot" data-shell><header class="mv-bar" style="display:flex;justify-content:space-between;align-items:center;padding:0 14px"><h1 class="mv-titulo" style="margin:0;font-size:18px">Oficina</h1>'
  + '<div class="mv-bar-der" style="display:flex;flex:none"><span class="mv-acc" id="mvAcc"></span><button type="button" class="mv-ic mv-buscar" style="width:44px;height:44px;flex:none;padding:0;border:0" aria-label="Buscar en la oficina">L</button>'
  + `<button type="button" class="mv-ic" id="nbCampana" style="width:44px;height:44px;flex:none;padding:0;border:0">C</button><span class="mv-yo-grupo" style="display:flex">${foto(0)}${foto(1)}</span></div></header><main class="mv-main"></main></div>`;

test('el chat tiene su botón: en la computadora en la barra, fuera de «<» y con su número; en el teléfono, junto a la lupa', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'hay algo sin leer' });
  { const { p, ctx, errores } = await pagina(o, o.ana, 'admin', { cuerpo: PLEGADO + DOCK });
    await p.waitForSelector('#topdock > #nbChatBtn .ch-n');
    assert.equal(await p.$eval('#nbChatBtn', (b) => b.nextElementSibling?.id), 'topDimitri', 'justo antes de Dimitri');
    assert.equal(await p.$eval('#nbChatBtn', (b) => b.classList.contains('tb-ic') && b.classList.contains('nt-en-dock')), true);
    assert.equal(await p.isVisible('#nbChatBtn'), true, 'con la barra recogida sigue a la vista'); assert.equal(await p.isVisible('#topStudio'), false, 'lo demás sí se guarda');
    assert.match(await p.getAttribute('#nbChatBtn', 'aria-label'), /Chat del equipo: 1 sin leer/);
    assert.deepEqual(await p.evaluate(() => [window.__chat.activo, window.__chat.total, window.__chat.boton]), [true, 1, true], 'la foto sabe que el número va en el botón');
    // si la campana se mete entre el botón y Dimitri (nube-notas.js lo hace), nadie se vuelve a mover y a la vista quedan campana · chat · Dimitri
    await p.evaluate(() => { const c = document.createElement('button'); c.id = 'nbCampana'; c.className = 'tb-ic'; c.textContent = 'C'; const d = document.getElementById('topDimitri'); d.parentNode.insertBefore(c, d); d.parentNode.classList.remove('plegado'); window.AO_NUBE.chat.recargar(); });
    await p.waitForTimeout(300); assert.deepEqual(await p.$$eval('#topdock > *', (l) => l.map((x) => x.id)), ['topPlegar', 'topStudio', 'nbChatBtn', 'nbCampana', 'topDimitri']);
    const x = await p.$$eval('#nbCampana, #nbChatBtn, #topDimitri', (l) => Object.fromEntries(l.map((e) => [e.id, e.getBoundingClientRect().left])));
    assert.ok(x.nbCampana < x.nbChatBtn && x.nbChatBtn < x.topDimitri, JSON.stringify(x));
    await p.click('#nbChatBtn'); await p.waitForSelector('#nbChat'); assert.equal(await p.getAttribute('#nbChatBtn', 'aria-expanded'), 'true');
    await p.keyboard.press('Escape'); await p.waitForSelector('#nbChat', { state: 'detached' }); await p.waitForFunction(() => document.activeElement?.id === 'nbChatBtn'); // el foco vuelve al botón
    // a 440 px o menos no se pinta (queda la fila «Chat» del «⋯») y el número vuelve a la foto
    await p.setViewportSize({ width: 430, height: 800 }); await p.waitForFunction(() => !document.getElementById('nbChatBtn') && window.__chat.boton === false);
    assert.deepEqual(errores, []); await ctx.close(); }
  // teléfono: en la cabecera, JUSTO antes de la lupa, a 320, 360 y 390 px
  for (const ancho of [390, 360, 320]) {
    const { p, ctx, errores } = await pagina(o, o.ana, 'admin', { ancho, cuerpo: CABECERA, clase: 'movil' });
    await p.waitForSelector('.mv-bar-der #nbChatBtn');
    assert.equal(await p.$eval('#nbChatBtn', (b) => b.nextElementSibling?.classList.contains('mv-buscar')), true, 'no quedó junto a la lupa');
    assert.equal(await p.$eval('#nbChatBtn', (b) => b.classList.contains('mv-ic')), true);
    const r = await p.$eval('#nbChatBtn', (b) => { const x = b.getBoundingClientRect(); return { w: x.width, h: x.height, l: x.left, d: x.right }; });
    assert.ok(r.w >= 44 && r.h >= 44, `objetivo táctil de 44 px a ${ancho}: salió ${r.w}x${r.h}`); assert.ok(r.l >= 0 && r.d <= ancho, `cabe en la cabecera a ${ancho}`);
    assert.equal(await sinDesborde(p), true, `sin desborde a ${ancho}`);
    assert.equal(await p.isVisible('.mv-buscar'), true); assert.equal(await p.isVisible('#nbCampana'), true); assert.equal(await p.isVisible('.mv-yo .mv-num'), false, 'el número va en el botón, no en la foto');
    assert.equal(await p.isVisible('.mv-foto:not(.mv-yo)'), ancho > 340, 'a 340 px o menos ceden las fotos de los demás');
    // y no se monta encima de nada: lo que hay bajo su centro es él mismo
    assert.equal(await p.$eval('#nbChatBtn', (b) => { const x = b.getBoundingClientRect(); return document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2)?.closest('#nbChatBtn') ? 'el' : 'otro'; }), 'el');
    assert.deepEqual(errores, []); await ctx.close();
  }
});

test('teléfono (390 px): pantalla completa, lista → hilo → atrás, sin desborde, campo de 16 px', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const { p, ctx, errores } = await pagina(o, o.beto, 'editor', { ancho: 390 });
  await p.click('#nbChatBtn'); await p.waitForSelector('.ch-fila'); assert.equal(await sinDesborde(p), true);
  const caja = await p.evaluate(() => { const r = document.getElementById('nbChat').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }); assert.equal(caja[0], 390);
  await p.click('.ch-fila'); await p.waitForSelector('#ch-texto'); assert.equal(await p.locator('.ch-fila:visible').count(), 0, 'en el teléfono el hilo ocupa la pantalla');
  assert.ok((await p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('ch-texto')).fontSize))) >= 16); assert.equal(await sinDesborde(p), true);
  assert.ok((await p.evaluate(() => document.querySelector('[data-a=atras]').getBoundingClientRect().height)) >= 44);
  await p.click('[data-a=atras]'); await p.waitForSelector('.ch-fila'); await p.keyboard.press('Escape'); await p.waitForSelector('#nbChat', { state: 'detached' });
  assert.deepEqual(errores, []); await ctx.close();
});

const visible = (p) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

test('dos Enter seguidos mandan UN mensaje (el segundo encuentra la caja vacía)', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const { p, ctx } = await pagina(o, o.beto, 'editor', { lento: 400 });
  await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('#ch-texto');
  await p.fill('#ch-texto', 'una sola vez'); await p.press('#ch-texto', 'Enter'); await p.press('#ch-texto', 'Enter');
  await p.waitForFunction(() => document.querySelectorAll('.ch-m.mio').length === 1 && !document.querySelector('.ch-pend'));
  assert.equal(o.d1._db.prepare("select count(*) n from chat_mensajes where cuerpo = 'una sola vez'").get().n, 1);
  await ctx.close();
});

test('lo que otra persona edita o borra se ve al actualizar (no solo un mensaje nuevo)', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const m = (await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'primero' })).j.mensaje.id; await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'segundo' });
  const { p, ctx } = await pagina(o, o.beto, 'editor'); await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('.ch-m');
  await llamar(o, o.dani, `/api/chat/mensajes/${m}`, 'PATCH', { cuerpo: 'primero corregido' }); await visible(p);
  await p.waitForFunction(() => /primero corregido/.test(document.getElementById('ch-hilo').textContent));
  await llamar(o, o.dani, `/api/chat/mensajes/${m}`, 'DELETE'); await visible(p);
  await p.waitForFunction(() => /Mensaje borrado/.test(document.getElementById('ch-hilo').textContent) && !/primero corregido/.test(document.getElementById('ch-hilo').textContent));
  await ctx.close();
});

test('accesibilidad: región en vivo sin el texto, foco al abrir y tras repintar (con lo escrito y el cursor), Escape solo si el foco es del chat', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const { p, ctx } = await pagina(o, o.beto, 'editor');
  await p.evaluate(() => { const i = document.createElement('input'); i.id = 'otro'; document.body.appendChild(i); });
  await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('#ch-texto');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'ch-texto', 'al abrir un canal el foco va a la caja');
  await p.fill('#ch-texto', 'borrador a medias'); await p.evaluate(() => document.getElementById('ch-texto').setSelectionRange(3, 7));
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'texto-privado-del-mensaje' }); await visible(p);
  await p.waitForFunction(() => /texto-privado/.test(document.getElementById('ch-hilo').textContent));
  assert.deepEqual(await p.evaluate(() => { const t = document.getElementById('ch-texto'); return [document.activeElement.id, t.value, t.selectionStart, t.selectionEnd]; }), ['ch-texto', 'borrador a medias', 3, 7]);
  await p.waitForFunction(() => /mensaje nuevo/.test(document.querySelector('[role=status][aria-live=polite]').textContent));
  const vivo = await p.evaluate(() => document.querySelector('[role=status][aria-live=polite]').textContent); assert.match(vivo, /1 mensaje nuevo en #general/); assert.ok(!vivo.includes('texto-privado'), 'se anuncia que hay algo, no el texto');
  assert.equal(await p.evaluate(() => !!document.querySelector('[role=alert]')), true);
  await p.focus('#otro'); await p.keyboard.press('Escape'); assert.equal(await p.locator('#nbChat').count(), 1, 'otra ventana tiene el foco: el chat no se cierra');
  await p.focus('#ch-texto'); await p.keyboard.press('Escape'); await p.waitForSelector('#nbChat', { state: 'detached' });
  await ctx.close();
});

test('solo lectura: no pide la lista de cuentas ni ofrece «+ Nuevo»; el servidor tampoco se la da', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const { p, ctx, peticiones } = await pagina(o, o.carla, 'lectura'); await p.click('#nbChatBtn'); await p.waitForSelector('.ch-fila');
  assert.equal(await p.locator('[data-a=nuevo]').count(), 0); assert.ok(!peticiones.some((x) => /\/api\/chat\/personas/.test(x)));
  assert.deepEqual((await llamar(o, o.carla, '/api/chat/personas')).j, { personas: [] }); await ctx.close();
});

test('teléfono: las casillas de «añadir gente» miden 44 px aunque la página no tenga body.movil', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const { p, ctx } = await pagina(o, o.beto, 'editor', { ancho: 390 }); await p.click('#nbChatBtn'); await p.click('[data-a=nuevo]'); await p.click('[data-k=canal]'); await p.waitForSelector('input[name=m]');
  assert.ok((await p.evaluate(() => document.querySelector('.ch-nuevo fieldset .ch-chk').getBoundingClientRect().height)) >= 44); await ctx.close();
});

test('editar y borrar son en el propio mensaje (sin ventanas del navegador); y «Cargar mensajes anteriores» trae el resto', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const ahora = Date.now(); for (let i = 1; i <= 60; i++) o.d1._db.prepare("insert into chat_mensajes (canal_id, user_id, cuerpo, creado_at) values ('general', ?, ?, ?)").run(o.dani, 'viejo ' + i, ahora - (100 - i) * 1000);
  await llamar(o, o.beto, '/api/chat/resumen');
  const { p, ctx } = await pagina(o, o.beto, 'editor'); let dialogos = 0; p.on('dialog', (d) => { dialogos++; d.dismiss(); });
  await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('.ch-m');
  assert.equal(await p.locator('.ch-m').count(), 50); await p.click('[data-a=viejos]'); await p.waitForFunction(() => document.querySelectorAll('.ch-m').length === 60);
  await p.fill('#ch-texto', 'mío'); await p.press('#ch-texto', 'Enter'); await p.waitForSelector('.ch-m.mio');
  await p.click('.ch-m.mio [data-a=editar]'); await p.fill('#ch-ed', 'mío editado'); await p.click('.ch-edit [type=submit]'); await p.waitForFunction(() => /mío editado/.test(document.querySelector('.ch-m.mio').textContent));
  await p.click('.ch-m.mio [data-a=borrar]'); await p.click('[data-a=borrar-si]'); await p.waitForFunction(() => !document.querySelector('.ch-m.mio'));
  assert.equal(dialogos, 0, 'ni prompt ni confirm'); await ctx.close();
});

const sembrarViejos = (o, n, quien) => { const ahora = Date.now(); for (let i = 1; i <= n; i++) o.d1._db.prepare("insert into chat_mensajes (canal_id, user_id, cuerpo, creado_at) values ('general', ?, ?, ?)").run(quien, 'mensaje número ' + i, ahora - (n + 10 - i) * 1000); };

test('scroll: quien lee más arriba se queda donde estaba al llegar algo nuevo; «cargar anteriores» no se repite ni salta', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true }); sembrarViejos(o, 70, o.dani);
  const { p, ctx } = await pagina(o, o.beto, 'editor'); await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('.ch-m');
  await p.evaluate(() => { const h = document.getElementById('ch-hilo'); h.scrollTop = 120; });
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'llegó algo' }); await visible(p);
  await p.waitForFunction(() => /llegó algo/.test(document.getElementById('ch-hilo').textContent));
  const top = await p.evaluate(() => document.getElementById('ch-hilo').scrollTop); assert.ok(top > 60 && top < 200, `se queda arriba (${top})`);
  // cargar anteriores: doble clic rápido, sin duplicados y anclado
  await p.evaluate(() => { document.getElementById('ch-hilo').scrollTop = 0; });
  const antes = await p.evaluate(() => document.querySelector('.ch-m').textContent);
  await p.evaluate(() => { const b = document.querySelector('[data-a=viejos]'); b.click(); b.click(); });
  await p.waitForFunction(() => document.querySelectorAll('.ch-m').length > 50);
  const ids = await p.evaluate(() => [...document.querySelectorAll('.ch-m[data-m]')].map((x) => x.dataset.m)); assert.equal(new Set(ids).size, ids.length, 'sin mensajes repetidos');
  assert.ok((await p.evaluate(() => document.getElementById('ch-hilo').scrollTop)) > 0, 'anclado al mismo mensaje, no al principio'); void antes;
  // al final del hilo y la caja crece a tres líneas: lo último sigue a la vista (la caja no lo tapa)
  await p.evaluate(() => { const h = document.getElementById('ch-hilo'); h.scrollTop = h.scrollHeight; });
  await p.fill('#ch-texto', 'uno\ndos\ntres');
  const falta = await p.evaluate(() => { const h = document.getElementById('ch-hilo'); return h.scrollHeight - h.scrollTop - h.clientHeight; });
  assert.ok(falta < 2, `sigue al final al crecer la caja (faltan ${falta} px)`);
  await ctx.close();
});

test('envío al instante: con el servidor lento el mensaje ya está en el hilo («Enviando…») y la caja vacía; al contestar es el mismo nodo', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const { p, ctx, errores, peticiones } = await pagina(o, o.beto, 'editor', { lento: 2000 }); await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('#ch-texto');
  await p.fill('#ch-texto', 'sale al instante');
  const ms = await p.evaluate(async () => {
    const t0 = performance.now(); document.querySelector('.ch-form').requestSubmit();
    while (!/sale al instante/.test(document.getElementById('ch-hilo').textContent) && performance.now() - t0 < 1500) await new Promise((r) => requestAnimationFrame(r));
    window.__nodo = document.querySelector('.ch-m.ch-pend'); return performance.now() - t0;
  });
  assert.ok(ms < 100, `tardó ${Math.round(ms)} ms en verse`);
  assert.match(await p.textContent('.ch-m.ch-pend'), /sale al instante.*Enviando…/s); assert.match(await p.getAttribute('.ch-m.ch-pend', 'data-m'), /^t\d+$/); assert.equal(await p.inputValue('#ch-texto'), '');
  assert.equal(await p.locator('.ch-m.ch-pend [data-a=editar]').count(), 0, 'lo que aún viaja no se edita');
  // se sigue escribiendo mientras viaja: sin candado, en cola y en orden
  await p.fill('#ch-texto', 'y este después'); await p.press('#ch-texto', 'Enter'); assert.equal(await p.locator('.ch-m.ch-pend').count(), 2);
  await p.waitForFunction(() => !document.querySelector('.ch-pend'), null, { timeout: 9000 });
  assert.equal(await p.evaluate(() => window.__nodo.isConnected && /^\d+$/.test(window.__nodo.dataset.m) && !/Enviando/.test(window.__nodo.textContent)), true, 'el provisional pasa a ser el real sin rehacerse');
  assert.deepEqual(o.d1._db.prepare("select cuerpo from chat_mensajes order by id").all().map((r) => r.cuerpo), ['sale al instante', 'y este después']);
  assert.equal(peticiones.filter((x) => /^POST .*\/mensajes$/.test(x)).length, 2); assert.equal(await p.locator('.ch-m.mio').count(), 2); assert.deepEqual(errores, []); await ctx.close();
});

test('si el envío falla: el mensaje se queda con «No se envió»; no se reintenta solo; «Reintentar» lo manda UNA vez y «Descartar» lo quita', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const { p, ctx, peticiones, ajuste } = await pagina(o, o.beto, 'editor', { falla: true }); await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('#ch-texto');
  const envios = () => peticiones.filter((x) => /^POST .*\/mensajes$/.test(x)).length;
  await p.fill('#ch-texto', 'primero'); await p.evaluate(() => { const f = document.querySelector('.ch-form'); f.requestSubmit(); const c = document.getElementById('ch-texto'); c.value = 'segundo mientras tanto'; c.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForSelector('.ch-m.ch-fallo'); assert.match(await p.textContent('.ch-m.ch-fallo'), /primero.*No se envió/s);
  assert.equal(await p.inputValue('#ch-texto'), 'segundo mientras tanto', 'lo que se escribió mientras viajaba no se pisa');
  await p.waitForFunction(() => /No se envió: sin red de mentira/.test(document.querySelector('[role=alert]').textContent)); assert.match(await p.textContent('#ch-msg'), /sin red de mentira/);
  await p.waitForTimeout(700); assert.equal(envios(), 1, 'nunca se reintenta solo');
  ajuste.falla = false; ajuste.lento = 300; await p.evaluate(() => { const b = document.querySelector('[data-a=reintentar]'); b.click(); document.querySelector('[data-a=reintentar]')?.click(); });
  await p.waitForFunction(() => document.querySelectorAll('.ch-m.mio').length === 1 && !document.querySelector('.ch-pend'));
  assert.equal(envios(), 2); assert.equal(o.d1._db.prepare("select count(*) n from chat_mensajes where cuerpo = 'primero'").get().n, 1, 'una sola vez');
  ajuste.falla = true; ajuste.lento = 0; await p.fill('#ch-texto', 'este no va'); await p.press('#ch-texto', 'Enter'); await p.waitForSelector('.ch-m.ch-fallo');
  await p.click('[data-a=descartar]'); await p.waitForFunction(() => !document.querySelector('.ch-fallo')); assert.equal(o.d1._db.prepare("select count(*) n from chat_mensajes where cuerpo = 'este no va'").get().n, 0);
  await ctx.close();
});

test('se pinta por partes: al llegar un mensaje ajeno la caja y los mensajes que ya estaban son LOS MISMOS nodos; seguidos del mismo autor, un solo nombre', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'uno' }); await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'dos' });
  const { p, ctx } = await pagina(o, o.beto, 'editor'); await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForFunction(() => document.querySelectorAll('.ch-m').length === 2);
  assert.equal(await p.locator('.ch-quien b').count(), 1, 'dos seguidos de Dani: un solo nombre'); assert.equal(await p.$eval('.ch-m.junto .ch-txt', (x) => /\d\d:\d\d/.test(x.title)), true, 'la hora del segundo va en el título');
  await p.fill('#ch-texto', 'a medias'); await p.evaluate(() => { const c = document.getElementById('ch-texto'); c.setSelectionRange(2, 5); window.__caja = c; window.__m = document.querySelector('.ch-m'); window.__izq = document.querySelector('.ch-fila'); });
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'tres' }); await visible(p); await p.waitForFunction(() => document.querySelectorAll('.ch-m').length === 3);
  assert.deepEqual(await p.evaluate(() => { const c = document.getElementById('ch-texto'); return [c === window.__caja, c.value, c.selectionStart, c.selectionEnd, document.querySelector('.ch-m') === window.__m, document.activeElement.id]; }), [true, 'a medias', 2, 5, true, 'ch-texto']);
  await p.waitForFunction(() => /Dani: tres|tres/.test(document.querySelector('.ch-fila .ch-prev').textContent)); assert.equal(await p.evaluate(() => document.querySelector('.ch-fila') === window.__izq), true, 'la fila de la lista tampoco se rehace');
  assert.equal(await p.locator('.ch-quien b').count(), 1); await ctx.close();
});

test('memoria: reabrir una conversación la pinta antes de que conteste la red; lo que deja de venir en el resumen se olvida; nada del chat en localStorage', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  const priv = (await llamar(o, o.dani, '/api/chat/canales', 'POST', { nombre: 'Obra Nueva', privado: true, miembros: [o.beto] })).j.id;
  await llamar(o, o.dani, `/api/chat/canales/${priv}/mensajes`, 'POST', { cuerpo: 'recuerdo-del-canal' }); await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'en-general' });
  const { p, ctx, ajuste } = await pagina(o, o.beto, 'editor'); await p.click('#nbChatBtn');
  const fila = (n) => `.ch-fila:has-text("${n}")`, hilo = () => p.textContent('#ch-hilo');
  await p.click(fila('Obra Nueva')); await p.waitForFunction(() => /recuerdo-del-canal/.test(document.getElementById('ch-hilo')?.textContent || ''));
  await p.click(fila('#general')); await p.waitForFunction(() => /en-general/.test(document.getElementById('ch-hilo').textContent));
  ajuste.lentoGet = 2500; await p.click(fila('Obra Nueva')); assert.match(await hilo(), /recuerdo-del-canal/, 'de memoria, sin esperar a la red'); assert.equal(await p.locator('.ch-fant').count(), 0);
  // cerrar y volver a abrir el panel: la memoria vive en la página
  await p.keyboard.press('Escape'); await p.waitForSelector('#nbChat', { state: 'detached' }); await p.click('#nbChatBtn'); await p.waitForSelector('#ch-hilo .ch-m', { timeout: 1500 });
  assert.match(await hilo(), /recuerdo-del-canal/, 'se abre sola la última, de memoria'); ajuste.lentoGet = 0;
  // Dani saca a Beto del canal: deja de venir en el resumen, se quita de la vista y su memoria se borra
  assert.equal(await p.evaluate((id) => window.AO_NUBE.chatHilo.recuerda(id), priv), true);
  assert.equal((await llamar(o, o.dani, `/api/chat/canales/${priv}/miembros`, 'DELETE', { userId: o.beto })).status, 200); await visible(p);
  await p.waitForFunction((id) => !window.AO_NUBE.chatHilo.recuerda(id) && !/Obra Nueva/.test(document.getElementById('nbChat').textContent), priv);
  assert.ok(!(await p.content()).includes('recuerdo-del-canal'), 'lo del canal perdido ya no está en la página');
  // vuelve a entrar: se pinta vacío (líneas fantasma) hasta que conteste la red, nunca lo recordado
  await llamar(o, o.dani, `/api/chat/canales/${priv}/miembros`, 'POST', { userId: o.beto }); ajuste.lentoGet = 1500; await visible(p); await p.waitForSelector(fila('Obra Nueva'));
  await p.click(fila('Obra Nueva')); assert.equal(await p.locator('#ch-hilo .ch-fant').count(), 1); assert.doesNotMatch(await hilo(), /recuerdo-del-canal/);
  await p.waitForFunction(() => /recuerdo-del-canal/.test(document.getElementById('ch-hilo').textContent), null, { timeout: 6000 });
  const guardado = await p.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage), JSON.stringify(localStorage)]);
  assert.deepEqual(guardado[0], ['ao.chat.ultimo']); assert.deepEqual(guardado[1], []); assert.ok(!/recuerdo|Obra|Dani|general"/.test(guardado[2].replace(priv, '')), guardado[2]);
  assert.equal(await p.evaluate(() => localStorage.getItem('ao.chat.ultimo')), priv); await ctx.close();
});

test('la piel: acciones ocultas hasta pedirlas (siguen en el Tab), nada de azul ni blanco fijo en oscuro, sin mayúsculas forzadas, campo sin caja', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  await llamar(o, o.beto, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'lo mío' }); await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'lo de Dani' });
  const { p, ctx } = await pagina(o, o.beto, 'editor', { oscuro: true }); await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('.ch-m.mio [data-a=editar]');
  await p.mouse.move(5, 5); const opaco = () => p.$eval('.ch-m.mio .ch-acc', (x) => getComputedStyle(x).opacity);
  await p.focus('#ch-texto'); await p.waitForFunction(() => getComputedStyle(document.querySelector('.ch-m.mio .ch-acc')).opacity === '0'); assert.equal(await opaco(), '0', 'en reposo no se ven');
  await p.focus('.ch-m.mio [data-a=editar]'); await p.waitForFunction(() => getComputedStyle(document.querySelector('.ch-m.mio .ch-acc')).opacity === '1'); // con el foco (Tab) sí
  await p.focus('#ch-texto'); await p.hover('.ch-m.mio .ch-txt'); await p.waitForFunction(() => getComputedStyle(document.querySelector('.ch-m.mio .ch-acc')).opacity === '1'); // y al pasar
  const c = await p.evaluate(() => {
    const e = (s) => getComputedStyle(document.querySelector(s)), claro = (v) => { const m = v.match(/[\d.]+/g) || []; return m.length >= 3 && (m[3] === undefined || +m[3] > .5) && (+m[0] + +m[1] + +m[2]) / 3 > 170; };
    const fondos = ['#nbChat', '.ch-m.mio', '.ch-m.mio .ch-txt', '.ch-m:not(.mio)', '#ch-texto', '.ch-form', '.ch-fila.on', '.ch-izq', '.ch-der'].map((s) => [s, e(s).backgroundColor]);
    return { claros: fondos.filter(([, v]) => claro(v)), propio: e('.ch-m.mio .ch-txt').backgroundColor, caja: [e('#ch-texto').borderTopWidth, e('#ch-texto').borderLeftWidth, e('.ch-form').borderBottomWidth],
      h3: [e('#nbChat h3').textTransform, e('#nbChat h3').letterSpacing], deco: e('.ch-m.mio [data-a=editar]').textDecorationLine, otro: e('.ch-m:not(.mio)').backgroundColor, n: e('.ch-bad, .ch-fila').animationName };
  });
  assert.deepEqual(c.claros, [], 'ningún fondo claro en oscuro'); assert.doesNotMatch(c.propio, /220, 235, 255/); assert.notEqual(c.propio, 'rgba(0, 0, 0, 0)', 'lo propio lleva su fondo suave');
  assert.equal(c.otro, 'rgba(0, 0, 0, 0)', 'lo de otros va sin burbuja'); assert.deepEqual(c.caja, ['0px', '0px', '1px'], 'la caja de escribir es una línea'); assert.deepEqual(c.h3, ['none', 'normal']); assert.equal(c.deco, 'none');
  // la confirmación de borrar sigue en el propio mensaje y a la vista
  await p.click('.ch-m.mio [data-a=borrar]'); await p.waitForSelector('[data-a=borrar-si]'); assert.equal(await p.$eval('.ch-conf', (x) => getComputedStyle(x).opacity), '1'); await p.click('[data-a=borrar-no]');
  // ↑ en la caja vacía edita lo último tuyo; Esc deja de editar sin cerrar el chat
  await p.focus('#ch-texto'); await p.keyboard.press('ArrowUp'); await p.waitForSelector('#ch-ed'); assert.equal(await p.inputValue('#ch-ed'), 'lo mío');
  await p.keyboard.press('Escape'); await p.waitForSelector('#ch-ed', { state: 'detached' }); assert.equal(await p.locator('#nbChat').count(), 1); await ctx.close();
  // táctil: las acciones no ocupan sitio hasta tocar el mensaje, y entonces miden 44 px
  const m = await pagina(o, o.beto, 'editor', { ancho: 390, tactil: true, oscuro: true }); await m.p.tap('#nbChatBtn'); await m.p.tap('.ch-fila'); await m.p.waitForSelector('.ch-m.mio');
  assert.equal(await m.p.isVisible('.ch-m.mio [data-a=editar]'), false); await m.p.tap('.ch-m.mio .ch-txt'); await m.p.waitForSelector('.ch-m.mio.sel [data-a=editar]');
  assert.ok((await m.p.$eval('.ch-m.mio [data-a=editar]', (x) => x.getBoundingClientRect().height)) >= 44); await m.p.tap('#ch-hilo', { position: { x: 8, y: 8 } });
  await m.p.waitForFunction(() => !document.querySelector('.ch-m.sel')); assert.equal(await sinDesborde(m.p), true); await m.ctx.close();
});

test('durante una composición (IME) no se repinta la caja; al terminar, sí; y lo escrito al editar sobrevive a un repintado', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  await llamar(o, o.beto, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'mío para editar' });
  const { p, ctx } = await pagina(o, o.beto, 'editor'); await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('#ch-texto');
  await p.evaluate(() => { window.__caja = document.getElementById('ch-texto'); window.__caja.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })); });
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'nuevo durante IME' }); await visible(p); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.__caja === document.getElementById('ch-texto')), true, 'la caja sigue siendo la misma durante la composición');
  await p.evaluate(() => window.__caja.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })));
  await p.waitForFunction(() => /nuevo durante IME/.test(document.getElementById('ch-hilo').textContent));
  await p.click('.ch-m.mio [data-a=editar]'); await p.fill('#ch-ed', 'editado a medias'); await p.focus('#ch-texto');
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'otro más' }); await visible(p);
  await p.waitForFunction(() => /otro más/.test(document.getElementById('ch-hilo').textContent));
  assert.equal(await p.inputValue('#ch-ed'), 'editado a medias'); await ctx.close();
});

test('C2 en vivo: el aviso (solo ids) refresca el hilo y la lista al instante; «escribiendo» sale y se va; el contador no late', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const o = await mundo(); await guardarConfig(o.d1, { activo: true });
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'ya estoy aquí' });
  const { p, ctx, peticiones } = await pagina(o, o.beto, 'editor');
  await p.waitForSelector('#nbChatBtn .ch-n'); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.ch-n')).animationName), 'none', 'el contador está quieto (1 ene 2027: nada late sin fin)');
  await p.click('#nbChatBtn'); await p.click('.ch-fila'); await p.waitForSelector('.ch-m');
  const n0 = peticiones.filter((x) => /^GET .*\/mensajes$/.test(x)).length;
  await llamar(o, o.dani, '/api/chat/canales/general/mensajes', 'POST', { cuerpo: 'esto llegó por el socket' });
  await p.evaluate((dani) => window.dispatchEvent(new CustomEvent('ao:chat', { detail: { tipo: 'chat', evento: 'mensaje', canal: 'general', id: 99, de: dani } })), o.dani);
  await p.waitForFunction(() => /llegó por el socket/.test(document.getElementById('ch-hilo').textContent), null, { timeout: 3000 });
  assert.ok(peticiones.filter((x) => /^GET .*\/mensajes$/.test(x)).length > n0);
  await p.evaluate((dani) => window.dispatchEvent(new CustomEvent('ao:chat', { detail: { tipo: 'chat', evento: 'escribiendo', canal: 'general', de: dani } })), o.dani);
  await p.waitForFunction(() => /Dani está escribiendo/.test(document.getElementById('ch-escribe').textContent));
  assert.equal(await p.getAttribute('#ch-escribe', 'aria-hidden'), 'true');
  await p.waitForFunction(() => document.getElementById('ch-escribe').textContent === '', null, { timeout: 9000 });
  await p.evaluate((dani) => window.dispatchEvent(new CustomEvent('ao:chat', { detail: { evento: 'escribiendo', canal: 'otro', de: dani } })), o.dani); assert.equal(await p.textContent('#ch-escribe'), '', 'otro canal: nada');
  await ctx.close();
  const q = await pagina(o, o.carla, 'lectura', { reducido: true }); await q.p.waitForSelector('#nbChatBtn .ch-n');
  assert.equal(await q.p.evaluate(() => getComputedStyle(document.querySelector('.ch-n')).animationName), 'none', 'con «reducir movimiento» tampoco'); assert.ok((await q.p.textContent('.ch-n')).trim().length > 0, 'pero el número está');
  await q.ctx.close();
});
