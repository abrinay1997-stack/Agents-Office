// 1 ene 2027 — el buscador de Ajustes (src/ajustes-buscar.js), con los campos DE VERDAD de settings.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarAjustes } from '../src/ajustes-buscar.js';
import { FIELDS, GROUPS } from '../settings.mjs';

const secciones = [['nube-perfil', 'Mi perfil'], ...GROUPS, ['cifras', 'Cifras de la empresa'], ['voz', 'Voz de marca'], ['atajos', 'Atajos de teclado'], ['nube-salir', 'Salir']];
const busca = (q, d = { secciones, fields: FIELDS }, max) => buscarAjustes(q, d, max);

test('«tope» encuentra los de Costos y el del Estudio, y cada resultado dice su sección y su campo', () => {
  const r = busca('tope'), tabs = new Set(r.map(x => x.tab));
  assert.ok(tabs.has('costos') && tabs.has('estudio'), [...tabs].join());
  const c = r.find(x => x.path === 'costs.perAgentDay'); assert.equal(c.seccion, 'Costos'); assert.match(c.campo, /Tope de cada agente al día/);
  assert.ok(r.every(x => x.tab && x.seccion && typeof x.path === 'string'));
});

test('sin tildes ni mayúsculas, en los dos sentidos', () => {
  assert.ok(busca('CAMPAÑA').some(x => x.path === 'anuncios.topeCampana'));
  assert.ok(busca('campana').some(x => x.path === 'anuncios.topeCampana'));
  assert.ok(busca('dia').some(x => /día/.test(x.campo)), 'escribir «dia» encuentra «día»');
  const v = busca('Tópe  AGENTE   día'); assert.equal(v[0].path, 'costs.perAgentDay', 'el que lo dice en su nombre va primero');
  assert.ok(v.length < busca('tope').length && v.every(x => /agente/i.test(x.campo + FIELDS.find(f => f.path === x.path).help)), 'varias palabras: tienen que estar todas');
});

test('vacío o solo espacios no da nada; lo que no existe tampoco', () => {
  assert.deepEqual(busca(''), []); assert.deepEqual(busca('   '), []); assert.deepEqual(busca(null), []); assert.deepEqual(busca('zzzzqq'), []);
  assert.deepEqual(buscarAjustes('tope'), [], 'sin secciones ni campos no falla');
});

test('como mucho 12 (o los que se pidan), y nunca un campo repetido', () => {
  const r = busca('a'); assert.equal(r.length, 12);
  assert.equal(busca('a', undefined, 5).length, 5);
  const claves = busca('e', undefined, 500).map(x => x.tab + '|' + x.path); assert.equal(new Set(claves).size, claves.length);
});

test('orden: la sección que se llama así, luego los campos por su nombre y al final los que solo lo dicen en la ayuda', () => {
  const r = busca('costos'); assert.deepEqual([r[0].tab, r[0].campo, r[0].path], ['costos', '', ''], 'la sección va primero, entera');
  const t = busca('tope', undefined, 500), porAyuda = t.findIndex(x => x.campo && !/tope/i.test(x.campo));
  assert.ok(porAyuda > 0, 'hay alguno que solo lo dice en la ayuda');
  assert.ok(t.slice(porAyuda).every(x => !/tope/i.test(x.campo)), 'después del primero «por la ayuda» no vuelve uno «por el nombre»');
});

test('las secciones de la nube y las acciones se encuentran por su nombre', () => {
  assert.deepEqual([busca('perfil')[0].tab, busca('perfil')[0].path], ['nube-perfil', '']);
  assert.ok(busca('salir').some(x => x.tab === 'nube-salir' && !x.path));
  assert.ok(busca('atajos').some(x => x.tab === 'atajos'));
});

test('un campo de una sección que esta cuenta no ve no se ofrece', () => {
  const sinCostos = secciones.filter(([k]) => k !== 'costos'), r = busca('tope', { secciones: sinCostos, fields: FIELDS }, 500);
  assert.ok(r.length > 0 && r.every(x => x.tab !== 'costos'));
});
