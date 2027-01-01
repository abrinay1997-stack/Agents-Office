// Las páginas: lo público (el acceso) y lo que exige sesión (la oficina real, sus paquetes y el panel de conectores).
// Con `run_worker_first: ["/*"]` TODO pasa por aquí: ningún archivo de la oficina sale sin sesión.
const PUBLICAS = new Set(['/login.html', '/login.js', '/acceso.css', '/acceso-tema.js', '/invitacion.html', '/invitacion.js']);
// Letras, íconos y ficha de instalación: públicos, porque la pantalla de acceso también los usa. Nada de la empresa va en esa carpeta.
const WEB = /^\/web\/[a-z0-9.-]+\.(woff2|png|webmanifest|txt)$/i;
// Las fotos del respaldo del inicio (src/inicio/foto.js) enseñan la oficina por dentro: solo con sesión.
const FOTOS = /^\/web\/inicio-[a-z]+\.webp$/;
// Donde los clientes del conector (Claude, ChatGPT, Grok) y los navegadores buscan el logo de un sitio sin leer su página (30 dic 2026: daban 404 y el conector salía sin logo).
const LOGOS = { '/favicon.ico': '/web/favicon.ico', '/favicon.png': '/web/icono-seda-192.png', '/apple-touch-icon.png': '/web/icono-seda-180.png' };
const RE_INVITACION = /^\/invitacion(\/([0-9a-f]{1,64})?)?$/; // el enlace de una invitación: sin sesión, la página nativa que la acepta
// Los paquetes que pide la página bajo demanda. Los cuatro de la primera alternativa los pide su cargador con `?v=<versión de la construcción>`
// (PER-04); `dictado`, `ajustes-extra`, `entregas` y pdf.js van sin versión y siguen en `no-cache`.
const PAQUETES = /^\/(estudio-extra|tareas-vista|anuncios-vista|pieza-editor|dictado|inicio|movil|movil-d|movil-dimitri|ajustes-extra|entregas|pdfjs\/(pdf|pdf\.worker|openjpeg_nowasm_fallback|jbig2_nowasm_fallback))\.js$|^\/inicio-datos\.bin$/;
const CON_VERSION = /^\/(estudio-extra|tareas-vista|anuncios-vista|pieza-editor|inicio|movil|movil-d|movil-dimitri)\.js$|^\/inicio-datos\.bin$/;
const VERSION_VALIDA = /^[0-9A-Za-z._-]{4,64}$/; // «dev» (una construcción sin versión) no entra: 3 letras

/** `?v=<versión>` en un paquete que la lleva: la dirección cambia con cada construcción, así que la respuesta no caduca nunca (`immutable`). `_headers` no distingue la query, por eso lo decide el Worker. Solo una respuesta 200; el ETag se conserva. */
export function cacheDePaquete(p, url, resp) {
  if (!resp.ok || resp.status !== 200 || !CON_VERSION.test(p)) return resp;
  const v = url.searchParams.get('v');
  if (!v || !VERSION_VALIDA.test(v)) return resp;
  const h = new Headers(resp.headers); h.set('cache-control', 'private, max-age=31536000, immutable');
  return new Response(resp.body, { status: resp.status, headers: h });
}
const NUBE = new Set(['/nube.js', '/nube.css', '/nube-modelos.js', '/nube-conectores.js', '/nube-funciones.js', '/nube-series.js', '/nube-cerebro.js', '/nube-notas.js', '/nube-chat.js',
  '/nube-notas.css', '/nube-chat.css', '/nube-chat-hilo.js']);
// lo que solo existe en la nube (presencia, equipo, perfil): se inyecta en la oficina al servirla, solo con sesión (/nube-cerebro.js no se inyecta: lo trae nube.js la primera vez que alguien abre «Actualizar conexiones»)
const INYECCION = '<link rel="stylesheet" href="/nube.css"><script src="/nube.js" defer></script><script src="/ajustes-extra.js" defer></script><script src="/nube-modelos.js" defer></script><script src="/nube-conectores.js" defer></script><script src="/nube-funciones.js" defer></script><script src="/nube-series.js" defer></script>'; // + «Restablecer oficina» y «Revisar lo que leí» (src/ajustes-extra.js)
NUBE.add('/nube-claudes.js'); // con qué trabaja cada agente: lo trae nube.js la primera vez
NUBE.add('/nube-conectar-claude.js'); // Ajustes → «Conectar Claude» (el conector MCP): solo con sesión, como los demás
const INYECCION_CONECTAR = '<script src="/nube-conectar-claude.js" defer></script>';

/** La oficina real con las dos líneas de la nube añadidas al final del <body>. La página local NO las lleva: sin Worker no hay presencia ni equipo. */
async function conNube(resp, req) {
  if (!resp.ok || !/html/.test(resp.headers.get('content-type') || '')) return resp;
  const h = new Headers(resp.headers); h.delete('content-length'); h.delete('etag');
  // La página pesa ~2 MB: sin ETag, cada recarga la bajaba entera. Se vuelve a poner uno DERIVADO del de Cloudflare (cambia en cada despliegue) más la marca de lo inyectado; el mismo para todas las personas (la inyección es fija).
  const base = resp.headers.get('etag');
  if (base) {
    const etag = `W/"${base.replace(/^W\//, '').replace(/"/g, '')}-nube2"`;
    if ((req?.headers.get('if-none-match') || '').split(',').map((x) => x.trim()).includes(etag)) { try { await resp.body?.cancel(); } catch { /* ya está */ } return new Response(null, { status: 304, headers: { etag, 'cache-control': h.get('cache-control') || 'private, no-cache' } }); }
    h.set('etag', etag);
  }
  if (typeof HTMLRewriter !== 'undefined') return new HTMLRewriter().on('body', { element(e) { e.append(INYECCION + INYECCION_CONECTAR, { html: true }); } }).transform(new Response(resp.body, { status: resp.status, headers: h }));
  return new Response((await resp.text()).replace('</body>', INYECCION + INYECCION_CONECTAR + '</body>'), { status: resp.status, headers: h }); // pruebas en Node
}
const PANEL = new Set(['/panel', '/panel.html', '/app.js']);

const texto = (m, estado) => new Response(m, { status: estado, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

export async function servirPagina(req, env, usuario) {
  const url = new URL(req.url), p = url.pathname;
  if (req.method !== 'GET' && req.method !== 'HEAD') return texto('Método no permitido', 405);
  const archivo = (ruta) => env.ASSETS.fetch(new Request(new URL(ruta, url.origin), { method: req.method, headers: req.headers }));

  if (PUBLICAS.has(p) || WEB.test(p)) return archivo(p);
  if (Object.hasOwn(LOGOS, p)) return archivo(LOGOS[p]);
  if (RE_INVITACION.test(p)) return archivo('/invitacion.html');
  if (p === '/' || p === '/index.html') return usuario ? conNube(await archivo('/oficina/index.html'), req) : archivo('/login.html');
  if (FOTOS.test(p)) return usuario ? archivo(p) : texto('Entra primero.', 401);
  if (NUBE.has(p)) return usuario ? archivo(p) : texto('Entra primero.', 401);
  if (PAQUETES.test(p)) return usuario ? cacheDePaquete(p, url, await archivo('/oficina' + p)) : texto('Entra primero.', 401);
  if (PANEL.has(p)) {
    if (!usuario) return Response.redirect(url.origin + '/', 302);
    return archivo(p === '/app.js' ? '/app.js' : '/panel.html');
  }
  return texto('No encontrado', 404);
}
