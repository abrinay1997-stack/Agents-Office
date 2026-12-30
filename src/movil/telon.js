// El telón negro del teléfono (src/shell.html lo pone antes del primer dibujo): se quita una sola vez, cuando ya hay algo bonito que ver, y con un fundido.
let quitado = false;
export function quitaTelon() {
  if (quitado) return; quitado = true; const h = document.documentElement.classList; if (!h.contains('mv-pronto')) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { h.add('mv-abre'); setTimeout(() => h.remove('mv-pronto', 'mv-abre'), 360); }));
}
