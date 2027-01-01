// Cada agente con su Claude (30 dic 2026; solo la nube, SOLO administradores): la ficha de «Modelo y conexiones» y Ajustes → APIs y tokens. Las dos pantallas usan estas rutas.
//   GET  /api/claudes            → { activo, hayClave, conector, llaves, modelos, conexiones, agentes, proyecto }
//   GET  /api/claudes/<agente>   → la ficha de uno, con sus instrucciones para copiar
//   PUT  /api/claudes/<agente>   { forma, cuenta, direccion, token, quitarToken, modeloClaude, modelo, modeloChat, pideSi } (solo lo que cambia)
//   POST /api/claudes/<agente>/probar
// El token se manda una vez, se cifra y no vuelve a salir: ni en estas respuestas ni en la auditoría.
import { json, error, prohibido } from '../lib/respuesta.js';
import { FORMAS, FORMA_NOMBRE, cuentasDe, validarFicha, instruccionesDe, instruccionesProyecto } from '../../../claudes-core.mjs';
import { leerFichas, fichaVista, guardarFicha, probar, encendido } from '../lib/agentes/claudes.js';
import { hayClave, SIN_CLAVE } from '../lib/cifrado.js';
import { leerModelos, guardarModelos, llaves } from '../lib/modelos.js';
import { todos, VACIO } from '../../../modelos-core.mjs';
import { modelId } from '../../../src/models.js';
import { leerContexto } from '../lib/tareas/contexto.js';
import { guardarAgente } from '../lib/tareas/roster.js';
import { listar } from '../lib/mcp/tokens.js';
import { urlMcp, mcpActivo, ahoraMs } from '../lib/mcp/config.js';
import { nivelDe } from '../lib/mcp/constantes.js';
import { ahora as ahoraIso } from '../lib/ids.js';

export const nombre = 'claudes';
export const grupos = ['claudes'];

const auditar = (db, quien, detalle) => db.prepare('insert into auditoria (at, tipo, quien, detalle) values (?,?,?,?)').bind(ahoraIso(), 'claudes', quien, JSON.stringify(detalle)).run();

/** ¿Puede trabajar ya? → { listo, falta } en palabras. `vivas`: los nombres de las conexiones que pueden hacer trabajos. */
function estadoDe(v, vivas) {
  if (v.forma === 'api') return { listo: true, falta: '' };
  if (v.rechazo) return { listo: false, falta: v.rechazo };
  if (v.forma === 'momento' && !(v.direccion && v.hayToken)) return { listo: false, falta: 'Falta el token' };
  const q = cuentasDe(v.cuenta), sin = [q.principal, q.reserva].find((c) => c && !vivas.has(c.toLowerCase())); // «principal | reserva»: las dos tienen que estar conectadas
  if (sin) return { listo: false, falta: `Falta conectar «${sin}»` };
  return { listo: true, falta: '' };
}

async function todo({ env, db }) {
  const C = await leerContexto(db), ms = ahoraMs(env);
  const [fichas, modelos, conexiones, conector] = await Promise.all([leerFichas(db), leerModelos(db), listar(db, ms).catch(() => []), mcpActivo(db)]);
  const sirven = conexiones.filter((c) => nivelDe(c.alcance) >= nivelDe('trabajar')), vivas = new Set(conector ? sirven.map((c) => c.nombre.trim().toLowerCase()) : []);
  const uno = (a) => {
    const v = fichaVista(fichas.get(a.id)), lider = C.lider(a.department);
    return { id: a.id, nombre: a.name, rol: a.role || '', dept: a.department, depto: C.depts[a.department]?.name || a.department, lead: !!a.lead, ...v,
      modelo: a.model ? modelId(a.model) : modelos?.agentes?.[a.id] || '', formaNombre: FORMA_NOMBRE[v.forma], ...estadoDe(v, vivas), lider: lider && lider.id !== a.id ? lider.name : '' };
  };
  return { C, uno, base: { activo: encendido(C.ajustes), hayClave: hayClave(env), conector: { activo: conector, url: urlMcp(env) }, llaves: llaves(env),
    modelos: todos(modelos).map((m) => ({ id: m.id, nombre: m.nombre, proveedor: m.proveedor })), conexiones: sirven.map((c) => ({ nombre: c.nombre, cliente: c.cliente, ultimoUso: c.ultimoUso })) }, modelosGuardados: modelos };
}

export async function manejar(ctx) {
  const { req, env, db, ruta, usuario } = ctx;
  const m = ruta.match(/^\/api\/claudes(?:\/([a-z0-9-]{2,30})(\/probar)?)?$/); if (!m) return null;
  if (usuario.rol !== 'admin' || usuario.agente) return prohibido('Solo un administrador decide con qué trabaja cada agente.');
  const T = await todo({ env, db });
  if (!m[1]) return req.method === 'GET' ? json({ ...T.base, agentes: T.C.agents.map(T.uno), proyecto: instruccionesProyecto(T.C.nombre) }) : error('GET', 405);
  const a = T.C.agents.find((x) => x.id === m[1]); if (!a) return error('No existe ese agente.', 404);
  const ver = (k, v) => ctx.url?.searchParams.get(k) ?? v; // lo que está puesto en la pantalla sin guardar: solo cambia el texto para copiar
  const ficha = (t) => { const v = t.uno(a); return { ...t.base, ficha: v, instrucciones: instruccionesDe({ id: a.id, nombre: a.name, rol: a.role, hace: a.does, depto: v.depto, lider: v.lider, forma: FORMAS.includes(ver('forma', '')) ? ver('forma') : v.forma, cuenta: String(ver('cuenta', v.cuenta)).replace(/[\u0000-\u001f<>«»]/g, ' ').trim().slice(0, 60), oficina: t.C.nombre }) }; };
  if (req.method === 'GET' && !m[2]) return json(ficha(T));
  if (!T.base.activo) return error('Enciende antes «Cada agente con su Claude» en Ajustes → Funciones nuevas.', 409);
  if (m[2]) {
    if (req.method !== 'POST') return error('POST', 405);
    if (T.uno(a).forma !== 'momento') return error('Solo se prueba un agente con «Claude al momento».', 409);
    const r = await probar({ env, db, agente: a.id, fetchFn: env.__pruebas?.fetch || ((...x) => fetch(...x)), ahora: ahoraMs(env) });
    await auditar(db, usuario.email, { evento: 'probar', agente: a.id, resultado: r.error ? 'no' : 'disparado' });
    return r.error ? error(r.error, 409) : json({ ...r, ...ficha(await todo({ env, db })) });
  }
  if (req.method !== 'PUT') return error('GET o PUT', 405);
  const v = validarFicha(await ctx.cuerpo(req), { modelos: T.base.modelos.map((x) => x.id) }); if (v.error) return error(v.error, 422);
  if (v.cambios.token && !hayClave(env)) return error(SIN_CLAVE, 409);
  const r = await guardarFicha({ env, db, agente: a.id, cambios: v.cambios, ahora: ahoraMs(env) }); if (r.error) return error(r.error, 422);
  if (v.cambios.modelo !== undefined && v.cambios.modelo !== T.uno(a).modelo) { // un solo sitio para el modelo del agente: Ajustes → Modelos; el campo viejo de su ficha se vacía para que no gane en silencio
    const antes = T.modelosGuardados || VACIO(), agentes = { ...antes.agentes }; if (v.cambios.modelo) agentes[a.id] = v.cambios.modelo; else delete agentes[a.id];
    const g = await guardarModelos(db, { ...antes, agentes }, { quien: usuario.email, antes }); if (!g.ok) return error(g.errores.join(' '), 422);
    if (a.model) await guardarAgente(db, a.id, { model: '' });
  }
  const { token, ...dicho } = v.cambios; // al registro va qué se cambió, nunca el token
  await auditar(db, usuario.email, { evento: 'guardar', agente: a.id, cambios: { ...dicho, ...(token ? { token: 'nuevo' } : {}) } });
  return json(ficha(await todo({ env, db })));
}
