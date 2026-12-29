import test from 'node:test';
import assert from 'node:assert/strict';
import { sistemaIdea, leerIdea } from '../media/mejorar-idea.mjs';

test('la idea se ordena sin agente ni marca, según lo que se va a generar', () => {
  for (const kind of ['image', 'video', 'music', 'audio', 'raro']) for (const lang of ['es', 'en']) {
    const s = sistemaIdea({ kind, lang });
    assert.doesNotMatch(s, /PanaClaw|director de arte|cámara/i); assert.match(s, /ninguna marca/);
  }
  assert.match(sistemaIdea({ kind: 'video' }), /VIDEO/); assert.match(sistemaIdea({ kind: 'music' }), /MÚSICA/);
  assert.match(sistemaIdea({ kind: 'audio', lang: 'en' }), /solo el texto/, 'lo que se dice no se traduce');
});

test('leerIdea: el JSON con su traducción, y texto plano si llegó así', () => {
  assert.deepEqual(leerIdea('```json\n{"prompt":"a cup","es":"una taza"}\n```', { lang: 'en' }), { prompt: 'a cup', es: 'una taza', lang: 'en' });
  assert.deepEqual(leerIdea('"una taza\nroja"', { lang: 'es' }), { prompt: 'una taza roja', es: '', lang: 'es' });
  assert.equal(leerIdea('Hola, Panamá', { kind: 'audio', lang: 'en' }).lang, 'es');
});
