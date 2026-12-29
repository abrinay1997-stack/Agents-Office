import test from 'node:test';
import assert from 'node:assert/strict';
import { estiloValido, frasePapeles, conPapeles } from '../media/roles-referencia.mjs';

test('sin «Solo el estilo» el motor recibe la idea tal cual', () => {
  assert.equal(frasePapeles(['a.png'], []), '');
  const j = { kind: 'image', prompt: 'x', media: { reference: ['a.png'] } }; assert.equal(conPapeles(j), j);
});
test('dice qué se conserva y de cuál se toma solo el estilo, en el orden en que van', () => {
  assert.match(frasePapeles(['a.png', 'b.png'], ['b.png']), /^Imagen 1: conserva .* Imagen 2: copia solo su estilo/);
  assert.deepEqual(estiloValido(['b.png', 'ajena.png', 3], ['a.png', 'b.png']), ['b.png']);
});
test('la idea guardada no cambia y lo que el motor apunta queda en el trabajo', () => {
  const j = { kind: 'image', prompt: 'mi idea', media: { reference: ['b.png'] }, estilo: ['b.png'] }, v = conPapeles(j);
  assert.match(v.prompt, /^mi idea\n\nImagen 1: copia solo su estilo/);
  v.remote = 'abc'; assert.equal(j.remote, 'abc'); assert.equal(j.prompt, 'mi idea');
});
