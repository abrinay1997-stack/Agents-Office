// La página de inicio en 3D (27 dic 2026, src/inicio/): lo puro, que cada personaje sea un puesto de verdad y que el paquete vaya aparte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { construirInicio } from '../build-inicio.mjs';
import { DEPTO, ID, bonito, saludo, resumenTareas } from '../src/inicio/nombres.js';
import { secciones } from '../src/inicio/chat.js';

const lee = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('cada personaje es un puesto del roster, sin faltar ni repetir ninguno, y cada isla un departamento', () => {
  const { agents } = JSON.parse(lee('office.agents.json')), ids = Object.values(ID);
  assert.equal(new Set(ids).size, ids.length, 'un puesto tiene dos personajes');
  assert.deepEqual([...ids].sort(), agents.map(a => a.id).sort());
  assert.deepEqual(Object.values(DEPTO).sort(), [...new Set(agents.map(a => a.department))].sort());
});

test('el saludo cambia con la hora y usa solo el primer nombre; sin cuenta, no inventa uno', () => {
  const a = h => saludo(new Date(2026, 11, 27, h, 30), 'Ana Pérez');
  assert.deepEqual(a(9), { fecha: 'Domingo, 27 de diciembre', saludo: 'Buenos días, Ana' });
  assert.equal(a(12).saludo, 'Buenas tardes, Ana'); assert.equal(a(19).saludo, 'Buenas noches, Ana'); assert.equal(a(3).saludo, 'Buenas noches, Ana');
  assert.equal(saludo(new Date(2026, 11, 27, 9), '').saludo, 'Buenos días');
});

test('los nombres se leen como se escriben', () => {
  assert.equal(bonito('DIRECCIÓN'), 'Dirección'); assert.equal(bonito('PANACLAW'), 'PanaClaw'); assert.equal(bonito('BukoFlow'), 'BukoFlow'); assert.equal(bonito(''), '');
});

test('lo tuyo de hoy: la primera y cuántas más; sin tareas no sale nada', () => {
  assert.equal(resumenTareas(null), null); assert.equal(resumenTareas({ pendientes: [] }), null);
  assert.deepEqual(resumenTareas({ pendientes: [{ title: 'Llamar' }] }), { titulo: 'Llamar', detalle: 'Para hoy' });
  assert.equal(resumenTareas({ pendientes: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] }).detalle, 'Para hoy · y 2 más');
});

test('la ficha se arma con lo que hay y dice cuando no hay nada', () => {
  const v = secciones({ agent: {} });
  assert.deepEqual(v.map(x => x.titulo), ['Instrucciones', 'Habilidades', 'Modelo y conexiones', 'Historial']);
  assert.ok(v.every(x => x.lineas.length), 'ninguna sección queda en blanco');
  const s = secciones({ agent: { does: 'Contesta.', brief: '- Uno\n- Dos', model: 'opus' }, skills: [{ name: 'ventas' }], lessons: { rules: ['Sin guiones'] }, stats: { done: 1 }, recent: [{ title: 'Carta', state: 'done', id: 'x' }] });
  assert.deepEqual(s[0].lineas, ['Contesta.', 'Uno', 'Dos']);
  assert.deepEqual(s.find(x => x.titulo === 'Lo que le has enseñado').lineas, ['Sin guiones']);
  assert.equal(s.at(-1).lineas[0], '1 trabajo hecho');
});

test('el paquete va aparte: lleva la escena, no lleva three.js, y la página no lleva nada de src/inicio/', async () => {
  const x = await construirInicio();
  assert.match(x.js, /AO_INICIO=\{/);
  assert.ok(x.js.length < 150 * 1024, `el paquete pesa ${Math.round(x.js.length / 1024)} KB: ¿se coló three.js?`);
  const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', write: false, target: 'es2020', metafile: true, logLevel: 'silent' });
  const f = Object.keys(Object.values(r.metafile.outputs)[0].inputs);
  assert.deepEqual(f.filter(n => n.startsWith('src/inicio/')), []);
  assert.ok(f.includes('src/inicio-carga.js'));
});

test('sin conversación, la atenuación del chat nace apagada (la pantalla no abre a oscuras)', () => {
  const s = lee('src/inicio/escena.js');
  assert.match(s, /uHab/); assert.doesNotMatch(s, /uHab:\s*\{\s*value:\s*new THREE\.Vector4\(\)/, 'new Vector4() nace con w = 1');
});

test('cada isla trae sus dos mallas ligeras: de lejos no se dibujan un millón de triángulos', () => {
  const b = gunzipSync(readFileSync(new URL('../assets/inicio/oficina.bin', import.meta.url)));
  const J = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString('utf8'));
  let entera = 0, lejos = 0, reflejo = 0;
  for (const u of J.u) {
    assert.equal(u.l?.length, 2, `${u.id}: faltan sus mallas ligeras (node scripts/inicio-lod.mjs)`);
    entera += u.nt; lejos += u.l[0].nt; reflejo += u.l[1].nt;
  }
  assert.ok(lejos < entera * 0.4 && reflejo < entera * 0.12, `${entera} → ${lejos} · ${reflejo}`);
});

test('el dibujo no deja puntos sueltos: sin varyings «flat», con salida protegida y el vidrio transparente', () => {
  const s = lee('src/inicio/sombras.js');
  assert.doesNotMatch(s, /\bflat (in|out)\b/, '«flat» obliga a trabajo extra en Windows');
  assert.match(s, /if\(!\(col\.r\+col\.g\+col\.b<100\.\)\)/, 'un píxel sin valor ensucia el brillo de alrededor');
  const e = lee('src/inicio/escena.js');
  assert.match(e, /CustomBlending/); assert.match(e, /k!='dimitri'&&v<lim/, 'los aros de Dimitri se rompen en la malla ligera');
});

test('el telón de shell.html se pone con las mismas condiciones que la página de inicio, y siempre se quita', () => {
  const guion = lee('src/shell.html').match(/<script>(\(function\(\)\{var p=null[\s\S]*?)<\/script>/)[1], carga = lee('src/inicio-carga.js');
  const decide = new Function('location', 'pref', 'movil', 'navigator', 'matchMedia', 'WebGL2RenderingContext', 'DecompressionStream', 'MOVIL', 'return (' + carga.match(/const quiere = \(\) => ([^\n]+);/)[1] + ')');
  const MOVIL = carga.match(/MOVIL = '([^']+)'/)[1], f = () => {};
  for (const protocol of ['https:', 'file:']) for (const pref of [null, 'nueva', 'foto', 'clasica']) for (const webdriver of [false, true]) for (const version of [null, 'escritorio']) for (const movil of [false, true]) for (const gl of [f, undefined]) {
    const clases = new Set(); let luego = null;
    new Function('location', 'window', 'document', 'localStorage', 'navigator', 'matchMedia', 'WebGL2RenderingContext', 'DecompressionStream', 'setTimeout', guion)({ protocol }, {}, { body: { classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c) } } }, { getItem: (k) => (k === 'ao.movil' ? version : pref) }, { webdriver }, () => ({ matches: movil }), gl, f, (g) => { luego = g; });
    assert.equal(clases.has('ini-pronto'), !!decide({ protocol }, () => pref, () => version, { webdriver }, () => ({ matches: movil }), gl, f, MOVIL), JSON.stringify({ protocol, pref, version, webdriver, movil, gl: !!gl }));
    luego?.(); assert.equal(clases.size, 0);
  }
  assert.match(carga, /classList\.remove\('ini-pronto'\)/);
});

test('el respaldo en foto: cada isla y cada personaje tienen su sitio, y su foto existe', () => {
  const S = JSON.parse(lee('src/inicio/foto-datos.json'));
  assert.deepEqual(Object.keys(S.lejos).filter((k) => k !== 'dimitri').sort(), Object.keys(DEPTO).sort());
  assert.deepEqual(Object.values(S.cerca).flatMap((x) => Object.keys(x)).sort(), Object.values(ID).sort());
  for (const k of ['oficina', ...Object.keys(DEPTO)]) assert.ok(lee(`cloudflare/public/web/inicio-${k}.webp`).length > 1000);
  assert.match(lee('src/inicio-carga.js'), /arranca\(api\)\.then\(usa\)\.catch\(enFoto\)/, 'si el 3D falla sale la foto');
});
