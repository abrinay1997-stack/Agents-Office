// La marca de los departamentos en el teléfono: el orden oficial, el nombre del dueño escapado y el símbolo al lado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ORDEN_DEPTOS, MARCA } from '../src/marca-deptos.js';
import { DEPTS, ponerNombres } from '../src/movil/deptos.js';
import { placa, conSimbolo, campoDepto } from '../src/movil/placa.js';

test('el teléfono lista los departamentos en el orden oficial', () => assert.deepEqual(Object.keys(DEPTS), ORDEN_DEPTOS));
test('la placa lleva el nombre del dueño (escapado), su número, su frase y su símbolo', () => {
  ponerNombres({ sales: '<b>Buko</b>' });
  const h = placa('sales', { extra: '3 agentes' });
  assert.match(h, /&lt;b&gt;Buko/); assert.ok(!h.includes('<b>Buko'));
  assert.match(h, /mv-placa-o" aria-hidden="true">3</); assert.ok(h.includes(MARCA.sales.frase)); assert.ok(h.includes('#md-sales'));
  assert.match(conSimbolo('sales'), /md-ficha.*&lt;b&gt;/);
});
test('un departamento desconocido no rompe nada', () => {
  assert.equal(placa('x'), ''); assert.equal(conSimbolo('<x>'), '&lt;x&gt;'); assert.equal(conSimbolo(null), ''); assert.ok(!campoDepto('', '<select></select>').includes('md-ficha'));
});
