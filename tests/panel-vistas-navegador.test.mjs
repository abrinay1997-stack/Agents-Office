// 1 ene 2027 (pedido del dueño: «con el Estudio abierto el botón del panel no hace nada»): el panel de tareas se ve y se usa con CUALQUIER vista abierta.
// Navegador de verdad sobre la página construida (la demo file://). Por cada vista, con y sin Dimitri, en claro y oscuro: tras pulsar el botón
// el panel está encima de todo en su sitio, no está inerte, se puede escribir en él, al lado la vista termina donde empieza el panel, y el
// botón otra vez lo quita. Se salta si no hay navegador en la máquina.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';

const abrir = async () => { try { return await chromium.launch(); } catch { return chromium.launch({ channel: 'chrome' }); } };
let hay = true; try { const b = await abrir(); await b.close(); } catch { hay = false; }
const ROOT = new URL('..', import.meta.url).pathname;
const VISTAS = [['topStudio', 'studioOpen', 'studioOv'], ['topCal', 'calOpen', 'calOv'], ['topContenido', 'ctOpen', 'ctOv'], ['topTareas', 'tvOpen', 'tvOv'],
  ['topAnaliticas', 'anOpen', 'anOv'], ['topAnuncios', 'anuOpen', 'anuOv'], ['topBrain', 'brainOpen', 'brainOv']]; // el botón de la barra (con Dimitri abierto las teclas son suyas)

const medir = (page, id) => page.evaluate((id) => {
  const t = document.getElementById('tpanel'), r = t.getBoundingClientRect(), v = document.getElementById(id).getBoundingClientRect(), cl = document.body.classList;
  const enMedio = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { modo: ['tpFlota', 'tpLado', 'tpEncima'].filter(c => cl.contains(c)).join(' '), plegado: cl.contains('tpMin'), visible: getComputedStyle(t).visibility, inerte: t.inert,
    dentro: !!enMedio?.closest('#tpanel'), izq: Math.round(r.left), der: Math.round(r.right), ancho: Math.round(r.width), vistaDer: Math.round(v.right), ventana: innerWidth,
    desborde: document.documentElement.scrollWidth - innerWidth, pulsado: document.getElementById('topPanel').getAttribute('aria-pressed') };
}, id);

async function pagina(browser, ancho, alto, tema) {
  const c = await browser.newContext({ viewport: { width: ancho, height: alto }, colorScheme: tema });
  await c.addInitScript((tema) => { const l = { 'ao.onboarded': '1', 'ao.theme': tema, 'ao.movil': 'escritorio', 'ao.tpMin': '1' }; for (const k in l) localStorage.setItem(k, l[k]); }, tema);
  const page = await c.newPage(); const errores = []; page.on('pageerror', e => errores.push(e.message));
  await page.goto('file://' + ROOT + 'dist/command-centre-v2.html'); await page.waitForSelector('#topPanel'); await page.waitForTimeout(1200);
  const tecla = async (k) => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(k); };
  return { page, errores, tecla, cerrar: () => c.close() };
}

async function recorrer(browser, ancho, alto, tema, { dimitri }) {
  const { page, errores, tecla, cerrar } = await pagina(browser, ancho, alto, tema), donde = `${ancho} px, ${tema}${dimitri ? ', con Dimitri' : ''}`;
  if (dimitri) { await tecla('s'); await page.waitForFunction(() => document.body.classList.contains('subOpen')); await page.waitForTimeout(300); }
  for (const [boton, clase, id] of VISTAS) {
    await page.click('#' + boton); await page.waitForFunction((c) => document.body.classList.contains(c), clase, { timeout: 8000 }); await page.waitForTimeout(250);
    const antes = await medir(page, id);
    assert.equal(antes.plegado, true, `${id} (${donde}): el panel empieza plegado`);
    await page.click('#topPanel'); // entra con una transición de .3 s: se espera a que esté en su sitio (con el Cerebro 3D los cuadros van lentos)
    await page.waitForFunction(() => Math.round(document.getElementById('tpanel').getBoundingClientRect().right) === innerWidth && !document.body.classList.contains('tpMin'), null, { timeout: 8000 });
    const m = await medir(page, id), sub = dimitri ? await page.evaluate(() => Math.round(document.getElementById('subOv').getBoundingClientRect().width)) : 0;
    const esperado = ancho - sub - 380 >= 680 && ancho >= 900 ? 'tpLado' : 'tpEncima';
    assert.equal(m.modo, esperado, `${id} (${donde}): modo`);
    assert.ok(!m.plegado && m.visible === 'visible' && m.pulsado === 'true', `${id} (${donde}): el botón lo abre y queda pulsado ${JSON.stringify(m)}`);
    assert.ok(m.dentro, `${id} (${donde}): en el centro del panel está el panel, no la vista`);
    assert.equal(m.inerte, false, `${id} (${donde}): el panel no está inerte`);
    assert.equal(m.der, m.ventana, `${id} (${donde}): pegado al borde derecho`);
    if (esperado === 'tpLado') assert.ok(Math.abs(m.vistaDer - m.izq) <= 1, `${id} (${donde}): la vista termina donde empieza el panel (${m.vistaDer} y ${m.izq})`);
    else assert.equal(m.vistaDer, antes.vistaDer, `${id} (${donde}): encima, la vista no se corre`);
    assert.ok(m.desborde <= 0, `${id} (${donde}): sin desborde horizontal (${m.desborde})`);
    await page.fill('#tpanel .tp-in', 'llamar al proveedor'); assert.equal(await page.inputValue('#tpanel .tp-in'), 'llamar al proveedor', `${id} (${donde}): se puede escribir`);
    await page.fill('#tpanel .tp-in', '');
    await page.click('#topPanel'); await page.waitForFunction(() => getComputedStyle(document.getElementById('tpanel')).visibility === 'hidden', null, { timeout: 8000 });
    const f = await medir(page, id);
    assert.ok(f.plegado && f.visible === 'hidden' && f.pulsado === 'false' && f.vistaDer === antes.vistaDer, `${id} (${donde}): el botón otra vez lo quita y la vista vuelve ${JSON.stringify(f)}`);
  }
  assert.deepEqual(errores, [], `${donde}: sin errores de la página`);
  await cerrar();
}

test('el panel de tareas se ve y se usa con cada vista abierta: al lado si cabe, encima si no', { skip: !hay && 'no hay navegador', timeout: 170000 }, async () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: ROOT, stdio: 'ignore' }); // la página de ESTA versión del código
  const browser = await abrir();
  try {
    const casos = [[1512, 900, 'light'], [1512, 900, 'dark'], [1024, 768, 'light'], [1024, 768, 'dark']].flatMap(c => [[...c, false], [...c, true]]);
    for (let i = 0; i < casos.length; i += 2) await Promise.all(casos.slice(i, i + 2).map(([w, h, t, dimitri]) => recorrer(browser, w, h, t, { dimitri }).catch(e => { e.message = `[${w} ${t} ${dimitri}] ${e.message}`; throw e; })));
  } finally { await browser.close(); }
});

test('el panel de tareas: T no escribe en la caja, Esc lo cierra y devuelve el foco, sin vista flota, y a 390 px ocupa el ancho', { skip: !hay && 'no hay navegador', timeout: 90000 }, async () => {
  const browser = await abrir();
  try {
    { // sin vista: flota sobre la oficina; con T entra y el foco va a la caja sin escribir la «t»
      const { page, tecla, cerrar } = await pagina(browser, 1512, 900, 'light');
      await tecla('t'); await page.waitForTimeout(450);
      const m = await medir(page, 'studioOv');
      assert.ok(m.modo === 'tpFlota' && !m.plegado && m.dentro && m.der < m.ventana, 'sin vista flota, separado del borde ' + JSON.stringify(m));
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'tpanel', 'al abrir, el foco entra en el panel, no en la caja');
      await page.keyboard.press('t'); await page.waitForTimeout(250);
      assert.ok(await page.evaluate(() => document.body.classList.contains('tpMin')), 'T otra vez lo cierra (no escribe una «t»)');
      await page.keyboard.press('t'); await page.waitForTimeout(250);
      assert.equal(await page.inputValue('#tpanel .tp-in'), '', 'la tecla T no se escribe en la caja');
      assert.equal(await page.locator('#tpanel .tp-chip').count() >= 6, true, 'siguen los filtros');
      const piel = await page.evaluate(() => { const q = s => getComputedStyle(document.querySelector(s)); return { chip: q('#tpanel .tp-chip').textTransform + q('#tpanel .tp-chip').letterSpacing + q('#tpanel .tp-chip').borderTopWidth,
        fila: q('#tpanel .tp-row').borderTopWidth + q('#tpanel .tp-row').backgroundColor, meta: q('#tpanel .tp-m').textTransform, caja: q('#tpanel .tp-cmd').borderTopWidth }; });
      assert.deepEqual(piel, { chip: 'nonenormal0px', fila: '0pxrgba(0, 0, 0, 0)', meta: 'none', caja: '0px' }, 'sin mayúsculas forzadas, píldoras ni cajas dentro de la caja');
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('#tpanel .tp-row')].every(r => r.querySelector('.tp-pt')?.title && r.querySelector('.tp-st')?.textContent.trim())), 'cada fila dice su estado con palabras, no solo con el punto');
      await tecla('e'); await page.waitForFunction(() => document.body.classList.contains('studioOpen')); await page.waitForTimeout(300);
      assert.equal((await medir(page, 'studioOv')).modo, 'tpLado', 'al abrir una vista con el panel abierto, pasa al lado');
      await page.focus('#tpanel .tp-in'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      const f = await medir(page, 'studioOv');
      assert.ok(f.plegado && await page.evaluate(() => document.activeElement?.id === 'topPanel' && document.body.classList.contains('studioOpen')), 'Esc dentro lo cierra, deja la vista y devuelve el foco al botón');
      await cerrar();
    }
    for (const tema of ['light', 'dark']) { // ventana de teléfono con la versión de escritorio: encima y a todo el ancho
      const { page, tecla, cerrar } = await pagina(browser, 390, 844, tema);
      await tecla('e'); await page.waitForFunction(() => document.body.classList.contains('studioOpen')); await page.click('#topPanel'); await page.waitForTimeout(450);
      const m = await medir(page, 'studioOv');
      assert.ok(m.modo === 'tpEncima' && m.izq === 0 && m.ancho === 390 && m.dentro && !m.inerte && m.desborde <= 0, `390 px (${tema}): ocupa el ancho ${JSON.stringify(m)}`);
      await cerrar();
    }
  } finally { await browser.close(); }
});

// Revisión del 1 ene 2027: el panel no puede tapar lo que la vista abre encima, ni quedarse encima sin que nadie lo pida.
test('el panel no tapa lo que la vista abre (editor grande, ventanita del día, editor de una publicación) ni esconde filtros', { skip: !hay && 'no hay navegador', timeout: 120000 }, async () => {
  const browser = await abrir(), clases = page => page.evaluate(() => [...document.body.classList].filter(c => /^tp[A-Z]/.test(c)).sort().join(' '));
  const visible = page => page.evaluate(() => getComputedStyle(document.getElementById('tpanel')).visibility === 'visible');
  try {
    for (const tema of ['light', 'dark']) { // 1512: al lado
      const { page, errores, cerrar } = await pagina(browser, 1512, 900, tema), z = id => page.evaluate(id => +getComputedStyle(document.getElementById(id)).zIndex, id);
      await page.click('#topStudio'); await page.waitForFunction(() => document.body.classList.contains('studioOpen')); await page.click('#topPanel'); await page.waitForTimeout(450);
      await page.click('#tpanel .tp-big-btn'); await page.waitForSelector('#tpBig.on'); // elementFromPoint no sirve aquí (salta lo inerte): se comparan las capas
      assert.ok(await z('tpBig') > await z('tpanel') && await z('tpanel') > await z('studioOv'), `${tema}: el editor grande va sobre el panel y el panel sobre el Estudio`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      const filtros = await page.evaluate(() => { const t = document.getElementById('tpanel').getBoundingClientRect();
        return [...document.querySelectorAll('#tpanel .tp-chip')].map(c => { const r = c.getBoundingClientRect(); return r.width > 0 && r.left >= t.left && r.right <= t.right; }); });
      assert.ok(filtros.length >= 6 && filtros.every(Boolean), `${tema}: los filtros se ven todos, sin desplazar (${filtros})`);
      const fila2 = await page.evaluate(() => { const q = s => document.querySelector('#tpanel ' + s).getBoundingClientRect(); return Math.abs(q('.tp-add').top + q('.tp-add').height / 2 - q('.tp-team').top - q('.tp-team').height / 2); });
      assert.ok(fila2 < 6, `${tema}: «Agregar» va en la misma fila que Repetir y Equipo (${fila2})`);
      await page.focus('#tpanel .tp-in');
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#tpanel .tp-in')).outlineStyle), 'none', `${tema}: la caja de escribir no lleva recuadro al foco, solo su línea`);
      await page.click('#topCal'); await page.waitForFunction(() => document.body.classList.contains('calOpen')); await page.waitForTimeout(500);
      assert.ok(await page.evaluate(() => document.querySelector('#calOv .cv-live')?.offsetHeight || 0) <= 118, '«Sin terminar» no empuja el mes fuera de la pantalla');
      await page.evaluate(() => [...document.querySelectorAll('#cvGrid .cv-day')].filter(d => d.getBoundingClientRect().right > innerWidth - 560).pop().scrollIntoView({ block: 'center' }));
      const dia = await page.evaluate(() => { const r = [...document.querySelectorAll('#cvGrid .cv-day')].filter(d => d.getBoundingClientRect().right > innerWidth - 560).pop().getBoundingClientRect(); return { x: r.right - 12, y: r.bottom - 10 }; });
      await page.mouse.click(dia.x, dia.y); await page.waitForSelector('#cvPop:not([hidden])'); await page.waitForTimeout(200);
      const pop = await page.evaluate(() => ({ der: Math.round(document.getElementById('cvPop').getBoundingClientRect().right), panel: Math.round(document.getElementById('tpanel').getBoundingClientRect().left) }));
      assert.ok(pop.der <= pop.panel, `${tema}: la ventanita de un día de la derecha queda dentro de la vista, no bajo el panel ${JSON.stringify(pop)}`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      await page.click('#topContenido'); await page.waitForSelector('#ctOv [data-ev]'); await page.waitForTimeout(400);
      await page.locator('#ctOv [data-ev]').first().click(); await page.waitForFunction(() => document.body.classList.contains('tpBajo'), null, { timeout: 8000 }); await page.waitForTimeout(450);
      assert.ok(!await visible(page) && await page.evaluate(() => Math.round(document.getElementById('ctOv').getBoundingClientRect().right) === innerWidth), `${tema}: con el editor de una publicación abierto el panel se aparta y la vista recupera el ancho`);
      await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.body.classList.contains('tpBajo'), null, { timeout: 8000 }); await page.waitForTimeout(450);
      assert.ok(await visible(page) && await clases(page) === 'tpLado', `${tema}: al cerrar el editor el panel vuelve a su sitio`);
      await page.click('#tpanel .tp-chip[data-f="waiting"]'); await page.evaluate(() => { document.querySelector('#tpanel .tp-rows').innerHTML = '<div class="tp-empty">Nada por aquí.</div>';
        const m = document.querySelector('#tpanel .tp-mode'); m.hidden = false; m.classList.add('offline'); }); await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(() => [document.querySelector('#tpanel .tp-falla').hidden, getComputedStyle(document.querySelector('#tpanel .tp-empty')).display]), [false, 'none'], `${tema}: sin conexión hay un solo mensaje`);
      assert.deepEqual(errores, [], `${tema}: sin errores de la página`);
      await cerrar();
    }
    for (const [ancho, alto] of [[1024, 768], [390, 844]]) { // encima: solo si la persona lo abre
      const c = await browser.newContext({ viewport: { width: ancho, height: alto } });
      await c.addInitScript(() => { const l = { 'ao.onboarded': '1', 'ao.movil': 'escritorio', 'ao.tpMin': '0' }; for (const k in l) localStorage.setItem(k, l[k]); });
      const page = await c.newPage(); await page.goto('file://' + ROOT + 'dist/command-centre-v2.html'); await page.waitForSelector('#topPanel'); await page.waitForTimeout(1200);
      const boton = id => page.evaluate(id => document.getElementById(id).click(), id); // a 390 el dock va plegado: se pulsa el botón de la vista directamente
      assert.equal(await clases(page), 'tpFlota', `${ancho}: sin vista, el panel abierto flota`);
      await boton('topCal'); await page.waitForFunction(() => document.body.classList.contains('calOpen')); await page.waitForTimeout(450);
      assert.equal(await clases(page), 'tpEncima tpMin', `${ancho}: al abrir una vista donde no cabe al lado, el panel se pliega solo (tapaba la ✕ y los controles)`);
      assert.ok(await page.evaluate(() => !!document.elementFromPoint(innerWidth - 60, innerHeight / 2)?.closest('#calOv')), `${ancho}: lo que se ve es la vista`);
      assert.equal(await page.evaluate(() => localStorage.getItem('ao.tpMin')), '0', `${ancho}: plegarlo la oficina no cambia lo que la persona eligió`);
      await boton('topPanel'); await page.waitForTimeout(450);
      assert.ok(await clases(page) === 'tpEncima' && await visible(page), `${ancho}: si la persona lo abre, se queda encima`);
      await boton('topContenido'); await page.waitForFunction(() => document.body.classList.contains('ctOpen')); await page.waitForTimeout(450);
      assert.equal(await clases(page), 'tpEncima tpMin', `${ancho}: al cambiar de vista vuelve a plegarse (si no, la vista nueva se abría detrás)`);
      await boton('topContenido'); await page.waitForFunction(() => !document.body.classList.contains('ctOpen')); await page.waitForTimeout(450);
      assert.equal(await clases(page), 'tpFlota', `${ancho}: al cerrar la vista el panel vuelve, como estaba`);
      if (ancho === 1024) { // encima y una ventana dentro de la vista: el panel se aparta (quedaba inerte encima del editor, sin poder quitarlo)
        await boton('topContenido'); await page.waitForSelector('#ctOv [data-ev]'); await page.waitForTimeout(400); await boton('topPanel'); await page.waitForTimeout(450);
        await page.evaluate(() => document.querySelector('#ctOv [data-ev]').click()); await page.waitForFunction(() => document.body.classList.contains('tpBajo'), null, { timeout: 8000 }); await page.waitForTimeout(450);
        assert.ok(!await visible(page), '1024: el editor de una publicación se ve entero, sin el panel encima');
      }
      await c.close();
    }
  } finally { await browser.close(); }
});

test('lo que agregas se ve al instante aunque el ratón esté quieto sobre la lista', { skip: !hay && 'no hay navegador', timeout: 60000 }, async () => {
  const browser = await abrir();
  try {
    const { page, tecla, errores, cerrar } = await pagina(browser, 1512, 900, 'light');
    await tecla('t'); await page.waitForTimeout(400);
    await page.hover('#tpanel .tp-row >> nth=2'); await page.focus('#tpanel .tp-in'); await page.keyboard.type('revisar el afiche de prueba');
    await page.mouse.move(1300, 620); await page.keyboard.press('Enter'); // el ratón acaba de moverse sobre la lista: antes la sujetaba 6 s
    await page.waitForFunction(() => [...document.querySelectorAll('#tpanel .tp-row .tp-t')].some(e => /afiche de prueba/i.test(e.textContent)), null, { timeout: 2500 });
    assert.deepEqual(errores, []); await cerrar();
  } finally { await browser.close(); }
});
