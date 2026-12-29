// Grafito y platino por zonas (26 dic 2026): el texto se lee en cada zona, Calendario y Contenido no son iguales, y el Estudio sigue el tema elegido (28 dic 2026).
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { pintarTema, elegirTema } from '../src/tema-estudio.js';
const css = readFileSync('src/css/marca.css', 'utf8');
const bloque = sel => { const i = css.indexOf(sel + ' {'); assert.ok(i >= 0, sel); return Object.fromEntries([...css.slice(i, css.indexOf('}', i)).matchAll(/(--[\w-]+): (#[0-9A-F]{6})/g)].map(m => [m[1], m[2]])); };
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
test('el texto de cada zona pasa 4,5:1 en claro y en oscuro', () => {
  for (const s of ['\n#calOv', '\n#ctOv', 'body.dark #calOv', 'body.dark #ctOv']) {
    const v = bloque(s);
    for (const t of ['--bd-tinta', '--bd-gris']) assert.ok(contraste(v[t], v['--bd-fondo']) >= 4.5, `${s} ${t}`);
    if (v['--grey']) for (const f of ['--cream', '--cv-card', '--cv-soft']) if (v[f]) assert.ok(contraste(v['--grey'], v[f]) >= 4.5, `${s} gris sobre ${f}`);
  }
});
test('Calendario y Contenido no comparten fondo', () => {
  for (const o of ['\n', 'body.dark ']) { const a = bloque(o + '#calOv'), b = bloque(o + '#ctOv'); assert.notEqual(a['--cream'], b['--cream']); assert.notEqual(a['--bd-fondo'], b['--bd-fondo']); }
});
test('el Estudio sigue el tema elegido; solo la página de inicio va siempre en oscuro', () => {
  const c = new Set(), b = { dataset: {}, classList: { contains: x => c.has(x), toggle: (x, on) => { if (on) c.add(x); else c.delete(x); } } };
  elegirTema(false, b); assert.ok(!c.has('dark'));
  for (const abierto of ['studioOpen', 'mv-estudio']) {
    c.add(abierto); pintarTema(b); assert.ok(!c.has('dark'), abierto + ' en claro');
    elegirTema(true, b); assert.ok(c.has('dark'), abierto + ' en oscuro');
    elegirTema(false, b); c.delete(abierto);
  }
  c.add('ini-ve'); pintarTema(b); assert.ok(c.has('dark')); c.delete('ini-ve'); pintarTema(b); assert.ok(!c.has('dark'), 'vuelve al claro');
});
