// El panel de tareas al lado o encima de la vista abierta (1 ene 2027): la regla pura de src/panel-lado.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { modoPanel, ANCHO_PANEL, SITIO_MINIMO, cederPanel, dentroDeLaVista } from '../src/panel-lado.js';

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

test('encima solo se queda si la persona lo abrió ahí: si llega sin pedirlo se pliega solo, y vuelve solo al salir', () => {
  const c = (modo, cambio, abierto, porSistema = false) => cederPanel({ modo, cambio, abierto, porSistema });
  assert.equal(c('encima', true, true), 'plegar', 'se abre una vista a 1024 con el panel abierto: se pliega (tapaba la ✕ de la vista)');
  assert.equal(c('encima', true, false), null, 'ya estaba plegado');
  assert.equal(c('encima', false, true), null, 'la persona pulsa T con la vista abierta: se queda encima');
  assert.equal(c('encima', false, true, true), 'suelta', 'lo había plegado la oficina y la persona lo abre: ya es cosa suya');
  assert.equal(c('encima', false, false, true), null, 'plegado por la oficina y nada cambia: sigue plegado');
  assert.equal(c('flota', true, false, true), 'abrir', 'se cierra la vista: vuelve como estaba');
  assert.equal(c('lado', true, false, true), 'abrir', 'la ventana crece y ya cabe al lado: vuelve');
  assert.equal(c('flota', true, false, false), null, 'lo plegó la persona: no se abre solo');
  assert.equal(c('lado', true, true, false), null, 'al lado no estorba: no se toca');
});

test('la ventanita de un día no cae bajo el panel: se queda dentro de la vista', () => {
  assert.equal(dentroDeLaVista({ izq: 1121, ancho: 372, tope: 1132 }), 748, 'el domingo a 1512 con el panel al lado (salía en 1121–1493)');
  assert.equal(dentroDeLaVista({ izq: 600, ancho: 372, tope: 1132 }), null, 'si cabe, no se mueve');
  assert.equal(dentroDeLaVista({ izq: 300, ancho: 372, tope: 380 }), 12, 'nunca sale por la izquierda');
});

test('en Tareas, que ya enseña la misma lista, el panel cede solo; si la persona lo pide se queda al lado', () => {
  const c = (cambio, abierto, porSistema = false) => cederPanel({ modo: 'lado', cambio, abierto, porSistema, repite: true });
  assert.equal(c(true, true), 'plegar', 'se entra en Tareas con el panel puesto: se pliega');
  assert.equal(c(true, false), null, 'ya estaba plegado: nada');
  assert.equal(c(false, true, true), 'suelta', 'la persona lo abre con T: se queda');
  assert.equal(cederPanel({ modo: 'lado', cambio: true, abierto: false, porSistema: true }), 'abrir', 'al pasar a otra vista vuelve');
});
