// N1: la campanita y la hoja «Mientras no estabas» en un navegador de verdad, contra el Worker real (D1 en memoria). Flag apagado: no pinta nada; encendido: cuenta, abre, cierra, deja una nota.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { manejar } from '../worker/lib/rutas.js';
import { abrirSesion } from '../worker/lib/sesion.js';
import { guardarConfig } from '../worker/lib/notas-personales.js';
import { SALTAR as SIN_D1, crearD1, sembrar, envDePrueba } from './d1-memoria.mjs';

let chromium = null;
for (const base of [import.meta.url, 'file:///opt/node22/lib/node_modules/']) { try { ({ chromium } = createRequire(base)('playwright')); break; } catch { /* siguiente */ } }
const SALTAR = SIN_D1 || (chromium ? false : 'Playwright no está instalado');
const leer = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
let nav;
before(async () => { if (!SALTAR) nav = await chromium.launch().catch(() => null); });
after(async () => { await nav?.close(); });
const SHIM = `window.AO_NUBE = { esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), yo: () => ({ rol: 'editor' }), presentes: () => [{ userId: 'u1', nombre: '<b>Ana</b>' }, { userId: 'u2', nombre: 'Luis' }], aviso() {},
  api: async (ruta, { metodo = 'GET', cuerpo } = {}) => { const r = await fetch(ruta, { method: metodo, headers: { 'content-type': 'application/json' }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'falló'); return d; } };`;

const TEMA = ':root{--ink:#111;--cream:#fff;--hairline:#ddd;--grey:#555;--focus:#06c;--mv-bot:56px}body.dark{--ink:#F0F1F2;--cream:#131416;--hairline:rgba(240,241,242,.14);--grey:#9EA3A9}';
async function abrir({ activa, ancho = 1280 }) {
  const red = { caida: false, pref: false }; // la prueba tumba y levanta la ruta de entrada, o el guardado de las preferencias
  const d1 = crearD1(), c = await sembrar(d1, { email: 'ana@panaclaw.test' }), env = envDePrueba(d1, { TELEGRAM_BOT_TOKEN: '123456789:AAFakeTokenFakeTokenFakeTokenFake_abc', TELEGRAM_OWNER_ID: '111222333', TELEGRAM_WEBHOOK_SECRET: 'secreto-del-webhook-de-prueba-123' }); // secrets-ok: de mentira
  const nueva = (email, rol, nombre) => { const id = crypto.randomUUID(); d1._db.prepare("insert into users (id,email,rol,password_hash,salt) values (?,?,?,'x','x')").run(id, email, rol); d1._db.prepare('insert into perfiles (user_id, nombre) values (?,?)').run(id, nombre); return id; };
  const ana = d1._db.prepare('select id from users where email = ?').get(c.email).id; d1._db.prepare('insert into perfiles (user_id, nombre) values (?,?)').run(ana, 'Ana');
  const beto = nueva('beto@panaclaw.test', 'editor', 'Beto');
  if (activa) { await guardarConfig(d1, { activo: true }); await (await import('../worker/lib/notificaciones.js')).guardarConfig(d1, { activo: true }); }
  const cookie = `__Host-sesion=${await abrirSesion(d1, beto)}`;
  const ctx = await nav.newContext({ viewport: { width: ancho, height: 800 } }), p = await ctx.newPage(), errores = [];
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.route('https://oficina.test/**', async (r) => {
    const req = r.request(), u = new URL(req.url());
    const pagina = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <style>${TEMA}${leer('nube.css')}</style></head><body><main>oficina</main></body></html>`;
    if (u.pathname === '/') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: pagina });
    if (u.pathname === '/shim.js') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: SHIM });
    if (u.pathname === '/nube-notas.js') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: leer('nube-notas.js') });
    if (u.pathname === '/nube-notas.css') return r.fulfill({ status: 200, headers: { 'content-type': 'text/css' }, body: leer('nube-notas.css') });
    const caida = { status: 500, headers: { 'content-type': 'application/json' }, body: '{"error":"caída"}' };
    if (red.caida && u.pathname === '/api/notas-personales/entrada') return r.fulfill(caida);
    if (red.pref && req.method() === 'POST' && u.pathname === '/api/notas-personales/preferencias-conexion') return r.fulfill(caida);
    if (u.pathname === '/modal.js') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: readFileSync(new URL('../../src/modal.js', import.meta.url), 'utf8') });
    const resp = await manejar(new Request(u.href, { method: req.method(), headers: { 'content-type': 'application/json', cookie }, body: req.postData() || undefined }), env);
    return r.fulfill({ status: resp.status, headers: { 'content-type': 'application/json' }, body: await resp.text() });
  });
  await p.goto('https://oficina.test/'); await p.addScriptTag({ url: '/shim.js' }); await p.addScriptTag({ url: '/nube-notas.js' });
  return { p, ctx, d1, ana, beto, errores, red };
}
const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test('flag apagado: la campanita no existe', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, errores } = await abrir({ activa: false });
  await p.waitForTimeout(600);
  assert.equal(await p.locator('#nbCampana').count(), 0); assert.deepEqual(errores, []); await ctx.close();
});

for (const ancho of [390, 1280]) test(`encendido a ${ancho} px: cuenta lo nuevo, abre la hoja, escapa el texto, cierra la nota y deja otra`, { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, d1, ana, beto, errores } = await abrir({ activa: true, ancho });
  d1._db.prepare("insert into notas_personales (id, de_user_id, para_tipo, para_valor, cuerpo, color, enlace, creada_at, vence_at) values ('00000001-aaaa', ?, 'persona', ?, ?, 'rosa', 'tarea:t1', ?, ?)").run(ana, beto, '<img src=x onerror=window.__xss=1> hola', Date.now(), Date.now() + 1e9);
  await p.evaluate(() => window.AO_NUBE.notas.recargar());
  await p.waitForSelector('#nbCampana .nt-n'); assert.equal((await p.textContent('#nbCampana .nt-n')).trim(), '1');
  assert.match(await p.getAttribute('#nbCampana', 'aria-label'), /1 sin leer/);
  await p.click('#nbCampana'); await p.waitForSelector('#nbNotas .nt-nota');
  assert.equal(await p.evaluate(() => window.__xss), undefined, 'el texto de la nota se escapa');
  assert.match(await p.textContent('#nbNotas .nt-cuerpo'), /<img src=x/);
  assert.equal(await sinDesborde(p), true);
  await p.waitForSelector('#nt-para option[value^="persona:"]', { state: 'attached' });
  assert.equal(await p.locator('#nt-para option[value="todos"]').count(), 1, 'un editor puede escribir a todos');
  assert.equal(await p.locator('#nbNotas details[open]').count(), 0, '«Dejar una nota» y «Preferencias» llegan plegados');
  await p.click('#nt-d-nota summary'); await p.fill('#nt-texto', 'Gracias, ya lo vi'); await p.selectOption('#nt-para', `persona:${ana}`); await p.check('input[name=color][value=verde]');
  await p.evaluate(() => window.AO_NUBE.notas.recargar()); await p.waitForTimeout(300);
  assert.equal(await p.inputValue('#nt-para'), `persona:${ana}`, 'el destinatario sobrevive al repintado'); assert.equal(await p.inputValue('#nt-texto'), 'Gracias, ya lo vi'); assert.equal(await p.isChecked('input[name=color][value=verde]'), true);
  assert.equal(await p.getAttribute('#nbNotas', 'aria-modal'), 'false'); await p.click('#nbNotas button[type=submit]');
  await p.waitForFunction(() => /Nota dejada/.test(document.querySelector('#nbNotas .nb-msg')?.textContent || ''));
  assert.equal(d1._db.prepare("select count(*) n from notas_personales where de_user_id = ?").get(beto).n, 1);
  await p.click('#nbNotas [data-a=cerrar]'); await p.waitForSelector('#nbNotas .nt-vacio');
  assert.equal(await p.locator('#nbCampana .nt-n').count(), 0);
  await p.keyboard.press('Escape'); await p.waitForSelector('#nbNotas', { state: 'detached' });
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'nbCampana', 'el foco vuelve a la campanita');
  assert.deepEqual(errores, []); await ctx.close();
});

test('«Ana se conectó»: aviso pequeño con el nombre escapado, se juntan las ráfagas, se va solo y «Escribirle» abre la nota; las preferencias de conexión se guardan', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, d1, beto, errores } = await abrir({ activa: true });
  await p.waitForSelector('#nbCampana');
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ao:conexion', { detail: { userId: 'u1' } })));
  await p.waitForSelector('#nbConexion');
  assert.equal((await p.textContent('#nbConexion span')).trim(), '<b>Ana</b> se conectó'); assert.equal(await p.locator('#nbConexion b').count(), 0, 'el nombre se escapa');
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ao:conexion', { detail: { userId: 'u2' } })));
  assert.match(await p.textContent('#nbConexion span'), /y 1 más se conectaron/);
  await p.waitForSelector('#nbConexion', { state: 'detached', timeout: 9000 });
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ao:conexion', { detail: { userId: 'u2' } })));
  await p.click('#nbConexion [data-a=escribir]'); await p.waitForSelector('#nbNotas #nt-texto');
  assert.equal(await p.locator('#nbConexion').count(), 0);
  assert.equal(await p.evaluate(() => document.querySelector('#nt-d-nota').open), true, '«Escribirle» despliega la nota');
  await p.click('#nt-d-pref summary'); await p.waitForSelector('.nt-pref [data-p=noAvisar]');
  assert.equal(await p.locator('[data-p=avisarme]').count(), 0, 'un editor no ve la opción de recibir avisos');
  await p.check('[data-p=noAvisar]'); await p.waitForFunction(() => document.querySelector('[data-p=noAvisar]')?.checked);
  const doc = async () => { for (let i = 0; i < 50; i++) { const f = d1._db.prepare('select json from docs where clave = ?').get('presencia.pref:' + beto); if (f) return JSON.parse(f.json); await new Promise((r) => setTimeout(r, 100)); } return null; }; // el guardado es asíncrono: se espera al hecho
  assert.equal((await doc())?.noAvisar, true);
  assert.deepEqual(errores, []); await ctx.close();
});

test('«Conectar mi Telegram»: el editor pide un código, lo ve una vez (10 caracteres) y con él en pantalla el bot lo vincula; la hoja pide confirmar', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, d1, beto, errores } = await abrir({ activa: true });
  await p.waitForSelector('#nbCampana'); await p.click('#nbCampana'); await p.click('#nt-d-pref summary'); await p.waitForSelector('[data-a=tg-codigo]');
  assert.match(await p.textContent('#nt-tg-res'), /sin conectar/, 'el resumen dice el estado sin abrirlo');
  await p.click('[data-a=tg-codigo]'); await p.waitForSelector('.nt-cod');
  const cod = (await p.textContent('.nt-cod')).replace('/vincular', '').trim(); assert.match(cod, /^[2-9A-HJKMNP-Z]{10}$/);
  assert.equal(d1._db.prepare('select count(*) n from cuenta_telegram where user_id = ? and codigo_hmac like ?').get(beto, '%' + cod + '%').n, 0, 'el código no está en claro');
  const { canjearCodigo } = await import('../worker/lib/telegram-cuentas.js');
  assert.equal(await canjearCodigo(d1, { TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_WEBHOOK_SECRET: 'secreto-del-webhook-de-prueba-123' }, { telegramId: '700100200', username: 'beto_tg', codigo: cod }), true);
  await p.waitForSelector('[data-a=tg-ok]', { timeout: 9000 }); assert.match(await p.textContent('.nt-tg'), /@beto_tg/);
  await p.click('[data-a=tg-ok]'); await p.waitForSelector('[data-a=tg-quitar]');
  assert.deepEqual(errores, []); await ctx.close();
});

// ---- La hoja rediseñada (1 ene 2027): primero lo que llegó, por día; lo demás plegado; sin blancos fijos; por zonas ----
const aviso = (d1, beto, id, titulo, t, nivel = 'info', enlace = null) => d1._db.prepare('insert into notificaciones (id, user_id, aviso_id, categoria, nivel, titulo, enlace, creada_at) values (?,?,?,?,?,?,?,?)')
  .run(id, beto, 'av-' + id, 'tarea', nivel, titulo, enlace, t);

test('la hoja: los avisos van primero y por día, sin el emoji del título; nota y preferencias plegadas; en oscuro ningún campo es blanco; lo escrito sobrevive a un sondeo', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, d1, beto, errores } = await abrir({ activa: true });
  const hoy = new Date(); hoy.setHours(12, 0, 0, 0); // mediodía: «hace una hora» sigue siendo hoy a cualquier hora que corra la prueba
  const ahora = Math.min(Date.now(), hoy.getTime());
  aviso(d1, beto, 'n-1', '👤 Ana te asignó «Aprobar las fotos».', ahora, 'info', 'tarea:t1');
  aviso(d1, beto, 'n-2', '⚠️ La rutina falló', ahora - 3 * 24 * 3600e3, 'error');
  await p.evaluate(() => document.body.classList.add('dark'));
  await p.waitForSelector('#nbCampana'); await p.evaluate(() => window.AO_NUBE.notas.recargar()); await p.waitForSelector('#nbCampana .nt-n');
  await p.click('#nbCampana'); await p.waitForSelector('#nbNotas .nt-aviso');
  assert.equal(await p.textContent('#nt-t'), 'Avisos');
  const orden = await p.evaluate(() => [...document.querySelector('#nbNotas').children].map((x) => x.id || x.className));
  assert.deepEqual(orden, ['nt-cab', 'nt-z-avisos', 'nt-d-nota', 'nt-d-pref'], 'cabecera, lo que llegó, y al final lo plegado');
  assert.equal(await p.locator('#nbNotas details[open]').count(), 0);
  const rotulos = await p.locator('#nt-z-avisos .nt-rot').allTextContents();
  assert.equal(rotulos.length, 2, 'dos días, dos rótulos'); assert.equal(rotulos[0], 'Hoy'); assert.match(rotulos[1], /^(Ayer|[a-záéíóú]{3} \d{1,2} [a-z]{3,4})$/);
  const titulos = await p.locator('#nbNotas .nt-tit').allTextContents();
  assert.equal(titulos[0], 'Ana te asignó «Aprobar las fotos».', 'sin el emoji'); assert.equal(titulos[1], 'Error: La rutina falló', 'el nivel se dice con palabras para lectores');
  assert.match(await p.textContent('#nbNotas .nt-aviso .nt-hora'), /^\d\d:\d\d$/, 'lo de hoy lleva su hora'); assert.equal(await p.locator('#nbNotas .nt-aviso.error .nt-hora').count(), 0);
  assert.equal(await p.locator('#nbNotas .nt-aviso-b[data-a=abrir]').count(), 1, 'solo el que abre algo es un botón');
  const piel = await p.evaluate(() => {
    const e = getComputedStyle(document.querySelector('#nbNotas .nt-rot'));
    return { caja: e.textTransform, esp: e.letterSpacing, punto: getComputedStyle(document.querySelector('.nt-aviso.error .nt-pt')).backgroundColor };
  });
  assert.deepEqual(piel, { caja: 'none', esp: 'normal', punto: 'rgb(255, 154, 146)' }, 'rótulos en caja normal; el error, en su rojo de tema oscuro');
  await p.click('#nt-d-nota summary'); await p.click('#nt-d-pref summary'); await p.waitForSelector('.nt-pref [data-p=noAvisar]'); await p.waitForSelector('#nt-para option', { state: 'attached' });
  const blancos = await p.evaluate(() => [...document.querySelectorAll('#nbNotas :is(select, textarea, input, button, summary)'), document.querySelector('#nbNotas')]
    .filter((x) => getComputedStyle(x).backgroundColor === 'rgb(255, 255, 255)').map((x) => x.tagName + '.' + x.className));
  assert.deepEqual(blancos, [], 'en oscuro nada tiene fondo blanco');
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#nt-texto')).color), 'rgb(240, 241, 242)', 'el texto del campo es el del tema');
  // un sondeo no toca el formulario: mismo nodo, mismo texto, mismo cursor; y lo desplegado sigue desplegado
  await p.fill('#nt-texto', 'A medio escribir'); await p.evaluate(() => { const x = document.querySelector('#nt-texto'); window.__campo = x; x.focus(); x.setSelectionRange(3, 3); });
  aviso(d1, beto, 'n-3', 'Llegó otro aviso', ahora + 1000);
  await p.evaluate(() => window.AO_NUBE.notas.recargar()); await p.waitForFunction(() => document.querySelectorAll('#nbNotas .nt-aviso').length === 3);
  const tras = await p.evaluate(() => {
    const x = document.querySelector('#nt-texto'), abiertos = document.querySelectorAll('#nbNotas details[open]').length;
    return { mismo: x === window.__campo, v: x.value, foco: document.activeElement === x, cur: x.selectionStart, abiertos };
  });
  assert.deepEqual(tras, { mismo: true, v: 'A medio escribir', foco: true, cur: 3, abiertos: 2 });
  await p.check('.nt-pc[data-c=lila] input'); assert.equal(await p.textContent('#nt-color-n'), 'Lila', 'el color se dice con su nombre');
  await p.click('#nbNotas [data-a=leidas]'); await p.waitForSelector('#nbNotas .nt-vacio'); assert.equal(await p.isHidden('#nbNotas [data-a=leidas]'), true, '«Marcar leídos» solo si hay');
  assert.equal(await p.inputValue('#nt-texto'), 'A medio escribir');
  assert.deepEqual(errores, []); await ctx.close();
});

test('si la carga falla se dice y se puede reintentar; la campanita no desaparece', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, d1, beto, errores, red } = await abrir({ activa: true });
  aviso(d1, beto, 'n-1', 'Un aviso', Date.now());
  await p.waitForSelector('#nbCampana'); red.caida = true;
  await p.click('#nbCampana'); await p.waitForSelector('#nbNotas [role=alert]');
  assert.match(await p.textContent('#nbNotas [role=alert]'), /No pude cargar los avisos/); assert.equal(await p.locator('#nbCampana').count(), 1);
  // dos fallos seguidos: el botón no se queda muerto en «Cargando…», vuelve vivo, dice «Reintentar» y conserva el foco
  await p.focus('#nbNotas [data-a=reintentar]'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => { const b = document.querySelector('#nbNotas [data-a=reintentar]'); return b && !b.disabled && b.textContent === 'Reintentar' && document.activeElement === b; });
  assert.equal(await p.getAttribute('#nbNotas [data-a=reintentar]', 'aria-busy'), null);
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  assert.equal(await p.isEnabled('#nbNotas [data-a=reintentar]'), true, 'tras el tercer fallo sigue vivo'); assert.equal(await p.locator('#nbNotas [role=alert]').count(), 1);
  red.caida = false; await p.click('#nbNotas [data-a=reintentar]');
  await p.waitForSelector('#nbNotas [role=alert]', { state: 'detached' }); await p.waitForSelector('#nbNotas .nt-aviso'); // lo ya cargado sigue a la vista durante el fallo assert.match(await p.textContent('#nbNotas .nt-tit'), /Un aviso/);
  assert.deepEqual(errores, []); await ctx.close();
});

test('en el celular (390 px): todo lo que se toca mide 44 px o más y los campos 16 px; nada se desborda', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, d1, ana, beto, errores } = await abrir({ activa: true, ancho: 390 });
  d1._db.prepare("insert into notas_personales (id, de_user_id, para_tipo, para_valor, cuerpo, color, enlace, creada_at, vence_at) values ('00000002-aaaa', ?, 'persona', ?, 'Hola', 'azul', 'tarea:t1', ?, ?)")
    .run(ana, beto, Date.now(), Date.now() + 1e9);
  aviso(d1, beto, 'n-1', 'Un aviso que abre su tarea', Date.now(), 'warn', 'tarea:t1');
  await p.evaluate(() => document.body.classList.add('movil'));
  await p.waitForSelector('#nbCampana'); await p.click('#nbCampana'); await p.waitForSelector('#nbNotas .nt-aviso');
  await p.click('#nt-d-nota summary'); await p.click('#nt-d-pref summary'); await p.waitForSelector('.nt-pref [data-p=noAvisar]'); await p.waitForSelector('#nt-para option', { state: 'attached' });
  const medidas = await p.evaluate(() => {
    const caja = (x) => x.getBoundingClientRect(), nombre = (x) => `${x.tagName}.${x.className || x.dataset.a || x.id} ${Math.round(caja(x).width)}×${Math.round(caja(x).height)}`;
    const toques = [...document.querySelectorAll('#nbNotas :is(button, summary, select, textarea, .nt-pc, .nt-int)')].filter((x) => caja(x).height > 0);
    const campos = [...document.querySelectorAll('#nbNotas :is(select, textarea)')];
    return { n: toques.length, chicos: toques.filter((x) => caja(x).height < 44 || caja(x).width < 44).map(nombre), letra: campos.map((x) => parseFloat(getComputedStyle(x).fontSize)) };
  });
  assert.ok(medidas.n >= 14, 'se midieron los objetivos: ' + medidas.n); assert.deepEqual(medidas.chicos, [], 'objetivos de 44 px');
  assert.ok(medidas.letra.length === 2 && medidas.letra.every((x) => x >= 16), 'campos de 16 px: ' + medidas.letra);
  assert.equal(await sinDesborde(p), true);
  assert.deepEqual(errores, []); await ctx.close();
});

test('una preferencia que no se pudo guardar vuelve a mostrar lo guardado; «Marcar leídos» con el teclado deja el foco en la hoja', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, d1, beto, errores, red } = await abrir({ activa: true });
  aviso(d1, beto, 'n-1', 'Un aviso', Date.now());
  await p.waitForSelector('#nbCampana'); await p.click('#nbCampana'); await p.waitForSelector('#nbNotas .nt-aviso');
  await p.click('#nt-d-pref summary'); await p.waitForSelector('.nt-pref [data-p=noAvisar]');
  assert.equal(await p.isChecked('[data-p=noAvisar]'), false);
  red.pref = true; await p.focus('[data-p=noAvisar]'); await p.keyboard.press('Space'); // se toca y el servidor no lo guarda
  await p.waitForFunction(() => { const x = document.querySelector('[data-p=noAvisar]'); return x && !x.checked && document.activeElement === x; });
  assert.equal(d1._db.prepare('select json from docs where clave = ?').get('presencia.pref:' + beto)?.json?.includes('"noAvisar":true') || false, false, 'no se guardó');
  red.pref = false; await p.keyboard.press('Space'); await p.waitForFunction(() => document.querySelector('[data-p=noAvisar]')?.checked); // con la red de vuelta, se guarda
  for (let i = 0; i < 50 && !d1._db.prepare('select json from docs where clave = ?').get('presencia.pref:' + beto); i++) await p.waitForTimeout(100);
  assert.equal(JSON.parse(d1._db.prepare('select json from docs where clave = ?').get('presencia.pref:' + beto).json).noAvisar, true);
  await p.focus('#nbNotas [data-a=leidas]'); await p.keyboard.press('Enter'); await p.waitForSelector('#nbNotas .nt-vacio');
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'nbNotas', 'el foco se queda en la hoja, no en el cuerpo de la página');
  assert.deepEqual(errores, []); await ctx.close();
});

test('con una vista abierta la hoja es parte de la página: no queda inerte y Tab la recorre; una ventana de verdad sí la bloquea', { skip: SALTAR }, async (t) => {
  if (!nav) return t.skip('sin Chromium');
  const { p, ctx, d1, beto, errores } = await abrir({ activa: true });
  aviso(d1, beto, 'n-1', 'Un aviso que abre su tarea', Date.now(), 'info', 'tarea:t1');
  await p.waitForSelector('#nbCampana');
  await p.evaluate(async () => { // la barra, una vista y una ventana como las de la oficina, con el modal.js de verdad
    document.body.insertAdjacentHTML('afterbegin', '<div id="barra" data-shell><button id="b1">Marca</button></div><div id="vista" data-view="x" tabindex="-1"><button id="v1">En la vista</button></div><div id="ventana"><button>x</button></div>');
    window.__modal = (await import('/modal.js')).modal;
  });
  await p.click('#nbCampana'); await p.waitForSelector('#nbNotas .nt-aviso');
  await p.evaluate(() => window.__modal.open(document.querySelector('#vista'))); // se abre una vista con la hoja puesta
  assert.equal(await p.evaluate(() => document.querySelector('#nbNotas').inert), false, 'la hoja sigue viva sobre la vista');
  await p.evaluate(() => document.querySelector('#nbNotas').focus());
  const paso = async () => { await p.keyboard.press('Tab'); return p.evaluate(() => { const a = document.activeElement; return a.closest('#nbNotas') ? 'hoja:' + (a.dataset.a || a.tagName) : a.id; }); };
  const vuelta = []; for (let i = 0; i < 8; i++) vuelta.push(await paso());
  assert.deepEqual(vuelta.slice(0, 5), ['hoja:leidas', 'hoja:x', 'hoja:abrir', 'hoja:SUMMARY', 'hoja:SUMMARY'], 'Tab recorre la hoja en su orden');
  assert.ok(vuelta.includes('v1') && vuelta.includes('b1'), 'y sigue por la barra y la vista, sin quedarse encerrado: ' + vuelta);
  await p.evaluate(() => window.__modal.open(document.querySelector('#ventana')));
  assert.equal(await p.evaluate(() => document.querySelector('#nbNotas').inert), true, 'una ventana de verdad bloquea también la hoja');
  assert.deepEqual(errores, []); await ctx.close();
});
