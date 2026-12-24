// Añadir una tarea TUYA (24 dic 2026): la hora que escribes se guarda, un título largo no pierde texto y la pila móvil sabe qué hay debajo de una hoja.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leerRapida, limiteMio } from '../tareas/rapida.mjs';
import { crearPila } from '../src/movil/nav.js';

const AHORA = new Date(2026, 11, 24, 10, 0).getTime();

test('«el viernes a las 9» guarda el día Y la hora; sin hora, solo el día', () => {
  assert.equal(limiteMio(leerRapida('Llamar al banco mañana a las 9', new Date(AHORA))), '2026-12-25T09:00');
  assert.match(limiteMio(leerRapida('Llamar al banco para mañana', new Date(AHORA))), /^2026-12-25$/);
  assert.equal(limiteMio(leerRapida('Llamar al banco', new Date(AHORA))), null);
});

test('la pila sabe qué pantalla hay debajo de las hojas y de los paneles de fuera', () => {
  const p = crearPila(), esc = { tipo: 'escritorio' };
  p.push(esc); p.push({ tipo: 'externa' }); p.push({ tipo: 'hoja' });
  assert.equal(p.fondo(), esc); assert.equal(p.todas().length, 3);
  p.quitar(esc); assert.equal(p.fondo(), null);
});

test('lo que el calendario esconde en el mes se esconde de verdad («+N más» no se veía)', () => {
  assert.match(readFileSync(new URL('../src/shell.html', import.meta.url), 'utf8'), /\.cv-ev\[hidden\] \{ display: none; \}/);
});
