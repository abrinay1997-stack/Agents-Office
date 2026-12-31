// Una oficina de la nube con entregables de verdad, servida en http://127.0.0.1 (el Worker real, D1 y R2 en memoria, los archivos de public/ con sus cabeceras): para abrirla en un navegador.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mundo } from './mcp-ayudas.mjs';
import { crearR2 } from './r2-memoria.mjs';
import { guardarDoc } from '../worker/lib/almacen.js';
import { manejar } from '../worker/lib/rutas.js';
import { altaTareaDb } from '../worker/modulos/tareas.js';

const PUBLICO = fileURLToPath(new URL('../public/', import.meta.url)),
  MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', json: 'application/json', bin: 'application/octet-stream' };
const REGLAS = readFileSync(join(PUBLICO, '_headers'), 'utf8')
  .split('\n')
  .reduce((r, l) => {
    if (l.startsWith('/')) r.push([l.trim(), {}]);
    else if (/^\s+[\w-]+:/.test(l)) {
      const i = l.indexOf(':');
      r.at(-1)[1][l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim();
    }
    return r;
  }, []);
const cabeceras = ruta => Object.assign({}, ...REGLAS.filter(([p]) => new RegExp('^' + p.replace(/[.]/g, '\\.').replace(/\*/g, '.*') + '$').test(ruta)).map(([, h]) => h)); // como las aplica Cloudflare
const ASSETS = {
  fetch: async req => {
    let ruta = decodeURIComponent(new URL(req.url).pathname);
    if (ruta.endsWith('/')) ruta += 'index.html';
    const f = join(PUBLICO, ruta);
    return existsSync(f) && statSync(f).isFile()
      ? new Response(readFileSync(f), { headers: { ...cabeceras(ruta), 'content-type': MIME[f.split('.').at(-1)] || 'application/octet-stream' } })
      : new Response('no', { status: 404 });
  },
};

/** Un PDF de verdad, con `textos.length` páginas y letra incluida en el lector (Helvetica). */
export function pdf(textos, [w, h] = [595, 842]) {
  const o = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${textos.length}/Kids[${textos.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold>>'];
  textos.forEach((t, i) => {
    const c = `0.93 0.91 0.87 rg 0 0 ${w} ${h} re f 0.1 0.11 0.13 rg 60 ${h - 420} ${w - 120} 260 re f BT /F1 34 Tf 60 ${h - 100} Td (${t}) Tj ET 0.5 g 60 ${h - 460} ${w - 200} 8 re f 60 ${h - 484} ${w - 160} 8 re f 60 ${h - 508} ${w - 260} 8 re f`;
    o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${c.length}>>stream\n${c}\nendstream`);
  });
  let s = '%PDF-1.4\n';
  const p = o.map((x, i) => {
      const a = s.length;
      s += `${i + 1} 0 obj${x}endobj\n`;
      return a;
    }),
    x = s.length;
  return Buffer.from(`${s}xref\n0 ${o.length + 1}\n0000000000 65535 f \n${p.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`, 'latin1');
}
/** Un PNG de verdad con un degradado. */
export function png(w, h) {
  const f = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * (w * 3 + 1) + 1 + x * 3,
        k = (x + y) / (w + h);
      f[i] = 40 + 190 * k;
      f[i + 1] = 44 + 120 * k;
      f[i + 2] = 60 + 40 * k;
    }
  const t = (n, d) => {
      const b = Buffer.concat([Buffer.from(n), d]),
        l = Buffer.alloc(4),
        c = Buffer.alloc(4);
      l.writeUInt32BE(d.length);
      c.writeUInt32BE(crc32(b) >>> 0);
      return Buffer.concat([l, b, c]);
    },
    ih = Buffer.alloc(13);
  ih.writeUInt32BE(w);
  ih.writeUInt32BE(h, 4);
  ih[8] = 8;
  ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), t('IHDR', ih), t('IDAT', deflateSync(f)), t('IEND', Buffer.alloc(0))]);
}
const PARRAFOS = Array.from({ length: 60 }, (_, i) => `Párrafo ${i + 1}. Los pedidos de la semana se revisaron uno por uno, con su estado y con lo que falta para cerrarlos.`);
export const LARGO = `La revisión de la semana, para decidir el lunes.\n\n## Lo que cambió\n\n${PARRAFOS.join('\n\n')}\n\n## Lo que toca\n\n- Confirmar la fecha con el taller.\n- Enviar la propuesta corregida.\n\n`
  + `| Tema | Estado |\n|---|---|\n| Propuesta | Lista |\n| Taller | Pendiente |\n\nFIN DEL INFORME`;

/** (La cookie de verdad es __Host-, que en http no se puede poner: aquí viaja con otro nombre.) → { base, m, cookie(q), ids, cerrar } */
export async function oficinaConEntregas() {
  const archivos = {};
  let ahora = Date.now() - 26 * 3600_000;
  const m = await mundo({ extraEnv: { MEDIA: crearR2(), __pruebas: { fetchArchivo: async u => (archivos[u] ? new Response(archivos[u]) : new Response('<html>Entra</html>')) } } });
  m.env.RELOJ_MS = () => ahora;
  m.env.ASSETS = ASSETS;
  await guardarDoc(m.d1, 'ajustes', { agentes: { claudes: true } });
  for (const [id, name] of [
    ['gfx', 'LIENZO'],
    ['ops', 'MAPA'],
  ])
    await m.admin('PATCH', '/api/agents/' + id, { name });
  await m.admin('PUT', '/api/claudes/gfx', { forma: 'ronda', cuenta: 'Claude 1' });
  let c = await m.conectar({ alcance: 'trabajar', nombre: 'Claude 1' }),
    ids = {};
  const llama = async a => {
    const r = await m.llamar(c.tokens.access_token, 'mi_trabajo', { agente: 'gfx', ...a });
    return { mal: !!r.j.result?.isError, t: r.j.result?.content?.[0]?.text || JSON.stringify(r.j) };
  };
  const trabajo = async (clave, title, deja, resultado) => {
    const t = await altaTareaDb(m.env, { dept: 'marketing', agent: 'gfx', title, text: title, by: 'you', needsOk: false }, { por: 'dueno' });
    ids[clave] = t.id;
    const r = await llama({ accion: 'tomar', tarea: t.id });
    if (r.mal || (!r.t.startsWith('TRABAJO') && !r.t.startsWith('(P'))) throw new Error(r.t);
    for (const { bytes, ...d } of deja) {
      if (bytes) {
        d.url = `https://archivos.canva.com/${Object.keys(archivos).length}`;
        archivos[d.url] = bytes;
      }
      await llama({ tarea: t.id, ...d });
      ahora += 1000;
    }
    const f = await llama({ accion: 'entregar', tarea: t.id, resultado });
    if (f.mal) throw new Error(f.t);
  };
  await trabajo('informe', 'Informe de la semana', [], LARGO);
  await trabajo(
    'web',
    'Página del combo',
    [
      {
        accion: 'archivo',
        nombre: 'Página del combo.html',
        contenido:
          '<!doctype html><meta name=viewport content="width=device-width"><style>body{font:18px sans-serif;margin:40px;background:#f3efe8}</style><h1>Combo de enero</h1><p id=e>…</p>' +
          '<script>let r=[];try{r.push("cookie:"+document.cookie.length)}catch{r.push("sin cookie")}' +
          'try{parent.document.title;r.push("ve la oficina")}catch{r.push("no ve la oficina")}' +
          'fetch("/api/tasks").then(()=>r.push("lee la oficina"),()=>r.push("sin red")).then(()=>{document.getElementById("e").textContent=r.join(" · ")})</script>',
      },
      { accion: 'archivo', nombre: 'Precios.xlsx', bytes: Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(9000)]) },
      { accion: 'archivo', nombre: 'Afiche.pdf', bytes: Buffer.from('<html>') },
    ],
    'La página está lista. El afiche no pude mandarlo.',
  );
  ahora = Date.now() - 60_000;
  c = await m.conectar({ alcance: 'trabajar', nombre: 'Claude 1' }); // la llave de ayer ya venció
  await trabajo(
    'catalogo',
    'Catálogo de enero',
    [
      { accion: 'archivo', nombre: 'Catálogo de enero.pdf', bytes: pdf(['Catalogo de enero', ...Array.from({ length: 7 }, (_, i) => `Pagina ${i + 2}`)]) },
      { accion: 'archivo', nombre: 'Portada.png', bytes: png(1080, 1350) },
      { accion: 'enlace', nombre: 'Editar en Canva', url: 'https://www.canva.com/design/x' },
      { accion: 'comprobante', nombre: 'Correo a Ana', texto: 'Enviado a **Ana** el lunes a las 10:12, con el catálogo adjunto.' },
    ],
    'Listo. El catálogo quedó en 8 páginas, con los precios de enero y la portada nueva.',
  );
  m.env.RELOJ_MS = () => Date.now();
  const s = createServer(async (q, r) => {
    try {
      const partes = [];
      for await (const x of q) partes.push(x);
      const h = { ...q.headers };
      delete h.host;
      delete h.connection;
      if (h.origin) h.origin = 'https://oficina.test';
      h.cookie = (h.cookie || '').replace(/^s_/, '__Host-');
      const a = await manejar(new Request('https://oficina.test' + q.url, { method: q.method, headers: h, ...(partes.length ? { body: Buffer.concat(partes) } : {}) }), m.env, { waitUntil() {} });
      r.writeHead(a.status, Object.fromEntries(a.headers));
      r.end(Buffer.from(await a.arrayBuffer()));
    } catch (e) {
      r.writeHead(500);
      r.end(String(e));
    }
  });
  await new Promise(ok => {
    s.listen(0, '127.0.0.1', ok);
  });
  return {
    base: `http://127.0.0.1:${s.address().port}`,
    m,
    ids,
    cookie: q => {
      const [name, ...v] = m.cookies[q].split('=');
      return { name: name.replace('__Host-', 's_'), value: v.join('='), domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Strict' };
    },
    cerrar: () => {
      s.closeAllConnections();
      s.close();
    },
  };
}
