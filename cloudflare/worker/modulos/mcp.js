// El conector MCP remoto (P2 del plan docs/plan-mcp-oficina-panaclaw.md). Dos mitades:
//  · `publicaMcp(req, env)`: lo que se contesta SIN la cookie de la oficina — /mcp, /oauth/*, /.well-known/oauth-* y /conectar-claude (que pide la sesión él mismo). Lo llama lib/rutas.js ANTES de la regla
//    «nada sale sin sesión»: son excepciones EXPLÍCITAS y una prueba (mcp-rutas-publicas.test.mjs) comprueba que solo son estas. Con el interruptor `mcp.activo` apagado, o por otro host que HOST_MCP, todas dan 404.
//  · `manejar(ctx)`: /api/conectar-claude/* — la lista de conexiones y el botón de cortarlas (Ajustes → «Conectar Claude»). SOLO administradores; el rol se mira antes que la ruta.
// Las herramientas de dominio NO van aquí: cada carril añade su archivo en lib/mcp/dominios/.
import { json, error, prohibido } from '../lib/respuesta.js';
import { hostValido, mcpActivo, plano, conCors, urlMcp, hostMcp, ALCANCES, TOPE_CUERPO_OAUTH, ahoraMs as reloj } from '../lib/mcp/config.js';
import { metadatosServidor, metadatosRecurso, registrar, token, revocar, jsonOAuth } from '../lib/mcp/oauth.js';
import { permiso } from '../lib/mcp/permiso.js';
import { manejarMcp } from '../lib/mcp/servidor.js';
import { listar, ponerTotal, revocarFamilia, revocarTodas } from '../lib/mcp/tokens.js';
import { auditar } from '../lib/mcp/auditoria.js';
import { lineaDe, motivoDe, redirectsDeRegistro, escribir, leerAcotado, admitirLinea } from '../lib/mcp/bitacora.js';
import { listarSolicitudes, aprobarSolicitud, rechazarSolicitud } from '../lib/mcp/gasto.js';

export const nombre = 'mcp';
export const grupos = ['conectar-claude'];

/** ¿Esta ruta es de las públicas del conector? (lib/rutas.js la llama antes de nada; un test la compara con la lista de excepciones). */
export const RUTAS_PUBLICAS_MCP = Object.freeze(['/mcp', '/oauth/register', '/oauth/authorize', '/oauth/token', '/oauth/revoke', '/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/mcp', '/.well-known/openid-configuration', '/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp', '/conectar-claude']);
const esPublica = (p) => RUTAS_PUBLICAS_MCP.includes(p.replace(/\/+$/, '') || '/');

/** Lo que se contesta sin cookie, con UNA línea de bitácora por petición (lib/mcp/bitacora.js: sin cabeceras, cuerpos, testigos ni IP). */
export async function publicaMcp(req, env, exec = null) {
  const p = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
  if (!esPublica(p)) return null;
  const t0 = Date.now();
  // Las direcciones de vuelta de un registro rechazado: solo se guarda una copia si el cuerpo declara un tamaño razonable (nunca un cuerpo sin tope) y solo se lee, acotada, si la respuesta fue un error.
  const largo = req.headers.get('content-length');
  const copiaRegistro = p === '/oauth/register' && req.method === 'POST' && largo !== null && Number.isFinite(Number(largo)) && Number(largo) <= TOPE_CUERPO_OAUTH ? req.clone() : null;
  let resp;
  try { resp = await atender(req, env, exec); } catch (e) {
    escribir(env, lineaDe({ req, ruta: p, estado: 500, ms: Date.now() - t0, motivo: 'excepcion' }));
    try { await copiaRegistro?.body?.cancel(); } catch { /* ya cerrado */ }
    throw e;
  }
  try {
    const motivo = await motivoDe(resp, { hostCanonico: hostValido(req, env) });
    const redirects = copiaRegistro && resp.status >= 400 ? redirectsDeRegistro(await leerAcotado(copiaRegistro, TOPE_CUERPO_OAUTH)) : undefined;
    const adm = admitirLinea(env, motivo, reloj(env));
    if (adm.ok) escribir(env, lineaDe({ req, ruta: p, estado: resp.status, ms: Date.now() - t0, motivo, redirects, omitidas: adm.omitidas }));
  } catch { /* la bitácora nunca rompe la petición */ }
  try { await copiaRegistro?.body?.cancel(); } catch { /* ya cerrado */ }
  return resp;
}

async function atender(req, env, exec) {
  const url = new URL(req.url), p = url.pathname.replace(/\/+$/, '') || '/';
  if (!hostValido(req, env)) return plano('No encontrado', 404); // ni un segundo issuer desde workers.dev
  const db = env.DB;
  if (!(await mcpActivo(db))) return plano('No encontrado', 404); // apagado, el conector no existe
  if (p === '/conectar-claude') return permiso(req, env, db);
  if (req.method === 'OPTIONS') return conCors(new Response(null, { status: 204 }));
  if (p === '/mcp') return manejarMcp(req, env, db, { exec });
  const solo = (metodo, hacer) => (req.method === metodo ? hacer() : conCors(plano('Método no permitido', 405, { allow: `${metodo}, OPTIONS` })));
  // Variantes de descubrimiento que algunos clientes prueban (RFC 8414 con la ruta del recurso y OIDC): la misma ficha, nada nuevo que revelar.
  if (p === '/.well-known/oauth-authorization-server' || p === '/.well-known/oauth-authorization-server/mcp' || p === '/.well-known/openid-configuration') return solo('GET', () => conCors(jsonOAuth(metadatosServidor(env))));
  if (p === '/.well-known/oauth-protected-resource' || p === '/.well-known/oauth-protected-resource/mcp') return solo('GET', () => conCors(jsonOAuth(metadatosRecurso(env))));
  if (p === '/oauth/register') return solo('POST', async () => conCors(await registrar(db, env, req)));
  if (p === '/oauth/token') return solo('POST', async () => conCors(await token(db, env, req)));
  if (p === '/oauth/revoke') return solo('POST', async () => conCors(await revocar(db, env, req)));
  if (p === '/oauth/authorize') return solo('GET', () => new Response(null, { status: 302, headers: { location: '/conectar-claude' + url.search, 'cache-control': 'no-store' } }));
  return null;
}

/** Ajustes → «Conectar Claude»: lista de conexiones y cortarlas. */
export async function manejar(ctx) {
  const { req, db, env, ruta, usuario } = ctx;
  if (ruta !== '/api/conectar-claude' && !ruta.startsWith('/api/conectar-claude/')) return null;
  if (usuario.rol !== 'admin' || usuario.agente) return prohibido('Solo un administrador ve y corta las conexiones de Claude.'); // el rol, ANTES que la ruta o el cuerpo
  const ms = reloj(env);
  if (ruta === '/api/conectar-claude' && req.method === 'GET') {
    const canonico = hostValido(req, env);
    const aviso = canonico ? {} : { aviso: `El dominio aún no está conectado: /mcp responde 404 en este host (${new URL(req.url).host}); solo contesta en ${hostMcp(env)}.` };
    return json({ activo: await mcpActivo(db), url: urlMcp(env), host: hostMcp(env), hostCanonico: canonico, ...aviso, alcances: ALCANCES, conexiones: await listar(db, ms) });
  }
  if (ruta === '/api/conectar-claude/cortar-todas' && req.method === 'POST') {
    const n = await revocarTodas(db, ms);
    await auditar(db, ms, usuario.email, { evento: 'cortar-todas', testigos: n });
    return json({ ok: true, cortadas: n, conexiones: await listar(db, ms) });
  }
  // P4 (plan MCP §14.2): las tarjetas «espera tu OK» de lo que Claude pidió gastar. Aprobar ES el paso 2 y es de una persona: esta ruta pide la sesión de un administrador (arriba) y un testigo de MCP no llega aquí.
  if (ruta === '/api/conectar-claude/solicitudes' && req.method === 'GET') return json(await mcpActivo(db) ? await listarSolicitudes(db, ms) : { esperan: [], hechas: [], apagado: true });
  const sm = ruta.match(/^\/api\/conectar-claude\/solicitudes\/(g[0-9a-f]{9,40})\/(aprobar|rechazar)$/);
  if (sm && req.method === 'POST') {
    if (!(await mcpActivo(db))) return error('El conector está apagado: no se aprueba nada hasta encenderlo.', 409);
    if (sm[2] === 'rechazar') return (await rechazarSolicitud(db, sm[1], { ms, por: usuario.email })) ? json({ ok: true, ...(await listarSolicitudes(db, ms)) }) : error('Esa solicitud ya no espera.', 409);
    const r = await aprobarSolicitud({ env, db, usuario, ms, id: sm[1] });
    if (r.error) return error(r.error, r.status || 400);
    return json({ ...r, ...(await listarSolicitudes(db, ms)) });
  }
  // «Acceso total» (28 dic 2026): se da y se quita AQUÍ, con la sesión de un administrador; una IA conectada no llega a esta ruta (lib/mcp/total/reglas.js la veta), así que no se lo da a sí misma.
  const tm = ruta.match(/^\/api\/conectar-claude\/([0-9a-f]{32})\/total$/);
  if (tm && req.method === 'POST') {
    const b = await ctx.cuerpo(req);
    if (typeof b?.activo !== 'boolean') return error('«activo» debe ser verdadero o falso.', 422);
    if (!(await ponerTotal(db, tm[1], b.activo, { userId: usuario.id, ahoraMs: ms }))) return error('Esa conexión no existe o ya estaba cortada.', 404);
    await auditar(db, ms, usuario.email, { evento: b.activo ? 'total-dado' : 'total-quitado', conexion: tm[1] });
    return json({ ok: true, conexiones: await listar(db, ms) });
  }
  const m = ruta.match(/^\/api\/conectar-claude\/([0-9a-f]{32})$/);
  if (m && req.method === 'DELETE') {
    const n = await revocarFamilia(db, m[1], ms);
    if (!n) return error('Esa conexión no existe o ya estaba cortada.', 404);
    await auditar(db, ms, usuario.email, { evento: 'cortar', conexion: m[1] });
    return json({ ok: true, conexiones: await listar(db, ms) });
  }
  return error('Método no permitido', 405);
}
