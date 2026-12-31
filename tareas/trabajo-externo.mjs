// Los trabajos que hace la IA de un agente fuera de la oficina: sus estados y sus topes, en UN sitio (31 dic 2026).
// Puro y sin imports: lo usan la cola (también en la página), las rutas de tareas, el reloj y el conector. Lo que cambia el dueño (hilos al día, espera, pasos) no va aquí: limites-campos.mjs.

/** Lo que dice `t.externo.estado`. */
export const EXTERNO = Object.freeze({
  LLAMADO: 'llamado',       // se disparó y todavía no lo tomó nadie
  TRABAJANDO: 'trabajando', // un hilo lo tomó
  ENTREGADO: 'entregado',
  CALLADO: 'callado',       // no contestó a tiempo; lo que entregue tarde todavía vale
});
/** ¿La tiene un hilo ahora? Una marca vieja (entregado, callado) no cuenta. */
export const hiloVivo = (t) => t?.externo?.estado === EXTERNO.LLAMADO || t?.externo?.estado === EXTERNO.TRABAJANDO;

const MIN = 60_000;
export const TRABAJO = Object.freeze({
  DISPARO_MS: 20_000,          // lo que se espera a que la IA conteste al disparo
  SIN_TOMAR_MS: 30 * MIN,      // un hilo que en media hora no tomó su trabajo no va a tomarlo
  RECHAZO_MIN_MS: MIN,         // tras un «vas muy rápido» (429): lo menos, lo de siempre y lo más que se espera
  RECHAZO_MS: 15 * MIN,
  RECHAZO_MAX_MS: 360 * MIN,
  DISPAROS_POR_VUELTA: 4,      // por minuto de reloj: el resto sale en el siguiente
  MANOS: 4,                    // por cuántos agentes puede pasar un pedido
  PARTES: 5,                   // en cuántas partes lo reparte un mismo agente
  LETRAS_ENTREGA: 60_000,
  LETRAS_PAGINA: 15_000,       // el conector corta en 20.000: un trabajo largo se lee por páginas
  LETRAS_TEXTO: 600,           // un avance, una pregunta o lo que se le pide a otro: el conector no acepta más y la oficina guarda lo mismo
  LETRAS_CORRECCION: 4000,
  NOTAS: 60,                   // las que guarda una tarea; las más viejas se van primero
  NOTAS_AL_TOMAR: 8,           // las que lee el hilo que la toma
  PENDIENTES: 20,              // los que se listan de una vez
});
