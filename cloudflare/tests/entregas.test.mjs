// Los entregables de punta a punta: el Claude de un agente deja archivos, enlaces y comprobantes por el conector; la oficina los guarda, los enseña aislados y dice cuándo falta uno.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { mundo } from './mcp-ayudas.mjs';
import { crearR2 } from './r2-memoria.mjs';
import { guardarDoc } from '../worker/lib/almacen.js';
import { cargarTareas } from '../worker/lib/tareas/sesion.js';
import { manejar } from '../worker/lib/rutas.js';
import { altaTareaDb } from '../worker/modulos/tareas.js';
import { revisarBytes, paginasDe, detalleDe, limpiarNombre, enlaceValido, FORMATOS } from '../../entregas-core.mjs';

const O = { skip: SALTAR },
  PDF = Buffer.from('%PDF-1.7\n1 0 obj <</Type /Pages /Kids [] /Count 8>> endobj\n%%EOF'),
  PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 4, 56, 0, 0, 4, 56, 8, 6, 0, 0, 0])]);
async function oficina() {
  const red = { r: () => new Response(PDF, { headers: { 'content-type': 'application/pdf' } }) },
    MEDIA = crearR2();
  const m = await mundo({ extraEnv: { MEDIA, __pruebas: { fetchArchivo: async u => red.r(u) } } });
  const pide = m.crudo;
  m.crudo = (q, metodo, ruta, body) =>
    body === undefined ? pide(ruta, { metodo, cookie: q ? m.cookies[q] : undefined }) : manejar(new Request('https://oficina.test' + ruta, { method: metodo, body }), m.env, { waitUntil() {} });
  await guardarDoc(m.d1, 'ajustes', { agentes: { claudes: true } });
  await m.admin('PUT', '/api/claudes/gfx', { forma: 'ronda', cuenta: 'Claude 1' });
  const c = await m.conectar({ alcance: 'trabajar', nombre: 'Claude 1' }),
    yo = (a, tok = c.tokens.access_token) => m.llamar(tok, 'mi_trabajo', { agente: 'gfx', ...a }).then(r => ({ mal: !!r.j.result?.isError, t: r.j.result?.content?.[0]?.text || JSON.stringify(r.j) }));
  const t = await altaTareaDb(m.env, { dept: 'marketing', agent: 'gfx', title: 'Catálogo', text: 'Hazme el catálogo.', by: 'you', needsOk: false }, { por: 'dueno' });
  const toma = await yo({ accion: 'tomar', tarea: t.id });
  assert.equal(toma.mal, false, toma.t);
  return { m, red, MEDIA, id: t.id, yo: a => yo({ tarea: t.id, ...a }), otro: yo, ver: async () => (await cargarTareas(m.d1)).find(x => x.id === t.id) };
}

test('PURO: se reconoce por sus bytes, los nombres quedan limpios y la línea gris no inventa', () => {
  assert.equal(revisarBytes('pdf', PDF), null);
  assert.match(revisarBytes('pdf', Buffer.from('<html>login')), /no es un PDF/);
  assert.match(revisarBytes('exe', PDF), /no se guarda/);
  assert.match(revisarBytes('html', Buffer.from([60, 0, 1])), /texto/);
  assert.equal(revisarBytes('constructor', PDF) !== null, true);
  assert.equal(paginasDe(PDF), 8);
  assert.equal(paginasDe(Buffer.from('%PDF-1.7')), null);
  assert.equal(detalleDe({ tipo: 'pdf', ext: 'pdf', paginas: 8, bytes: 2.4 * 1048576 }), 'PDF · 8 páginas · 2,4 MB');
  assert.equal(detalleDe({ falta: true }), 'Falta el archivo');
  assert.equal(detalleDe({ tipo: 'enlace' }), 'Enlace · sin copia');
  assert.equal(limpiarNombre('../../a\u202e<b>\n.pdf'), '.. .. ab.pdf');
  assert.equal(enlaceValido('javascript:alert(1)'), null);
  assert.equal(enlaceValido('http://a.com'), null);
  assert.ok(enlaceValido('https://www.canva.com/design/x'));
  for (const [e, f] of Object.entries(FORMATOS)) assert.ok(f.mime && f.nombre, e);
});

test('ARCHIVO POR DIRECCIÓN, ENLACE Y COMPROBANTE: quedan en la tarea, en Entregas y se abren', O, async () => {
  const o = await oficina(),
    { m } = o;
  let r = await o.yo({ accion: 'archivo', nombre: 'Catálogo de enero.pdf', url: 'https://export-download.canva.com/x.pdf' });
  assert.equal(r.mal, false, r.t);
  r = await o.yo({ accion: 'enlace', nombre: 'Editar en Canva', url: 'https://www.canva.com/design/x' });
  assert.equal(r.mal, false, r.t);
  r = await o.yo({ accion: 'comprobante', nombre: 'Correo a Ana', texto: 'Enviado a Ana el lunes.' });
  assert.equal(r.mal, false, r.t);
  assert.equal((await o.yo({ accion: 'entregar', resultado: 'Listo: 8 páginas.' })).mal, false);
  const t = await o.ver();
  assert.deepEqual(
    t.entregables.map(e => [e.tipo, e.nombre]),
    [
      ['pdf', 'Catálogo de enero'],
      ['enlace', 'Editar en Canva'],
      ['comprobante', 'Correo a Ana'],
    ],
  );
  assert.ok(!JSON.stringify(t.entregables).includes('entregas/'), 'la tarea no dice dónde está guardado');
  const l = (await m.lectura('GET', '/api/entregas')).j;
  assert.equal(l.entregas.length, 3, 'el texto corto que presenta los archivos no se repite');
  assert.equal(l.entregas.find(x => x.tipo === 'enlace').copia, true);
  assert.deepEqual(
    (await m.lectura('GET', '/api/entregas?grupo=documentos')).j.entregas.map(x => x.nombre),
    ['Catálogo de enero'],
  );
  assert.equal((await m.lectura('GET', '/api/entregas?agente=lexi')).j.entregas.length, 0);
  assert.equal((await m.lectura('GET', '/api/entregas?q=ANA')).j.entregas.length, 1);
  const pdf = l.entregas.find(x => x.tipo === 'pdf'),
    uno = (await m.lectura('GET', '/api/entregas/' + pdf.id)).j;
  assert.equal(uno.editar.url, 'https://www.canva.com/design/x');
  assert.equal(uno.paginas, 8);
  const com = l.entregas.find(x => x.tipo === 'comprobante');
  assert.equal((await m.lectura('GET', '/api/entregas/' + com.id)).j.texto, 'Enviado a Ana el lunes.');
  const f = await m.crudo('lectura', 'GET', `/api/entregas/${pdf.id}/archivo`);
  assert.equal(f.status, 200);
  assert.equal(f.headers.get('content-type'), 'application/pdf');
  assert.match(f.headers.get('content-disposition'), /^inline; filename="Catalogo de enero\.pdf"/);
  assert.deepEqual(Buffer.from(await f.arrayBuffer()), PDF);
  assert.match((await m.crudo('lectura', 'GET', `/api/entregas/${pdf.id}/archivo?descargar=1`)).headers.get('content-disposition'), /^attachment/);
  assert.equal((await m.crudo(null, 'GET', `/api/entregas/${pdf.id}/archivo`)).status, 401, 'sin sesión no sale');
  assert.equal((await m.crudo(null, 'GET', '/api/entregas')).status, 401);
  for (const q of ['lectura', 'editor']) assert.equal((await m[q]('DELETE', '/api/entregas/' + pdf.id)).status, 403);
  assert.equal((await m.admin('DELETE', '/api/entregas/' + pdf.id)).status, 200);
  assert.equal((await o.ver()).entregables.length, 2);
  assert.equal([...o.MEDIA._m.keys()].filter(k => k.startsWith('entregas/')).length, 0, 'y su archivo');
});

test('FALTA EL ARCHIVO: una dirección mala no se da por buena, se ve en rojo y una versión nueva la reemplaza', O, async () => {
  const o = await oficina();
  o.red.r = () => new Response('<html>Inicia sesión</html>');
  let r = await o.yo({ accion: 'archivo', nombre: 'Plano.pdf', url: 'https://x.canva.com/a' });
  assert.equal(r.mal, true);
  assert.match(r.t, /falta el archivo/);
  assert.equal((await o.ver()).entregables[0].falta, true);
  assert.equal((await o.m.admin('GET', '/api/entregas')).j.entregas.length, 0, 'mientras lo está haciendo todavía no falta nada');
  for (const url of ['http://a.com/x.pdf', 'https://127.0.0.1/x.pdf', 'https://oficina.test/api/tasks']) assert.equal((await o.yo({ accion: 'archivo', nombre: 'Otro.pdf', url })).mal, true, url);
  o.red.r = () => new Response(PDF);
  r = await o.yo({ accion: 'archivo', nombre: 'Plano.pdf', url: 'https://x.canva.com/b' });
  assert.equal(r.mal, false, r.t);
  await o.yo({ accion: 'archivo', nombre: 'Plano.pdf', url: 'https://x.canva.com/c' });
  await o.yo({ accion: 'entregar', resultado: 'Va.' });
  const l = (await o.m.admin('GET', '/api/entregas')).j.entregas;
  assert.deepEqual(l.map(x => [x.nombre, !!x.falta]).sort(), [
    ['Otro', true],
    ['Plano', false],
  ]);
  assert.equal([...o.MEDIA._m.keys()].filter(k => k.startsWith('entregas/')).length, 1, 'la versión vieja se borra');
  assert.equal((await o.m.crudo('admin', 'GET', `/api/entregas/${l.find(x => x.falta).id}/archivo`)).status, 404);
});

test('EL BILLETE: sube sin sesión solo ESE archivo, no vale dos veces ni vencido, y puede llegar después de entregar', O, async () => {
  const o = await oficina(),
    { m } = o,
    r = await o.yo({ accion: 'archivo', nombre: 'Afiche.png' });
  assert.equal(r.mal, false, r.t);
  const url = /'(https:\/\/oficina\.test\/api\/subir-entrega\/[^']+)'/.exec(r.t)[1],
    ruta = new URL(url).pathname;
  assert.ok(!JSON.stringify(m.db.prepare("select json from filas where coleccion='entregas'").all()).includes(ruta.split('.').at(-1)), 'el billete no queda en claro');
  await o.yo({ accion: 'entregar', resultado: 'Va.' });
  assert.equal((await m.admin('GET', '/api/entregas')).j.entregas[0].falta, true);
  assert.equal((await m.crudo(null, 'PUT', ruta.slice(0, -4) + '0000', PNG)).status, 404);
  assert.equal((await m.crudo(null, 'GET', ruta)).status, 405);
  assert.equal((await m.crudo(null, 'PUT', ruta, PDF)).status, 422, 'no es un PNG: se puede volver a mandar');
  const s = await m.crudo(null, 'PUT', ruta, PNG);
  assert.equal(s.status, 200, await s.text());
  const x = (await m.admin('GET', '/api/entregas')).j.entregas[0];
  assert.ok(!x.falta);
  assert.deepEqual([x.w, x.h], [1080, 1080]);
  assert.equal((await m.crudo(null, 'PUT', ruta, PNG)).status, 404, 'se gastó');
  assert.equal(m.db.prepare('select count(*) n from estudio_archivos').get().n, 1, 'la imagen queda también en el Estudio');
  const o2 = await oficina(),
    r2 = await o2.yo({ accion: 'archivo', nombre: 'A.png' }),
    p2 = new URL(/'(https:[^']+)'/.exec(r2.t)[1]).pathname;
  o2.m.avanzar(31 * 60_000);
  assert.equal((await o2.m.crudo(null, 'PUT', p2, PNG)).status, 404, 'vencido');
});

test('UNA PÁGINA WEB sale aislada: sin sesión, sin red y solo dentro de la oficina; y un archivo de texto no se ejecuta', O, async () => {
  const o = await oficina();
  await o.yo({ accion: 'archivo', nombre: 'Página.html', contenido: '<h1>Hola</h1><script>fetch("/api/tasks")</script>' });
  await o.yo({ accion: 'archivo', nombre: 'Datos.csv', contenido: 'a,b' });
  const l = (await o.ver()).entregables,
    w = await o.m.crudo('admin', 'GET', `/api/entregas/${l.find(x => x.ext === 'html').id}/archivo`),
    csp = w.headers.get('content-security-policy');
  assert.match(csp, /^sandbox allow-scripts;/);
  assert.ok(!/allow-same-origin|allow-top|allow-popups|allow-forms/.test(csp));
  assert.match(csp, /default-src 'none'/);
  assert.ok(!/connect-src/.test(csp));
  assert.match(csp, /frame-ancestors 'self'/);
  assert.equal(w.headers.get('x-content-type-options'), 'nosniff');
  assert.match((await o.m.crudo('admin', 'GET', `/api/entregas/${l.find(x => x.ext === 'csv').id}/archivo`)).headers.get('content-disposition'), /^attachment/);
});

test('SOLO QUIEN TIENE EL TRABAJO deja entregables; el texto largo sale en Entregas', O, async () => {
  const o = await oficina(),
    c2 = await o.m.conectar({ alcance: 'trabajar', nombre: 'Claude 2' });
  assert.equal((await o.otro({ accion: 'archivo', tarea: o.id, nombre: 'x.txt', contenido: 'a' }, c2.tokens.access_token)).mal, true);
  assert.equal((await o.yo({ accion: 'archivo', nombre: 'sin extension', contenido: 'a' })).mal, true);
  await o.yo({ accion: 'entregar', resultado: 'palabra '.repeat(600) });
  const l = (await o.m.admin('GET', '/api/entregas')).j.entregas;
  assert.equal(l.length, 1);
  assert.equal(l[0].id, 't-' + o.id);
  assert.equal(l[0].lectura, 3);
  assert.equal((await o.m.admin('GET', '/api/entregas/t-' + o.id)).j.texto.length > 4000, true);
  assert.equal((await o.yo({ accion: 'archivo', nombre: 'tarde.txt', contenido: 'a' })).mal, true, 'ya entregó');
});

test('MUCHAS ENTREGAS: por páginas no se pierde ni se repite ninguna, aunque haya archivos por llegar en medio', O, async () => {
  const o = await oficina(),
    { m } = o;
  const { guardarFila } = await import('../worker/lib/almacen.js');
  for (let i = 1; i <= 95; i++) {
    const id = 'e' + String(i).padStart(20, '0'),
      x = { id, tarea: i % 7 ? 'vieja' : o.id, agente: 'gfx', tipo: 'pdf', ext: 'pdf', nombre: 'N' + i, at: i * 1000, ...(i % 7 ? { bytes: 9 } : { falta: true }) };
    await guardarFila(m.d1, 'entregas', id, x, x.at);
  }
  const vistos = [];
  let antes = '',
    vueltas = 0,
    j;
  do {
    j = (await m.lectura('GET', '/api/entregas?antes=' + antes)).j;
    vistos.push(...j.entregas.map(x => x.nombre));
    antes = j.entregas.at(-1)?.at;
  } while (j.mas && ++vueltas < 9);
  assert.equal(vistos.length, 95 - 13, 'los 13 por llegar son de un trabajo en curso');
  assert.equal(new Set(vistos).size, vistos.length);
});
