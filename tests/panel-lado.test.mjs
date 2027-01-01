// El panel de tareas al lado o encima de la vista abierta (1 ene 2027): la regla pura de src/panel-lado.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { modoPanel, ANCHO_PANEL, SITIO_MINIMO } from '../src/panel-lado.js';

test('sin vista flota sobre la oficina, a cualquier ancho', () => {
  for (const ancho of [390, 880, 1024, 1512, 2560]) assert.equal(modoPanel({ ancho, vista: false }), 'flota');
  assert.equal(modoPanel({ ancho: 1512, sub: 440, vista: false }), 'flota');
});

test('con una vista va al lado cuando a la vista le queda sitio', () => {
  assert.equal(modoPanel({ ancho: 1512, vista: true }), 'lado');
  assert.equal(modoPanel({ ancho: 1512, sub: 440, vista: true }), 'lado'); // Dimitri de 440 px al otro lado
  assert.equal(modoPanel({ ancho: 1920, sub: 760, vista: true }), 'lado');
});

test('con una vista va encima cuando no cabe al lado', () => {
  assert.equal(modoPanel({ ancho: 1280, sub: 435, vista: true }), 'encima'); // 1280 con Dimitri
  assert.equal(modoPanel({ ancho: 1024, vista: true }), 'encima');
  assert.equal(modoPanel({ ancho: 1024, sub: 348, vista: true }), 'encima');
  assert.equal(modoPanel({ ancho: 880, vista: true }), 'encima'); // ventana angosta: siempre encima
  assert.equal(modoPanel({ ancho: 390, vista: true }), 'encima');
});

test('el corte es el sitio que le queda a la vista', () => {
  const justo = SITIO_MINIMO + ANCHO_PANEL;
  assert.equal(modoPanel({ ancho: justo, vista: true }), 'lado');
  assert.equal(modoPanel({ ancho: justo - 1, vista: true }), 'encima');
  assert.equal(modoPanel({ ancho: justo + 300, sub: 300, vista: true }), 'lado');
  assert.equal(modoPanel({ ancho: 1512, vista: true, panel: 900 }), 'encima'); // un panel más ancho deja menos sitio
});
