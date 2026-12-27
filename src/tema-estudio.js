// El Estudio va siempre en oscuro (Abrinay, 26 dic 2026), aunque la oficina esté en claro: las imágenes resaltan más.
// La página de inicio nueva (ini-ve, 27 dic 2026) también es oscura siempre.
// Se apoya en el tema oscuro que ya existe en vez de repetir sus reglas. El tema ELEGIDO queda en body[data-tema]; la clase «dark» es lo que se pinta.
// Todo vive en el <body> porque la versión móvil es otro paquete (dist/movil.js) y no comparte variables con la página.
export function pintarTema(b = document.body) {
  b.classList.toggle('dark', b.dataset.tema === 'dark' || b.classList.contains('studioOpen') || b.classList.contains('mv-estudio') || b.classList.contains('ini-ve'));
}
export function elegirTema(oscuro, b = document.body) { b.dataset.tema = oscuro ? 'dark' : 'light'; pintarTema(b); }
