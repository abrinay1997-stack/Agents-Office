// Versión móvil, equipo B (25 oct 2026): lo PURO de Cerebro, Buscar y las imágenes de Dimitri. El navegador lo prueba scripts/movil-b-recorrido.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { filtrarNotas, enlacesDe, notaHTML } from '../src/movil/vistas/cerebro.js';
import { buscarLocal } from '../src/movil/vistas/buscar.js';
import { salida } from '../src/movil/vistas/dimitri-extra.js';
import { modesto, diaTexto, mediaSrc } from '../src/movil/b-comun.js';

const AHORA = Date.parse('2026-10-25T12:00:00');
const nodo = (id, g, dias, d = 1) => ({ id, g, d, t: Math.floor((AHORA - dias * 864e5) / 1000) });

test('Cerebro: filtrar por carpeta, cuándo y «por revisar», lo más reciente primero', () => {
  const n = [nodo('a', '10-Business', 400), nodo('b', '20-Brand', 2), nodo('c', '10-Business', 1)];
  assert.deepEqual(filtrarNotas(n, { ahora: AHORA }).map(x => x.id), ['c', 'b', 'a']);
  assert.deepEqual(filtrarNotas(n, { carpeta: '10-Business', ahora: AHORA }).map(x => x.id), ['c', 'a']);
  assert.deepEqual(filtrarNotas(n, { edad: 'semana', ahora: AHORA }).map(x => x.id), ['c', 'b']);
  assert.deepEqual(filtrarNotas(n, { edad: 'viejas', ahora: AHORA }).map(x => x.id), ['a']);
  assert.deepEqual(filtrarNotas(n, { edad: 'revisar', stale: new Map([['b', 'vieja']]), ahora: AHORA }).map(x => x.id), ['b']);
});
test('Cerebro: los [[enlaces]] de una nota (con alias y sin repetir) y su HTML escapado', () => {
  assert.deepEqual(enlacesDe('ver [[MOC-Emails]] y [[offer|la oferta]] otra vez [[MOC-Emails]]'), ['MOC-Emails', 'offer']);
  const h = notaHTML('Mira [[offer-ladder]] y [[x"onmouseover="alert(1)]]');
  assert.match(h, /<button type="button" class="mv-enl" data-nota="offer-ladder">offer-ladder<\/button>/);
  assert.ok(!/onmouseover="alert/.test(h) && !/<a class="md-wiki"/.test(h), 'un nombre raro no se cuela como atributo y no queda ningún <a> de escritorio');
  assert.ok(!/<script/i.test(notaHTML('<script>alert(1)</script>')), 'el HTML de la nota se escapa');
});
test('Buscar: tareas, agentes y rutinas (todas las palabras, sin tildes) y nada con una letra', () => {
  const datos = { tareas: [{ id: 't1', title: 'Llamar al banco' }, { id: 't2', title: 'Pieza', piece: true }, { id: 't3', title: 'Banco archivado', archived: true }], agentes: [{ id: 'a', name: 'INVO', role: 'Facturación', does: 'cobra' }], rutinas: [{ id: 'r', title: 'Revisión del lunes', text: 'mira las facturas' }] };
  assert.deepEqual(buscarLocal('llamar BANCO', datos).tareas.map(t => t.id), ['t1']);
  assert.equal(buscarLocal('facturacion', datos).agentes.length, 1);
  assert.equal(buscarLocal('lunes facturas', datos).rutinas.length, 1);
  assert.deepEqual(buscarLocal('a', datos).tareas, []);
});
test('común: el día de una fecha, en palabras', () => {
  assert.equal(diaTexto(Date.parse('2026-10-12T10:00:00'), AHORA), 'lunes 12 oct');
});
test('Dimitri: lo que se manda con las fotos (attach + vision) y nada si una falló o aún sube', () => {
  const ok = { state: 'ready', file: '2026-10/a.png', vision: { file: '2026-10/a.png', media_type: 'image/jpeg', data: 'AAAA' } };
  const s = salida('mira', [ok, { state: 'failed' }, { state: 'uploading' }]);
  assert.deepEqual([s.text, s.attach, s.vision.length, s.perdidas], ['mira', ['2026-10/a.png'], 1, 1]);
  assert.equal(salida('', [ok]).text, 'Mira esta imagen.'); assert.equal(salida('', []), null); assert.equal(salida('', [{ state: 'uploading' }]), null);
  assert.equal(salida('hola', []).attach.length, 0);
});
test('común: la dirección de un archivo se codifica y el teléfono modesto se detecta', () => {
  assert.equal(mediaSrc('2026-10/a b.png', 5), '/media/2026-10/a%20b.png?v=5');
  assert.equal(modesto({ deviceMemory: 1 }), true); assert.equal(modesto({ hardwareConcurrency: 8, deviceMemory: 8 }), false); assert.equal(modesto({ connection: { saveData: true } }), true);
});
test('el equipo B no toca la página de escritorio ni se cuela en ella (su código vive en el paquete móvil)', () => {
  const html = fs.readFileSync(new URL('../src/movil/index.js', import.meta.url), 'utf8');
  for (const v of ['cerebro', 'estudio', 'buscar']) assert.match(html, new RegExp(`vistas/${v}\\.js`));
  assert.match(fs.readFileSync(new URL('../build-movil.mjs', import.meta.url), 'utf8'), /movil-b\.css/);
  const sinMovil = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(!/(from|import\()\s*'[^']*movil\/vistas\//.test(sinMovil)); // nombrarla en un comentario no la mete en la página
});
