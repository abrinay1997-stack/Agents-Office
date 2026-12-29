// El aviso de precio (28 dic 2026): sale en TODO lo que genera. Aquí, las palabras y que cada puerta que gasta pase por él.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vasACrear, dinero } from '../src/precio-texto.js';
const lee = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const cuerpo = (s, desde, hasta) => { const i = s.indexOf(desde); assert.ok(i > 0, desde); return s.slice(i, s.indexOf(hasta, i)); };

test('vas a crear: en singular y en plural, según lo que se crea', () => {
  assert.equal(vasACrear('image', 1), 'Vas a crear 1 foto'); assert.equal(vasACrear('image', 4), 'Vas a crear 4 fotos');
  assert.equal(vasACrear('video'), 'Vas a crear 1 video'); assert.equal(vasACrear('audio', 2), 'Vas a crear 2 audios');
  assert.equal(vasACrear('music', 2), 'Vas a crear 2 canciones'); assert.equal(vasACrear('', 3), 'Vas a crear 3 archivos');
  assert.equal(dinero(0.004), 'Menos de US$0,01');
});
test('los lotes avisan antes de ponerse a gastar: al lanzar, al seguir y al rehacer una foto', () => {
  const s = lee('src/studio-lotes.js');
  for (const f of ['async function lanzar(', 'async function patchLote(', 'async function accionFila(']) { const c = cuerpo(s, f, 'await api('); assert.match(c, /await aviso\(/, f); }
});
test('Dimitri avisa antes de llamar a la única ruta que gasta por él', () => {
  assert.match(cuerpo(lee('src/sub.js'), 'async function generate(', "fetch('/api/sub/studio'"), /await avisoPrecio\(/);
});
