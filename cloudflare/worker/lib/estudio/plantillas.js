// Las plantillas del Estudio en la nube (24 dic 2026): las MISMAS rutas y la misma nota que la oficina local (plantillas-core.mjs). Una plantilla es una nota del
// Cerebro (tabla `notas`, grupo «Estudio», cabecera `tipo: plantilla`): se puede leer y editar a mano, y borrarla la manda a la papelera de 30 días. No gastan.
import { CARPETA, archivoDe, limpiar, aNota, deNota } from '../../../../plantillas-core.mjs';
import * as cerebro from '../cerebro.js';
import { GRUPO_NOTAS } from './presets.js';

const sinMd = (n) => n.replace(/\.md$/i, '');
const quien = (u) => String(u?.nombre || u?.email || 'alguien').slice(0, 80);

async function leer(db) {
  const { results } = await db.prepare(`select nombre, texto, actualizado from notas where grupo = ? and texto like '%plantilla%' limit 500`).bind(GRUPO_NOTAS).all();
  return results.map((r) => { const { plantilla } = deNota(r.texto, `${r.nombre}.md`); return plantilla && { ...plantilla, nota: r }; }).filter(Boolean)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
const publica = ({ nota, ...p }) => p;

/** GET /api/media/plantillas */
export const lista = async (db) => ({ plantillas: (await leer(db)).map(publica) });

/** POST /api/media/plantillas: guarda la configuración del compositor. Con el mismo nombre, reemplaza (y conserva la sección «Notas»). */
export async function guardar(db, b, { usuario } = {}) {
  const p = limpiar(b), por = quien(usuario), otra = (await leer(db)).find((x) => x.id === p.id), archivo = otra ? otra.archivo : archivoDe(p.nombre);
  const r = otra ? await cerebro.guardarNota(db, { nombre: otra.nota.nombre, texto: aNota(p, { previa: otra.nota.texto }), base: otra.nota.actualizado, por })
    : await cerebro.crearNota(db, { nombre: sinMd(archivo), texto: aNota(p), grupo: GRUPO_NOTAS, por });
  if (r.error) throw Object.assign(new Error(r.error), { status: r.estado || 400 });
  return { plantilla: { ...p, archivo }, archivo: `${CARPETA}/${archivo}`, reemplazo: !!otra };
}

/** DELETE /api/media/plantillas/<id>: la nota va a la papelera del Cerebro. → false si ya no está */
export async function borrar(db, id, { usuario } = {}) {
  const p = (await leer(db)).find((x) => x.id === id); if (!p) return false;
  const r = await cerebro.mandarAPapelera(db, p.nota.nombre, { por: quien(usuario) });
  if (r.error) throw Object.assign(new Error(r.error), { status: r.estado || 400 });
  return true;
}
