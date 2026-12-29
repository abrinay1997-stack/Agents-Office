// EL AVISO DE PRECIO, en palabras (28 dic 2026, pedido del dueño: «todos los botones que lleven a generar foto o video deben advertir
// del precio y no ser automáticos»). Reemplaza el segundo clic que solo salía desde US$0,50: ahora sale siempre, cueste lo que
// cueste. Puro, con test; la ventana es src/aviso-precio.js en la computadora y una hoja en el teléfono.

/** US$0,07 — con coma, y nunca «US$0,00» para algo que sí cuesta. */
export const dinero = c => { const n = Number(c) || 0; return n <= 0 ? 'Gratis' : n < 0.01 ? 'Menos de US$0,01' : `US$${n.toFixed(2).replace('.', ',')}`; };

/** Lo que queda después de gastar `costo`: el tope que se acaba primero (el del día o el del mes). '' si no hay ninguno. */
export function despues(costo, b) {
  const c = Number(costo) || 0; if (!b || !c) return '';
  const l = [[b.costLeftDay, b.dailyBudget, 'hoy'], [b.costLeftMonth, b.monthlyBudget, 'este mes']].filter(([q]) => q != null).sort((x, y) => x[0] - y[0])[0];
  if (!l) return b.monthCost ? `Este mes llevas ${dinero(b.monthCost)}.` : '';
  const queda = l[0] - c;
  if (queda < -1e-9) return `Pasa tu tope: te quedan ${l[0] > 0 ? dinero(l[0]) : 'US$0,00'} ${l[2]}.`;
  return `Después te quedan ${queda < 0.005 ? 'US$0,00' : dinero(queda)}${l[1] ? ` de ${dinero(l[1])}` : ''} ${l[2]}.`;
}

/** Lo que dice el aviso. `titulo`: «Vas a crear 2 fotos». `sinPrecio`: el servicio no lo publica. */
export function textoAviso({ titulo, costo = 0, nota = '', budget = null, si = 'Sí, generar', sinPrecio = false } = {}) {
  return { titulo: titulo || 'Vas a generar', cifra: sinPrecio ? 'Sin precio publicado' : dinero(costo), nota, queda: sinPrecio ? 'El servicio cobra por su cuenta.' : despues(costo, budget), si };
}

/** «Vas a crear 2 fotos», según lo que se crea. */
export function vasACrear(kind, n = 1) {
  const [uno, varios] = { image: ['foto', 'fotos'], video: ['video', 'videos'], audio: ['audio', 'audios'], music: ['canción', 'canciones'] }[kind] || ['archivo', 'archivos'];
  return `Vas a crear ${n} ${n === 1 ? uno : varios}`;
}
