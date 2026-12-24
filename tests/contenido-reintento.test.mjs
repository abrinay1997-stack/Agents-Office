// «Reintentar en Facebook» (24 dic 2026): se repite SOLO la red que falló con certeza. Lo que salió no vuelve a salir y lo dudoso no se ofrece.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearAlmacen } from '../contenido/piezas.mjs';
import { crearProgramador } from '../contenido/programador.mjs';
import { crearRutas } from '../contenido/rutas.mjs';
import { reintentables, dudosa, REINTENTO_VENTANA_MS } from '../contenido/reintento-core.mjs';
import { textoSalida, reintentoTxt, vencida } from '../src/contenido-cola.js';

const MIN = 60e3, DIA = 864e5, pad = n => String(n).padStart(2, '0');

/** Un conductor de mentira: `falla[red]` dice cómo termina esa red; `mandadas` apunta cada entrega. */
function conductorFalso(id = 'meta') {
  const c = { id, nombre: id, mandadas: [], falla: {}, error: null, listo: () => ({ ok: true }) };
  c.programar = async en => {
    if (c.error) throw c.error;
    const n = c.mandadas.push(en); return { id: 'r' + n, redes: Object.fromEntries(en.redes.map(r => [r, { estado: 'en_red', url: '' }])) };
  };
  c.retirar = async () => ({ ok: true });
  c.estado = async r => {
    const en = c.mandadas[Number(String(r.id).slice(1)) - 1];
    if (!en.fin) en.fin = Object.fromEntries(en.redes.map(red => [red, c.falla[red] ? { estado: 'fallo', url: '', ...c.falla[red] } : { estado: 'publicada', url: `https://${red}.com/p` }]));
    return { redes: en.fin };
  };
  return c;
}

async function montar({ falla = { facebook: { detalle: 'sin permiso' } }, redes = ['instagram', 'facebook'] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-re-')); let reloj = new Date(2026, 9, 6, 10, 0).getTime();
  const ahora = () => reloj, avisos = [], almacen = crearAlmacen({ dir: path.join(dir, 'piezas'), ahora });
  let c = conductorFalso(), modo = 'real'; c.falla = falla;
  const prog = crearProgramador({ almacen, archivo: path.join(dir, 'cola.json'), conductor: () => c, porId: id => (id === c.id ? c : null), modo: () => modo, horasAntes: () => 999, avisar: t => avisos.push(t), ahora });
  const d = new Date(reloj + DIA);
  const creada = almacen.crear({ titulo: 'Examen', fecha: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`, redes, texto: 'Agenda tu examen.', medios: ['b.jpg'], estado: 'revision' });
  assert.equal(creada.error, undefined, creada.error); assert.equal(almacen.aprobar(creada.pieza.id).error, undefined);
  const t = { id: creada.pieza.id, almacen, prog, avisos, ahora, get c() { return c; }, set c(x) { c = x; }, set modo(x) { modo = x; }, avanzar: ms => { reloj += ms; },
    salida: () => prog.salidaDe(creada.pieza.id), pedir: (redes = null) => prog.reintentarRedes(creada.pieza.id, { redes, pieza: almacen.leer(creada.pieza.id) }) };
  await prog.tick(); t.avanzar(2 * MIN); await prog.tick(); t.avanzar(DIA + 15 * MIN); await prog.tick();
  return t;
}
const rondas = async (t, n = 3) => { for (let i = 0; i < n; i++) { await t.prog.tick(); t.avanzar(11 * MIN); } };

test('Instagram salió y Facebook falló: se manda otra vez solo a Facebook, una sola vez, y Instagram conserva su enlace', async () => {
  const t = await montar(); let s = t.salida();
  assert.equal(s.estado, 'parcial'); assert.deepEqual(s.reintentables, ['facebook']);
  const antes = t.c.mandadas.length; t.c.falla = {};
  assert.deepEqual(await t.pedir(), { ok: true, redes: ['facebook'] });
  assert.match((await t.pedir()).error || '', /todavía no terminó/, 'dos clics no lo mandan dos veces');
  await rondas(t); s = t.salida();
  assert.equal(s.estado, 'publicada'); assert.equal(s.redes.instagram.url, 'https://instagram.com/p'); assert.equal(s.redes.facebook.estado, 'publicada');
  assert.deepEqual(t.c.mandadas.slice(antes).map(e => e.redes), [['facebook']]);
  await rondas(t, 4); assert.equal(t.c.mandadas.length, antes + 1, 'nunca se repite sola');
});

test('si vuelve a fallar queda en parte y se puede pedir otra vez', async () => {
  const t = await montar(), antes = t.c.mandadas.length;
  await t.pedir(); await rondas(t); assert.equal(t.salida().estado, 'parcial'); assert.deepEqual(t.salida().reintentables, ['facebook']);
  t.c.falla = {}; assert.equal((await t.pedir()).ok, true); await rondas(t);
  assert.equal(t.salida().estado, 'publicada'); assert.equal(t.c.mandadas.length, antes + 2);
});

test('lo dudoso no se ofrece ni se acepta; lo que ya salió, tampoco', async () => {
  const t = await montar({ falla: { facebook: { detalle: 'Meta no contestó y no sé si la recibió', dudosa: true } } });
  assert.deepEqual(t.salida().reintentables, []); assert.match((await t.pedir()).error, /mira en la red/);
  assert.equal(dudosa({ estado: 'fallo', detalle: 'no se sabe si salió' }), true, 'lo apuntado antes de la marca se reconoce por su texto');
  assert.deepEqual(reintentables({ estado: 'parcial', incierto: true, redes: { facebook: { estado: 'fallo' } } }), []);
  const u = await montar(); assert.match((await u.pedir(['instagram'])).error, /ya salió/);
});

test('pieza cambiada, otro conductor o publicación apagada: no se manda nada y se dice por qué', async () => {
  const t = await montar(), antes = t.c.mandadas.length, pieza = t.almacen.leer(t.id);
  assert.match((await t.prog.reintentarRedes(t.id, { redes: null, pieza: { ...pieza, aprobada: { ...pieza.aprobada, huella: 'otra' } } })).error, /cambió/);
  t.modo = 'apagado'; assert.match((await t.pedir()).error, /apagada/); t.modo = 'real';
  const meta = t.c; t.c = conductorFalso('metricool'); assert.match((await t.pedir()).error, /se entregó con meta/); t.c = meta;
  assert.equal(t.c.mandadas.length, antes); assert.equal(t.salida().estado, 'parcial');
});

test('un fallo pasajero espera y repite; pasada la media hora se deja como estaba, sin salir por sorpresa', async () => {
  const t = await montar(), antes = t.c.mandadas.length; t.c.falla = {};
  t.c.error = Object.assign(new Error('Meta está caída'), { transitorio: true, estado: 503 });
  await t.pedir(); await t.prog.tick(); assert.equal(t.salida().estado, 'espera'); assert.deepEqual(t.salida().reintentando, ['facebook']);
  t.c.error = null; t.avanzar(2 * MIN); await rondas(t); assert.equal(t.salida().estado, 'publicada'); assert.equal(t.c.mandadas.length, antes + 1);

  const u = await montar(), n = u.c.mandadas.length; u.c.error = t.c.error = Object.assign(new Error('caída'), { transitorio: true, estado: 503 });
  await u.pedir(); await u.prog.tick(); u.c.error = null; u.avanzar(REINTENTO_VENTANA_MS + MIN); await rondas(u);
  assert.equal(u.c.mandadas.length, n, 'media hora después ya no sale'); assert.equal(u.salida().estado, 'parcial');
  assert.equal(u.salida().redes.instagram.estado, 'publicada'); assert.deepEqual(u.salida().reintentables, ['facebook']);
});

test('si no se sabe si el reintento llegó, queda dudoso y no se vuelve a ofrecer', async () => {
  const t = await montar(); t.c.error = Object.assign(new Error('se cortó'), { incierto: true });
  await t.pedir(); await rondas(t); const s = t.salida();
  assert.equal(s.estado, 'parcial'); assert.equal(s.redes.instagram.estado, 'publicada'); assert.equal(s.redes.facebook.dudosa, true); assert.deepEqual(s.reintentables, []);
});

test('la ruta: pide confirmación, un agente no puede y el cambio llega a la cola', async () => {
  const t = await montar(); t.c.falla = {};
  const rutas = crearRutas({ almacen: t.almacen, programador: t.prog, ajustes: () => ({}), json: (res, status, j) => { res.out = { status, j }; }, body: async req => req.cuerpo });
  const pedir = async cuerpo => {
    const res = {}, url = new URL(`http://x/api/contenido/piezas/${t.id}/reintentar`);
    await rutas({ method: 'POST', cuerpo }, res, url); return res.out;
  };
  assert.equal((await pedir({ redes: true, confirmado: true, por: 'agente' })).status, 403);
  const sin = await pedir({ redes: ['facebook'] }); assert.equal(sin.status, 409); assert.equal(sin.j.confirmar, true);
  const ok = await pedir({ redes: true, confirmado: true }); assert.equal(ok.status, 202, JSON.stringify(ok.j)); assert.deepEqual(ok.j.redes, ['facebook']);
});

test('en palabras: el botón nombra la red, y mientras se reintenta no dice que está vencida', () => {
  const p = { estado: 'aprobada', fecha: '2026-01-01', hora: '09:00', salida: { estado: 'parcial', conductor: 'meta', redes: { instagram: { estado: 'publicada', url: 'https://i' }, facebook: { estado: 'fallo', detalle: 'sin permiso' } }, reintentables: ['facebook'] } };
  assert.deepEqual(textoSalida(p).acciones, ['reintentar-red']); assert.equal(reintentoTxt(p).boton, 'Reintentar en Facebook'); assert.match(reintentoTxt(p).aviso, /No se puede deshacer/);
  assert.deepEqual(textoSalida({ ...p, salida: { ...p.salida, reintentables: [] } }).acciones, []);
  const en = { ...p, salida: { ...p.salida, estado: 'espera', reintentando: ['facebook'] } };
  assert.equal(textoSalida(en).etiqueta, 'REINTENTANDO'); assert.equal(vencida(en), false);
});
