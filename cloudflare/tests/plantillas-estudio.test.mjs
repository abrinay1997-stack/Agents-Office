// Las plantillas del Estudio en la nube: las mismas rutas y la misma nota que la oficina local (plantillas-core.mjs). No gastan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { manejar } from '../worker/lib/rutas.js';
import { crearNota } from '../worker/lib/cerebro.js';
import { SALTAR, crearD1, sembrar, envDePrueba, pedir } from './d1-memoria.mjs';
import { crearR2 } from './r2-memoria.mjs';

async function montar(rol = 'admin') {
  const d1 = crearD1(), u = await sembrar(d1, { rol }), env = { ...envDePrueba(d1), MEDIA: crearR2() };
  const r = await pedir(manejar, env, '/api/acceso', { metodo: 'POST', cuerpo: { email: u.email, contrasena: u.clave } });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const api = async (ruta, o = {}) => { const x = await pedir(manejar, env, ruta, { ...o, cookie }); return { status: x.status, j: await x.json() }; };
  return { d1, db: env.DB, api };
}
const P = { nombre: 'De post a historia', kind: 'image', modelo: 'muse-image', ajustes: { aspectRatio: '9:16', quality: 'high' }, n: 1, prompt: 'Mantén el fondo', estilo: ['2026-10/a.webp', '../b'] };
const RUTA = '/api/media/plantillas';

test('guardar, listar, reemplazar conservando las notas del dueño y borrar a la papelera del Cerebro', { skip: SALTAR }, async () => {
  const { db, api } = await montar();
  assert.deepEqual((await api(RUTA)).j, { plantillas: [] });
  const a = await api(RUTA, { metodo: 'POST', cuerpo: P });
  assert.equal(a.status, 200, JSON.stringify(a.j)); assert.equal(a.j.reemplazo, false); assert.equal(a.j.plantilla.id, 'pl-de-post-a-historia');
  const l = (await api(RUTA)).j.plantillas;
  assert.equal(l.length, 1); assert.deepEqual(l[0].ajustes, P.ajustes); assert.equal(l[0].prompt, P.prompt); assert.deepEqual(l[0].estilo, ['2026-10/a.webp']); assert.equal(l[0].nota, undefined);
  await db.prepare('update notas set texto = texto || ? where nombre = ?').bind('Para los lanzamientos.\n', P.nombre).run();
  const b = await api(RUTA, { metodo: 'POST', cuerpo: { ...P, prompt: 'otro' } });
  assert.equal(b.j.reemplazo, true);
  const n = await db.prepare('select texto, grupo from notas where nombre = ?').bind(P.nombre).first();
  assert.match(n.texto, /Para los lanzamientos/); assert.match(n.texto, /otro/); assert.equal(n.grupo, 'Estudio');
  assert.equal((await api(`${RUTA}/pl-de-post-a-historia`, { metodo: 'DELETE' })).status, 200);
  assert.equal((await api(RUTA)).j.plantillas.length, 0);
  assert.equal((await db.prepare('select count(*) n from notas_papelera').first()).n, 1);
  assert.equal((await api(`${RUTA}/pl-de-post-a-historia`, { metodo: 'DELETE' })).status, 404);
});

test('sin nombre, 400; una nota del Cerebro con el mismo nombre no se pisa; con rol «lectura» solo se mira', { skip: SALTAR }, async () => {
  const { db, api } = await montar();
  assert.equal((await api(RUTA, { metodo: 'POST', cuerpo: { nombre: ' ' } })).status, 400);
  await crearNota(db, { nombre: 'Mi nota', texto: 'plantilla de siempre', grupo: 'Estudio' });
  assert.equal((await api(RUTA)).j.plantillas.length, 0);
  assert.equal((await api(RUTA, { metodo: 'POST', cuerpo: { ...P, nombre: 'Mi nota' } })).status, 409);
  const l = await montar('lectura');
  assert.equal((await l.api(RUTA)).status, 200);
  assert.equal((await l.api(RUTA, { metodo: 'POST', cuerpo: P })).status, 403);
  assert.equal((await l.api(`${RUTA}/pl-x`, { metodo: 'DELETE' })).status, 403);
});
