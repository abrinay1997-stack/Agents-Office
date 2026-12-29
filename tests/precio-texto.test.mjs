import test from 'node:test';
import assert from 'node:assert/strict';
import { dinero, despues, textoAviso } from '../src/precio-texto.js';

test('el precio lleva coma, y lo que cuesta poco nunca se lee como gratis', () => {
  assert.equal(dinero(0.067), 'US$0,07'); assert.equal(dinero(12.5), 'US$12,50');
  assert.equal(dinero(0.004), 'Menos de US$0,01'); assert.equal(dinero(0), 'Gratis');
});
test('dice lo que queda del tope que se acaba primero, y avisa si no alcanza', () => {
  const b = { costLeftDay: 3, dailyBudget: 5, costLeftMonth: 20, monthlyBudget: 50 };
  assert.equal(despues(1, b), 'Después te quedan US$2,00 de US$5,00 hoy.');
  assert.match(despues(4, b), /^Pasa tu tope: te quedan US\$3,00 hoy/);
  assert.equal(despues(3, b), 'Después te quedan US$0,00 de US$5,00 hoy.');
  assert.equal(despues(1, { monthCost: 2 }), 'Este mes llevas US$2,00.');
  assert.equal(despues(0, b), '');
});
test('el aviso sale con cualquier precio: también con el más chico y con lo que no tiene precio', () => {
  assert.equal(textoAviso({ titulo: 'Vas a crear 1 foto', costo: 0.02 }).cifra, 'US$0,02');
  assert.equal(textoAviso({ costo: 0 }).cifra, 'Gratis');
  assert.equal(textoAviso({ costo: 0, sinPrecio: true }).cifra, 'Sin precio publicado');
});
