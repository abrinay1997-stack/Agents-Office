// @ts-check
// Agents Office (28 dic 2026) — LOS LÍMITES QUE CAMBIA EL DUEÑO (Ajustes → Límites) y lo que puede hacer una IA conectada con acceso total (Ajustes → IA conectada).
// Antes vivían como números sueltos en el código (el más molesto: «20 gastos al día», subido a 40 a mano). Una sola lista: de aquí salen los campos del formulario (settings.mjs → FIELDS), los
// valores de fábrica y lo que lee el Worker (cloudflare/worker/lib/limites.js). Los de fábrica son los que ya regían: actualizar no cambia nada hasta que el dueño toque un campo.
// Lo que NO está aquí (y por qué) está en docs/limites.md: topes de seguridad del acceso, topes de los proveedores (Meta, Claude, Cloudflare) y tamaños que protegen la memoria del Worker.
// Puro: sin imports. Solo aplica a la oficina de la nube.

/** clave → [etiqueta, de fábrica, mínimo, máximo, ayuda] */
const L = {
  // lo que hace una IA conectada (Claude, Grok…)
  gastosIaDia: ['Gastos que una IA conectada puede pedir al día', 40, 1, 1000, 'Cuenta pedidos, no dinero: el dinero lo frenan los topes del Estudio y de Anuncios. Por conexión, en 24 horas.'],
  gastosIaAbiertos: ['Gastos de una IA esperando tu OK a la vez', 5, 1, 200, 'Al llegar aquí no abre otra tarjeta hasta que apruebes, rechaces o venzan.'],
  cambiosIaMinuto: ['Cambios de una IA conectada por minuto', 30, 1, 600, 'Por conexión. Frena un bucle, no el trabajo normal.'],
  cambiosIaDia: ['Cambios de una IA conectada al día', 500, 1, 20000, 'Por conexión.'],
  seriesIaDia: ['Series que una IA conectada guarda al día', 10, 1, 500, 'Por conexión.'],
  letrasIa: ['Letras por respuesta a una IA conectada', 20000, 20000, 100000, 'Lo que pase de aquí se corta y la IA pide el resto. Más letras gasta más de su memoria.'],
  // hablar con los agentes y ponerlos a trabajar
  chatMinuto: ['Mensajes a un agente por minuto', 10, 1, 120, 'Por persona. Cada mensaje gasta IA.'],
  chatDia: ['Mensajes a un agente al día', 200, 1, 10000, 'Por persona. El presupuesto del mes (Costos) sigue mandando.'],
  ejecutarMinuto: ['Agentes ejecutados a mano por minuto', 6, 1, 60, 'Por persona.'],
  ejecutarDia: ['Agentes ejecutados a mano al día', 100, 1, 5000, 'Por persona.'],
  tareasMinuto: ['Tareas que avanzan cada minuto', 3, 1, 10, 'Más avanza antes, pero Cloudflare corta una vuelta con demasiado trabajo: si algo se queda a medias, bájalo.'],
  hilosDia: ['Hilos de Claude por agente al día', 20, 1, 100, 'Solo «Claude al momento». Cada hilo gasta de tu membresía; Claude acepta como mucho 100 por hora y cuenta.'],
  esperaClaude: ['Minutos que se espera a un hilo de Claude', 120, 15, 1440, 'Si no entrega en ese tiempo, la oficina te avisa y tú decides si lo intenta otra vez.'],
  esperaSinEntrar: ['Horas que un trabajo espera a una IA que no entra', 6, 1, 72, 'Solo «Cada agente con su Claude». Pasado ese tiempo la oficina te avisa, una vez al día por agente, y Estado lo marca.'],
  vueltasTarea: ['Pasos de un agente en una tarea', 30, 5, 150, 'Cada paso es una llamada a la IA. Al llegar aquí entrega lo que tenga.'],
  // lo que consulta cada agente
  busquedasTarea: ['Búsquedas en internet por tarea', 6, 1, 50, 'Cada búsqueda cuesta alrededor de US$0,01.'],
  paginasTarea: ['Páginas de internet que abre por tarea', 4, 1, 50, 'Leer una página gasta IA.'],
  busquedasChat: ['Búsquedas en internet por mensaje de chat', 3, 1, 20, ''],
  paginasChat: ['Páginas de internet que abre por mensaje de chat', 2, 1, 20, ''],
  consultasChat: ['Consultas a conectores por mensaje de chat', 6, 1, 30, ''],
  vueltasChat: ['Pasos de un agente en un mensaje de chat', 4, 2, 15, 'El último siempre es la respuesta.'],
  consultasDimitri: ['Consultas de Dimitri por mensaje', 10, 1, 40, ''],
  vueltasDimitri: ['Pasos de Dimitri por mensaje', 6, 2, 20, 'El último siempre es la respuesta.'],
  conectoresDimitri: ['Consultas de Dimitri a conectores por mensaje', 6, 1, 30, ''],
  // la oficina
  pruebasModelo: ['Pruebas de modelos por hora', 30, 1, 1000, 'Cada prueba gasta unos centavos.'],
  pruebasConector: ['Pruebas de conectores por hora', 30, 1, 1000, ''],
  conectores: ['Conectores que puede haber', 40, 1, 200, ''],
  lecturasWeb: ['Lecturas de la web de la empresa por hora', 6, 1, 60, 'Cada lectura gasta IA.'],
  cerebroIaMinuto: ['Conexiones del Cerebro con IA por minuto', 12, 1, 120, 'Por persona.'],
  lotesMinuto: ['Fotos de un lote que se mandan por minuto', 3, 1, 10, 'Cloudflare corta una vuelta con demasiado trabajo: si un lote se atasca, bájalo.'],
  lotesAbiertos: ['Lotes del Estudio abiertos a la vez', 200, 1, 2000, ''],
  sugerenciasAnuncios: ['Sugerencias de anuncios sin responder por agente', 10, 1, 200, ''],
  // las personas del equipo
  mensajesEquipo: ['Mensajes del chat del equipo por minuto', 30, 1, 300, 'Por persona.'],
  canalesEquipo: ['Canales del chat que crea cada persona', 20, 1, 500, ''],
  notasDia: ['Notas personales que deja cada persona al día', 20, 1, 500, ''],
  notasPersona: ['Notas sin cerrar para una misma persona', 5, 1, 100, ''],
  notasGrupo: ['Notas abiertas para un grupo', 3, 1, 100, ''],
};

export const GRUPO_LIMITES = ['limites', 'Límites'], GRUPO_IA = ['ia', 'IA conectada'];
export const CAMPOS_LIMITES = Object.entries(L).map(([k, [label, def, min, max, help]]) => ({
  path: `limites.${k}`, group: 'limites', type: 'number', label, min, max, step: 1, default: def, help: `${help ? help + ' ' : ''}De fábrica: ${def}.`,
}));
/** { clave: valor de fábrica } */
export const LIMITES_DE_FABRICA = Object.freeze(Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v[1]])));

/** Un valor guardado → el que rige: entero y dentro de su rango; lo que no se entiende, el de fábrica. */
export function limiteLimpio(clave, v) {
  const d = L[clave]; if (!d) return undefined;
  const n = Number(v); if (v === null || v === undefined || v === '' || !Number.isFinite(n)) return d[1];
  return Math.min(d[3], Math.max(d[2], Math.round(n)));
}

/* ---------- lo que puede hacer una IA conectada con «Acceso total» ---------- */
const MODOS = [['confirmar', 'Sí, si se lo confirmo en el chat'], ['libre', 'Sí, sin preguntarme'], ['no', 'No']];
/** clase → [etiqueta, ayuda]. La clase de cada ruta la decide cloudflare/worker/lib/mcp/total/reglas.js. */
const P = {
  publicar: ['Aprobar, publicar y responder a clientes', 'Aprobar piezas y tareas, publicar en Instagram y Facebook, contestar comentarios y mensajes. Lo publicado no se puede deshacer.'],
  anuncios: ['Gastar en anuncios', 'Crear campañas en Meta, encenderlas y subir presupuestos. Nunca pasa de tus topes de Anuncios.'],
  generar: ['Gastar en el Estudio', 'Generar imágenes, video, voz, música y series, y probar modelos. Nunca pasa de tus topes del Estudio. Darle trabajo a un agente no pregunta: lo frena el presupuesto del mes (Costos).'],
  borrar: ['Borrar', 'Tareas, piezas, archivos, rutinas, plantillas y conectores. Mandar una nota del Cerebro o una imagen a la papelera con su herramienta no pregunta: se puede recuperar.'],
  ajustes: ['Cambiar ajustes, límites y funciones', 'También los topes de gasto. Esta página («IA conectada») y las contraseñas solo las cambias tú.'],
};
export const CLASES_IA = Object.freeze(Object.keys(P));
export const CAMPOS_IA = Object.entries(P).map(([k, [label, help]]) => ({ path: `ia.${k}`, group: 'ia', type: 'select', label, options: MODOS, default: 'confirmar', help: `${help} Solo vale para conexiones con «Acceso total» (Ajustes → Conectar Claude).` }));
/** Un modo guardado → el que rige. Algo raro o vacío es «confirmar», nunca «libre». */
export const modoLimpio = (v) => (['confirmar', 'libre', 'no'].includes(v) ? v : 'confirmar');
