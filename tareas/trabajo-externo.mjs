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
  VUELTAS: 1,                  // las veces que un agente puede volver a pasar la MISMA parte que falló (el dueño la reintenta cuando quiera)
  LETRAS_ENTREGA: 60_000,
  LETRAS_PAGINA: 15_000,       // el conector corta en 20.000: un trabajo largo se lee por páginas
  LETRAS_TEXTO: 600,           // un avance, una pregunta o lo que se le pide a otro: el conector no acepta más y la oficina guarda lo mismo
  LETRAS_CORRECCION: 4000,
  LETRAS_COMENTARIO: 2000,     // lo que una persona comenta en una tarea: lo mismo que ya dejan escribir las cajas de la página
  LETRAS_RESUMEN: 600,         // de lo que hizo otro agente viaja el principio…
  LETRAS_ENTERO: 1200,         // …salvo que quepa entero; el resto se abre por páginas (tareas/expediente.mjs)
  NOTAS: 60,                   // las que guarda una tarea; las más viejas se van primero
  NOTAS_AL_TOMAR: 8,           // las que lee el hilo que la toma
  PENDIENTES: 20,              // los que se listan de una vez
});

/** Las palabras llegan enteras o no entran: nada se corta en silencio. → '' si cabe; si no, lo que se le dice a quien lo mandó («te sobran N»). */
export const sobra = (texto, tope, que = 'El texto') => { const n = String(texto ?? '').length - tope; return n > 0 ? `${que} pasa de ${tope} letras: ${n === 1 ? 'te sobra 1' : `te sobran ${n}`}. Acórtalo y mándalo otra vez: aquí no se corta nada.` : ''; };

/* ---------- cada intento con su número (plan del puente, E4) ---------- */
/** La referencia que recibe el hilo: el id del trabajo, un guion y el número del intento («abc123-2»). Los ids son letras y números: el guion no choca. */
export const refDe = (t) => `${t.id}-${t.intento || 1}`;
/** Parte lo que manda el hilo en «tarea». → { id, n }: `n` es null si vino el id pelado. */
export function partirRef(ref) {
  const r = String(ref ?? '').trim(), m = /^([a-z0-9]+)-([1-9]\d{0,3})$/i.exec(r);
  return m ? { id: m[1], n: +m[2] } : { id: r, n: null };
}
/** ¿Ese número es el del intento vigente? El id pelado (`n` null) solo vale mientras no haya habido más que un intento: así siguen sirviendo los hilos y las tareas de antes. */
export const intentoVale = (t, n) => (n == null ? (t.intento || 1) <= 1 : n === (t.intento || 1));
/** Por qué una referencia no vale, dicho al hilo; '' si no es cosa del intento. Nunca dice el número vigente: quien no lo tiene no es el hilo de ese intento. */
export const porQueNoVale = (t, n) => (!t || intentoVale(t, n) ? '' : n == null
  ? 'Este trabajo tiene un intento en marcha y el id solo no dice cuál. Pon en «tarea» la referencia completa que te dio «tomar» o el aviso que abrió este hilo: el id, un guion y su número. '
    + 'Si no la tienes, prueba «tomar» con el id; si contesta que ya lo tomó un hilo, este no es el tuyo: termina.'
  : n < (t.intento || 1) ? 'Esa referencia es de un intento anterior de este trabajo: ya no vale, ahora lo lleva otro hilo. No sigas con él. Si ya lo habías terminado, usa «entregar» con esa misma referencia: queda guardado aparte para el dueño.' : '');

/* ---------- un intento que se suelta (plan del puente, E1) ---------- */
/** Lo que es del INTENTO (quién la tiene y desde cuándo), no de la tarea: se quita al soltarlo. */
export const MARCAS_DE_INTENTO = Object.freeze(['tomadaPor', 'corrida', 'approving', 'startedAt', 'retryAt', 'partial']);
const CIERRAN = ['callado', 'detenido'], GASTAN = ['callado', 'detenido', 'pregunta', 'espera'];
/** Suelta el intento en curso. `motivo`: callado · detenido (cierran como fallida) · pregunta · rechazo · orden · espera (vuelven a la cola). `texto`: el porqué, en palabras.
 *  Un resultado o un borrador buenos no se pisan: el porqué va a `lastError` y solo ocupa `result` si estaba vacío.
 *  Si el hilo PODÍA actuar (`externo.podia`: llevaba el sí, o su ficha no lo pide) y se calló, se detuvo, preguntó o se puso a esperar a sus partes, el sí se gasta aquí y queda `quizaSalio`: nadie lo relanza sin un sí nuevo.
 *  Un disparo rechazado no gasta nada. Muta `t`. → { linea }: UNA línea de bitácora, que guarda quien llama.
 *  Un hilo tomado antes de que existiera `podia` (estaba en vuelo al publicar esto) se juzga por lo que llevaba: si lo tenía tomado y había un sí, podía. */
export function soltarIntento(t, { motivo, ahora, texto = '' }) {
  const e = t.externo || null, podia = !!(e?.podia ?? (e?.estado === EXTERNO.TRABAJANDO && !!t.okClaude)), n = t.intento || 1;
  const linea = { t: ahora, tarea: t.id, por: 'oficina', tipo: 'intento', n, cuenta: e?.cuenta || '', url: e?.url || '', min: Math.max(0, Math.round((ahora - (e?.at || t.startedAt || ahora)) / MIN)), motivo, podia };
  for (const k of MARCAS_DE_INTENTO) delete t[k];
  if (motivo === 'callado' && e) t.externo = { ...e, estado: EXTERNO.CALLADO, podia }; else delete t.externo; // solo lo que entregue tarde un callado todavía vale
  if (CIERRAN.includes(motivo)) {
    Object.assign(t, { state: 'done', doneAt: ahora, error: true, lastError: texto, ...(motivo === 'detenido' ? { stopped: true } : {}) });
    if (!String(t.result || '').trim()) t.result = texto;
  } else t.state = 'next';
  if (podia && GASTAN.includes(motivo)) { t.quizaSalio = { at: ahora, motivo, intento: n }; delete t.okClaude; delete t.conReserva; } // la marca de la reserva vale para UN intento: con la duda abierta, ni cuando llegue el sí nuevo
  return { linea };
}
/** El porqué de un fallo, para enseñarlo donde se pinta el resultado (el detalle, Telegram): soltarIntento no pisa un resultado bueno, así que sin esto no se vería por qué falló. '' si no falló o si el resultado ya lo dice. */
export const motivoDeFallo = (t) => (t?.state === 'done' && t.error && t.lastError && !String(t.result || '').startsWith(t.lastError) ? String(t.lastError) : '');
/** El resultado como se enseña: con el motivo del fallo delante, si lo hay. */
export const conMotivo = (t) => [motivoDeFallo(t), String(t?.result || '')].filter(Boolean).join('\n\n');
/** Devuelve a la cola una tarea CERRADA: la misma tarea, con su pedido, su camino, sus enlaces, sus notas y su `quizaSalio`. Muta `t`.
 *  Vuelve como un intento nuevo: a la vista (una archivada en la cola no la arranca nadie) y con sus reintentos automáticos enteros. */
export function reabrir(t, { ahora }) {
  if (t.lastError && String(t.result || '').startsWith(t.lastError)) delete t.result; // ese «resultado» solo era el porqué del fallo
  for (const k of ['error', 'errorKind', 'doneAt', 'stopped', 'expired', 'approving', 'archived', 'archivedAt', 'attempts', 'timeoutMul', 'lastErrorKind', 'retryAt', 'conReserva']) delete t[k]; // `conReserva`: cada vez se decide de nuevo
  Object.assign(t, { state: 'next', addedAt: ahora });
}
const COMO = { callado: 'su hilo dejó de contestar', detenido: 'lo detuviste', pregunta: 'paró a preguntar', espera: 'paró a esperar a las partes que repartió', tardia: 'entregó tarde, cuando ya no lo llevaba: lo que mandó está en los archivos de este trabajo' };
/** Con `quizaSalio`, en vez de relanzar: espera un sí NUEVO de un administrador. Si había un borrador aprobado queda el MISMO, sin tocar; si no, es un permiso para empezar.
 *  Muta `t`. → false si no hacía falta. Quien llama pone `risk` y `preview` (draftFacts) y avisa. */
export function pedirSiNuevo(t, { ahora, nombre = 'El agente' }) {
  const q = t.quizaSalio; if (!q) return false;
  const aviso = 'otro hilo pudo haberlo enviado: compruébalo antes de dar el sí';
  if (!t.draft || t.previa) { // sin borrador aprobado: es un permiso para empezar, como el de siempre, pero dice por qué se pide otra vez
    delete t.preview; delete t.risk; // eran de otro borrador: se calculan otra vez al leerla
    const antes = `${nombre} ya tuvo este trabajo con permiso para enviar, publicar, pagar o borrar, y ${COMO[q.motivo] || 'no lo terminó'}. Puede que ${aviso}.`;
    Object.assign(t, { previa: true, draft: `${antes}\n\nEl pedido, tal como llegó:\n${t.text || t.title}${t.correccion ? `\n\nLo que pediste corregir:\n${t.correccion}` : ''}` });
  }
  Object.assign(t, { state: 'waiting', needsOk: true, waitingAt: ahora, ask: `«${t.title}»: ${aviso}.` });
  return true;
}
/** «Reintentar» va sobre la MISMA tarea si es de un agente y terminó con error o caducó sin el OK; la de una persona, la de un equipo o la que salió bien se repite como una nueva.
 *  Con `quizaSalio` sin cerrar NUNCA se clona, esté como esté: la copia nacería sin la duda y saldría sin el sí nuevo. */
export const esReintento = (t) => !!t && !!t.agent && !t.person && !t.team && (t.state === 'done' ? !!t.error || !!t.expired : !!t.quizaSalio);
/** Lo que se le dice a quien pulsó «Reintentar» (la respuesta de POST /api/tasks/:id/repeat); '' si nació una tarea nueva, como siempre.
 *  Una reabierta NO ofrece «Deshacer»: deshacer borraría la tarea original con su historia. */
export const dichoAlReintentar = (r, titulo = r?.title) => (r?.esperaSi ? `«${titulo}» espera tu sí: otro hilo pudo haberlo enviado. Compruébalo antes de darlo.`
  : r?.igual ? `«${titulo}» ya está en la cola o en marcha: no hace falta repetirla.` : r?.reabierta ? `Reintentada: «${titulo}» vuelve a la cola.` : '');
/** Las puertas que relanzan una tarea (ejecutar ya, reintentar, volver a «por hacer»): si estaba cerrada se reabre y, si un hilo con permiso la había soltado, queda esperando un sí nuevo.
 *  Muta `t`. → true si quedó esperando el sí (la puerta contesta `esperaSi` y avisa con `t.ask`). */
export function relanzar(t, { ahora, nombre }) {
  if (t.state === 'done') {
    const callada = !!t.error && !t.stopped && !t.quizaSalio && t.externo?.estado === EXTERNO.CALLADO; // su IA se calló sin poder enviar nada: quien la reintenta deja que la retome la cuenta de reserva, si el agente tiene
    reabrir(t, { ahora }); if (callada) t.conReserva = { at: ahora, por: 'dueno' };
  }
  return pedirSiNuevo(t, { ahora, nombre });
}
/** «Reintentar» sobre una tarea que pasa esReintento. Cerrada: se relanza. Abierta (solo llega aquí con `quizaSalio`): no se toca; si ya espera el sí, se dice. Muta `t`.
 *  → { esperaSi, igual? }: con `igual` no cambió nada (quien llama no guarda ni avisa otra vez). */
export const reintentar = (t, o) => (t.state === 'done' ? { esperaSi: relanzar(t, o) } : { esperaSi: t.state === 'waiting', igual: true });
