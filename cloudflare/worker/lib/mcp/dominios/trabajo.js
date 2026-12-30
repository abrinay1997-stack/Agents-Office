// «mi_trabajo» (30 dic 2026): lo único que necesita el Claude, el ChatGPT o el Grok de un agente para hacer sus trabajos. Pide el alcance «trabajar», menor que «oficina»: no aprueba, no envía, no gasta y
// solo toca trabajos de los agentes puestos en ESA conexión (lib/agentes/claudes.js → suAgente). El pedido viaja con las palabras de quien lo hizo: aquí nadie lo resume.
import { registrarHerramienta } from '../registro.js';
import { auditar } from '../auditoria.js';
import { restringirRutas } from '../tareas/acceso.js';
import { conIdempotencia } from '../capa1/idempotencia.js';

/** Trabaja con lib/agentes/claudes.js y entrega-ia.js; la única ruta que usa es la de pedir un dato al dueño. */
export const RUTAS = Object.freeze(['POST /api/tareas/:id/bloqueo']);
const pide = (texto) => ({ esError: true, texto });

const PAGINA = 15_000; // el conector corta en 20.000 letras: un trabajo largo se lee por páginas, nunca cortado
async function preparado({ ctx, X, C, t, a, ficha, pagina = 1 }) {
  const { prepararTrabajo } = await import('../../agentes/entrega-ia.js');
  const p = await prepararTrabajo({ env: ctx.env, db: ctx.db, id: t.id, vale: (x) => X.esSuya(x, a.id, ctx.conexion), modo: X.tieneSi(t) && t.draft ? 'approve' : 'work', feedback: t.correccion && t.result ? t.correccion : null, ahora: ctx.ahoraMs });
  if (p.error) return pide(p.error);
  let respuesta = '';
  if (t.pidioBloqueo?.tarea) { // lo que se preguntó antes y lo que contestaron
    const { cargarTareas } = await import('../../tareas/sesion.js');
    const d = (await cargarTareas(ctx.db)).find((x) => x.id === t.pidioBloqueo.tarea);
    const dijo = d ? [...(d.comments || []).map((c) => c.text || c.texto), d.result].filter(Boolean).join('\n') : '';
    respuesta = `\n\n=== LO QUE PREGUNTASTE ===\n${t.pidioBloqueo.porque}\nRespuesta: ${dijo || 'lo marcaron resuelto; búscalo en las notas de la oficina (herramienta «cerebro»).'}`;
  }
  const notas = (t.notas || []).slice(-8).map((n) => `- ${n.texto}`).join('\n');
  const borrador = X.tieneSi(t) && t.draft ? `\n\n=== EL BORRADOR APROBADO ===\nHaz exactamente esto.\n${t.draft}` : '';
  const todo = `TRABAJO ${t.id} · ${a.name}\nLo pidió: ${X.quienLaPidio(t)}.\nRecorrido: ${X.recorrido(t, C)}.\n${X.permisoDe(t, ficha)}\nAl terminar: accion «entregar» con esta tarea.\n\n${t.pedido ? `=== LO QUE ESCRIBIÓ QUIEN LO PIDIÓ ===\n${t.pedido}\n\n=== TU PARTE ===` : '=== EL PEDIDO, TAL COMO LLEGÓ ==='}\n${t.text || t.title}`
    + (t.correccion ? `\n\n=== ${X.tieneSi(t) ? 'LO QUE EL DUEÑO DIJO AL APROBARLO (manda sobre el pedido)' : 'LO QUE PIDIERON CORREGIR'} ===\n${t.correccion}` : '') + borrador + respuesta + (notas ? `\n\n=== LO ANOTADO HASTA AHORA ===\n${notas}` : '')
    + `\n\n=== TUS INSTRUCCIONES Y TUS NOTAS ===\nLas herramientas que se nombran abajo son las de la oficina: usa los conectores de tu cuenta.\n${p.sistema}\n\n=== DETALLES ===\n${p.usuario}`;
  const n = Math.ceil(todo.length / PAGINA), k = Math.min(Math.max(1, pagina), n);
  return { texto: n === 1 ? todo : `(Página ${k} de ${n}${k < n ? `. ANTES DE EMPEZAR lee la que sigue: accion «leer», pagina ${k + 1}` : ', la última'})\n\n${todo.slice((k - 1) * PAGINA, k * PAGINA)}` };
}

registrarHerramienta({ dominio: 'trabajo', nombre: 'mi_trabajo', titulo: 'Hacer los trabajos de un agente', alcance: 'trabajar', soloLectura: false, destructiva: false, idempotente: false,
  descripcion: 'Los trabajos de UN agente de la oficina que se hacen desde esta conexión. Tus instrucciones dicen qué agente eres. «pendientes» los lista; «tomar» aparta uno y te da el pedido, tus notas y lo que tienes permitido; '
    + '«leer» lo repite por páginas; «anotar» deja un avance; «preguntar» pide al dueño un dato o una decisión y suelta el trabajo hasta que conteste; «pasar» le da una parte a otro agente (un líder a los suyos; los demás, a su líder); «entregar» guarda el resultado y avisa. «probar» solo dice que estás conectado.',
  esquema: { type: 'object', additionalProperties: false, required: ['accion', 'agente'], properties: {
    accion: { type: 'string', enum: ['pendientes', 'tomar', 'leer', 'anotar', 'preguntar', 'pasar', 'entregar', 'probar'] },
    agente: { type: 'string', maxLength: 30, description: 'El id de tu agente.' },
    tarea: { type: 'string', maxLength: 40, description: 'El id del trabajo.' },
    pagina: { type: 'integer', minimum: 1, maximum: 20 },
    texto: { type: 'string', maxLength: 600, description: 'anotar: el avance. preguntar: qué te falta. pasar: qué necesitas de él.' },
    a: { type: 'string', maxLength: 30, description: 'pasar: el id del otro agente.' },
    resultado: { type: 'string', maxLength: 60000, description: 'entregar: el trabajo terminado, en Markdown, con sus enlaces.' },
    pide_ok: { type: 'boolean', description: 'entregar: true si dejaste algo preparado que falta enviar, publicar, pagar o borrar.' },
  } },
  soloMira: (a) => ['pendientes', 'leer'].includes(a.accion),
  ejecutar: (ctx, a) => conIdempotencia(ctx.db, { conexionId: ctx.conexion.id, herramienta: 'mi_trabajo', clave: ctx.claveIdempotencia, ms: ctx.ahoraMs, fn: async () => {
    const X = await import('../../agentes/claudes.js'), { leerContexto } = await import('../../tareas/contexto.js'), { conSesion, cargarTareas } = await import('../../tareas/sesion.js');
    const { db, conexion, ahoraMs: ms } = ctx, C = await leerContexto(db);
    const vale = (t) => X.esSuya(t, a.agente, conexion), suya = a.tarea && !['tomar', 'pendientes', 'probar'].includes(a.accion) ? (await cargarTareas(db)).find((x) => x.id === a.tarea) : null;
    // quien ya tiene un trabajo lo termina, aunque entre medias cambien la ficha, el nombre de la cuenta o el interruptor: si no, lo hecho se perdería
    const s = vale(suya) ? { agente: C.agents.find((x) => x.id === a.agente), ficha: (await X.leerFichas(db)).get(a.agente) || {} } : await X.suAgente({ db, C, agente: a.agente, conexion });
    if (s.error || !s.agente) return pide(s.error || 'No existe un agente con ese id.');
    const ag = s.agente, apunta = (evento, extra = {}) => auditar(db, ms, ctx.usuario.email, { evento, conexion: conexion.id, agente: ag.id, ...extra });
    if (a.accion === 'probar') { await X.contestoPrueba(db, ag.id, ms); await apunta('trabajo-prueba'); return { texto: `Conectado: la oficina ya sabe que este hilo es de ${ag.name}. No hay nada más que hacer: termina.` }; }
    if (a.accion === 'pendientes') {
      const l = X.pendientesDe(await cargarTareas(db), ag.id, s.ficha, ms, C);
      return { texto: l.length ? `${l.length} ${l.length === 1 ? 'trabajo' : 'trabajos'} de ${ag.name}:\n${l.slice(0, 20).map((t) => `- ${t.id} · ${t.title}${t.limite ? ` · para el ${t.limite}` : ''}`).join('\n')}${l.length > 20 ? '\n(hay más: aparecen al ir entregando)' : ''}` : `${ag.name} no tiene trabajos pendientes. Termina.` };
    }
    if (!a.tarea) return pide('Falta «tarea»: el id del trabajo.');
    if (a.accion === 'tomar') {
      const r = await X.tomar({ db, C, id: a.tarea, agente: ag.id, ficha: s.ficha, conexion, ahora: ms }); if (r.error) return pide(r.error);
      await apunta('trabajo-tomado', { tarea: a.tarea });
      return preparado({ ctx, X, C, t: r.tarea, a: ag, ficha: s.ficha });
    }
    if (a.accion === 'leer') return vale(suya) && suya.state === 'doing' ? preparado({ ctx, X, C, t: suya, a: ag, ficha: s.ficha, pagina: a.pagina || 1 }) : pide('Ese trabajo no lo tiene este hilo.');
    if (a.accion === 'entregar') {
      if (!a.resultado) return pide('Falta «resultado»: el trabajo terminado.');
      const { entregarTrabajo } = await import('../../agentes/entrega-ia.js');
      const r = await entregarTrabajo({ db, id: a.tarea, texto: a.resultado, quien: conexion.nombre, vale, pideOk: (t) => X.esperaAlEntregar(t, a.pide_ok), ahora: ms }); if (r.error) return pide(r.error);
      if (r.estado === 'done') await conSesion(db, {}, async (z) => { z.avisar('claude-listo', `${ag.name} terminó «${r.tarea.title}».`, { task: a.tarea, key: `claude-listo-${a.tarea}-${ms}` }); });
      if (r.estado === 'done' && r.tarea.sub?.msg) await X.avisarDimitri(db, r.tarea, ag.name);
      await apunta('trabajo-entregado', { tarea: a.tarea, estado: r.estado });
      return { texto: r.estado === 'waiting' ? 'Entregado. Espera el sí del dueño; si lo da, el trabajo vuelve a ti.' : 'Entregado: la oficina ya avisó.' };
    }
    if (!String(a.texto || '').trim()) return pide('Falta «texto».');
    const t = (await cargarTareas(db)).find((x) => x.id === a.tarea); if (!vale(t) || t.state !== 'doing') return pide('Ese trabajo no lo tiene este hilo: tómalo antes, o ya se cerró.');
    if (a.accion === 'pasar') {
      const r = await X.pasar({ db, C, de: ag, a: a.a || '', texto: String(a.texto).trim(), origen: t, ahora: ms }); if (r.error) return pide(r.error + (a.a ? '' : ` Puedes usar: ${X.puedePasarA(ag, C).join(', ')}.`));
      await apunta('trabajo-pasado', { tarea: t.id, a: a.a, nueva: r.tarea.id });
      return { texto: `Pasado a ${C.nombreAgente(a.a)} (trabajo ${r.tarea.id}). Sigue con lo tuyo y entrégalo; cuando él termine, avisa a la oficina.` };
    }
    if (a.accion === 'preguntar') {
      const { crearOficinaMcp } = await import('../capa1/oficina.js');
      const office = restringirRutas(await crearOficinaMcp({ env: ctx.env, db, usuario: ctx.usuario, ahoraMs: ms }), RUTAS);
      try { await office(`/api/tareas/${t.id}/bloqueo`, { porque: a.texto, por: 'agente', agente: ag.id }, 'POST'); } catch (e) { return pide(`No se pudo dejar la pregunta: ${String(e?.message || e).slice(0, 200)}`); }
    }
    await conSesion(db, {}, async (z) => { z.alm.cambiar(t.id, (x) => {
      if (!vale(x) || x.state !== 'doing') return false;
      if (a.accion === 'preguntar') { delete x.tomadaPor; delete x.externo; delete x.startedAt; x.state = 'next'; return; } // suelta el trabajo: cuando contesten, sigue la cola
      x.externo = { ...x.externo, visto: ms }; (x.notas ||= []).push({ at: ms, por: 'agente:' + ag.id, texto: String(a.texto).trim() }); x.notas.splice(0, Math.max(0, x.notas.length - 60));
    }, { por: 'agente:' + ag.id }); });
    await apunta(a.accion === 'preguntar' ? 'trabajo-pregunta' : 'trabajo-nota', { tarea: t.id });
    return { texto: a.accion === 'preguntar' ? 'Pregunta dejada al dueño. Cuando conteste, el trabajo vuelve a ti. Termina aquí.' : 'Anotado.' };
  } }),
});
