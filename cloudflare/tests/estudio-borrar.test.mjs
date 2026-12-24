// Borrar archivos del Estudio de verdad (24 dic 2026, pedido del dueño): los de nombre largo, los ya publicados, los que esperan salir y la papelera entera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { manejar } from '../worker/lib/rutas.js';
import { SALTAR, crearD1, sembrar, envDePrueba, pedir } from './d1-memoria.mjs';
import { crearR2 } from './r2-memoria.mjs';

const png = (n) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 4, 0, 0, 0, 2, 0]), Buffer.alloc(30, n)]);
async function montar() {
  const d1 = crearD1(), R2 = crearR2(), env = { ...envDePrueba(d1), MEDIA: R2 };
  const entra = async (rol, email) => { const u = await sembrar(d1, { rol, email }); const r = await pedir(manejar, env, '/api/acceso', { metodo: 'POST', cuerpo: { email: u.email, contrasena: u.clave } }); return r.headers.get('set-cookie').split(';')[0]; };
  const cookie = await entra('admin', 'dueno@panaclaw.test');
  const como = (c) => async (metodo, ruta, cuerpo) => { const res = await pedir(manejar, env, ruta, { metodo, cuerpo, cookie: c }); return { status: res.status, j: await res.json() }; };
  const api = como(cookie);
  const sube = async (name, folder) => (await api('POST', '/api/media/upload', { name: name + '.png', data: `data:image/png;base64,${png(name.length).toString('base64')}`, ...(folder ? { folder } : {}) })).j.item.file;
  const pieza = async (titulo, medios, cola) => { // una pieza real y, si se pide, lo que la cola dice de ella
    const p = (await api('POST', '/api/contenido/piezas', { titulo, texto: 'Hola', fecha: '2026-12-20', hora: '10:00', redes: ['instagram'], medios })).j.pieza;
    if (cola) d1._db.prepare('insert into contenido_cola (pieza, json, actualizado) values (?, ?, 1)').run(p.id, JSON.stringify({ estado: 'espera', momento: Date.now() - 864e5, redes: {}, ...cola }));
    return p.id;
  };
  const enD1 = (f) => d1._db.prepare('select count(*) n from estudio_archivos where file = ?').get(f).n;
  return { d1, R2, api, como, entra, sube, pieza, enD1 };
}
const url = (f) => '/api/media/item/' + encodeURIComponent(f);
const LARGO = 'Retrato de estudio de una mujer con un vestido rojo y luz dorada de atardecer en la ciudad';

test('un archivo de nombre largo que nadie usa se borra (D1 rechaza un LIKE de más de 50 bytes)', { skip: SALTAR }, async () => {
  const m = await montar(), f = await m.sube(LARGO), otro = await m.sube('otro'); assert.ok(f.length > 60);
  await m.pieza('Otra', [otro]);
  assert.equal((await m.api('DELETE', url(f))).status, 200);
});

test('lo ya publicado se borra, y al vaciar la papelera no queda ni en R2 ni en la base de datos; la pieza sigue ahí y editable', { skip: SALTAR }, async () => {
  const m = await montar(), f = await m.sube(LARGO), g = await m.sube('parcial');
  const p = await m.pieza('La de ayer', [f], { estado: 'publicada', redes: { instagram: { url: 'https://instagram.com/p/x' } } }); await m.pieza('En parte', [g], { estado: 'parcial' });
  const ficha = f.replace(/\.png$/, '.json'); await m.R2.put(ficha, '{}'); m.d1._db.prepare("insert into filas (coleccion, id, json, actualizado) values ('estudio-fichas', ?, '{}', '')").run(f);
  for (const x of [f, g]) assert.equal((await m.api('DELETE', url(x))).status, 200);
  assert.ok(m.R2._m.has(f), 'en la papelera todavía se puede recuperar');
  const v = await m.api('POST', '/api/media/trash/purge', { all: true }); assert.deepEqual([v.status, v.j.quedan], [200, 0]);
  for (const x of [f, g, ficha]) assert.equal(m.R2._m.has(x), false, x);
  assert.equal(m.enD1(f), 0); assert.equal(m.d1._db.prepare("select count(*) n from filas where coleccion = 'estudio-fichas'").get().n, 0);
  assert.deepEqual((await m.api('GET', '/api/contenido/piezas/' + p)).j.pieza.medios, [f], 'lo publicado no cambia');
  assert.equal((await m.api('PATCH', '/api/contenido/piezas/' + p, { titulo: 'Otro título' })).status, 200, 'una pieza con el archivo borrado se puede editar');
});

test('lo que todavía no sale: 409 con su nombre; con ?quitar=1 se quita de la pieza y se borra', { skip: SALTAR }, async () => {
  for (const cola of [null, { estado: 'espera' }, { estado: 'en_red', momento: Date.now() + 864e5 }, { estado: 'fallo' }]) {
    const m = await montar(), f = await m.sube(LARGO), p = await m.pieza('La de mañana', [f], cola);
    const r = await m.api('DELETE', url(f));
    assert.deepEqual([r.status, r.j.puedeQuitar, r.j.piezas[0].titulo], [409, true, 'La de mañana']); assert.match(r.j.error, /todavía no ha salido/);
    const q = await m.api('DELETE', url(f) + '?quitar=1'); assert.equal(q.status, 200, JSON.stringify(q.j)); assert.equal(q.j.quitadas[0].id, p);
    assert.deepEqual((await m.api('GET', '/api/contenido/piezas/' + p)).j.pieza.medios, []);
  }
});

test('lo que se está publicando en este momento no se borra, ni insistiendo', { skip: SALTAR }, async () => {
  for (const cola of [{ estado: 'entregando' }, { estado: 'en_red', momento: Date.now() - 60e3 }]) {
    const m = await montar(), f = await m.sube('ahora'); await m.pieza('Saliendo', [f], cola);
    for (const q of ['', '?quitar=1']) { const r = await m.api('DELETE', url(f) + q); assert.deepEqual([r.status, r.j.saliendo, r.j.puedeQuitar], [409, true, undefined]); }
    assert.equal(m.enD1(f), 1);
  }
});

test('una cuenta de solo lectura no borra, y en la papelera ya no se puede usar en una pieza nueva', { skip: SALTAR }, async () => {
  const m = await montar(), f = await m.sube('foto'), lector = m.como(await m.entra('lectura', 'lee@panaclaw.test'));
  assert.equal((await lector('DELETE', url(f) + '?quitar=1')).status, 403); assert.equal(m.enD1(f), 1);
  await m.api('DELETE', url(f));
  const r = await m.api('POST', '/api/contenido/piezas', { titulo: 'Nueva', texto: 'x', redes: ['instagram'], medios: [f] }); assert.equal(r.status >= 400, true);
});

test('vaciar una papelera grande: dice cuántos quedan y se termina repitiendo', { skip: SALTAR }, async () => {
  const m = await montar(), ins = m.d1._db.prepare('insert into estudio_archivos (file, kind, at, json, papelera_at) values (?, ?, ?, ?, ?)');
  for (let i = 0; i < 230; i++) { const f = `contenido/media/2026-12/z${i}.png`; ins.run(f, 'image', i, '{}', 1000 + i); await m.R2.put(f, 'x'); }
  const n = []; for (let i = 0; i < 9; i++) { const r = await m.api('POST', '/api/media/trash/purge', { all: true }); assert.equal(r.status, 200, JSON.stringify(r.j)); n.push(r.j.quedan); if (!r.j.quedan) break; }
  assert.deepEqual(n, [130, 30, 0]); assert.equal([...m.R2._m.keys()].filter((k) => /\/z\d/.test(k)).length, 0);
});

test('una carpeta con algo publicado se borra entera; lo que aún no sale se queda en «Sin carpeta»', { skip: SALTAR }, async () => {
  const m = await montar(); await m.api('PUT', '/api/media/limites', { carpetasArbol: true });
  const id = (await m.api('POST', '/api/media/folders', { name: 'Mayo' })).j.folder.id, a = await m.sube('publicada', id), b = await m.sube('pendiente', id);
  await m.pieza('Ya salió', [a], { estado: 'publicada' }); await m.pieza('Mañana', [b]);
  const p = await m.api('DELETE', '/api/media/folders/' + id); assert.equal(p.status, 409); assert.deepEqual(p.j.usadas.map((u) => u.file), [b]);
  const r = await m.api('DELETE', '/api/media/folders/' + id, { confirmar: p.j.confirmar, dejar: true }); assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.deepEqual((await m.api('GET', '/api/media')).j.items.map((i) => i.file), [b]);
});
