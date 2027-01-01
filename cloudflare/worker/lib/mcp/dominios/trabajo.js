// «mi_trabajo» (30 dic 2026): lo único que necesita el Claude, el ChatGPT o el Grok de un agente para hacer sus trabajos. Pide el alcance «trabajar», menor que «oficina»: no aprueba, no envía, no gasta y
// solo toca trabajos de los agentes puestos en ESA conexión (lib/agentes/claudes.js → suAgente). El pedido viaja con las palabras de quien lo hizo: aquí nadie lo resume.
import { registrarHerramienta } from '../registro.js';
import { auditar } from '../auditoria.js';
import { armarServicios, correrRuta } from '../../tareas/servicios.js';
import { conIdempotencia } from '../capa1/idempotencia.js';
import { TRABAJO, partirRef, refDe, soltarIntento } from '../../../../../tareas/trabajo-externo.mjs';
import { puedeAbrir, parteDe, principio } from '../../../../../tareas/expediente.mjs';

/** Trabaja con lib/agentes/claudes.js y entrega-ia.js; la única ruta que usa es la de pedir un dato al dueño. */
export const RUTAS = Object.freeze(['POST /api/tareas/:id/bloqueo']); // «preguntar» la corre dentro de su propia sesión (un solo lote con soltar el trabajo)
const pide = (texto) => ({ esError: true, texto });
/** Un «no» ANTES de tocar nada: la clave de idempotencia queda libre y la misma llamada, corregida, se puede repetir (capa1/idempotencia.js). */
const nada = (texto) => ({ ...pide(texto), sinEfecto: true });
const SENAL_MS = 5 * 60_000; // cada cuánto, como mucho, una llamada renueva «visto»

const PAGINA = TRABAJO.LETRAS_PAGINA; // el conector corta en 20.000 letras: un trabajo largo se lee por páginas, nunca cortado
async function preparado({ ctx, X, C, t, a, ficha, vale, pagina = 1 }) {
  const { prepararTrabajo } = await import('../../agentes/entrega-ia.js');
  const p = await prepararTrabajo({ env: ctx.env, db: ctx.db, id: t.id, vale, modo: X.tieneSi(t) && t.draft ? 'approve' : 'work', feedback: t.correccion && t.result ? t.correccion : null, ahora: ctx.ahoraMs,
    via: 'conector', abrir: (id) => `accion «leer» con tarea «${id}»` });
  if (p.error) return pide(p.error);
  let respuesta = '';
  if (t.pidioBloqueo?.tarea) { // lo que se preguntó antes y lo que contestaron
    const d = p.lista.find((x) => x.id === t.pidioBloqueo.tarea);
    const dijo = d ? [...(d.comments || []).map((c) => c.text || c.texto), d.result].filter(Boolean).join('\n') : '';
    respuesta = `\n\n=== LO QUE PREGUNTASTE ===\n${t.pidioBloqueo.porque}\nRespuesta: ${dijo || 'lo marcaron resuelto; búscalo en las notas de la oficina (herramienta «cerebro»).'}`;
  }
  const N = (t.notas || []).length, notas = (t.notas || []).slice(-TRABAJO.NOTAS_AL_TOMAR).map((n) => `- ${n.texto}`).join('\n');
  const borrador = X.tieneSi(t) && t.draft ? `\n\n=== EL BORRADOR APROBADO ===\nHaz exactamente esto.\n${t.draft}` : '';
  const ref = refDe(t), cabeza = `TRABAJO ${ref} · ${a.name}\n${X.permisoDe(t, ficha)}\nEn «tarea» pon siempre ${ref}, tal cual. Al terminar: accion «entregar».`;
  // el origen (quién lo pidió, qué parte escribió otro, el recorrido) y el expediente salen de lo mismo que por API: agente-core.mjs → origenLine, tareas/expediente.mjs
  const todo = `${cabeza}\n${p.origen}`
    + (t.correccion ? `\n\n=== ${X.tieneSi(t) ? 'LO QUE EL DUEÑO DIJO AL APROBARLO (manda sobre el pedido)' : 'LO QUE PIDIERON CORREGIR'} ===\n${t.correccion}` : '') + borrador + respuesta
    + (notas ? `\n\n=== LO ANOTADO HASTA AHORA${N > TRABAJO.NOTAS_AL_TOMAR ? ` (las últimas ${TRABAJO.NOTAS_AL_TOMAR} de ${N})` : ''} ===\n${notas}` : '') + p.expediente
    + `\n\n=== TUS INSTRUCCIONES Y TUS NOTAS ===\n${p.sistema}\n\n=== DETALLES ===\n${p.usuario}`;
  const n = Math.ceil(todo.length / PAGINA), k = Math.min(Math.max(1, pagina), n);
  return { texto: n === 1 ? todo : `(Página ${k} de ${n}${k < n ? `. ANTES DE EMPEZAR lee la que sigue: accion «leer», pagina ${k + 1}` : ', la última'})\n\n${todo.slice((k - 1) * PAGINA, k * PAGINA)}` };
}

/** Deja un entregable en la oficina: una copia del archivo, el enlace para editarlo o el comprobante de lo hecho afuera. Igual para cualquier conector. */
async function dejar({ ctx, a, t, agente, vale, apunta }) {
  const E = await import('../../entregas.js'), { db, env, ahoraMs: ahora } = ctx, base = { db, tarea: t, agente, nombre: a.nombre, vale, ahora };
  if (a.accion !== 'archivo') {
    const r = await E.ponerEnlace({ ...base, url: a.url, texto: a.texto, tipo: a.accion }); if (r.error) return nada(r.error); // no llegó a guardar nada: la misma clave, corregida, vale
    await apunta('entregable', { tarea: t.id, tipo: a.accion }); return { texto: a.accion === 'enlace' ? 'Enlace guardado. Deja también una copia con «archivo» si se puede exportar.' : 'Comprobante guardado.' };
  }
  const s = await E.apartar(base); if (s.error) return nada(s.error);
  if (!a.url && a.contenido === undefined) {
    const b = await E.darBillete({ db, x: s.x, ahora }), { origenMcp } = await import('../config.js');
    return { texto: `Sube el archivo con esta orden (vale 30 minutos y solo para «${s.x.nombre}»; cambia la ruta del final):\n`
      + `curl -sS -X PUT -H 'content-type: application/octet-stream' --data-binary @RUTA_DEL_ARCHIVO '${origenMcp(env)}${b.ruta}'\n`
      + `Cuando conteste «Guardado en la oficina», sigue. Si tu entorno no deja salir a esa dirección, usa «url» o entrega y dilo.` };
  }
  let bytes = null;
  if (a.url) {
    const { bajar } = await import('../total/archivos.js'), { MAX_ARCHIVO } = await import('../../../../../entregas-core.mjs'), { hostMcp } = await import('../config.js');
    const b = await bajar(a.url, { propio: hostMcp(env), fetchFn: env?.__pruebas?.fetchArchivo || ((...x) => fetch(...x)), tope: MAX_ARCHIVO });
    if (b.error) return pide(`${b.error} Quedó apuntado como «falta el archivo»: prueba con otra dirección o súbelo tú (accion «archivo» solo con «nombre»).`);
    bytes = b.bytes;
  } else bytes = new TextEncoder().encode(a.contenido);
  const r = await E.ponerBytes({ env, db, x: s.x, bytes, ahora }); if (r.error) return pide(`${r.error} Quedó apuntado como «falta el archivo».`);
  await apunta('entregable', { tarea: t.id, tipo: r.x.tipo, bytes: r.x.bytes }); return { texto: `Guardado en la oficina: ${r.x.nombre}.` };
}

/** Lo que entrega un intento que ya no lleva el trabajo (el dueño le dio otra vuelta: lo lleva otro hilo, o espera en la cola): se guarda entero, aparte, como un entregable de texto, con UN aviso.
 *  No toca el estado ni el resultado. Quien lo tome después lo lee al principio (tareas/expediente.mjs). Si ESE intento tuvo permiso para actuar y el trabajo sigue en la cola con un sí,
 *  el sí se retira: pudo haber salido ya, y el dueño lo mira antes de dar otro. */
async function tardia({ ctx, t, n, ag, texto, apunta }) {
  const E = await import('../../entregas.js'), { conSesion } = await import('../../tareas/sesion.js'), { db, env, ahoraMs: ahora } = ctx;
  const tuvo = t.quizaSalio?.intento === n || t.okClaude?.tras === n; // lo apunta soltarIntento al soltarlo con permiso, y el sí nuevo lo conserva (claudes.js → desviarOrdenes)
  const s = await E.apartar({ db, tarea: t, agente: ag.id, nombre: `Entrega tardía del intento ${n}.md`, ahora }); if (s.error) return nada(s.error);
  Object.assign(s.x, { tardia: n, dice: principio(texto.trim(), 300) });
  const r = await E.ponerBytes({ env, db, x: s.x, bytes: new TextEncoder().encode(texto), ahora }); if (r.error) return pide(`${r.error} No quedó guardado.`);
  const dicho = `${ag.name} entregó tarde «${t.title}» desde un intento anterior (el ${n}). No cambié el trabajo: lo que mandó está guardado aparte, en sus entregables, por si sirve.`
    + (tuvo ? ' Ese intento tenía permiso para enviar, publicar, pagar o borrar: mira lo que dice antes de dar otro sí.' : '');
  await conSesion(db, {}, async (z) => {
    if (tuvo) z.alm.cambiar(t.id, (x) => { if (x.state !== 'next' || !x.okClaude) return false; delete x.okClaude; x.quizaSalio = { at: ahora, motivo: 'tardia', intento: n }; }, { por: 'oficina' });
    z.avisar('entrega-tardia', dicho, { level: 'warn', task: t.id, key: `tardia-${t.id}-${n}`, dedupeMs: 30 * 24 * 3600e3 });
  });
  await apunta('trabajo-tardio', { tarea: t.id, intento: n });
  return { texto: 'Ese intento ya no es el vigente: lo que mandaste quedó guardado aparte para el dueño, sin cambiar el trabajo. No hagas nada más con él: termina.' };
}

registrarHerramienta({ dominio: 'trabajo', nombre: 'mi_trabajo', titulo: 'Hacer los trabajos de un agente', alcance: 'trabajar', soloLectura: false, destructiva: false, idempotente: false,
  descripcion: 'Los trabajos de UN agente (tus instrucciones dicen cuál). «pendientes» los lista; «tomar» aparta uno y te da el pedido, tus notas y permisos; '
    + '«leer» lo repite por páginas; «anotar», un avance; «preguntar» pide un dato al dueño y para hasta que conteste; '
    + '«pasar» da una parte a otro (el líder a los suyos; los demás, a su líder); con «esperar», paras hasta que cierren. '
    + 'ANTES de entregar deja TODO lo hecho: «archivo», copia de un PDF, imagen, HTML… (con «url» pública la baja la oficina; «contenido»: texto o HTML; sin ellos, te dice cómo subirlo); '
    + '«enlace», dónde se edita (Canva, Notion); «comprobante», lo hecho afuera (correo, cita). «entregar» guarda el resultado y avisa. «probar»: estás conectado.',
  esquema: { type: 'object', additionalProperties: false, required: ['accion', 'agente'], properties: {
    accion: { type: 'string', enum: ['pendientes', 'tomar', 'leer', 'anotar', 'preguntar', 'pasar', 'archivo', 'enlace', 'comprobante', 'entregar', 'probar'] },
    agente: { type: 'string', maxLength: 30, description: 'El id de tu agente.' },
    tarea: { type: 'string', maxLength: 40, description: 'El id del trabajo.' },
    pagina: { type: 'integer', minimum: 1, maximum: 20 },
    texto: { type: 'string', maxLength: 600, description: 'El avance, la pregunta, lo que pides al otro, o del comprobante: qué, a quién y cuándo.' },
    nombre: { type: 'string', maxLength: 100, description: '«Catálogo.pdf» con extensión' },
    url: { type: 'string', maxLength: 2000 },
    contenido: { type: 'string', maxLength: 50000 },
    a: { type: 'string', maxLength: 30, description: 'pasar: el otro agente.' },
    resultado: { type: 'string', maxLength: 60000, description: 'entregar: el trabajo terminado, en Markdown.' },
    pide_ok: { type: 'boolean', description: 'entregar: true si falta enviar, publicar, pagar o borrar.' },
    esperar: { type: 'boolean' },
  } },
  soloMira: (a) => ['pendientes', 'leer'].includes(a.accion),
  ejecutar: (ctx, a) => conIdempotencia(ctx.db, { conexionId: ctx.conexion.id, herramienta: 'mi_trabajo', clave: ctx.claveIdempotencia, ms: ctx.ahoraMs, args: a, fn: async () => {
    const X = await import('../../agentes/claudes.js'), { leerContexto } = await import('../../tareas/contexto.js'), { conSesion, cargarTareas } = await import('../../tareas/sesion.js');
    const { id: idTarea, n } = partirRef(a.tarea); a = { ...a, tarea: idTarea }; // la referencia («abc-2») se parte UNA vez, aquí: desde aquí `a.tarea` es el id y `n` su intento (null si vino pelado). A /api/tareas nunca viaja la referencia
    const { db, conexion, ahoraMs: ms } = ctx, C = await leerContexto(db);
    const vale = (t) => X.esSuya(t, a.agente, conexion, n), noVale = (t, dicho) => nada(X.porQueNo(t, a.agente, conexion, n) || dicho), suya = a.tarea && !['tomar', 'pendientes', 'probar'].includes(a.accion) ? (await cargarTareas(db)).find((x) => x.id === a.tarea) : null;
    // quien ya tiene un trabajo lo termina, aunque entre medias cambien la ficha, el nombre de la cuenta o el interruptor: si no, lo hecho se perdería
    const s = vale(suya) ? { agente: C.agents.find((x) => x.id === a.agente), ficha: (await X.leerFichas(db)).get(a.agente) || {} } : await X.suAgente({ db, C, agente: a.agente, conexion });
    if (s.error || !s.agente) return nada(s.error || 'No existe un agente con ese id.');
    // señal de vida, en UN solo sitio: toda llamada válida de quien tiene el trabajo renueva «visto» (como mucho cada 5 minutos), también «leer» o dejar un archivo. Sin esto, un hilo que trabaja callado parecía muerto.
    const daSenal = vale(suya) && suya.state === 'doing' && !['entregar', 'preguntar'].includes(a.accion) && ms - (suya.externo.visto || 0) > SENAL_MS;
    if (daSenal) await conSesion(db, { contexto: C }, async (z) => {
      z.alm.cambiar(suya.id, (x) => { if (!vale(x) || x.state !== 'doing') return false; x.externo = { ...x.externo, visto: ms }; }, { por: 'agente:' + a.agente });
    });
    const ag = s.agente, apunta = (evento, extra = {}) => auditar(db, ms, ctx.usuario.email, { evento, conexion: conexion.id, agente: ag.id, ...extra });
    if (a.accion === 'probar') { await X.contestoPrueba(db, ag.id, ms); await apunta('trabajo-prueba'); return { texto: `Conectado: la oficina ya sabe que este hilo es de ${ag.name}. No hay nada más que hacer: termina.` }; }
    if (a.accion === 'pendientes') {
      const l = X.pendientesDe(await cargarTareas(db), ag.id, s.ficha, ms, C, { reserva: !!s.reserva });
      if (!l.length) return { texto: `${ag.name} no tiene trabajos pendientes. Termina.` };
      const filas = l.slice(0, TRABAJO.PENDIENTES).map((t) => `- ${t.id} · ${t.title}${t.limite ? ` · para el ${t.limite}` : ''}`).join('\n');
      return { texto: `${l.length} ${l.length === 1 ? 'trabajo' : 'trabajos'} de ${ag.name}:\n${filas}${l.length > TRABAJO.PENDIENTES ? '\n(hay más: aparecen al ir entregando)' : ''}` };
    }
    if (!a.tarea) return nada('Falta «tarea»: el id del trabajo.');
    if (a.accion === 'tomar') {
      const r = await X.tomar({ db, C, id: a.tarea, agente: ag.id, ficha: s.ficha, conexion, ahora: ms, n, reserva: !!s.reserva }); if (r.error) return nada(r.error);
      await apunta('trabajo-tomado', { tarea: a.tarea, intento: r.tarea.intento });
      return preparado({ ctx, X, C, t: r.tarea, a: ag, ficha: s.ficha, vale: (x) => X.esSuya(x, ag.id, conexion, r.tarea.intento) });
    }
    if (a.accion === 'leer') {
      if (vale(suya) && suya.state === 'doing') return preparado({ ctx, X, C, t: suya, a: ag, ficha: s.ficha, vale, pagina: a.pagina || 1 });
      // el trabajo entero de OTRO agente, por páginas: solo los que alimentan al que este hilo tiene en marcha (tareas/expediente.mjs → puedeAbrir)
      const mia = suya && (await cargarTareas(db)).find((x) => x.state === 'doing' && X.esSuya(x, ag.id, conexion, x.intento || 1) && puedeAbrir(x, suya));
      return mia ? { texto: parteDe(suya, a.pagina || 1, (id) => C.nombreAgente(id)) } : noVale(suya, 'Ese trabajo no lo tiene este hilo.');
    }
    if (a.accion === 'entregar') {
      if (!a.resultado) return nada('Falta «resultado»: el trabajo terminado.');
      if (!vale(suya) && X.esTardia(suya, ag.id, n)) return tardia({ ctx, t: suya, n: n ?? 1, ag, texto: a.resultado, apunta });
      if (!vale(suya) && X.porQueNo(suya, ag.id, conexion, n)) return noVale(suya);
      const { entregarTrabajo } = await import('../../agentes/entrega-ia.js');
      const r = await entregarTrabajo({ db, id: a.tarea, texto: a.resultado, quien: conexion.nombre, vale, como: (t) => X.alEntregar(t, a.pide_ok), ahora: ms }); if (r.error) return nada(r.error);
      const listo = r.tardia ? `${ag.name} entregó tarde «${r.tarea.title}»: lo habías dado por callado. Mira lo que hizo; ya no espera tu sí.` : `${ag.name} terminó «${r.tarea.title}».`;
      if (r.estado === 'done') await conSesion(db, {}, async (z) => { z.avisar('claude-listo', listo, { task: a.tarea, key: `claude-listo-${a.tarea}-${ms}` }); });
      if (r.estado === 'done' && r.tarea.sub?.msg) await X.avisarDimitri(db, r.tarea, ag.name);
      await apunta('trabajo-entregado', { tarea: a.tarea, estado: r.estado });
      return { texto: r.cierre === 'persona' ? `Anotado: lo hará una persona (${r.tarea.person}), con lo que dejaste. No sigas con él.` : r.cierre === 'revisar' ? 'Entregado. Es un trabajo delicado y lo lee el dueño antes de darlo por cerrado: no tienes que hacer nada más.'
        : r.estado === 'waiting' ? 'Entregado. Espera el sí del dueño; si lo da, el trabajo vuelve a ti.' : 'Entregado: la oficina ya avisó.' };
    }
    if (!['archivo', 'enlace'].includes(a.accion) && !String(a.texto || '').trim()) return nada('Falta «texto».');
    const t = (await cargarTareas(db)).find((x) => x.id === a.tarea); if (!vale(t) || t.state !== 'doing') return noVale(t, 'Ese trabajo no lo tiene este hilo: tómalo antes, o ya se cerró.');
    if (['archivo', 'enlace', 'comprobante'].includes(a.accion)) return dejar({ ctx, a, t, agente: ag.id, vale, apunta });
    if (a.accion === 'pasar') {
      const r = await X.pasar({ db, C, de: ag, a: a.a || '', texto: String(a.texto).trim(), origen: t, ahora: ms, esperar: a.esperar === true, vale }); if (r.error) return nada(r.error + (a.a ? '' : ` Puedes usar: ${X.puedePasarA(ag, C).join(', ')}.`));
      await apunta('trabajo-pasado', { tarea: t.id, a: a.a, nueva: r.tarea.id, ...(r.espera.length ? { espera: r.espera.length } : {}) });
      const como = r.hecha ? 'Esa parte ya la entregó' : r.ya ? 'Esa parte ya la tiene' : r.reabierta ? 'Pasado otra vez a' : 'Pasado a';
      return { texto: `${como} ${C.nombreAgente(a.a)} (trabajo ${r.tarea.id}). ` + (r.hecha ? 'Está en lo que hicieron otros agentes para este trabajo; si quieres otra cosa, pídela con otras palabras. ' : '')
        + (r.espera.length ? 'Soltaste el trabajo hasta que cierren tus partes: vuelve a ti con lo que hizo cada una. Termina aquí.'
        : a.esperar === true ? 'No queda ninguna parte abierta que esperar: sigue con lo tuyo y entrégalo.' : r.hecha ? 'Sigue con lo tuyo y entrégalo.' : 'Sigue con lo tuyo y entrégalo; cuando él termine, avisa a la oficina.') };
    }
    // UN lote (invariante 3 del plan del puente): la pregunta («Para ti», el bloqueo) y soltar el trabajo entran juntos. Antes eran dos, y un corte en medio dejaba al hilo «trabajando» con la pregunta ya hecha.
    let mal = null;
    await conSesion(db, {}, async (z) => {
      mal = null; if (!vale(z.alm.load().find((x) => x.id === t.id))) return;
      if (a.accion === 'preguntar') { // la misma ruta que usa un agente por API (tareas/rutas.mjs → bloqueo), dentro de esta sesión
        const res = await correrRuta(armarServicios(z, { env: ctx.env, contexto: C, usuario: ctx.usuario }, { porque: a.texto, por: 'agente', agente: ag.id }).tareas, { metodo: 'POST', ruta: `/api/tareas/${t.id}/bloqueo` });
        if (res?.estado !== 200) { mal = String(res?.objeto?.error || 'esa ruta no existe').slice(0, 200); return; }
      }
      let linea = null; z.alm.cambiar(t.id, (x) => {
        if (!vale(x) || x.state !== 'doing') return false;
        if (a.accion === 'preguntar') { ({ linea } = soltarIntento(x, { motivo: 'pregunta', ahora: ms })); return; } // suelta el trabajo: cuando contesten, sigue la cola (si llevaba el sí, lo gasta: hará falta otro)
        (x.notas ||= []).push({ at: ms, por: 'agente:' + ag.id, texto: String(a.texto).trim() }); x.notas.splice(0, Math.max(0, x.notas.length - TRABAJO.NOTAS));
      }, { por: 'agente:' + ag.id }); if (linea) z.alm.anotar([linea]);
    });
    if (mal) return pide(`No se pudo dejar la pregunta: ${mal}`);
    await apunta(a.accion === 'preguntar' ? 'trabajo-pregunta' : 'trabajo-nota', { tarea: t.id });
    return { texto: a.accion === 'preguntar' ? 'Pregunta dejada al dueño. Cuando conteste, el trabajo vuelve a ti. Termina aquí.' : 'Anotado.' };
  } }),
});
