// 29 dic 2026: los cinco detalles de Instagram (música, portada, ubicación, etiquetas, colaboradores): se guardan, se revisan y salen a Meta
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { limpiarInstagram, detallesQueSalen, etiquetasDe, resumenDetalle, usuarioIG } from '../src/contenido-instagram.js';
import { normalizar, serializar, parsear, huella } from '../contenido/piezas-core.mjs';
import { entregasDe } from '../contenido/entrega.mjs';
import { crearConductorMeta } from '../contenido/meta-publicar-core.mjs';
import { crearBuscaInstagram } from '../contenido/instagram-busca.mjs';
import { crearMeta, PERMISOS_LECTURA, PERMISOS_PUBLICAR } from '../contenido/meta.mjs';
import { postDePieza, revisarPublicacion } from '../src/contenido-reglas.js';
import { crearMetaStand } from './meta-stand.mjs';

const TODO = { musica: { id: '901', titulo: 'Amanecer', artista: 'La Vía', volVideo: 40, volMusica: 300 }, portada: { ms: 2400 }, lugar: { id: '7001', nombre: 'Casco Antiguo' }, etiquetas: [{
  usuario: '@Avalon_Davies', x: 0.2, y: 1.8, medio: 'a.jpg' }], colaboradores: ['@pana.claw', 'mal usuario', 'bukoflow', 'patitasvip_', 'otra'] };

test('se limpia: usuarios sin @, volúmenes de 1 a 100, sitio de 0 a 1, tres colaboradores; vacío es null', () => {
  const d = limpiarInstagram(TODO);
  assert.equal(d.musica.volMusica, 100); assert.equal(d.musica.volVideo, 40);
  assert.deepEqual(d.etiquetas, [{ usuario: 'avalon_davies', x: 0.2, y: 1, medio: 'a.jpg' }]);
  assert.deepEqual(d.colaboradores, ['pana.claw', 'bukoflow', 'patitasvip_']);
  for (const v of [null, {}, [], 'x', { musica: { id: 'abc' } }, { etiquetas: [] }, { lugar: null }]) assert.equal(limpiarInstagram(v), null);
  assert.equal(usuarioIG('@Pana.Claw '), 'pana.claw'); assert.equal(usuarioIG('<b>'), '');
  assert.deepEqual(Object.keys(detallesQueSalen(TODO, 'imagen')).sort(), ['colaboradores', 'etiquetas', 'lugar']);
  assert.equal(detallesQueSalen(TODO, 'historia'), null);
  assert.deepEqual(etiquetasDe(d, 'b.jpg', { indice: 1 }), []);
  assert.deepEqual(etiquetasDe(d, 'a.jpg', { conSitio: false }), [{ username: 'avalon_davies' }]);
  assert.equal(resumenDetalle(TODO, 'portada'), 'Cuadro del segundo 0:02'); assert.equal(resumenDetalle(null, 'musica'), '');
});

test('la nota los guarda y los lee igual; sin ellos la huella de lo aprobado no cambia; cambiar uno sí', () => {
  const base = normalizar({ titulo: 'x', texto: 'Hola', medios: ['a.jpg'] }).pieza;
  const vieja = { ...base }; delete vieja.instagram;
  assert.equal(huella(base), huella(vieja));
  const con = normalizar({ instagram: TODO }, { ...base, id: 'p-20261229-abcd' }).pieza;
  assert.notEqual(huella(con), huella(base));
  assert.deepEqual(parsear(serializar(con)).instagram, con.instagram);
  const sinLugar = normalizar({ instagram: { lugar: null } }, con).pieza;
  assert.equal(sinLugar.instagram.lugar, undefined); assert.ok(sinLugar.instagram.musica, 'solo cambia el que viene');
  assert.equal(normalizar({ medios: ['z.jpg'] }, con).pieza.instagram.etiquetas, undefined, 'la foto se fue y su etiqueta también');
  assert.equal(normalizar({ instagram: null }, con).pieza.instagram, null);
});

test('las reglas avisan de lo que no va a salir', () => {
  const r = revisarPublicacion(postDePieza({ formato: 'post', redes: ['instagram'], medios: ['a.jpg'], texto: 'x', instagram: limpiarInstagram(TODO) }), ['instagram']);
  assert.match(r.avisos.join(' '), /La música y la portada solo salen en reels/);
});

async function montar() {
  const env = { META_ACCESS_TOKEN: 'TOKEN-largo-de-prueba', META_GRAPH_HOST: 'https://graph.test', META_RUPLOAD_HOST: 'https://rupload.test' };
  let reloj = new Date(2026, 11, 29, 10, 0).getTime();
  const g = crearMetaStand({ token: env.META_ACCESS_TOKEN, permisos: [...PERMISOS_LECTURA, ...PERMISOS_PUBLICAR], rupload: 'https://rupload.test', paginas: [{ id: 'P1', name: 'PanaClaw', access_token: 'PAGINA-larga-de-prueba', instagram_business_account: { id: 'IG1', username: 'pana.claw' } }] });
  g.st.reloj = reloj;
  const meta = crearMeta({ env, fetchFn: g.fetchFn, dir: fs.mkdtempSync(path.join(os.tmpdir(), 'ao-ig-')), ahora: () => reloj, crypto: undefined });
  await meta.sincronizar();
  const c = crearConductorMeta({ meta, medios: { tipo: async i => (/mp4$/.test(i) ? 'video' : 'imagen'), bytes: async i => ({ datos: Buffer.from(i), nombre: i, tipo: 'image/jpeg' }) }, ahora: () => reloj, inmediato: false });
  return { g, c, meta, ir: ms => { reloj = ms; g.st.reloj = ms; }, get reloj() { return reloj; } };
}
const enviados = g => g.llamadas.filter(l => l.metodo === 'POST' && l.ruta === '/IG1/media').map(l => l.campos);
async function sale(t, pieza) {
  const p = normalizar({ fecha: '2026-12-30', hora: '10:00', texto: 'Hola', redes: ['instagram'], ...pieza }).pieza;
  const [e] = entregasDe(p); await t.c.programar(e); t.ir(e.momento - 10 * 60e3); await t.c.pulso(); return enviados(t.g);
}

test('un reel sale con su música, su portada, el lugar y las etiquetas sin sitio', async () => {
  const t = await montar();
  const [c] = await sale(t, { formato: 'reel', medios: ['r.mp4'], instagram: { ...TODO, etiquetas: [{ usuario: 'avalon_davies' }] } });
  assert.deepEqual(JSON.parse(c.audio_configuration), { audio_id: '901', audio_volume: 100, video_volume: 40 });
  assert.equal(c.thumb_offset, '2400'); assert.equal(c.location_id, '7001');
  assert.deepEqual(JSON.parse(c.user_tags), [{ username: 'avalon_davies' }]);
  assert.deepEqual(JSON.parse(c.collaborators), ['pana.claw', 'bukoflow', 'patitasvip_']);
});
test('la portada puede ser otra imagen del Estudio', async () => {
  const t = await montar();
  const [c] = await sale(t, { formato: 'reel', medios: ['r.mp4'], instagram: { portada: { medio: 'tapa.jpg' } } });
  assert.match(c.cover_url, /^https:/); assert.equal(c.thumb_offset, undefined);
});
test('un carrusel: cada etiqueta en su foto y el lugar en el padre; la música no viaja', async () => {
  const t = await montar();
  const [a, b, padre] = await sale(t, { formato: 'carrusel', medios: ['a.jpg', 'b.jpg'], instagram: { ...TODO, etiquetas: [{ usuario: 'avalon_davies', x: 0.5, y: 0.5, medio: 'b.jpg' }] } });
  assert.equal(a.user_tags, undefined); assert.equal(a.location_id, undefined);
  assert.deepEqual(JSON.parse(b.user_tags), [{ username: 'avalon_davies', x: 0.5, y: 0.5 }]);
  assert.equal(padre.location_id, '7001'); assert.equal(padre.audio_configuration, undefined);
});
test('buscar: canciones y lugares con dirección; sin Meta lo dice', async () => {
  const t = await montar(), b = crearBuscaInstagram({ meta: t.meta });
  const m = await b.musica({ q: 'ama' });
  assert.deepEqual(m.items, [{ id: '901', titulo: 'Amanecer', artista: 'La Vía', segundos: 31, escuchar: 'https://www.instagram.com/reels/audio/901/' }]);
  assert.deepEqual((await b.lugares({ q: 'casco' })).items, [{ id: '7001', nombre: 'Casco Antiguo', donde: 'Panamá, Panama' }]);
  assert.match((await crearBuscaInstagram({ meta: { configurado: () => false } }).musica()).motivo, /Conecta Meta/);
});
test('lugares: sin permiso de Meta (o sin escribir) quedan los de tus páginas, y lo dice', async () => {
  const meta = { configurado: () => true, estado: () => ({ cuentas: [] }), tokenDe: async () => 't', graph: async (_t, ruta) => {
    if (ruta === '/me/accounts') return { data: [{ id: '55', name: 'D’CASA Panamá', location: { city: 'Panamá' } }, { id: '56', name: 'Sin dirección' }] };
    throw Object.assign(new Error('(#10) This endpoint requires the Page Public Metadata Access feature'), { codigo: 10 });
  } };
  const b = crearBuscaInstagram({ meta }), propio = [{ id: '55', nombre: 'D’CASA Panamá', donde: 'Panamá' }];
  assert.deepEqual(await b.lugares({ q: '' }), { items: propio, motivo: '' });
  const r = await b.lugares({ q: 'panama' }); assert.deepEqual(r.items, propio); assert.match(r.motivo, /permiso para buscar lugares/);
});
test('la portada recuerda la imagen de la que salió y su encuadre', () => {
  const p = normalizar({ fecha: '2026-12-30', hora: '10:00', texto: 'Hola', redes: ['instagram'], formato: 'reel', medios: ['r.mp4'], instagram: { portada: { medio: 'compuesta.jpg', base: 'tapa.jpg', y: 0.3 } } }).pieza;
  assert.deepEqual(p.instagram.portada, { medio: 'compuesta.jpg', base: 'tapa.jpg', y: 0.3 });
});
