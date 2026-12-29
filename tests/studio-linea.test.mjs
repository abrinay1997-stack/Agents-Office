// La línea del Estudio (28 dic 2026): el menú «Filtrar» y los chips de lo que está puesto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { puestos, filtrarHTML, modelosDe, nombreFiltro } from '../src/studio-linea.js';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

test('los chips dicen lo que está puesto: filtros, carpeta y lo que se buscó', () => {
  assert.deepEqual(puestos({}), []);
  const l = puestos({ filtro: 'video,m:Veo 3.1', carpeta: 'f1', q: ' silla ', carpetas: [{ id: 'f1', name: 'Reels' }] });
  assert.deepEqual(l.map(x => [x.que, x.texto]), [['filtro', 'Videos'], ['filtro', 'Veo 3.1'], ['carpeta', 'Reels'], ['q', '«silla»']]);
  assert.equal(puestos({ carpeta: 'none' })[0].texto, 'Sin carpeta');
});
test('el menú marca lo elegido, escapa los nombres y ofrece quitar todo solo si hay algo', () => {
  const h = filtrarHTML('fav,m:<x>', { fav: 3, modelos: { Muse: 2 } }, { esc, check: '✓' });
  assert.match(h, /aria-checked="true" data-filtro="fav"/);
  assert.ok(h.includes('data-filtro="m:&lt;x>"') && !h.includes('<x>'), 'un modelo que ya no está se ve igual, escapado');
  assert.ok(h.includes('data-filtro="all"'));
  assert.ok(!filtrarHTML('all', {}, { esc, check: '' }).includes('data-filtro="all"'));
});
test('los modelos van del más usado al menos', () => {
  assert.deepEqual(modelosDe({ modelos: { a: 1, b: 9, c: 1 } }).map(x => x[0]), ['b', 'a', 'c']);
  assert.equal(nombreFiltro('you'), 'Ideas mías');
});
