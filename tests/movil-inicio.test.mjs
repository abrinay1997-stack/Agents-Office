// Versión móvil, Inicio (1 nov 2026): lo puro, con los casos reales de las capturas del dueño. Los instantes son fijos: nada depende de la hora de la máquina.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { avisosSinRepetir, normaTexto } from '../src/movil/inicio-puro.js';

// sábado 31 oct 2026, 11:40 hora local de la máquina
const AHORA = new Date(2026, 9, 31, 11, 40).getTime(), H = 3600e3, DIA = 864e5;
const manana9 = new Date(2026, 10, 1, 9, 0).getTime();

test('avisos: el mismo aviso (dos veces, una con ⚑) sale una sola vez, el más nuevo', () => {
  const t = 'Mañana vence «Decidir si pausamos la campaña de Meta y qué se rehace» y aún no empezó (Abrinay).';
  const notices = [
    { id: 'a', kind: 'limite', task: 'T1', level: 'info', text: t, t: AHORA - 24 * H, read: false },
    { id: 'b', kind: 'limite', task: 'T1', level: 'info', text: '⚑ ' + t, t: AHORA - 23 * H, read: false },
    { id: 'c', kind: 'limite', task: 'T2', level: 'info', text: 'Mañana vence «Plan de mejora de la campaña y borradores de anuncios» y aún no empezó (LÍDER MARKETING).', t: AHORA - 24 * H, read: false },
  ];
  const r = avisosSinRepetir(notices, { ahora: AHORA });
  assert.equal(r.total, 2);
  const dec = [...r.hoy, ...r.antes].find(n => n.task === 'T1');
  assert.equal(dec.veces, 2); assert.equal(dec.id, 'b', 'queda el más nuevo');
});

test('avisos: lo de hoy y lo anterior van separados; lo leído no cuenta (salvo que se pida)', () => {
  const inicio = new Date(2026, 9, 31).getTime();
  const notices = [
    { id: '1', kind: 'x', text: 'Hoy temprano', t: inicio + H, read: false },
    { id: '2', kind: 'x', text: 'Ayer a la noche', t: inicio - H, read: false },
    { id: '3', kind: 'x', text: 'Ya leído', t: inicio + 2 * H, read: true },
  ];
  const r = avisosSinRepetir(notices, { ahora: AHORA });
  assert.deepEqual(r.hoy.map(n => n.id), ['1']); assert.deepEqual(r.antes.map(n => n.id), ['2']);
  assert.equal(avisosSinRepetir(notices, { ahora: AHORA, leidos: true }).total, 3);
  assert.deepEqual(avisosSinRepetir(null), { hoy: [], antes: [], total: 0 });
});

test('avisos: dos tareas distintas con el mismo texto NO se funden', () => {
  const n = [{ id: 'a', task: 'T1', kind: 'limite', text: 'Hoy vence «X».', t: AHORA }, { id: 'b', task: 'T2', kind: 'limite', text: 'Hoy vence «X».', t: AHORA }];
  assert.equal(avisosSinRepetir(n, { ahora: AHORA }).total, 2);
  assert.equal(normaTexto('⚑  Mañana `vence`'), 'mañana vence');
});

test('avisos: lo que se repitió lo dice («×2») en la hoja', async () => {
  const r = avisosSinRepetir([{ id: 'a', task: 'T', kind: 'x', text: 'Hoy vence «X».', t: AHORA }, { id: 'b', task: 'T', kind: 'x', text: 'Hoy vence «X».', t: AHORA - H }], { ahora: AHORA });
  assert.equal(r.hoy[0].veces, 2);
  const f = '../src/movil/avisos.js'; assert.match(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), /n\.veces > 1 \? `<span class="mv-iav-x"/, f + ' pinta ×N');
});

test('estructura: la campanita no flota en el teléfono y el chat no se parece a Dimitri', () => {
  const notas = fs.readFileSync(new URL('../cloudflare/public/nube-notas.js', import.meta.url), 'utf8'), css = fs.readFileSync(new URL('../cloudflare/public/nube.css', import.meta.url), 'utf8');
  assert.match(notas, /#mvRoot \.mv-bar-der/, 'vive en la cabecera de la versión móvil');
  assert.match(css, /\.nt-campana\.nt-en-cab[^{]*\{[^}]*position: relative[^}]*bottom: auto/);
  const chat = fs.readFileSync(new URL('../cloudflare/public/nube-chat.js', import.meta.url), 'utf8');
  assert.match(chat, /Chat del equipo/); assert.doesNotMatch(chat, /M21 12a8 8 0 0 1-11\.6 7\.1/, 'ya no es la burbuja');
  const inicio = fs.readFileSync(new URL('../src/movil/vistas/inicio.js', import.meta.url), 'utf8');
  assert.ok(inicio.indexOf('ini-dim') > 0 && inicio.indexOf('Esperan tu OK') > 0 && inicio.indexOf('Lo tuyo hoy') > inicio.indexOf('Esperan tu OK'), 'Dimitri, lo que espera tu OK y lo tuyo de hoy; nada más');
});

test('ninguna clase del inicio se llama como la de otra pantalla (28 dic 2026: la luz de Crear y la de Estado se movieron de sitio)', () => {
  const css = f => fs.readFileSync(new URL('../src/css/' + f, import.meta.url), 'utf8'), propias = new Set([...css('movil-inicio.css').matchAll(/(?:^|\n|\} )\.((?:md|ini)-[a-z0-9-]+) \{/g)].map(m => m[1]));
  assert.ok(propias.size > 5);
  for (const f of ['movil.css', 'movil-b.css', 'movil-c.css', 'movil-d.css', 'movil-e.css']) for (const c of propias) assert.doesNotMatch(css(f), new RegExp(`\\.${c}(?![\\w-])`), `${c} ya es de ${f}`);
  assert.doesNotMatch(css('movil-inicio.css'), /\.mv-luz/, 'la luz de la foto es .ini-luz');
});
