// Los límites que cambia el dueño en Ajustes → Límites (28 dic 2026). La lista, sus rangos y los de fábrica: ../../../limites-campos.mjs. Aquí solo se leen, de `docs` → 'ajustes' (lo que escribe
// lib/ajustes.js). Se leen en cada uso (una consulta): cambiar un límite vale al instante. Si no se pueden leer, rigen los de fábrica: un fallo de lectura nunca abre un tope ni tumba el trabajo.
import { LIMITES_DE_FABRICA, CLASES_IA, limiteLimpio, modoLimpio } from '../../../limites-campos.mjs';
import { leerDoc } from './almacen.js';

async function ajustes(db) { try { return (await leerDoc(db, 'ajustes', {})).valor || {}; } catch { return {}; } }

/** De unos ajustes ya leídos (leerContexto, leerCfg) → todos los límites, limpios. */
export const limitesDe = (aj) => Object.fromEntries(Object.keys(LIMITES_DE_FABRICA).map((k) => [k, limiteLimpio(k, aj?.limites?.[k])]));
/** → { gastosIaDia: 40, chatDia: 200, … } */
export const leerLimites = async (db) => limitesDe(await ajustes(db));

/** Lo que puede hacer una IA con acceso total, por clase: 'confirmar' | 'libre' | 'no'. Sin poder leerlo, «confirmar». */
export async function leerPermisosIa(db) {
  const ia = (await ajustes(db)).ia;
  return Object.fromEntries(CLASES_IA.map((k) => [k, modoLimpio(ia?.[k])]));
}
