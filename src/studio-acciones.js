// LO QUE SE PUEDE HACER CON UN ARCHIVO DEL ESTUDIO, una sola lista para la tarjeta y para la imagen abierta
// (IMG-09 e IMG-48; rehecha el 29 dic 2026 con el diseño aprobado: una foto se ve limpia y todo lo demás vive en «Más»).
// acciones(it, cap) → { tipo, fila, grupos: [{ id, titulo, items }], borrar }   cada acción: { id, label, corto, icon, title, precio? }
//   fila     lo que asoma sobre la foto (Descargar; «Más» lo pone la página)
//   grupos   el menú «Más»: a mano · «Crean algo nuevo» · organizar y mandar. La papelera SIEMPRE va de última (`borrar`).
//   cap: { calendario, dimitri, tarea, preset, voz, precioVariar }  (lo que esta oficina y este archivo permiten)
// La edición con IA ya no sale aquí por decisión del dueño: «Editar» será el editor a mano. Dimitri y los lotes la siguen usando.
// Puro, con test (tests/studio-acciones.test.mjs). Los `id` son los data-a / data-l que entiende src/studio.js.

const A = (id, label, icon, title, corto) => ({ id, label, icon, title: title || label, corto: corto || label });

export function tipoDe(it) {
  if (!it) return 'img';
  if (it.kind === 'audio' || /\.(mp3|wav|m4a|ogg|flac)$/i.test(String(it.file || ''))) return 'aud';
  if (it.kind === 'video' || /\.(mp4|webm)$/i.test(String(it.file || ''))) return 'vid';
  return 'img';
}

export function acciones(it, cap = {}) {
  const t = tipoDe(it), subida = !!it?.upload, voz = t === 'aud' && !!cap.voz;
  const mano = [
    A('fav', it?.fav ? 'Quitar de favoritas' : 'Favorita', 'corazon'),
    ...(cap.calendario && t !== 'aud' ? [A('cal', 'Publicar', 'send', 'La lleva a Contenido, a una publicación nueva')] : []),
  ];
  const crear = [
    ...(t === 'img' ? [{ ...A('vary', 'Variar', 'spark', 'Otra parecida: la misma idea y esta foto como referencia. Te avisa del precio antes'), ...(cap.precioVariar ? { precio: cap.precioVariar } : {}) }] : []),
    ...(voz ? [A('othervoice', 'Repetir con otra voz', 'mic', 'El mismo texto con otra voz')] : []),
    ...(subida ? [] : [A('again', 'Repetir', 'again', 'Lleva la misma idea, modelo y ajustes a Crear. No genera sola')]),
    ...(t === 'img' ? [A('anim', 'Animar', 'anim', 'La lleva a Crear para hacer un video con ella. No genera sola'), A('ref', 'Usar de referencia', 'ref', 'Tu producto, logo, personaje o estilo en lo próximo que crees')] : []),
  ];
  const organizar = [
    A('copy', t === 'aud' ? 'Copiar el texto' : 'Copiar la idea', 'copiar', 'Copiar al portapapeles'),
    A('move', 'Mover a carpeta', 'folder'),
    ...(cap.dimitri ? [A('dimitri', 'Pedírselo a Dimitri', 'chat', 'Abre el chat de Dimitri con este archivo adjunto')] : []),
    A('dept', 'Mandar a un departamento', 'send', 'Crea una tarea con este archivo de referencia'),
    ...(cap.preset ? [A('preset', 'Guardar como preset', 'star', 'La receta de este resultado, como un preset tuyo')] : []),
    ...(cap.tarea ? [A('task', 'Abrir su tarea', 'send', 'La tarea del agente que la pidió')] : []),
  ];
  return {
    tipo: t,
    fila: [A('dl', 'Descargar', 'down', 'Descargar el archivo')],
    grupos: [{ id: 'mano', titulo: '', items: mano }, { id: 'crear', titulo: 'Crean algo nuevo', items: crear }, { id: 'organizar', titulo: '', items: organizar }].filter(g => g.items.length),
    borrar: A('del', 'Papelera', 'trash', 'A la papelera (30 días para recuperarla)'),
  };
}
