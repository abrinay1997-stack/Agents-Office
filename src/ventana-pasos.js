// Ctrl+Enter (o Cmd+Enter) guarda ya la publicación abierta: lo atiende src/pieza.js con el evento `ao:guardar`. Guardar no aprueba.
// Hasta el 29 dic 2026 este archivo pintaba los pasos ① Dónde · ② Qué · ③ Medios · ④ Cuándo; Abrinay los quitó: cada parte ya trae su pregunta.
function montar(host) {
  host.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault(); e.stopPropagation(); host.dispatchEvent(new CustomEvent('ao:guardar'));
  }, true);
}
const panel = typeof document === 'undefined' ? null : document.querySelector('.ct-panel');
if (panel) montar(panel);
