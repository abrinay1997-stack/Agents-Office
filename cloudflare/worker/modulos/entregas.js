// Los entregables de los agentes (31 dic 2026): la pestaña «Entregas» y el visor. Leer es de cualquier cuenta (como los resultados); borrar, de un administrador.
//   GET    /api/entregas?grupo=&agente=&q=&antes=   → { entregas, mas, agentes }
//   GET    /api/entregas/<id>                       → uno (también `t-<tarea>`: el resultado escrito)
//   GET    /api/entregas/<id>/archivo[?descargar=1] → los bytes
//   DELETE /api/entregas/<id>
// La subida con billete (/api/subir-entrega/…) no lleva sesión: la llama lib/rutas.js.
import { json, error, prohibido } from '../lib/respuesta.js';
import { leerContexto } from '../lib/tareas/contexto.js';
import { ahora } from '../lib/ids.js';
import { listar, ver, archivo, borrar } from '../lib/entregas.js';

export const nombre = 'entregas';
export const grupos = ['entregas'];

export async function manejar({ req, env, db, ruta, url, usuario }) {
  const m = ruta.match(/^\/api\/entregas(?:\/([a-zA-Z0-9_-]{2,60})(\/archivo)?)?$/); if (!m) return null;
  const lee = req.method === 'GET' || req.method === 'HEAD', p = url.searchParams;
  if (!m[1]) {
    if (!lee) return error('GET', 405);
    const C = await leerContexto(db), r = await listar(db, { grupo: p.get('grupo') || '', agente: p.get('agente') || '', q: p.get('q') || '', antes: +p.get('antes') || 0 });
    return json({ entregas: r.entregas.map((x) => ({ ...x, agenteNombre: C.nombreAgente(x.agente) })), mas: r.mas, agentes: C.agents.filter((a) => r.agentes.has(a.id)).map((a) => ({ id: a.id, nombre: a.name })) });
  }
  if (m[2]) return lee ? (await archivo(env, db, req, m[1], { descargar: p.get('descargar') === '1' })) || error('Ese archivo no llegó o ya no está.', 404) : error('GET', 405);
  if (lee) { const x = await ver(db, m[1]); return x ? json({ ...x, agenteNombre: (await leerContexto(db)).nombreAgente(x.agente) }) : error('Esa entrega ya no está.', 404); }
  if (req.method !== 'DELETE') return error('GET o DELETE', 405);
  if (usuario.rol !== 'admin' || usuario.agente) return prohibido('Borrar una entrega es de un administrador.');
  if (!(await borrar(env, db, m[1]))) return error('Esa entrega ya no está.', 404);
  await db.prepare('insert into auditoria (at, tipo, quien, detalle) values (?,?,?,?)').bind(ahora(), 'entregas', usuario.email, JSON.stringify({ borro: m[1] })).run();
  return json({ ok: true });
}
