// Iniciar sesión en un servidor MCP que no da llaves fijas (OAuth 2.1 con PKCE, como pide MCP 2025-06-18) y renovar el acceso sin molestar a nadie.
//
//  1. descubrir(url)      pregunta al servidor quién da el permiso (RFC 9728) y dónde se pide (RFC 8414);
//  2. empezar(…)          registra la oficina (RFC 7591) y arma la dirección a la que va la persona;
//  3. terminar(…)         la vuelta: comprueba el testigo de un solo uso y cambia el código por el acceso;
//  4. accesoVigente(…)    antes de usar el conector: si le quedan menos de 5 minutos, lo renueva.
//
// Reglas: solo https públicos (urlPermitida) y sin seguir redirecciones; ningún mensaje de error lleva lo que contestó el servicio; los secretos solo salen cifrados de aquí
// hacia D1; se pide SOLO LECTURA cuando el servicio la ofrece.
import { urlPermitida } from './conectores.js';
import { cifrar, descifrar } from './cifrado.js';
import { leerConTope } from './agentes/mcp-cliente.js';

export const MINUTOS_IDA = 10;
const MARGEN_MS = 5 * 60_000;      // se renueva antes de que venza: una tarea larga no se queda a medias
const CANDADO_MS = 20_000;         // más que el plazo de una petición: si quien renovaba murió, otro sigue
const REINTENTO_MS = 60_000;       // tras un fallo pasajero no se insiste en cada tarea
const TIEMPO_MS = 10_000;
const ESPERA_MS = 700, ESPERAS = Math.ceil((TIEMPO_MS + 2000) / ESPERA_MS); // quien espera aguanta más que la petición de quien renueva
const MAX_BYTES = 100_000;
const ACCESO_VALIDO = /^[\x21-\x7E]{8,8000}$/;

const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const alAzar = () => b64u(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = (t) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
const huella = async (t) => b64u(await sha256(t));
const fallo = (mensaje, codigo = 'fallo') => Object.assign(new Error(mensaje), { codigo });
const sinBarra = (u) => String(u || '').replace(/\/+$/, '');
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const buscador = (env) => env?.__pruebas?.fetch || ((...a) => fetch(...a));

/** Una petición corta a una dirección pública. → { estado, cabeceras, datos } (`datos`: el JSON, o null). */
async function pedir(env, url, init = {}) {
  const motivo = urlPermitida(url);
  if (motivo) throw fallo(`El servicio dio una dirección que no se puede usar: ${motivo}.`);
  const ac = new AbortController(), reloj = setTimeout(() => ac.abort(), TIEMPO_MS);
  try {
    const r = await buscador(env)(String(url), { ...init, redirect: 'manual', signal: ac.signal });
    let datos = null;
    try { datos = JSON.parse(await leerConTope(r, MAX_BYTES)); } catch { /* no es JSON, o pesa demasiado */ }
    return { estado: r.status, cabeceras: r.headers, datos: datos && typeof datos === 'object' ? datos : null };
  } catch { throw fallo('No se pudo hablar con el servicio. Prueba otra vez en un momento.', 'red'); }
  finally { clearTimeout(reloj); }
}
const formulario = (campos) => ({
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
  body: new URLSearchParams(Object.entries(campos).filter(([, v]) => v != null && v !== '')).toString(),
});

const primero = async (env, urls, sirve) => {
  for (const u of urls) {
    const r = await pedir(env, u, { headers: { accept: 'application/json' } }).catch((e) => { if (e.codigo === 'red') return null; throw e; });
    if (r?.estado === 200 && r.datos && sirve(r.datos)) return r.datos;
  }
  return null;
};
const rutaDe = (u) => (u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, ''));

/** Quién da el permiso de un servidor MCP y dónde. Lanza, en palabras, si no se puede iniciar sesión en él. */
export async function descubrir(env, urlMcp) {
  const u = new URL(urlMcp);
  const recurso = await primero(env, [`${u.origin}/.well-known/oauth-protected-resource${rutaDe(u)}`, `${u.origin}/.well-known/oauth-protected-resource`],
    (d) => Array.isArray(d.authorization_servers) && d.authorization_servers.length > 0);
  if (recurso?.resource) {
    let o = ''; try { o = new URL(recurso.resource).origin; } catch { /* no es una dirección */ }
    if (o !== u.origin) throw fallo('El servicio dice que su permiso es para otra dirección: no es seguro seguir.');
  }
  const emisor = sinBarra(recurso?.authorization_servers?.[0] || u.origin);
  const motivo = urlPermitida(emisor);
  if (motivo) throw fallo(`El servicio dio una dirección que no se puede usar: ${motivo}.`);
  const a = new URL(emisor), ruta = rutaDe(a);
  const d = await primero(env, [`${a.origin}/.well-known/oauth-authorization-server${ruta}`, `${a.origin}${ruta}/.well-known/openid-configuration`],
    (x) => !!x.authorization_endpoint && !!x.token_endpoint && sinBarra(x.issuer) === emisor);
  if (!d) throw fallo('Este servicio no ofrece iniciar sesión. Pídele un token y guárdalo aquí, o conéctalo a través de Zapier o n8n.');
  if (!d.registration_endpoint) throw fallo('Este servicio pide registrar la oficina a mano, algo que todavía no hacemos. Usa un token, o Zapier o n8n.');
  if (!(d.code_challenge_methods_supported || []).includes('S256')) throw fallo('Este servicio no protege el inicio de sesión como hace falta (PKCE): no es seguro seguir.');
  for (const x of [d.authorization_endpoint, d.token_endpoint, d.registration_endpoint]) {
    const m = urlPermitida(x);
    if (m) throw fallo(`El servicio dio una dirección que no se puede usar: ${m}.`);
  }
  return { emisor, autorizar: d.authorization_endpoint, testigos: d.token_endpoint, registro: d.registration_endpoint,
    recurso: recurso?.resource || null, alcance: elegirAlcance(recurso?.scopes_supported, d.scopes_supported) };
}

const SOLO_LEE = /(^|[:._/-])(leer|lectura|read|read[-_]?only)$/i;
/** Solo lectura si el servicio la separa; si no, lo que pide el recurso. `offline_access`, si existe, es lo que permite renovar. */
export function elegirAlcance(delRecurso, delEmisor) {
  const limpia = (l) => (Array.isArray(l) ? l.filter((s) => typeof s === 'string' && /^[\x21\x23-\x5B\x5D-\x7E]{1,100}$/.test(s)).slice(0, 40) : []);
  const pide = limpia(delRecurso), lee = pide.filter((s) => SOLO_LEE.test(s));
  const out = lee.length ? lee : pide;
  if (limpia(delEmisor).includes('offline_access') && !out.includes('offline_access')) out.push('offline_access');
  return out.join(' ');
}

/** Registra la oficina en el servicio y deja lista la vuelta. → la dirección donde la persona da su permiso. */
export async function empezar({ db, env, conector, usuario, vuelta, ahoraMs = Date.now() }) {
  const s = await descubrir(env, conector.url);
  const reg = await pedir(env, s.registro, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({
    client_name: 'Agents Office', redirect_uris: [vuelta], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
    ...(s.alcance ? { scope: s.alcance } : {}) }) });
  const cliente = reg.datos?.client_id;
  if (reg.estado < 200 || reg.estado >= 300 || typeof cliente !== 'string' || !cliente) throw fallo('El servicio no dejó registrar la oficina. Prueba más tarde o usa un token.');
  const estado = alAzar(), verificador = alAzar();
  const ida = { url: conector.url, emisor: s.emisor, testigos: s.testigos, recurso: s.recurso, cliente, vuelta, verificador,
    secreto: typeof reg.datos.client_secret === 'string' ? reg.datos.client_secret : null };
  // No se toca la sesión que ya hubiera: si la persona no termina, el conector sigue como estaba.
  await db.prepare(`insert into conectores_oauth (nombre, ida_hash, ida_cifrada, ida_usuario, ida_expira, updated_at) values (?,?,?,?,?,?)
    on conflict (nombre) do update set ida_hash = excluded.ida_hash, ida_cifrada = excluded.ida_cifrada, ida_usuario = excluded.ida_usuario,
      ida_expira = excluded.ida_expira, updated_at = excluded.updated_at`)
    .bind(conector.nombre, await huella(estado), await cifrar(env, JSON.stringify(ida), `${conector.nombre}:ida`), String(usuario), ahoraMs + MINUTOS_IDA * 60_000, new Date(ahoraMs).toISOString()).run();
  const u = new URL(s.autorizar);
  const q = { response_type: 'code', client_id: cliente, redirect_uri: vuelta, state: estado, code_challenge: await huella(verificador), code_challenge_method: 'S256', resource: s.recurso, scope: s.alcance };
  for (const [k, v] of Object.entries(q)) if (v) u.searchParams.set(k, v);
  return u.toString();
}

/** Lo que contestó el servicio al pedir o renovar, ya revisado; null si no trae un acceso que se pueda usar. */
function leerTestigos(d, ahoraMs) {
  if (!d || typeof d.access_token !== 'string' || !ACCESO_VALIDO.test(d.access_token)) return null;
  if (d.token_type && String(d.token_type).toLowerCase() !== 'bearer') return null;
  const seg = Number(d.expires_in);
  return { acceso: d.access_token, renovacion: typeof d.refresh_token === 'string' && d.refresh_token ? d.refresh_token : null,
    expira: Number.isFinite(seg) && seg > 0 ? ahoraMs + seg * 1000 : null };
}

// Quien renueva solo escribe si el candado sigue siendo SUYO: mientras hablaba con el servicio, alguien pudo quitar el conector, pegar otro token o volver a iniciar sesión.
const SIGUE = 'exists (select 1 from conectores_oauth where nombre = ? and (? is null or candado = ?))';

/** Guarda el acceso y su renovación JUNTOS: uno sin el otro dejaría la conexión perdida. */
async function guardar({ db, env, nombre, sesion, t, ahoraMs, candado = null }) {
  const cuando = new Date(ahoraMs).toISOString();
  await db.batch([
    db.prepare(`insert into conectores_extra (nombre, auth_tipo, token_cifrado, updated_at) select ?, 'bearer', ?, ? where ${SIGUE}
      on conflict (nombre) do update set auth_tipo = 'bearer', cabecera = null, token_cifrado = excluded.token_cifrado, updated_at = excluded.updated_at`)
      .bind(nombre, await cifrar(env, t.acceso, nombre), cuando, nombre, candado, candado),
    db.prepare("update conectores_oauth set sesion_cifrada = ?, expira = ?, estado = 'conectado', candado = 0, updated_at = ? where nombre = ? and (? is null or candado = ?)")
      .bind(await cifrar(env, JSON.stringify(sesion), `${nombre}:sesion`), t.expira, cuando, nombre, candado, candado),
  ]);
}

/** La vuelta del servicio. → { nombre }. Lanza con `codigo` ('caducado' | 'cancelado' | 'fallo') y, si se sabe, `nombre`. */
export async function terminar({ db, env, params, usuario, ahoraMs = Date.now() }) {
  const estado = params.get('state') || '';
  const fila = estado ? await db.prepare('select nombre, ida_cifrada, ida_usuario, ida_expira from conectores_oauth where ida_hash = ?').bind(await huella(estado)).first() : null;
  if (!fila || fila.ida_usuario !== String(usuario)) throw fallo('Ese permiso no salió de aquí.', 'caducado');
  const { nombre } = fila;
  const cortar = (codigo) => { throw Object.assign(fallo('No se pudo terminar la conexión.', codigo), { nombre }); };
  // Un solo uso, valga o no: quien llegue segundo con el mismo testigo no encuentra nada.
  const gastado = await db.prepare('update conectores_oauth set ida_hash = null, ida_cifrada = null, ida_usuario = null, ida_expira = null where nombre = ? and ida_hash = ?')
    .bind(nombre, await huella(estado)).run();
  if (!gastado.meta?.changes || fila.ida_expira <= ahoraMs) cortar('caducado');
  if (params.get('error')) cortar(params.get('error') === 'access_denied' ? 'cancelado' : 'fallo');
  let ida = null; try { ida = JSON.parse(await descifrar(env, fila.ida_cifrada, `${nombre}:ida`)); } catch { /* no se pudo abrir */ }
  const codigo = params.get('code');
  if (!ida || !codigo) cortar('fallo');
  if (params.get('iss') && sinBarra(params.get('iss')) !== ida.emisor) cortar('fallo'); // RFC 9207: contestó otro servicio
  const c = await db.prepare('select url, secreto from conectores where nombre = ?').bind(nombre).first();
  if (!c || c.url !== ida.url || c.secreto) cortar('caducado'); // el conector cambió mientras tanto
  const r = await pedir(env, ida.testigos, formulario({ grant_type: 'authorization_code', code: codigo, redirect_uri: ida.vuelta, client_id: ida.cliente, client_secret: ida.secreto, code_verifier: ida.verificador, resource: ida.recurso }))
    .catch(() => null);
  const t = r?.estado === 200 ? leerTestigos(r.datos, ahoraMs) : null;
  if (!t) cortar('fallo');
  await guardar({ db, env, nombre, t, ahoraMs, sesion: { testigos: ida.testigos, cliente: ida.cliente, secreto: ida.secreto, recurso: ida.recurso, renovacion: t.renovacion } });
  return { nombre };
}

const leerSesion = (db, nombre) => db.prepare('select sesion_cifrada, expira, estado, candado from conectores_oauth where nombre = ?').bind(nombre).first();
const vigente = (f, ahoraMs) => f.expira == null || f.expira > ahoraMs + MARGEN_MS;

/** Se acabó: hay que volver a iniciar sesión. Se suelta el acceso, y el conector pasa solo a «necesita su token». */
async function caducar(db, nombre, ahoraMs, candado) {
  const cuando = new Date(ahoraMs).toISOString();
  await db.batch([
    db.prepare(`update conectores_extra set token_cifrado = null, updated_at = ? where nombre = ? and ${SIGUE}`).bind(cuando, nombre, nombre, candado, candado),
    db.prepare("update conectores_oauth set sesion_cifrada = null, expira = null, estado = 'caducado', candado = 0, updated_at = ? where nombre = ? and candado = ?").bind(cuando, nombre, candado),
  ]);
}

/**
 * Deja al día el acceso de un conector con sesión. → 'igual' (el que había sirve, o no se pudo renovar ahora), 'nuevo' (hay que volver a leerlo) o 'caducado'.
 * La llave de renovación suele gastarse al usarla, así que solo renueva quien toma el candado; los demás esperan a que termine.
 */
export async function ponerAlDia({ db, env, nombre, ahoraMs = Date.now(), esperar = pausa }) {
  const f = await leerSesion(db, nombre);
  if (!f || f.estado !== 'conectado') return f?.estado === 'caducado' ? 'caducado' : 'igual';
  if (vigente(f, ahoraMs)) return 'nuevo'; // otro lo renovó entre que se leyó el conector y ahora
  const candado = ahoraMs + CANDADO_MS;
  const tomado = await db.prepare('update conectores_oauth set candado = ? where nombre = ? and candado < ?').bind(candado, nombre, ahoraMs).run();
  if (!tomado.meta?.changes) {
    if (f.expira > ahoraMs) return 'igual'; // al que hay le quedan minutos: no hace falta esperar
    if (f.candado > ahoraMs + CANDADO_MS) return 'igual'; // nadie está renovando: acaba de fallar y se espera al próximo intento
    for (let i = 0; i < ESPERAS; i++) {
      await esperar(ESPERA_MS);
      const g = await leerSesion(db, nombre);
      if (g?.estado === 'caducado') return 'caducado';
      if (!g || vigente(g, ahoraMs)) return 'nuevo';
      if (g.candado > ahoraMs + CANDADO_MS * 2) return 'igual'; // quien renovaba no pudo
    }
    return 'igual';
  }
  // Con el candado puesto se lee otra vez: la llave de renovación pudo cambiar justo antes de tomarlo.
  const g = await leerSesion(db, nombre);
  if (g && g.estado === 'conectado' && vigente(g, ahoraMs)) { await db.prepare('update conectores_oauth set candado = 0 where nombre = ? and candado = ?').bind(nombre, candado).run(); return 'nuevo'; }
  let s = null; try { s = JSON.parse(await descifrar(env, g?.sesion_cifrada, `${nombre}:sesion`)); } catch { /* cambió AO_CLAVE_CIFRADO */ }
  if (!s?.renovacion) { if (g?.expira > ahoraMs) return 'igual'; await caducar(db, nombre, ahoraMs, candado); return 'caducado'; }
  const r = await pedir(env, s.testigos, formulario({ grant_type: 'refresh_token', refresh_token: s.renovacion, client_id: s.cliente, client_secret: s.secreto, resource: s.recurso })).catch(() => null);
  const t = r?.estado === 200 ? leerTestigos(r.datos, ahoraMs) : null;
  if (t) { await guardar({ db, env, nombre, t, ahoraMs, candado, sesion: { ...s, renovacion: t.renovacion || s.renovacion } }); return 'nuevo'; }
  if (r && (r.estado === 400 || r.estado === 401) && ['invalid_grant', 'invalid_client', 'unauthorized_client'].includes(r.datos?.error)) { await caducar(db, nombre, ahoraMs, candado); return 'caducado'; }
  await db.prepare('update conectores_oauth set candado = ? where nombre = ? and candado = ?').bind(ahoraMs + REINTENTO_MS, nombre, candado).run(); // pasajero: se deja lo que hay y se vuelve a probar en un minuto
  return 'igual';
}

/** ¿Hay que mirar si el acceso de esta fila sigue sirviendo? (sin tocar la base: lo dice la propia fila) */
export const porRenovar = (fila, ahoraMs = Date.now()) => fila.oauth_estado === 'conectado' && fila.oauth_expira != null && fila.oauth_expira <= ahoraMs + MARGEN_MS;

export const olvidar = (db, nombre) => db.prepare('delete from conectores_oauth where nombre = ?').bind(nombre).run();
