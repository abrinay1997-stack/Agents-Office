// Una sola lista de acciones para la tarjeta y la imagen abierta (IMG-09 · IMG-48; diseño aprobado el 29 dic 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { acciones, tipoDe } from '../src/studio-acciones.js';

const ids = l => l.map(x => x.id);
const de = (a, g) => ids(a.grupos.find(x => x.id === g)?.items || []);
const todo = { calendario: true, dimitri: true, tarea: true, preset: true, precioVariar: 'US$0.07' };

test('una imagen: Descargar a la vista y el resto en «Más», con la papelera aparte y de última', () => {
  const a = acciones({ file: 'a.png', prompt: 'taza', kind: 'image' }, todo);
  assert.deepEqual(ids(a.fila), ['dl']);
  assert.deepEqual(de(a, 'mano'), ['fav', 'cal']);
  assert.deepEqual(de(a, 'crear'), ['vary', 'again', 'anim', 'ref']);
  assert.deepEqual(de(a, 'organizar'), ['copy', 'move', 'dimitri', 'dept', 'preset', 'task']);
  assert.equal(a.borrar.id, 'del');
  assert.equal(a.grupos.find(g => g.id === 'crear').items[0].precio, 'US$0.07', 'Variar dice su precio');
});

test('ninguna acción sale dos veces, y la papelera nunca va dentro de un grupo', () => {
  for (const it of [{ file: 'a.png' }, { file: 'v.mp4', kind: 'video' }, { file: 'x.mp3', kind: 'audio' }, { file: 'u.png', upload: true }]) {
    const a = acciones(it, { ...todo, voz: true }); const l = [...ids(a.fila), ...a.grupos.flatMap(g => ids(g.items)), a.borrar.id];
    assert.equal(new Set(l).size, l.length, `${it.file}: ${l}`);
    assert.ok(!a.grupos.flatMap(g => ids(g.items)).includes('del'));
  }
});

test('una subida no se repite; un video no se varía ni es referencia; un audio no se publica', () => {
  assert.ok(!de(acciones({ file: 'u.png', upload: true }, todo), 'crear').includes('again'));
  assert.deepEqual(de(acciones({ file: 'v.mp4', kind: 'video' }, todo), 'crear'), ['again']);
  assert.deepEqual(de(acciones({ file: 'v.mp4', kind: 'video', upload: true }, todo), 'crear'), [], 'sin nada que crear, el grupo no sale');
  const aud = acciones({ file: 'x.mp3', kind: 'audio' }, { ...todo, voz: true });
  assert.deepEqual(de(aud, 'crear'), ['othervoice', 'again']);
  assert.ok(!de(aud, 'mano').includes('cal'));
});

test('lo que la oficina no tiene no aparece, y la favorita cambia su nombre', () => {
  const a = acciones({ file: 'a.png', fav: true }, {});
  assert.deepEqual(de(a, 'organizar'), ['copy', 'move', 'dept']);
  assert.equal(a.grupos[0].items[0].label, 'Quitar de favoritas');
  assert.equal(tipoDe({ file: 'b.webm' }), 'vid'); assert.equal(tipoDe(null), 'img');
});

test('ninguna acción se llama Editar ni Cámara (decisiones del 28 dic 2026)', () => {
  const l = acciones({ file: 'a.png' }, todo); const n = [...l.fila, ...l.grupos.flatMap(g => g.items), l.borrar].map(x => x.label).join('|');
  assert.doesNotMatch(n, /Editar|C[aá]mara/);
});
