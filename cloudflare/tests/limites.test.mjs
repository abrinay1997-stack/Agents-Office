// Los límites que cambia el dueño (Ajustes → Límites, 28 dic 2026): los de fábrica son los de siempre, lo raro nunca abre un tope, cada campo se usa de verdad y cambiarlo vale al instante.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SALTAR } from './d1-memoria.mjs';
import { mundo } from './mcp-ayudas.mjs';
import { CAMPOS_LIMITES, CAMPOS_IA, CLASES_IA, LIMITES_DE_FABRICA, limiteLimpio, modoLimpio } from '../../limites-campos.mjs';
import { FIELDS, GROUPS, SOLO_NUBE } from '../../settings.mjs';
import { leerLimites, leerPermisosIa } from '../worker/lib/limites.js';
import { motivoFuera } from '../worker/lib/mcp/empresa/datos.js';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
test('cada límite tiene su campo en Ajustes, con rango y su valor de fábrica dentro', () => {
  assert.ok(CAMPOS_LIMITES.length >= 30);
  for (const c of [...CAMPOS_LIMITES, ...CAMPOS_IA]) { assert.ok(FIELDS.includes(c), c.path); assert.ok(GROUPS.some((g) => g[0] === c.group), c.group); assert.ok(SOLO_NUBE.includes(c.group)); }
  for (const c of CAMPOS_LIMITES) assert.ok(c.min <= c.default && c.default <= c.max, c.path);
  assert.equal(LIMITES_DE_FABRICA.gastosIaDia, 40); assert.equal(LIMITES_DE_FABRICA.cambiosIaDia, 500);
});
test('un valor raro nunca abre un tope: vacío o ilegible es el de fábrica, y se queda en su rango; un permiso raro es «confirmar»', () => {
  for (const v of [null, undefined, '', 'muchos', NaN, {}]) assert.equal(limiteLimpio('chatDia', v), 200, String(v));
  assert.equal(limiteLimpio('chatDia', 1e9), 10000); assert.equal(limiteLimpio('chatDia', -5), 1); assert.equal(limiteLimpio('chatDia', '55'), 55);
  for (const v of [null, '', 'si', true, 'LIBRE']) assert.equal(modoLimpio(v), 'confirmar', String(v));
});
test('ningún límite es de adorno: cada clave se usa en el Worker o en Anuncios', () => {
  const arch = (d, acc = []) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) arch(p, acc); else if (/\.m?js$/.test(n)) acc.push(p); } return acc; };
  const codigo = [...arch(join(RAIZ, 'cloudflare/worker')), ...arch(join(RAIZ, 'anuncios'))].map((f) => readFileSync(f, 'utf8')).join('\n');
  const armadas = ['chat', 'ejecutar'].flatMap((q) => [`${q}Minuto`, `${q}Dia`]); // cupoDeModelo arma su nombre: `${que}Minuto`
  assert.match(codigo, /lim\[`\$\{que\}Minuto`\]/); for (const q of ['chat', 'ejecutar']) assert.match(codigo, new RegExp(`cupoDeModelo\\(db, env, '${q}'`));
  assert.deepEqual(Object.keys(LIMITES_DE_FABRICA).filter((k) => !armadas.includes(k) && !new RegExp(`\\b${k}\\b`).test(codigo)), []);
});
test('por el conector sin acceso total no se tocan los límites ni los permisos de la IA', () => { for (const c of [...CAMPOS_LIMITES, ...CAMPOS_IA]) assert.ok(motivoFuera(c.path), c.path); });
test('sin poder leer los ajustes rigen los de fábrica', async () => {
  const rota = { prepare() { throw new Error('D1 caída'); } };
  assert.deepEqual(await leerLimites(rota), LIMITES_DE_FABRICA); assert.deepEqual(await leerPermisosIa(rota), Object.fromEntries(CLASES_IA.map((k) => [k, 'confirmar'])));
});
test('se guarda desde Ajustes y vale al instante; fuera de rango no entra', { skip: SALTAR }, async () => {
  const m = await mundo(), tok = (await m.conectar({ alcance: 'oficina' })).tokens.access_token, crear = (n) => m.llamar(tok, 'tareas_cambiar', { accion: 'crear', texto: 'Tarea ' + n, area: 'marketing' });
  const r = await m.admin('POST', '/api/settings', { changes: { 'limites.cambiosIaMinuto': 1, 'limites.chatDia': 999999 } }); assert.ok(JSON.stringify(r.j.errors).includes('limites.chatDia') || (await leerLimites(m.d1)).chatDia <= 10000);
  assert.equal((await leerLimites(m.d1)).cambiosIaMinuto, 1);
  await crear(1); assert.match((await crear(2)).j.result.content[0].text, /tope de 1 por minuto/);
  await m.admin('POST', '/api/settings', { changes: { 'limites.cambiosIaMinuto': 50 } }); assert.doesNotMatch((await crear(3)).j.result.content[0].text, /por minuto/);
  assert.equal((await m.editor('POST', '/api/settings', { changes: { 'limites.chatDia': 5 } })).status, 403);
});
