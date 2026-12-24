// EST-08 (Fase 0b): lo que el dueño lee cuando la papelera dice que no. El servidor contesta 409 con el motivo y las piezas de Contenido que usan el archivo.
/** fallos: [{ message, piezas? }] (uno por archivo que no se pudo mover). Devuelve la frase para el aviso. */
export function textoFalloPapelera(fallos, total = fallos.length) {
  if (!fallos.length) return '';
  const usan = new Map(); for (const f of fallos) for (const p of f.piezas || []) usan.set(p.id, p);
  const motivos = [...new Set(fallos.map(f => String(f.message || '').trim()).filter(Boolean))];
  const que = total === 1 ? 'el archivo' : fallos.length === total ? `ninguno de los ${total}` : `${fallos.length} de ${total}`;
  let t = `No se pudo mover ${que} a la papelera.`;
  if (motivos.length === 1) t += ' ' + motivos[0] + (/[.!?]$/.test(motivos[0]) ? '' : '.');
  else if (motivos.length > 1) t += ` ${motivos.length} motivos distintos; el primero: ${motivos[0]}`;
  if (usan.size && !motivos.length) t += ` Lo usan ${usan.size} ${usan.size === 1 ? 'pieza' : 'piezas'} de Contenido: ${[...usan.values()].slice(0, 3).map(p => '«' + (p.titulo || p.id) + '»').join(', ')}.`;
  if (usan.size && !fallos.some(f => f.saliendo)) t += ' Quítalo de esas piezas en Contenido (tecla K) y vuelve a intentarlo.';
  return t;
}
// 24 dic 2026: lo ya publicado no impide borrar; lo que todavía no sale, sí, pero la persona puede insistir (DELETE …?quitar=1).
/** ¿Todos estos fallos se resuelven quitando el archivo de sus piezas? */
export const sePuedeQuitar = fallos => fallos.length > 0 && fallos.every(f => f.puedeQuitar);
/** Lo que pregunta antes de insistir. */
export function textoQuitar(fallos) {
  const usan = new Map(); for (const f of fallos) for (const p of f.piezas || []) usan.set(p.id, p);
  const l = [...usan.values()], n = fallos.length, una = l.length === 1;
  return `${n === 1 ? 'Este archivo está' : `${n} archivos están`} en ${una ? 'una publicación que todavía no ha salido' : `${l.length} publicaciones que todavía no han salido`}: ${l.slice(0, 3).map(p => '«' + (p.titulo || p.id) + '»').join(', ')}${l.length > 3 ? ` y ${l.length - 3} más` : ''}. Si lo borras, se quita de ahí y ${una ? 'esa publicación no saldrá' : 'esas publicaciones no saldrán'} hasta que le${una ? '' : 's'} pongas otra imagen y la${una ? '' : 's'} apruebes de nuevo.`;
}
/** Lo que pregunta antes de borrar una carpeta con todo lo suyo. `p` = lo que contestó el servidor al contar: { texto, usadas }. */
export const textoCarpeta = p => { const n = (p.usadas || []).length; return p.texto + (n ? ` ${n === 1 ? 'Un archivo que usa' : `${n} archivos que usa`} una publicación que aún no sale se ${n === 1 ? 'queda' : 'quedan'} en «Sin carpeta».` : ''); };
/** Vacía la papelera entera: el servidor borra de 100 en 100, así que se repite mientras queden. `purgar()` → { quedan }. Lanza si deja de avanzar. */
export async function vaciarTodo(purgar, max = 100) {
  let antes = Infinity;
  for (let i = 0; i < max; i++) { const { quedan = 0 } = await purgar(); if (!quedan) return; if (quedan >= antes) break; antes = quedan; }
  throw new Error('quedaron archivos sin borrar: vuelve a pulsar «Vaciar»');
}
/** Tras borrar para siempre: que este navegador suelte su copia (guarda cada imagen hasta 24 h). Nunca lanza ni se espera. */
export function soltarCopia(files) { for (const f of files) { const u = '/media/' + String(f.id || f).split('/').map(encodeURIComponent).join('/'); for (const x of f.at ? [u, u + '?v=' + f.at] : [u]) fetch(x, { cache: 'reload' }).catch(() => {}); } }
const HUECO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><rect width="90" height="90" fill="#e4e4e7"/><path d="M27 33h36M39 33v-5h12v5M31 33l3 31h22l3-31M41 41v15M49 41v15" fill="none" stroke="#52525b" stroke-width="3"/></svg>');
/** Una pieza publicada recuerda el archivo que ya borraste: en vez de una imagen rota se ve un cesto. Una vez por página. */
export function huecoDeBorradas() {
  document.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && /^\/media\//.test(i.getAttribute('src') || '')) { i.src = HUECO; i.title = 'Este archivo se borró del Estudio'; } }, true);
}
