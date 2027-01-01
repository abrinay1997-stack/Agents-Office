// Los entregables (31 dic 2026): lo que dejó un trabajo, guardado en la oficina para no tener que abrir el hilo de Claude. El archivo va a R2 (`entregas/<id>/…`) y su ficha a `filas` («entregas»);
// la tarea lleva una copia corta (`entregables`) para pintarse sin otra consulta. Lo puro, en entregas-core.mjs.
//   · LLEGA de tres formas: el Claude del agente da una dirección pública (la oficina la baja), escribe el texto, o pide un BILLETE y sube los bytes con una orden.
//   · Nada se pierde en silencio: la ficha nace «falta el archivo» y solo deja de decirlo cuando los bytes están guardados.
//   · El billete es al azar, vale 30 minutos, solo sirve para ESE archivo y se gasta al usarlo. En la base va su huella.
import { FORMATOS, GRUPOS, MAX_ARCHIVO, MAX_POR_TRABAJO, enLaTarea, enlaceValido, extension, limpiarNombre, minutosDeLectura, paginasDe, revisarBytes, sinExtension } from '../../../entregas-core.mjs';
import { dims } from '../../../media/galeria-core.mjs';
import { leerFila, guardarFila, borrarFila } from './almacen.js';
import { conSesion, cargarTareas } from './tareas/sesion.js';
import { testigo, sha256, igualSeguro } from './ids.js';
import { servirDeR2 } from './r2-servir.js';

export const COLECCION = 'entregas', BILLETE_MS = 30 * 60_000, PAGINA = 40;
const ID = /^e[0-9a-f]{20}$/;
const no = (error) => ({ error });
const claveR2 = (x) => `entregas/${x.id}/${x.version}.${x.ext}`;

/** Pone la copia corta en la tarea (reemplaza la del mismo id). `vale`: quien la manda sigue siendo quien la hace. → true si entró */
async function enTarea(db, idTarea, x, { vale = null, quitar = false } = {}) {
  let puesta = false;
  await conSesion(db, {}, async (s) => { puesta = false; s.alm.cambiar(idTarea, (t) => {
    if (vale && !vale(t)) return false;
    const l = (t.entregables || []).filter((e) => e.id !== x.id); if (!quitar) l.push(enLaTarea(x));
    t.entregables = l.sort((a, b) => a.at - b.at); puesta = true;
  }, { por: 'oficina' }); });
  return puesta;
}

/** La ficha de un entregable: la del mismo nombre en ese trabajo (una versión nueva la reemplaza) o una por hacer. */
async function ficha(db, { tarea, agente, nombre, tipo, ext = '', ahora }) {
  const n = limpiarNombre(sinExtension(nombre)); if (!n) return no('Falta «nombre»: cómo se llama lo que entregas.');
  const antes = (tarea.entregables || []).find((e) => e.nombre === n && e.tipo === tipo && (e.ext || '') === ext);
  if (!antes && (tarea.entregables || []).length >= MAX_POR_TRABAJO) return no(`Un trabajo guarda hasta ${MAX_POR_TRABAJO} entregables. Junta los que faltan en un ZIP.`);
  const vieja = antes ? await leerFila(db, COLECCION, antes.id) : null;
  return { ...(vieja || {}), id: antes?.id || 'e' + testigo(10), tarea: tarea.id, titulo: tarea.title, agente, tipo, nombre: n, ...(ext ? { ext } : {}), at: ahora };
}
const guarda = (db, x) => guardarFila(db, COLECCION, x.id, x, x.at);

/** Prepara el sitio de un archivo: nace «falta el archivo». → { x } | { error } */
export async function apartar({ db, tarea, agente, nombre, vale = null, ahora }) {
  const ext = extension(nombre), f = Object.hasOwn(FORMATOS, ext) ? FORMATOS[ext] : null;
  if (!f) return no(`Pon el nombre con su extensión, por ejemplo «Catálogo.pdf». ${revisarBytes(ext, null)}`);
  const x = await ficha(db, { tarea, agente, nombre, tipo: f.tipo, ext, ahora }); if (x.error) return x;
  if (!x.clave) x.falta = true;
  x.intento = tarea.intento || 1; // el billete de subida es del intento que lo pidió (publicaSubida)
  if (!(await enTarea(db, tarea.id, x, { vale }))) return no('Ese trabajo no lo tiene este hilo.');
  await guarda(db, x); return { x };
}
/** Los bytes ya están aquí: se comprueban, van a R2 y la ficha deja de decir que falta. → { x } | { error } */
export async function ponerBytes({ env, db, x, bytes, ahora }) {
  const mal = revisarBytes(x.ext, bytes); if (mal) return no(mal);
  const vieja = x.clave, y = { ...x, version: testigo(4), bytes: bytes.length, at: ahora };
  y.clave = claveR2(y); delete y.falta; delete y.billete; delete y.vence; delete y.paginas; delete y.w; delete y.h;
  if (x.ext === 'pdf') { const n = paginasDe(bytes); if (n) y.paginas = n; }
  if (y.tipo === 'imagen') { try { const d = dims(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), x.ext === 'jpeg' ? 'jpg' : x.ext); if (d?.[0] > 0) [y.w, y.h] = d; } catch { /* sin medida: no se inventa */ } }
  await env.MEDIA.put(y.clave, bytes, { httpMetadata: { contentType: FORMATOS[x.ext].mime } });
  await guarda(db, y); await enTarea(db, y.tarea, y);
  if (vieja && vieja !== y.clave) await env.MEDIA.delete(vieja).catch(() => {});
  if (['imagen', 'video', 'audio'].includes(y.tipo)) await alEstudio(env, db, y, bytes);
  return { x: y };
}
/** Una imagen, un video o un audio queda también en la galería, con su agente y su tarea. Si no se puede, el entregable ya está a salvo. */
async function alEstudio(env, db, x, bytes) {
  try {
    const ext = x.ext === 'jpeg' ? 'jpg' : x.ext; if (!['png', 'jpg', 'webp', 'mp4', 'webm', 'mp3', 'wav', 'm4a'].includes(ext)) return;
    const { store } = await import('./estudio/galeria.js');
    await store(env, db, Buffer.from(bytes), ext, { prompt: x.nombre, provider: 'entrega', model: '', by: 'agent', upload: true, agent: x.agente, task: x.tarea });
  } catch (e) { console.error('[entregas] galería:', e?.message ?? e); }
}
/** Un billete para subir los bytes con una orden. → { x, ruta } */
export async function darBillete({ db, x, ahora }) {
  const secreto = testigo(24), y = { ...x, billete: await sha256(secreto), vence: ahora + BILLETE_MS };
  await guarda(db, y); return { x: y, ruta: `/api/subir-entrega/${y.id}.${secreto}` };
}
/** Un enlace para editar, o el comprobante de algo hecho afuera. → { x } | { error } */
export async function ponerEnlace({ db, tarea, agente, nombre, url, texto, tipo, vale, ahora }) {
  const u = url ? enlaceValido(url) : null; if (url && !u) return no('El enlace tiene que empezar por https:// y ser de un sitio público.');
  if (tipo === 'enlace' && !u) return no('Falta «url»: la dirección para abrirlo.');
  const t = String(texto || '').trim().slice(0, 4000); if (tipo === 'comprobante' && !t) return no('Falta «texto»: qué hiciste, a quién y cuándo.');
  const x = await ficha(db, { tarea, agente, nombre, tipo, ahora }); if (x.error) return x;
  if (u) x.url = u; else delete x.url; if (t) x.texto = t;
  if (!(await enTarea(db, tarea.id, x, { vale }))) return no('Ese trabajo no lo tiene este hilo.');
  await guarda(db, x); return { x };
}

/* ---------- la subida con billete: sin sesión, la llama la orden que corre el hilo de Claude ---------- */
export const RUTA_SUBIR = /^\/api\/subir-entrega\/(e[0-9a-f]{20})\.([0-9a-f]{48})$/;
export async function publicaSubida(req, env, { ahora, limite }) {
  const ruta = new URL(req.url).pathname; if (!ruta.startsWith('/api/subir-entrega/')) return null;
  const di = (texto, status) => new Response(texto + '\n', { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  if (!['PUT', 'POST'].includes(req.method)) return di('Manda el archivo con PUT.', 405);
  const m = RUTA_SUBIR.exec(ruta); if (!m || !(await limite())) return di('Ese permiso de subida no vale.', m ? 429 : 404);
  const x = await leerFila(env.DB, COLECCION, m[1]);
  if (!x?.billete || !(x.vence > ahora) || !igualSeguro(x.billete, await sha256(m[2]))) return di('Ese permiso de subida no vale o ya venció. Pide otro con «archivo».', 404);
  if (x.intento && ((await leerFila(env.DB, 'tareas', x.tarea))?.intento || 1) !== x.intento) return di('Ese permiso de subida era de un intento anterior de este trabajo: ya no vale.', 409); // un hilo viejo no deja archivos en el trabajo del nuevo
  const largo = Number(req.headers.get('content-length') || 0); if (largo > MAX_ARCHIVO) return di('El archivo pasa de 25 MB.', 413);
  const partes = []; let n = 0; const lector = req.body?.getReader(); if (!lector) return di('No llegó ningún archivo.', 400);
  for (;;) { const { done, value } = await lector.read(); if (done) break; n += value.length; if (n > MAX_ARCHIVO) { try { await lector.cancel(); } catch { /* ya */ } return di('El archivo pasa de 25 MB.', 413); } partes.push(value); }
  const bytes = new Uint8Array(n); let o = 0; for (const p of partes) { bytes.set(p, o); o += p.length; }
  const r = await ponerBytes({ env, db: env.DB, x, bytes, ahora });
  return r.error ? di(r.error, 422) : di(`Guardado en la oficina: ${r.x.nombre}.`, 200); // un archivo malo no gasta el billete: se puede corregir y volver a mandar
}

/* ---------- lo que ve la oficina ---------- */
const vista = (x) => ({ ...enLaTarea(x), tarea: x.tarea, titulo: x.titulo || '', agente: x.agente });
/** El resultado escrito de un trabajo hecho también es una entrega; si solo presenta los archivos, no se repite. */
export const textoDe = (t) => {
  if (t.state !== 'done' || t.error || t.stopped || !t.agent || t.person || t.piece || t.ensayo || !String(t.result || '').trim()) return null;
  if ((t.entregables || []).length && t.result.length < 1500) return null;
  return { id: `t-${t.id}`, tipo: 'texto', nombre: t.title, at: t.doneAt || t.addedAt || 0, lectura: minutosDeLectura(t.result), tarea: t.id, titulo: t.title, agente: t.agent };
};
/** Lo de todos los agentes, lo último primero, de PAGINA en PAGINA. `antes`: el `at` de lo último que se vio. */
export async function listar(db, { grupo = '', agente = '', q = '', antes = 0 } = {}) {
  const tipos = Object.hasOwn(GRUPOS, grupo) ? GRUPOS[grupo] : null, hasta = antes > 0 ? antes : 8.64e15, busca = String(q || '').trim().toLowerCase().slice(0, 80);
  const cond = ['coleccion = ?', 'orden < ?'], args = [COLECCION, hasta];
  if (tipos) { cond.push(`json_extract(json, '$.tipo') in (${tipos.map(() => '?').join(',')})`); args.push(...tipos); }
  if (agente) { cond.push("json_extract(json, '$.agente') = ?"); args.push(agente); }
  if (busca) { cond.push("instr(lower(json_extract(json, '$.nombre')), ?) > 0"); args.push(busca); }
  const { results } = await db.prepare(`select json, orden from filas where ${cond.join(' and ')} order by orden desc limit ?`).bind(...args, PAGINA + 1).all();
  const quedan = results.length > PAGINA, piso = quedan ? results.at(-1).orden : 0; // con más por traer, un texto más viejo que lo último traído espera a su página: si no, taparía lo que falta
  let l = results.map((r) => vista(JSON.parse(r.json)));
  const tareas = await cargarTareas(db), viva = new Map(tareas.map((t) => [t.id, t]));
  l = l.filter((x) => !(x.falta && viva.get(x.tarea)?.state === 'doing')); // todavía lo está haciendo: aún no falta nada
  for (const x of l) { const t = viva.get(x.tarea); if (x.tipo === 'enlace') x.copia = !!t?.entregables?.some((e) => e.bytes); }
  if (!tipos || tipos.includes('texto')) l.push(...tareas.map(textoDe).filter((x) => x && x.at < hasta && x.at >= piso && (!agente || x.agente === agente) && (!busca || x.nombre.toLowerCase().includes(busca))));
  l.sort((a, b) => b.at - a.at); const mas = quedan || l.length > PAGINA; l = l.slice(0, PAGINA);
  const quienes = new Set(tareas.filter(textoDe).map((t) => t.agent)); // de quién hay algo: lo del filtro
  for (const r of (await db.prepare("select distinct json_extract(json, '$.agente') a from filas where coleccion = ?").bind(COLECCION).all()).results) quienes.add(r.a);
  return { entregas: l, mas, agentes: quienes };
}
/** Uno, con lo que hace falta para abrirlo. */
export async function ver(db, id) {
  if (/^t-/.test(id)) { const t = (await cargarTareas(db)).find((x) => 't-' + x.id === id); const x = t && textoDe(t); return x ? { ...x, texto: t.result, hilo: hiloDe(t) } : null; }
  if (!ID.test(id)) return null;
  const x = await leerFila(db, COLECCION, id); if (!x) return null;
  const t = (await cargarTareas(db)).find((y) => y.id === x.tarea), hermanos = t?.entregables || [];
  return { ...vista(x), ...(x.texto ? { texto: x.texto } : {}), copia: hermanos.some((e) => e.bytes), hilo: hiloDe(t), editar: hermanos.filter((e) => e.tipo === 'enlace' && e.url && e.id !== id).slice(0, 1).map((e) => ({ nombre: e.nombre, url: e.url }))[0] || null, hayTarea: !!t };
}
const hiloDe = (t) => (/^https:\/\/claude\.ai\//.test(t?.externo?.url || '') ? t.externo.url : '');
// Una página de un agente se abre AISLADA: sin la sesión, sin red y sin poder tocar la oficina, ni aunque se abra sola en otra pestaña.
export const CSP_WEB = "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
export async function archivo(env, db, req, id, { descargar = false } = {}) {
  const x = ID.test(id) ? await leerFila(db, COLECCION, id) : null; if (!x?.clave) return null;
  const f = FORMATOS[x.ext], enSitio = !descargar && ['pdf', 'imagen', 'video', 'audio', 'web'].includes(x.tipo), texto = !f.magia;
  const nombre = `${x.nombre}.${x.ext}`, ascii = nombre.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '');
  return servirDeR2(env, req, x.clave, { 'content-type': f.mime + (texto ? '; charset=utf-8' : ''), 'cache-control': 'private, no-cache', 'referrer-policy': 'no-referrer',
    'content-disposition': `${enSitio ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16))}`,
    'content-security-policy': x.tipo === 'web' ? CSP_WEB : "default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'; sandbox" });
}
export async function borrar(env, db, id) {
  const x = ID.test(id) ? await leerFila(db, COLECCION, id) : null; if (!x) return false;
  await enTarea(db, x.tarea, x, { quitar: true }); await borrarFila(db, COLECCION, id); if (x.clave) await env.MEDIA.delete(x.clave).catch(() => {});
  return true;
}
