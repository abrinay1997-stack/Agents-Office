// Agents Office — qué hace el modelo con cada imagen que le das (28 dic 2026, pedido del dueño: un solo «+ Imagen» con «Se conserva»
// o «Solo el estilo»). Puro, sin imports: lo usan la oficina local, el Worker y la página.
// La idea del dueño se guarda tal como la escribió; la frase de los papeles se añade solo a lo que recibe el motor.

/** Las referencias marcadas «Solo el estilo»: solo las que de verdad van en el pedido. */
export function estiloValido(estilo, referencias) {
  const van = new Set(Array.isArray(referencias) ? referencias : []);
  return [...new Set((Array.isArray(estilo) ? estilo : []).filter(x => typeof x === 'string').map(x => x.replace(/\\/g, '/')))].filter(x => van.has(x));
}
/** La frase para el motor; '' si todas se conservan (es lo de siempre). */
export function frasePapeles(referencias, estilo) {
  const refs = Array.isArray(referencias) ? referencias : [], solo = new Set(estiloValido(estilo, refs));
  if (!solo.size) return '';
  return refs.map((f, i) => `Imagen ${i + 1}: ${solo.has(f) ? 'copia solo su estilo (luz, color y ambiente), no lo que aparece en ella' : 'conserva lo que aparece en ella tal como es'}.`).join(' ');
}
/** El trabajo como lo ve el motor: igual, con la frase al final del prompt. Lo que el motor apunta va al trabajo de verdad. */
export function conPapeles(job) {
  const f = job && job.kind === 'image' ? frasePapeles(job.media?.reference, job.estilo) : '';
  return f ? new Proxy(job, { get: (t, k) => (k === 'prompt' ? `${t.prompt}\n\n${f}`.trim() : t[k]) }) : job;
}
