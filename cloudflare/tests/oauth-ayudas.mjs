// Un servicio de mentira que pide iniciar sesión (OAuth 2.1 + PKCE) y habla MCP: rota su llave de renovación en cada uso.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const O = 'https://calendario.example.com', URL_C = `${O}/mcp`;
export const jr = (d, estado = 200) => new Response(JSON.stringify(d), { status: estado, headers: { 'content-type': 'application/json' } });

/** Un servicio con OAuth y MCP. `s` guarda su estado para mirarlo o estropearlo desde el test. */
export function servicio(o = {}) {
  const s = { n: 0, acceso: null, renovacion: null, clientes: [], renovaciones: 0, canjes: 0, pedidos: [], expira: 3600, falla: null, demora: 0, herramientas: ['ver_calendario', 'ver_tareas', 'crear_tarea'], recurso: {}, meta: {}, ...o };
  const emitir = () => { s.n++; s.acceso = `ACCESO-SECRETO-${s.n}`; s.renovacion = `RENOVACION-SECRETA-${s.n}`; return jr({ access_token: s.acceso, refresh_token: s.renovacion, token_type: 'Bearer', ...(s.expira ? { expires_in: s.expira } : {}) }); };
  s.fetch = async (url, init = {}) => {
    const u = new URL(String(url)); s.pedidos.push(u.toString());
    assert.equal(init.redirect, 'manual', 'nunca sigue una redirección');
    if (u.pathname.startsWith('/.well-known/oauth-protected-resource')) return s.recurso === null ? jr({}, 404) : jr({ resource: URL_C, authorization_servers: [O], ...s.recurso });
    if (u.pathname.startsWith('/.well-known/oauth-authorization-server')) return s.meta === null ? jr({}, 404)
      : jr({ issuer: O, authorization_endpoint: `${O}/oauth/authorize`, token_endpoint: `${O}/oauth/token`, registration_endpoint: `${O}/oauth/register`, code_challenge_methods_supported: ['S256'], ...s.meta });
    if (u.pathname === '/oauth/register') { s.clientes.push(JSON.parse(init.body)); return jr({ client_id: 'cliente-1' }, 201); }
    if (u.pathname === '/oauth/token') {
      const f = new URLSearchParams(init.body);
      if (s.demora) await new Promise((r) => setTimeout(r, s.demora));
      if (s.falla) return s.falla();
      if (f.get('grant_type') === 'authorization_code') {
        s.canjes++;
        const reto = createHash('sha256').update(f.get('code_verifier') || '').digest('base64url');
        return f.get('code') === 'codigo-bueno' && reto === s.reto && f.get('client_id') === 'cliente-1' && f.get('resource') === URL_C ? emitir() : jr({ error: 'invalid_grant' }, 400);
      }
      s.renovaciones++;
      return f.get('refresh_token') === s.renovacion ? emitir() : jr({ error: 'invalid_grant' }, 400); // un solo uso
    }
    if (u.pathname === '/mcp') {
      if (init.headers?.authorization !== `Bearer ${s.acceso}`) return new Response('no', { status: 401 });
      const c = JSON.parse(init.body), rpc = (result) => jr({ jsonrpc: '2.0', id: c.id, result });
      if (c.method === 'initialize') return rpc({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'c', version: '1' } });
      if (c.method === 'tools/list') return rpc({ tools: s.herramientas.map((name) => ({ name, description: name, inputSchema: { type: 'object', properties: {} } })) });
      return new Response(null, { status: 202 });
    }
    return jr({}, 404);
  };
  return s;
}
