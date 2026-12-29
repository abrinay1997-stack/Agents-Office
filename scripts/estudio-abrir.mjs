// El Estudio rediseñado (29 dic 2026) guarda muchos botones en menús y avisa del precio antes de generar. `estudioFacil(page)` hace
// que un recorrido siga usando `page.click(selector)`: si lo que busca está dentro de un menú cerrado del Estudio, abre ese menú como
// lo haría una persona, y tras GENERAR acepta el aviso (los recorridos usan motores de mentira: nada se cobra).
const ABRIR = s => {
  const e = document.querySelector(s); if (!e || e.offsetParent) return '';
  const pop = e.closest('.st-pop[hidden]'), b = pop && pop.previousElementSibling;
  return b && b.dataset.pop && b.offsetParent ? b.dataset.pop : '';
};
export async function abrirMenuDe(page, sel) {
  const pop = await page.evaluate(ABRIR, sel).catch(() => ''); // un selector propio de Playwright (:has-text) no se busca aquí
  if (pop) { // a la vista primero: al desplazarse el panel, un menú abierto se cierra
    const b = page.locator(`#studioOv [data-pop="${pop}"]`); await b.scrollIntoViewIfNeeded(); await page.waitForTimeout(120); await b.evaluate(x => x.click());
  }
  return pop;
}
/** Acepta el aviso de precio si sale; devuelve su texto ('' si no salió). */
export async function aceptarPrecio(page, espera = 700) {
  const si = page.locator('.ao-precio [data-si]');
  try { await si.waitFor({ state: 'visible', timeout: espera }); } catch { return ''; }
  const texto = (await page.locator('.ao-precio').innerText()).replace(/\s+/g, ' '); await si.click(); return texto;
}
export function estudioFacil(page) {
  if (page.__estudioFacil) return page; page.__estudioFacil = true; page.setDefaultTimeout(10000); page.avisos = [];
  const click = page.click.bind(page), fill = page.fill.bind(page);
  page.click = async (sel, o) => {
    await abrirMenuDe(page, sel); await click(sel, o);
    if (/\.st-go$|data-lanzar=|data-ctl="continuar"|data-a="studio/.test(sel)) { const t = await aceptarPrecio(page); if (t) page.avisos.push(t); }
  };
  page.fill = async (sel, v, o) => { await abrirMenuDe(page, sel); return fill(sel, v, o); };
  return page;
}
/** «+ Imagen → Del Estudio» y la foto que se nombra; `papel` es lo que dice su etiqueta («Solo el estilo»…). Sin `papel`, el de fábrica. */
export async function ponerFoto(page, quien, papel = '', hueco = '') {
  const S = '#studioOv', antes = await page.locator(`${S} .st-fig`).count();
  await page.locator(`${S} [data-pop="material"]`).click(); await page.locator(`${S} .st-slots [data-gpick${hueco && `="${hueco}"`}]:visible`).first().click();
  await page.waitForSelector(`${S}.st-pickmode`); await page.locator(`${S} .st-card[data-f*="${quien}"] .st-thumb`).first().click();
  await page.waitForFunction(n => document.querySelectorAll('#studioOv .st-fig').length > n, antes);
  const fig = page.locator(`${S} .st-fig[data-f*="${quien}"]`), dice = async () => (await fig.locator('.st-rol').innerText()).toLowerCase();
  if (!papel || (await dice()).includes(papel.toLowerCase())) return;
  await fig.locator('.st-rol').click(); // en imagen alterna; en video despliega los papeles
  if (!(await dice()).includes(papel.toLowerCase())) await fig.locator(`[data-arol]:has-text("${papel}")`).click();
  await page.waitForTimeout(150);
}
/** Lo que dice el pie de Crear: «Generar US$0,04» y, si algo falta, el motivo. Espera a que el plan esté calculado. */
export async function textoGenerar(page) {
  await page.waitForFunction(() => { const t = document.querySelector('#studioOv .st-go')?.textContent || ''; return t && !/calculando/.test(t); }, null, { timeout: 15000 });
  return page.evaluate(() => ['.st-go', '.st-est'].map(q => document.querySelector('#studioOv ' + q)?.textContent || '').join(' ').replace(/\s+/g, ' ').trim());
}
