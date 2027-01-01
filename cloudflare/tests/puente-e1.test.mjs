// E1 del plan del puente (docs/plan-puente-final.md): el sí se gasta cuando se suelta un intento que PODÍA actuar, y nadie lo relanza sin un sí nuevo. Claude es de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR, crearD1, conLatencia } from './d1-memoria.mjs';

const O = { skip: SALTAR };

test('EL DOBLE DE D1: un lote es una transacción (si una sentencia falla no entra ninguna) y con latencia nadie se cuela en medio', O, async () => {
  const d1 = crearD1(), fila = (id, j = '{}') => d1.prepare("insert into filas (coleccion, id, json, orden, actualizado) values ('x',?,?,0,'')").bind(id, j);
  await assert.rejects(d1.batch([fila('a'), fila('b', '{no es json')]));
  assert.equal(d1._db.prepare("select count(*) n from filas where coleccion = 'x'").get().n, 0, 'la primera tampoco entró');
  const lento = conLatencia(d1, { max: 4 }), f2 = (id) => lento.prepare("insert into filas (coleccion, id, json, orden, actualizado) values ('x',?,'{}',0,'')").bind(id);
  const cuenta = lento.prepare("select count(*) n from filas where coleccion = 'x'");
  const vistos = []; let sigue = true; const mira = (async () => { while (sigue) vistos.push((await cuenta.first()).n); })();
  for (let i = 0; i < 5; i++) await lento.batch([f2('p' + i), f2('q' + i), f2('r' + i)]);
  sigue = false; await mira;
  assert.ok(vistos.every((n) => n % 3 === 0), 'nunca se ve un lote a medias: ' + vistos.join(','));
});
