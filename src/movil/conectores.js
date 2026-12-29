// Versión móvil (25 oct 2026): el icono de un conector, tomado de los que la página ya dibujó en su barra (`#topconn img`, por nombre).
// La lista y el detalle están en vistas/conectores.js, que se abre desde Ajustes.

/** el <img src> del conector si la página ya lo dibujó */
export function iconoDe(nombre) {
  const n = String(nombre || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const i of document.querySelectorAll('#topconn img')) if ((i.alt || '').toLowerCase().replace(/[^a-z0-9]/g, '') === n) return i.src;
  return '';
}
