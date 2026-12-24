// PLANTILLAS DEL ESTUDIO (auditoría del Estudio de imagen, IMG-46, Fase 6, 6 oct 2026). Antes solo se guardaba lo que tenía receta
// (un preset con su pila). Ahora cualquier configuración del compositor se guarda como plantilla: modelo, formato y ajustes,
// cantidad, el prompt base y las imágenes de estilo (por su id de la galería: las imágenes nunca se copian a la nota).
// Una plantilla es una NOTA del Cerebro, como los presets propios: <cerebro>/Estudio/Plantillas/<nombre>.md, legible y editable a
// mano, con la configuración en la cabecera. Borrar la manda a Estudio/Plantillas/.papelera.
//   aNota(p) → md          deNota(md, archivo) → { plantilla, problemas }          (puros, con test)
//   crearPlantillas({ brainPath, onNota }) → { lista(), guardar(b), borrar(id) }
import fs from 'node:fs';
import path from 'node:path';
import { CARPETA, archivoDe, idDe, limpiar, aNota, deNota } from './plantillas-core.mjs'; // lo puro, compartido con la nube
import { renombrar } from './fs-seguro.mjs'; // 9 oct 2026: renombrar con reintento (Windows: EPERM/EBUSY al pisar un archivo abierto)

export { CARPETA, idDe, limpiar, aNota, deNota };

export function crearPlantillas({ brainPath, onNota = () => {} } = {}) {
  const dir = () => path.join(brainPath, CARPETA);
  const leer = () => {
    let fs_ = []; try { fs_ = fs.readdirSync(dir()).filter(f => f.endsWith('.md')); } catch { return []; }
    return fs_.map(f => { try { return deNota(fs.readFileSync(path.join(dir(), f), 'utf8'), f).plantilla; } catch { return null; } }).filter(Boolean)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  };
  return {
    lista: () => ({ plantillas: leer() }),
    guardar(b) {
      const p = limpiar(b); fs.mkdirSync(dir(), { recursive: true });
      const otra = leer().find(x => x.id === p.id), archivo = otra ? otra.archivo : archivoDe(p.nombre), ruta = path.join(dir(), archivo);
      let previa = ''; try { previa = fs.readFileSync(ruta, 'utf8'); } catch {}
      const tmp = ruta + '.tmp'; fs.writeFileSync(tmp, aNota(p, { previa })); renombrar(tmp, ruta);
      onNota(); return { plantilla: { ...p, archivo }, archivo: `${CARPETA}/${archivo}`, reemplazo: !!otra };
    },
    borrar(id) {
      const p = leer().find(x => x.id === id); if (!p) return false;
      const bin = path.join(dir(), '.papelera'); fs.mkdirSync(bin, { recursive: true });
      renombrar(path.join(dir(), p.archivo), path.join(bin, `${Date.now()} ${p.archivo}`)); onNota(); return true;
    },
  };
}
