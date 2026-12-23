// Conectores que piden INICIAR SESIÓN (23 dic 2026): el permiso completo contra un servicio de mentira que rota su llave de renovación en cada uso (como el calendario de
// Juancito Ads y Economy), la renovación sola, dos tareas a la vez, el permiso vencido, y que ningún secreto salga en claro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { oficina, filas, pagina, todoD1 } from './agentes-ayudas.mjs';
import { servicio, jr, O, URL_C } from './oauth-ayudas.mjs';
import { conectoresActivos } from '../worker/lib/conectores-acceso.js';
import { descubrir, elegirAlcance, ponerAlDia, empezar, terminar } from '../worker/lib/conectores-oauth.js';
import { crearClienteMcp } from '../worker/lib/agentes/mcp-cliente.js';

const CLAVE = 'una-clave-de-cifrado-muy-larga-de-prueba-0123456789'; // secrets-ok
const NUEVO = (o = {}) => ({ nombre: 'calendario', url: URL_C, auth_tipo: 'bearer', departamentos: ['ops'], herramientas_lectura: ['ver_calendario'], ...o });

async function montar(o = {}) {
  const s = servicio(o), of = await oficina({ conector: false, env: { AO_CLAVE_CIFRADO: CLAVE, __pruebas: { fetch: s.fetch } } });
  const p = await pagina(of);
  assert.equal((await p.admin('POST', '/api/conectores', NUEVO())).status, 201);
  return { s, ...of, p, db: of.env.DB };
}
/** Pide el permiso y vuelve como volvería el navegador. → el `location` de la vuelta. */
async function iniciar(m, extra = {}, quien = 'admin') {
  const r = await m.p.admin('POST', '/api/conectores/calendario/oauth', {});
  assert.equal(r.status, 200, r.texto);
  const u = new URL(r.j.url); m.s.reto = u.searchParams.get('code_challenge');
  const q = new URLSearchParams({ code: 'codigo-bueno', state: u.searchParams.get('state'), ...extra });
  return { u, q, vuelta: await m.p[quien]('GET', `/api/conectores/oauth/vuelta?${q}`) };
}
const activo = async (m) => (await conectoresActivos(m.env.DB, m.env)).find((c) => c.nombre === 'calendario');
const vencer = (m, ms) => m.d1._db.prepare('update conectores_oauth set expira = ?').run(Date.now() + ms);
const fila = (m) => filas(m.d1, 'select * from conectores_oauth')[0];

test('el permiso completo: registro, PKCE, vuelta, y el conector queda conectado sin que ningún secreto salga', { skip: SALTAR }, async () => {
  const m = await montar();
  const { u, q, vuelta } = await iniciar(m);
  assert.equal(u.origin + u.pathname, `${O}/oauth/authorize`);
  for (const [k, v] of Object.entries({ response_type: 'code', client_id: 'cliente-1', code_challenge_method: 'S256', resource: URL_C })) assert.equal(u.searchParams.get(k), v, k);
  assert.match(u.searchParams.get('redirect_uri'), /\/api\/conectores\/oauth\/vuelta$/);
  assert.deepEqual(m.s.clientes[0].redirect_uris, [u.searchParams.get('redirect_uri')]);
  assert.equal(vuelta.status, 302);
  assert.equal(filas(m.d1, "select count(*) n from auditoria where detalle like '%sesión iniciada%'")[0].n, 1);
  const lista = await m.p.lectura('GET', '/api/conectores');
  assert.equal(lista.j.conectores[0].oauth, 'conectado'); assert.equal(lista.j.conectores[0].tokenPuesto, true);
  assert.equal((await activo(m))._token, 'ACCESO-SECRETO-1');
  const pr = await m.p.admin('POST', '/api/conectores/probar', { nombre: 'calendario', auth_tipo: 'bearer' });
  assert.equal(pr.j.ok, true, pr.texto); assert.equal(pr.j.herramientas.length, 3);
  // el mismo testigo no sirve dos veces
  await m.p.admin('GET', `/api/conectores/oauth/vuelta?${q}`);
  assert.equal(m.s.canjes, 1);
  const todo = todoD1(m.d1) + lista.texto + pr.texto + vuelta.texto;
  for (const x of ['ACCESO-SECRETO', 'RENOVACION-SECRETA', 'codigo-bueno', u.searchParams.get('state')]) assert.equal(todo.includes(x), false, x);
});

test('la vuelta: otra persona, permiso negado, otro emisor, vencida o con el conector cambiado NO conectan', { skip: SALTAR }, async () => {
  const m = await montar();
  assert.equal((await m.p.editor('POST', '/api/conectores/calendario/oauth', {})).status, 403);
  assert.equal((await iniciar(m, {}, 'editor')).vuelta.status, 403);
  for (const extra of [{ error: 'access_denied' }, { iss: 'https://otro.example.com' }, { code: 'malo' }, { state: 'inventado' }]) { await iniciar(m, extra); assert.equal(fila(m).estado, null, JSON.stringify(extra)); }
  const c = { nombre: 'calendario', url: URL_C }, base = { db: m.db, env: m.env };
  const url = new URL(await empezar({ ...base, conector: c, usuario: 'ana', vuelta: 'https://oficina.test/v' })); m.s.reto = url.searchParams.get('code_challenge');
  const params = new URLSearchParams({ code: 'codigo-bueno', state: url.searchParams.get('state') });
  await assert.rejects(terminar({ ...base, params, usuario: 'berta' }), (e) => e.codigo === 'caducado');
  await assert.rejects(terminar({ ...base, params, usuario: 'ana', ahoraMs: Date.now() + 11 * 60_000 }), (e) => e.codigo === 'caducado');
  assert.equal(m.s.canjes, 1, 'solo el código malo llegó a canjearse');
  assert.equal((await activo(m))._token, undefined);
});

test('renueva sola antes de vencer, guarda la llave nueva y no toca lo que aún sirve', { skip: SALTAR }, async () => {
  const m = await montar(); await iniciar(m);
  await activo(m); assert.equal(m.s.renovaciones, 0);
  vencer(m, 60_000); assert.equal((await activo(m))._token, 'ACCESO-SECRETO-2');
  vencer(m, -60_000); assert.equal((await activo(m))._token, 'ACCESO-SECRETO-3', 'la llave de renovación rotó y se guardó');
  assert.equal(m.s.renovaciones, 2);
  await m.p.lectura('GET', '/api/conectores'); assert.equal(m.s.renovaciones, 2, 'mirar la lista no renueva');
});

test('dos tareas a la vez: una sola renueva y las dos salen con el acceso nuevo', { skip: SALTAR }, async () => {
  const m = await montar(); await iniciar(m); vencer(m, -1000); m.s.demora = 60;
  const r = await Promise.all([activo(m), activo(m), activo(m)]);
  assert.deepEqual(r.map((c) => c._token), Array(3).fill('ACCESO-SECRETO-2'));
  assert.equal(m.s.renovaciones, 1); assert.equal(fila(m).estado, 'conectado');
});

test('un servicio lento (más de 5 s): quien espera sale con el acceso nuevo, y si falla no espera de más', { skip: SALTAR }, async () => {
  const m = await montar(); await iniciar(m); vencer(m, -1000); m.s.demora = 5500;
  assert.deepEqual((await Promise.all([activo(m), activo(m)])).map((c) => c._token), Array(2).fill('ACCESO-SECRETO-2'));
  vencer(m, -1000); m.s.demora = 50; m.s.falla = () => jr({}, 503); const t = Date.now();
  await Promise.all([activo(m), activo(m)]); await activo(m); assert.ok(Date.now() - t < 3000);
});

test('permiso retirado: pasa a «venció» y pide iniciar sesión; un fallo pasajero conserva lo que hay y espera un minuto', { skip: SALTAR }, async () => {
  const m = await montar(); await iniciar(m); vencer(m, 60_000);
  m.s.falla = () => jr({ error: 'temporal' }, 503);
  assert.equal((await activo(m))._token, 'ACCESO-SECRETO-1'); const n = m.s.pedidos.length;
  await activo(m); assert.equal(m.s.pedidos.length, n, 'no insiste en cada tarea');
  m.d1._db.prepare('update conectores_oauth set candado = 0').run(); m.s.falla = () => jr({ error: 'invalid_grant' }, 400);
  assert.equal((await activo(m))._token, undefined);
  const c = (await m.p.admin('GET', '/api/conectores')).j.conectores[0];
  assert.equal(c.oauth, 'caducado'); assert.equal(c.tokenPuesto, false);
  m.s.falla = null; await iniciar(m); assert.equal((await activo(m))._token, 'ACCESO-SECRETO-2');
});

test('lo que hace la persona mientras se renueva manda: quitar el conector o pegar otro token no se deshace', { skip: SALTAR }, async () => {
  for (const accion of ['quitar', 'pegar']) {
    const m = await montar(); await iniciar(m); vencer(m, -1000);
    m.s.falla = async () => {
      m.s.falla = null;
      if (accion === 'quitar') await m.p.admin('DELETE', '/api/conectores/calendario'); else await m.p.admin('PUT', '/api/conectores/calendario/token', { token: 'token-pegado-a-mano' }); // secrets-ok
      return jr({ access_token: 'ACCESO-TARDIO', refresh_token: 'x', expires_in: 3600 });
    };
    await ponerAlDia({ db: m.db, env: m.env, nombre: 'calendario' });
    if (accion === 'quitar') assert.equal(filas(m.d1, 'select * from conectores_extra').length, 0); else assert.equal((await activo(m))._token, 'token-pegado-a-mano');
    assert.equal(fila(m), undefined);
  }
});

test('editar el conector conserva la sesión; cambiar de servidor la borra', { skip: SALTAR }, async () => {
  const m = await montar(); await iniciar(m);
  await m.p.admin('POST', '/api/conectores', NUEVO({ herramientas_lectura: ['ver_calendario', 'ver_tareas'] })); assert.equal(fila(m).estado, 'conectado');
  await m.p.admin('POST', '/api/conectores', NUEVO({ url: 'https://otro.example.com/mcp' })); assert.equal(fila(m), undefined); assert.equal((await activo(m))._token, undefined);
});

test('descubrir: direcciones internas, otro recurso, otro emisor, sin registro o sin PKCE se rechazan en palabras', async () => {
  for (const [o, dice] of [
    [{ recurso: { authorization_servers: ['http://10.0.0.5'] } }, /no se puede usar/], [{ recurso: { resource: 'https://otro.example.com/mcp' } }, /otra dirección/],
    [{ meta: { token_endpoint: 'https://localhost/t' } }, /no se puede usar/], [{ meta: { issuer: 'https://otro.example.com' } }, /no ofrece iniciar sesión/],
    [{ meta: null }, /no ofrece iniciar sesión/], [{ meta: { registration_endpoint: undefined } }, /a mano/], [{ meta: { code_challenge_methods_supported: ['plain'] } }, /PKCE/],
  ]) { const s = servicio(o); await assert.rejects(descubrir({ __pruebas: { fetch: s.fetch } }, URL_C), dice); assert.equal(s.pedidos.some((x) => /localhost|10\.0/.test(x)), false); }
  const s = servicio({ recurso: null }); assert.equal((await descubrir({ __pruebas: { fetch: s.fetch } }, URL_C)).emisor, O, 'sin metadatos del recurso, se pregunta al propio servidor');
});

test('alcance: solo lectura si el servicio la separa', () => {
  assert.equal(elegirAlcance(['leer', 'escribir', 'sensible']), 'leer');
  assert.equal(elegirAlcance(['files:read', 'files:write'], ['offline_access']), 'files:read offline_access');
  assert.equal(elegirAlcance(['calendario']), 'calendario');
  assert.equal(elegirAlcance(undefined, ['todo']), '');
});

test('catálogo: un servidor enorme no deja fuera las herramientas permitidas, y quien elige las ve todas', async () => {
  const s = servicio({ herramientas: [] }); s.acceso = 'token-largo'; const relleno = 'x'.repeat(900);
  const avisos = `ver_avisos_${relleno}`; s.herramientas = [...Array.from({ length: 120 }, (_, i) => `crear_${i}_${relleno}`), avisos];
  const cli = () => crearClienteMcp({ conector: Object.defineProperty({ nombre: 'c', url: URL_C, auth_tipo: 'bearer' }, '_token', { value: 'token-largo' }), env: {}, fetchFn: s.fetch });
  assert.deepEqual((await cli().listar({ solo: new Set([avisos]) })).map((t) => t.name), [avisos]);
  assert.equal((await cli().listar()).some((t) => t.name === avisos), false);
  assert.equal((await cli().listar({ paraElegir: true })).length, 121);
});
