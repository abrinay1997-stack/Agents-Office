// El nombre visible de un departamento en el escritorio: el que puso el dueño (window.AO_DEPTOS, lo llena main.js → applyDeptos; solo la nube) o el de fábrica.
// Se pregunta AL PINTAR: el nombre llega después que este archivo. En el teléfono hace lo mismo src/movil/deptos.js.
const FABRICA = { emails: 'Correos', sales: 'Ventas', marketing: 'Marketing', ops: 'Operaciones', fin: 'Finanzas', delivery: 'Entregas' };
export const nombreDepto = k => globalThis.AO_DEPTOS?.[k] || FABRICA[k] || k;
export const listaDeptos = () => Object.keys(FABRICA).map(k => [k, nombreDepto(k)]);
