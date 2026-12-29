// Los recorridos del teléfono abren cada pantalla como lo hace una persona (28 dic 2026): las cinco de abajo con su pestaña; Dimitri, tocándolo;
// Tareas, desde «Lo tuyo hoy»; Buscar, con la lupa; y lo demás desde Ajustes, que se abre con tu foto.
const PESTANAS = ['inicio', 'calendario', 'cerebro', 'estudio', 'contenido'];
const DEL_INICIO = { dimitri: '.ini-dim', tareas: '[data-vista="inicio"] .ini-ver[data-tareas]', buscar: '.mv-buscar', ajustes: '.mv-yo' };
const FILA = { equipo: 'equipo-cuentas', costos: 'costos-retorno', conectores: 'conectores-vista', anuncios: 'anuncios-vista' };
/** tap: la función de toque del recorrido (cuenta los toques); si no se da, toca sin contar. */
export async function abrirVista(p, id, tap) {
  const t = tap || (s => p.locator(s).first().tap());
  if (PESTANAS.includes(id)) return t(`.mv-tab[data-tab="${id}"]`);
  if (!(await p.locator('#mvRoot.en-inicio').count())) { await t('.mv-tab[data-tab="inicio"]'); await p.waitForSelector('#mvRoot.en-inicio'); }
  if (DEL_INICIO[id]) { await p.waitForSelector(DEL_INICIO[id]); return t(DEL_INICIO[id]); }
  const fila = `[data-vista="ajustes"]:not([hidden]) [data-ir="@${FILA[id] || id}"]`;
  await t('.mv-yo'); await p.waitForSelector(fila); return t(fila);
}
