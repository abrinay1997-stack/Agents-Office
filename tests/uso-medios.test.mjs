// Qué pieza de Contenido impide borrar un archivo del Estudio (24 dic 2026), y lo que dicen las pantallas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { claseDeUso, estorban, respuestaEnUso, quitarDePiezas } from '../contenido/uso-medios-core.mjs';
import { sePuedeQuitar, textoQuitar, textoCarpeta, vaciarTodo, textoFalloPapelera } from '../src/estudio-papelera.js';
import { crearAlmacen } from '../contenido/piezas.mjs';
import { crearHistoriasAuto } from '../contenido/historias-auto.mjs';

const H = 36e5, T = new Date('2026-12-24T12:00:00').getTime(), ap = { estado: 'aprobada', fecha: '2026-12-24', hora: '12:00' };
test('la clase de uso según la cola', () => {
  const c = (salida, p = ap) => claseDeUso(p, salida, T);
  assert.equal(c({ estado: 'publicada' }), 'publicada'); assert.equal(c({ estado: 'parcial' }), 'publicada');
  assert.equal(c({ estado: 'entregando' }), 'saliendo');
  assert.equal(c({ estado: 'en_red', momento: T + H }), 'pendiente'); assert.equal(c({ estado: 'en_red', momento: T }), 'saliendo'); assert.equal(c({ estado: 'en_red', momento: T - H }), 'publicada');
  for (const e of ['espera', 'fallo', 'cancelada']) assert.equal(c({ estado: e, momento: T - 5 * H }), 'pendiente', e);
  assert.equal(c(null), 'pendiente'); assert.equal(c(null, { ...ap, fecha: '2026-10-01' }), 'publicada', 'la cola olvida a los 60 días');
  assert.equal(c(null, { estado: 'borrador', fecha: '2026-10-01' }), 'pendiente', 'un borrador viejo nunca salió');
  const sim = { conductor: 'simulacro' }; // «publicada» en simulacro no salió: ninguna red tiene copia
  assert.equal(c({ ...sim, estado: 'publicada' }), 'pendiente'); assert.equal(c({ ...sim, estado: 'en_red', momento: T - H }), 'pendiente');
  assert.equal(c(null, { ...ap, fecha: '2026-10-01', entregada: sim }), 'pendiente'); assert.equal(c({ conductor: 'meta', estado: 'publicada' }), 'publicada');
});
test('solo estorba lo que no ha salido; «saliendo» manda sobre «se puede quitar»', () => {
  const l = [{ id: 'a', titulo: 'A', medios: ['x'] }, { id: 'b', titulo: 'B', medios: [], historias: ['x'] }, { id: 'c', medios: ['y'] }], cola = { a: { estado: 'publicada' } };
  const u = estorban(l, 'x', i => cola[i], T); assert.deepEqual(u.map(x => x.id), ['b']); assert.equal(respuestaEnUso(u).puedeQuitar, true);
  const r = respuestaEnUso([...u, { id: 'z', titulo: 'Z', clase: 'saliendo' }]); assert.equal(r.puedeQuitar, undefined); assert.match(r.error, /«Z» se está publicando ahora mismo/);
});
test('lo que dicen las pantallas', async () => {
  const f = { puedeQuitar: true, piezas: [{ id: 'b', titulo: 'B' }] };
  assert.equal(sePuedeQuitar([]), false); assert.equal(sePuedeQuitar([f, {}]), false); assert.equal(sePuedeQuitar([f]), true);
  assert.match(textoQuitar([f]), /una publicación que todavía no ha salido: «B»/);
  assert.doesNotMatch(textoFalloPapelera([{ message: 'x', saliendo: true, piezas: f.piezas }], 1), /Quítalo/);
  assert.match(textoCarpeta({ texto: 'T.', usadas: [1, 2] }), /2 archivos/);
  let q = [130, 30, 0], n = 0; await vaciarTodo(async () => ({ quedan: q[n++] })); assert.equal(n, 3);
  await assert.rejects(vaciarTodo(async () => ({ quedan: 5 })), /quedaron/); await vaciarTodo(async () => ({})); // la oficina local lo borra todo de una vez
});
test('almacén local: quitar de la pieza suelta el OK; un medio ya borrado no impide editar, pero uno nuevo que no existe sí', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uso-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const hay = new Set(['media/a.png', 'media/b.png']), al = crearAlmacen({ dir, medioExiste: id => hay.has(id) });
  const p = al.crear({ titulo: 'P', texto: 'Hola', fecha: '2099-01-01', hora: '10:00', redes: ['instagram'], medios: ['media/a.png', 'media/b.png'] }).pieza;
  hay.delete('media/a.png');
  assert.ok(al.guardar(p.id, { titulo: 'Q' }).pieza); assert.match(al.guardar(p.id, { medios: ['media/a.png', 'media/z.png'] }).error, /z\.png/);
  const r = await quitarDePiezas(al, 'media/a.png', [{ id: p.id }]); assert.equal(r.quitadas.length, 1); assert.deepEqual(al.leer(p.id).medios, ['media/b.png']);
});
test('historias automáticas: si la imagen de una candidata se borró, el hueco lo ocupa la siguiente', async () => {
  const t = new Date(2026, 11, 24, 9).getTime(), viejas = [1, 2].map(i => ({ id: 'p' + i, titulo: 'P' + i, estado: 'aprobada', fecha: `2026-12-1${i}`, hora: '10:00', redes: ['instagram'], medios: [`media/${i}.png`], historias: [], formato: 'post' }));
  const hechas = [], salida = { estado: 'publicada', momento: t - 10 * 864e5, redes: { instagram: {} } }; let primera = null;
  const h = crearHistoriasAuto({ almacen: { listar: async () => viejas, crear: async d => { primera ??= d.medios[0]; if (d.medios[0] === primera) return { error: `el Estudio no tiene «${primera}»` }; const p = { ...d, id: 'n' + hechas.length }; hechas.push(p); return { pieza: p }; } }, salidaDe: async () => salida, ajustes: () => ({ historiasAuto: true, historiasHora: '18:00', historiasPorDia: 1 }), estado: { leer: async () => ({}), guardar: async () => {} }, ahora: () => t });
  await h.tick(); assert.equal(hechas.length, 1); assert.notEqual(hechas[0].medios[0], primera);
});
