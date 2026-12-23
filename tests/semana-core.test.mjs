// El resumen del lunes: solo esta semana, los fallos por causa y la publicidad de verdad (semana-core.mjs). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { lineasSemana, causaDe, fallosTexto, anunciosSemana } from '../semana-core.mjs';

const AHORA = Date.parse('2026-12-21T09:00:00'), DIA = 864e5;
const AGENTES = [{ id: 'ada', name: 'PUBLICIDAD', department: 'marketing' }, { id: 'olead', name: 'TERMÓMETRO', department: 'ops' }];
const t = (id, agent, hace, extra = {}) => ({ id, agent, title: 'Tarea ' + id, state: 'done', doneAt: AHORA - hace * DIA, result: 'Hecho ' + id, ...extra });
const CLAVE = 'Could not complete this task: El proveedor de IA rechazó la clave. Revisa el secreto en Cloudflare y pulsa Reintentar.';

test('una tarea de hace dos meses no vuelve a salir como si fuera de esta semana', () => {
  const l = [t('vieja', 'olead', 54, { result: 'No pude leer Meta: falta el permiso' }), t('nueva', 'ada', 2)];
  const [trabajos] = lineasSemana(l, AGENTES, AHORA);
  assert.match(trabajos, /Tarea nueva/); assert.doesNotMatch(trabajos, /vieja|Meta/);
  assert.match(lineasSemana([l[0]], AGENTES, AHORA)[0], /ninguno$/);
});

test('los fallos se agrupan por causa y los de la clave no bajan la calidad del agente', () => {
  const l = [t('a', 'ada', 1, { error: true, result: CLAVE }), t('b', 'ada', 1, { error: true, result: CLAVE }), t('c', 'ada', 2), t('d', 'olead', 3, { error: true, result: 'Could not complete this task: el archivo venía vacío' })];
  const f = fallosTexto(l, AGENTES, AHORA - 7 * DIA);
  assert.match(f, /2 por esto: el proveedor de IA rechazó la clave \(no es culpa del agente/); assert.match(f, /1 por esto: el archivo venía vacío/);
  const q = lineasSemana(l, AGENTES, AHORA)[2];
  assert.match(q, /PUBLICIDAD 100\/100 \(1\)/); assert.match(q, /TERMÓMETRO 0\/100 \(1\)/);
  assert.equal(fallosTexto([], AGENTES, 0), 'Fallos de la semana: ninguno.');
});

test('cada causa ajena se reconoce; lo demás es de la tarea', () => {
  const c = (result) => causaDe({ result }).id;
  assert.equal(c('La cuenta del proveedor de IA se quedó sin saldo.'), 'saldo'); assert.equal(c('El proveedor de IA está saturado; reintenta en unos minutos.'), 'limite');
  assert.equal(c('No se pudo llamar al proveedor de IA (network)'), 'red'); assert.equal(c('No encontré la nota'), 'tarea'); assert.equal(c(''), 'tarea');
});

test('publicidad: un fallo de lectura no se convierte en «falta conectar»; sin lectura no se afirma nada', () => {
  assert.match(anunciosSemana(null, 'tiempo agotado'), /no los pude leer \(tiempo agotado\)/); assert.match(anunciosSemana(null, 'x'), /no significa que la cuenta esté desconectada/);
  assert.equal(anunciosSemana(null), '');
  assert.match(anunciosSemana({ configurado: false, cuenta: null, motivo: 'falta el token' }), /no conectados — falta el token/);
});
