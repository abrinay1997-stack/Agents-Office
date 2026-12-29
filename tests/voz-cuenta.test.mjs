import test from 'node:test';
import assert from 'node:assert/strict';
import { vozDe, notaDeVoz } from '../contenido/voz-cuenta.mjs';
import { promptMejorar } from '../contenido/mejorar.mjs';

const cuentas = [
  { id: 'facebook:1', red: 'facebook', nombre: 'PanaClaw Studio', paginaId: '1' }, { id: 'instagram:11', red: 'instagram', usuario: 'pana.claw', paginaId: '1' },
  { id: 'facebook:2', red: 'facebook', nombre: 'Avalon Music', paginaId: '2' }, { id: 'instagram:22', red: 'instagram', usuario: 'avalon_davies', paginaId: '2' },
  { id: 'instagram:33', red: 'instagram', usuario: 'patitasvip_', paginaId: '3' },
];
const v = (c, red, notas = []) => vozDe({ pieza: { redes: ['instagram', 'facebook'], cuentas: c }, red, negocio: 'PanaClaw', cuentas, metaPagina: '1', notas });

test('la cuenta del negocio, o ninguna conocida, escribe como siempre', () => {
  for (const x of [v({}, ''), v({}, 'facebook'), v({ instagram: 'instagram:11' }, 'instagram'), v({ instagram: 'instagram:999' }, 'instagram'), v({}, 'tiktok')]) { assert.equal(x.nota, 'voice'); assert.equal(x.propia, true); assert.equal(x.aviso, ''); }
  assert.equal(vozDe({ pieza: { redes: ['instagram'] }, red: '', negocio: 'PanaClaw', cuentas: [], notas: [] }).nota, 'voice');
});

test('otra cuenta usa su nota de voz; sin ella, neutro y lo dice', () => {
  const con = v({ instagram: 'instagram:22' }, '', ['voz-bukoflow', 'voz-avalon-davies']);
  assert.deepEqual([con.nota, con.propia, con.empresa, con.aviso], ['voz-avalon-davies', false, '@avalon_davies', '']);
  assert.equal(v({ instagram: 'instagram:22' }, 'facebook', ['voz-avalon-davies']).nota, 'voz-avalon-davies', 'su página de Facebook es la misma marca');
  const sin = v({ instagram: 'instagram:33' }, 'instagram');
  assert.equal(sin.nota, ''); assert.match(sin.aviso, /@patitasvip_ todavía no tiene su nota de voz/);
  assert.equal(notaDeVoz({ usuario: 'patitasvip_' }, ['voz-patitasvip']), 'voz-patitasvip');
});

test('el prompt de otra cuenta no se presenta como PanaClaw y aparta su marca', () => {
  const a = { name: 'CREADOR', role: 'Contenido', does: 'Escribe.' };
  const otra = promptMejorar({ empresa: '@bukoflow', propia: false, notaVoz: 'voz-bukoflow', voz: 'Directa y de calle', agente: a, instrucciones: 'Vende webs.', pieza: { texto: 'hola' } }).system;
  assert.doesNotMatch(otra, /de PanaClaw/); assert.match(otra, /ESTA PUBLICACIÓN ES DE @bukoflow/); assert.match(otra, /nota voz-bukoflow/);
  const propia = promptMejorar({ empresa: 'PanaClaw', voz: 'Clara', agente: a, pieza: { texto: 'hola' } }).system;
  assert.match(propia, /\(Contenido\) de PanaClaw\./); assert.match(propia, /nota voice/); assert.doesNotMatch(propia, /ESTA PUBLICACIÓN ES DE/);
});
