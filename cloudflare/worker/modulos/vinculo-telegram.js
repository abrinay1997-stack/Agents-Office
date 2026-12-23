// N2 (Fase 8): «Conectar mi Telegram». Cada cuenta ve y maneja SOLO su vínculo. Todo detrás de `notificaciones.config.activo` (apagado).
//   GET  /api/vinculo-telegram            → { activo, disponible, rol, estado: ninguna|codigo|pendiente|activa|admin, username?, vence?, silencioHasta? }
//   POST /api/vinculo-telegram/codigo     → { codigo, vence }   (se enseña UNA vez)
//   POST /api/vinculo-telegram/confirmar  { aceptar: true|false } → confirma o rechaza el Telegram que canjeó el código en el bot; el de un administrador entra en `telegram.admins`
//   POST /api/vinculo-telegram/desvincular → { ok }
import { json, error } from '../lib/respuesta.js';
import { leerConfig } from '../lib/notificaciones.js';
import { leerCfg, guardarAdmins } from '../lib/ajustes.js';
import { estadoVinculo, pedirCodigo, resolverPendiente, desvincular, hayVinculacion, telegramDeAdmin, enviarTelegram, escHtml } from '../lib/telegram-cuentas.js';

export const nombre = 'vinculo-telegram';
export const grupos = ['vinculo-telegram'];

/** Los administradores del bot sin los de este correo, más `id` si viene. Quien ya no es administrador sale de la lista: guardarAdmins rechazaría la lista entera por él. */
async function ponerAdmin(db, email, id = null) {
  const son = new Set(((await db.prepare("select email from users where rol = 'admin'").all()).results || []).map((u) => String(u.email).toLowerCase()));
  const hoy = Object.entries((await leerCfg(db)).telegram?.admins || {}).filter(([, c]) => { const e = String(c).toLowerCase().trim(); return e !== email.toLowerCase() && son.has(e); });
  return guardarAdmins(db, { ...Object.fromEntries(hoy), ...(id ? { [id]: email } : {}) }, { quien: email });
}

export async function manejar(ctx) {
  const { req, db, env, ruta, usuario } = ctx;
  if (!ruta.startsWith('/api/vinculo-telegram')) return null;
  const resto = ruta.slice('/api/vinculo-telegram'.length);
  const activo = (await leerConfig(db)).activo === true, disponible = hayVinculacion(env);
  if (req.method === 'GET' && (resto === '' || resto === '/')) {
    if (!activo) return json({ activo: false, disponible, rol: usuario.rol, estado: 'ninguna' });
    if (usuario.rol === 'admin' && telegramDeAdmin(await leerCfg(db), usuario.email)) return json({ activo: true, disponible, rol: 'admin', estado: 'admin' });
    return json({ activo: true, disponible, rol: usuario.rol, ...(await estadoVinculo(db, usuario.id)) });
  }
  if (req.method !== 'POST') return null;
  if (!activo) return error('Las notificaciones todavía no están encendidas en esta oficina.', 409);
  if (resto === '/codigo') {
    if (usuario.rol === 'admin' && telegramDeAdmin(await leerCfg(db), usuario.email)) return error('Tu Telegram ya está conectado.', 409);
    const r = await pedirCodigo(db, env, usuario);
    return r.error ? error(r.error, r.estado) : json({ codigo: r.codigo, vence: r.vence });
  }
  if (resto === '/confirmar') {
    const b = (await ctx.cuerpo(req)) || {};
    const r = await resolverPendiente(db, usuario.id, b.aceptar === true, { admin: usuario.rol === 'admin' });
    if (r.error) return error(r.error, r.estado);
    if (r.telegramId && usuario.rol === 'admin') { const g = await ponerAdmin(db, usuario.email, r.telegramId); if (g.error) return error(g.error, 422); }
    if (r.telegramId) await enviarTelegram(env, r.telegramId, `Listo, <b>${escHtml(usuario.nombre || 'tu cuenta')}</b>: este Telegram ya recibe tus avisos. Escribe /ayuda para ver lo que puedes hacer desde aquí.`);
    return json({ ok: true, rechazada: r.rechazada === true });
  }
  if (resto === '/desvincular') {
    await desvincular(db, usuario.id);
    if (usuario.rol === 'admin') await ponerAdmin(db, usuario.email);
    return json({ ok: true });
  }
  return null;
}
