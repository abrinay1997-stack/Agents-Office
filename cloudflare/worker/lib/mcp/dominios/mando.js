// EL MANDO de la oficina por el chat (30 dic 2026, pedido del dueño: «que yo a través del chat pueda responder o aprobar tareas y todo»). Las herramientas con nombre propio del «Acceso total» para el
// Inicio, los agentes y las tareas: lo mismo que ya se podía con `oficina_total`, pero dicho de modo que una IA lo encuentre y lo enseñe bien.
//   · Solo las ve una conexión con alcance «total». Todo lo que cambia algo pasa por `llamar` (total/puente.js): la clase de reglas.js, el permiso de Ajustes → IA conectada, el sí del dueño y la auditoría.
//   · Aprobar enseña ANTES lo que va a salir, y el sí vale solo para ese borrador (su huella viaja en la llamada: si el borrador cambia, vuelve a preguntar).
// Una acción nueva = una línea en su tabla + su ruta en RUTAS (mcp-cobertura.test.mjs mira que ninguna ruta de estas áreas quede sin decidir).
import { registrarHerramienta } from '../registro.js';
import { conIdempotencia } from '../capa1/idempotencia.js';
import { llamar, pedirComo } from '../total/puente.js';
import { huellaDe } from '../../agentes/aprobaciones.js';
import { entrega, dequien } from '../tareas/formato.js';
import * as approvals from '../../../../../approvals.mjs';
import { dichoAlReintentar, TRABAJO, sobra } from '../../../../../tareas/trabajo-externo.mjs';

export const RUTAS = Object.freeze([
  'POST /api/tasks/:id/approve', 'POST /api/tasks/approve-batch', 'POST /api/tasks/:id/reject', 'POST /api/tasks/:id/revise', 'POST /api/tasks/:id/draft', 'POST /api/tasks/:id/undo', 'POST /api/tareas/:id/estado',
  'PATCH /api/tasks/:id', 'DELETE /api/tasks/:id', 'POST /api/tasks/:id/run', 'POST /api/tasks/:id/stop', 'POST /api/tasks/:id/repeat', 'POST /api/tasks/:id/archive', 'POST /api/tasks/:id/vote', 'POST /api/tasks/:id/example',
  'POST /api/tasks/:id/person', 'POST /api/tasks/:id/seen', 'POST /api/tareas/:id/empezar', 'POST /api/tareas/:id/cronometro', 'POST /api/tareas/:id/paso', 'POST /api/tareas/:id/nota', 'POST /api/tareas/:id/bloqueo',
  'POST /api/tareas/lote', 'POST /api/tareas/lote/deshacer', 'POST /api/tareas/orden', 'POST /api/tareas/registro',
  'PATCH /api/tareas/proyectos/:id', 'DELETE /api/tareas/proyectos/:id', 'POST /api/tareas/proyectos/restaurar', 'PATCH /api/tareas/etiquetas/:id', 'DELETE /api/tareas/etiquetas/:id', 'POST /api/tareas/webhooks/:id/encender',
  'POST /api/routines/:id/run', 'DELETE /api/routines/:id', 'POST /api/routines/fabrica',
  'POST /api/chat', 'POST /api/agents/:id/forget', 'PUT /api/claudes/:id', 'POST /api/claudes/:id/probar', 'POST /api/costs/apply',
  'POST /api/sub/send', 'POST /api/sub/ops', 'POST /api/sub/ops/undo', 'POST /api/sub/studio', 'POST /api/sub/abrir', 'POST /api/sub/borrar', 'POST /api/sub/restore', 'POST /api/sub/weekly',
]);

class Falta extends Error {}
const falta = (m) => { throw new Falta(m); };
const ID = /^[A-Za-z0-9_-]{2,60}$/;
const id = (a, k = 'id', que = 'el id') => (ID.test(String(a[k] || '')) ? String(a[k]) : falta(`Falta «${k}»: ${que}.`));
const txt = (a, que, k = 'texto') => (String(a[k] || '').trim() ? String(a[k]).trim() : falta(`Falta «${k}»: ${que}.`));
const una = (x, n = 120) => { const t = String(x ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const solo = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const hora = (ms) => (ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : '');
async function leer(ctx, ruta) {
  const r = await pedirComo(ctx, 'GET', ruta);
  if (r.status >= 400) falta(una(r.j?.error || `la oficina contestó ${r.status}`, 300));
  return r.j;
}
/** Registra una herramienta de este dominio: `LEE[accion](ctx, a)` contesta; `HACE[accion](a, ctx)` → { metodo, ruta, cuerpo?, que, detalle?, hecho? } que va al puente. */
function herramienta({ nombre, titulo, descripcion, propiedades, LEE = {}, HACE = {} }) {
  registrarHerramienta({ dominio: 'mando', nombre, titulo, alcance: 'total', soloLectura: false, destructiva: true, idempotente: false, descripcion,
    esquema: { type: 'object', additionalProperties: false, required: ['accion'], properties: { accion: { type: 'string', enum: [...Object.keys(LEE), ...Object.keys(HACE)] }, ...propiedades,
      ...(Object.keys(HACE).length ? { confirmado: { type: 'boolean', description: 'true solo si contestó «TODAVÍA NO SE HIZO» y el dueño ya dijo que sí.' } } : {}) } },
    soloMira: (a) => !!LEE[a.accion],
    ejecutar: async (ctx, a) => {
      try {
        if (LEE[a.accion]) return await LEE[a.accion](ctx, a);
        const hacer = async () => { const p = await HACE[a.accion](a, ctx); return p.texto !== undefined ? p : llamar(ctx, { ...p, confirmado: a.confirmado }); };
        return await conIdempotencia(ctx.db, { conexionId: ctx.conexion.id, herramienta: nombre + (a.confirmado === true ? ':si' : ''), clave: ctx.claveIdempotencia, ms: ctx.ahoraMs, fn: hacer });
      } catch (e) { if (!(e instanceof Falta)) throw e; return { esError: true, texto: e.message }; }
    },
  });
}

/* ---------- lo que espera al dueño ---------- */
const borradorDe = (t) => String(t.draft || t.result || '');
function saldra(t) {
  const d = borradorDe(t); if (!d) return `Todavía no hay borrador: es tu sí para que empiece. Pedido: ${una(t.text, 600)}`;
  const p = approvals.preview(d), L = [p.channel && `por ${p.channel}`, [...p.to, ...p.phones].length && `a ${[...p.to, ...p.phones].slice(0, 20).join(', ')}`, p.subject && `asunto «${una(p.subject)}»`,
    p.amounts.length && `importes ${p.amounts.slice(0, 6).join(', ')}`, p.attachments.length && `adjuntos ${p.attachments.join(', ')}`].filter(Boolean);
  return L.length ? `Lo que saldrá: ${L.join(' · ')}.` : 'No se ve ningún envío, pago ni publicación en el borrador.';
}
const tarea = async (ctx, i) => (await leer(ctx, `/api/tareas/${i}`)).tarea;
async function preguntaDe(ctx, i) { // el id puede ser el de la pregunta o el del trabajo que la espera
  const t = await tarea(ctx, i); if (t.person && t.state !== 'done') return t;
  for (const d of t.bloqueadaPor || []) { const x = await tarea(ctx, d).catch(() => null); if (x?.person && x.state !== 'done') return x; }
  return null;
}
herramienta({ nombre: 'aprobaciones', titulo: 'Aprobar, devolver y responder',
  descripcion: 'Lo que espera al dueño, para decidirlo desde el chat. «pendientes» lo lista todo: borradores por aprobar, preguntas de los agentes, publicaciones y gastos. «ver» trae el borrador entero. «aprobar» (id, o ids para varias) lo suelta: si era un envío, SALE. '
    + '«devolver» lo regresa al agente con lo que hay que cambiar; «corregir» hace lo mismo con un trabajo ya hecho. «editar» cambia el borrador a mano. «deshacer» frena uno recién aprobado (segundos). «responder» contesta la pregunta de un agente y su trabajo sigue solo. '
    + 'Antes de aprobar, enséñale al dueño qué sale y a quién.',
  propiedades: { id: { type: 'string', maxLength: 60, description: 'El id de la tarea.' }, ids: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 60 }, description: 'aprobar: varias a la vez.' },
    texto: { type: 'string', maxLength: 20000, description: 'devolver/corregir: qué cambiar. editar: el borrador nuevo entero. responder: la respuesta.' }, cursor: { type: 'string', maxLength: 20 } },
  LEE: {
    pendientes: async (ctx) => {
      const [l, cont] = await Promise.all([leer(ctx, '/api/tasks?light=1'), leer(ctx, '/api/contenido').catch(() => null)]), vivas = (l || []).filter((t) => !t.archived);
      const espera = vivas.filter((t) => t.state === 'waiting' && !t.approving), van = vivas.filter((t) => t.approving), ideas = vivas.filter((t) => t.state === 'idea').length;
      const preg = vivas.filter((t) => t.person && t.state !== 'done' && vivas.some((x) => x.state !== 'done' && x.pidioBloqueo?.tarea === t.id));
      const piezas = (cont?.piezas || []).filter((p) => p.estado === 'revision');
      const { results: gastos } = await ctx.db.prepare("select id, familia, resumen, cifra_usd from mcp_solicitudes where estado = 'espera' and vence_at > ? order by creada_at desc limit 20").bind(ctx.ahoraMs).all();
      const B = (t, xs, f, pie = '') => (xs.length ? [`${t} (${xs.length}):`, ...xs.slice(0, 25).map(f), ...(xs.length > 25 ? [`…y ${xs.length - 25} más`] : []), ...(pie ? [pie] : []), ''] : []);
      return { texto: [...B('ESPERAN TU OK', espera, (t) => `- ${t.id} «${una(t.title, 100)}» · ${dequien(t)}${t.draft || t.result ? '' : ' · pide permiso para empezar'}${t.risk?.level ? ` · riesgo ${una(t.risk.level, 10)}` : ''}`),
        ...B('PREGUNTAS DE TUS AGENTES', preg, (t) => `- ${t.id} «${una(t.title, 110)}»: ${una(String(t.text || '').split('\n')[1] || t.text, 300)}`, 'Se contestan con «responder».'),
        ...B('RECIÉN APROBADAS (aún se pueden deshacer)', van, (t) => `- ${t.id} «${una(t.title, 100)}»`),
        ...B('PUBLICACIONES POR APROBAR', piezas, (p) => `- ${p.id} «${una(p.titulo || p.texto, 90)}» · ${p.fecha || 'sin día'} ${p.hora || ''}`, 'Se aprueban con «oficina_total» (POST /api/contenido/piezas/<id>/aprobar).'),
        ...B('GASTOS POR APROBAR', gastos, (g) => `- ${g.id} · ${una(g.resumen, 120)} · US$${(+g.cifra_usd || 0).toFixed(2)}${g.familia === ctx.conexion.id ? '' : ' · la abrió otra conexión: se aprueba en la oficina'}`, 'Los tuyos: «oficina_total» (POST /api/conectar-claude/solicitudes/<id>/aprobar).'),
        ideas ? `Y ${ideas} ${ideas === 1 ? 'idea propuesta' : 'ideas propuestas'} (herramienta «tareas», estado idea).` : ''].join('\n').trim() || 'Nada espera al dueño.' };
    },
    ver: async (ctx, a) => { const t = await tarea(ctx, id(a)), r = entrega(t, t.draft ? 'borrador' : 'resultado', a.cursor); return { ...r, texto: `${a.cursor ? '' : `${dequien(t)} · estado ${t.state}\n${saldra(t)}\n\n`}${r.texto}` }; },
  },
  HACE: {
    aprobar: async (a, ctx) => {
      const ids = [...new Set(a.ids?.length ? a.ids : [id(a)])]; if (ids.some((x) => !ID.test(x))) falta('Un id no es válido.');
      const ts = await Promise.all(ids.map((x) => tarea(ctx, x))), mala = ts.find((t) => t.state !== 'waiting' || t.approving);
      if (mala) falta(`«${una(mala.title)}» (${mala.id}) ${mala.approving ? 'ya está aprobada' : 'no está esperando el OK'}.`);
      const trozo = Math.max(300, Math.floor(6000 / ts.length)), detalle = ts.map((t) => { const b = borradorDe(t); return `■ ${t.id} «${una(t.title)}» · ${dequien(t)}\n${saldra(t)}${b ? `\n${b.slice(0, trozo)}${b.length > trozo ? `\n…(faltan ${b.length - trozo} letras: accion «ver»)` : ''}` : ''}`; }).join('\n\n');
      const huellas = Object.fromEntries(await Promise.all(ts.map(async (t) => [t.id, await huellaDe(t)])));
      const s = (n) => `Se puede deshacer unos segundos (accion «deshacer»)${n ? `, hasta las ${hora(n).slice(11)} UTC` : ''}.`;
      if (ts.length === 1) return { metodo: 'POST', ruta: `/api/tasks/${ids[0]}/approve`, cuerpo: { huella: huellas[ids[0]] }, que: `aprobar «${una(ts[0].title)}»`, detalle, hecho: (j) => `Aprobada: «${una(ts[0].title)}». ${s(j.sendAt)}` };
      return { metodo: 'POST', ruta: '/api/tasks/approve-batch', cuerpo: { ids, huellas }, que: `aprobar ${ids.length} tareas`, detalle,
        hecho: (j) => `Aprobadas ${j.approved} de ${ids.length}.${(j.results || []).filter((x) => !x.ok).map((x) => `\n- ${x.id}: ${una(x.error, 200)}`).join('')}\n${s()}` };
    },
    devolver: (a) => ({ metodo: 'POST', ruta: `/api/tasks/${id(a)}/reject`, cuerpo: { feedback: txt(a, 'qué hay que cambiar') }, que: 'devolver el borrador', hecho: () => 'Devuelta: el agente la rehace con lo que pediste y vuelve a esperar tu OK.' }),
    corregir: (a) => ({ metodo: 'POST', ruta: `/api/tasks/${id(a)}/revise`, cuerpo: { feedback: txt(a, 'qué hay que cambiar') }, que: 'pedir una corrección', hecho: () => 'El agente la está rehaciendo; la corrección queda en sus lecciones.' }),
    editar: (a) => ({ metodo: 'POST', ruta: `/api/tasks/${id(a)}/draft`, cuerpo: { draft: txt(a, 'el borrador nuevo, entero') }, que: 'cambiar el borrador', hecho: () => 'Borrador cambiado. Sigue esperando el OK.' }),
    deshacer: (a) => ({ metodo: 'POST', ruta: `/api/tasks/${id(a)}/undo`, cuerpo: {}, que: 'deshacer la aprobación', hecho: () => 'Deshecho: no sale nada y vuelve a esperar el OK.' }),
    responder: async (a, ctx) => {
      const texto = txt(a, 'la respuesta'); { const largo = sobra(texto, TRABAJO.LETRAS_COMENTARIO, 'La respuesta'); if (largo) falta(largo); }
      const p = await preguntaDe(ctx, id(a)); if (!p) falta('Esa tarea no tiene una pregunta abierta. Para dejarle un comentario: «tareas_cambiar» · comentar.');
      const c = await llamar(ctx, { metodo: 'POST', ruta: `/api/tasks/${p.id}/comment`, cuerpo: { text: texto }, hecho: () => 'ok' }); if (c.esError) return c;
      return { metodo: 'POST', ruta: `/api/tareas/${p.id}/estado`, cuerpo: { a: 'done' }, que: 'contestar la pregunta', hecho: () => `Contestada «${una(p.title)}». El trabajo que la esperaba sigue solo, con tu respuesta.` };
    },
  } });

/* ---------- las tareas ---------- */
const T = (a) => `/api/tasks/${id(a)}`, TA = (a) => `/api/tareas/${id(a)}`;
const campos = (a) => solo({ title: a.titulo, text: a.texto, agent: a.agente, model: a.modelo, effort: a.esfuerzo, at: a.at === '' ? null : a.at, prioridad: a.prioridad, limite: a.limite === '' ? null : a.limite, proyecto: a.proyecto === '' ? null : a.proyecto, etiquetas: a.etiquetas,
  bloqueadaPor: a.espera_a, needsOk: a.sin_ok === undefined ? undefined : !a.sin_ok });
herramienta({ nombre: 'tareas_total', titulo: 'Manejar cualquier tarea',
  descripcion: 'Todo lo que se hace con una tarea en la oficina y «tareas_cambiar» no cubre. crear (dept y texto; sin_ok: true la deja trabajar sin pedir el OK) · cambiar (texto, agente, modelo, hora, límite, proyecto…) · correr (ya) · detener · repetir · cerrar (la das por hecha) · a_ideas · '
    + 'pedir_idea (la pone en la cola) · archivar · sacar_del_archivo · borrar · valorar (voto up o down, y el porqué en texto) · ejemplo (enseña al agente) · a_persona (persona; vacía la devuelve) · empezar · soltar · cronometro (activo) · paso (texto, activo) · nota · bloquear (espera_a) · '
    + 'varias (ids, cambio y valor) · ordenar (ids en el orden que quieres, id = la que mueves) · registrar (algo ya hecho: dept y texto).',
  propiedades: { id: { type: 'string', maxLength: 60 }, ids: { type: 'array', maxItems: 200, items: { type: 'string', maxLength: 60 } }, dept: { type: 'string', enum: ['emails', 'ops', 'sales', 'marketing', 'delivery', 'fin'] }, titulo: { type: 'string', maxLength: 90 }, texto: { type: 'string', maxLength: 8000 },
    agente: { type: 'string', maxLength: 30 }, persona: { type: 'string', maxLength: 80 }, modelo: { type: 'string', maxLength: 40, description: 'sonnet, opus, fable o spark.' }, esfuerzo: { type: 'string', enum: ['', 'low', 'medium', 'high', 'xhigh', 'max'] },
    at: { type: 'string', maxLength: 30, description: 'Cuándo arranca: AAAA-MM-DDTHH:MM; vacío, ya.' }, limite: { type: 'string', maxLength: 16 }, prioridad: { type: 'string', enum: ['alta', 'media', 'baja'] }, proyecto: { type: 'string', maxLength: 50 }, etiquetas: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 50 } },
    espera_a: { type: 'array', maxItems: 10, items: { type: 'string', maxLength: 60 } }, sin_ok: { type: 'boolean' }, equipo: { type: 'boolean' }, voto: { type: 'string', enum: ['up', 'down'] }, activo: { type: 'boolean' },
    cambio: { type: 'string', enum: ['prioridad', 'etiquetar', 'quitar_etiqueta', 'proyecto', 'limite', 'archivar', 'pedir'] }, valor: { type: 'string', maxLength: 60 } },
  HACE: {
    crear: (a) => ({ metodo: 'POST', ruta: '/api/tasks', cuerpo: { dept: a.dept || falta('Falta «dept».'), ...campos(a), text: txt(a, 'qué hay que hacer'), ...(a.equipo ? { team: true } : {}) }, que: `crear una tarea${a.sin_ok ? ' que NO pide el OK antes de enviar o publicar' : ''}`, detalle: una(a.texto, 1500),
      hecho: (j) => `Creada: ${j.id} «${una(j.title)}» para ${j.agent} (${j.dept}).` }),
    cambiar: async (a, ctx) => {
      const c = campos(a), t = await tarea(ctx, id(a)); if (!Object.keys(c).length) falta('Di qué cambiar.');
      const mia = Object.keys(c).every((k) => ['prioridad', 'limite', 'proyecto', 'etiquetas', 'bloqueadaPor'].includes(k)); // organizar vale en cualquier estado; lo demás, solo antes de empezar
      return { metodo: mia ? 'POST' : 'PATCH', ruta: mia ? `${TA(a)}/organizar` : T(a), cuerpo: c, que: `cambiar «${una(t.title)}»`, detalle: Object.keys(c).join(', '), hecho: () => `Cambiada «${una(t.title)}»: ${Object.keys(c).join(', ')}.` };
    },
    correr: (a) => ({ metodo: 'POST', ruta: `${T(a)}/run`, cuerpo: {}, hecho: (j) => (j?.esperaSi ? 'No se relanzó: otro hilo pudo haberlo enviado. Espera un sí nuevo del dueño.' : 'En la cola: arranca en cuanto el agente esté libre.') }),
    detener: (a) => ({ metodo: 'POST', ruta: `${T(a)}/stop`, cuerpo: {}, hecho: () => 'Detenida. Si la hacía un hilo de Claude, ciérralo allá: lo que entregue ya no cuenta.' }),
    repetir: (a) => ({ metodo: 'POST', ruta: `${T(a)}/repeat`, cuerpo: {}, hecho: (j) => dichoAlReintentar(j, una(j.title)) || `Creada otra igual${j.id || j.task?.id ? `: ${j.id || j.task.id}` : ''}.` }),
    cerrar: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/estado`, cuerpo: { a: 'done' }, hecho: () => 'Marcada como hecha. No se envió nada.' }),
    a_ideas: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/estado`, cuerpo: { a: 'idea' }, hecho: () => 'Volvió a ideas.' }),
    pedir_idea: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/estado`, cuerpo: { a: 'next' }, hecho: () => 'Pedida: está en la cola.' }),
    archivar: (a) => ({ metodo: 'POST', ruta: `${T(a)}/archive`, cuerpo: { archived: true }, hecho: () => 'Archivada (accion «sacar_del_archivo» la devuelve).' }),
    sacar_del_archivo: (a) => ({ metodo: 'POST', ruta: `${T(a)}/archive`, cuerpo: { archived: false }, hecho: () => 'De vuelta en las listas.' }),
    borrar: async (a, ctx) => ({ metodo: 'DELETE', ruta: T(a), que: `borrar para siempre «${una((await tarea(ctx, id(a))).title)}»`, detalle: 'No tiene vuelta. «archivar» la quita de la vista y la conserva.', hecho: () => 'Borrada.' }),
    valorar: (a) => ({ metodo: 'POST', ruta: `${T(a)}/vote`, cuerpo: solo({ vote: a.voto || null, reason: a.texto }), hecho: () => (a.voto === 'down' && a.texto ? 'Anotado, y el agente lo aprende.' : 'Anotado.') }),
    ejemplo: (a) => ({ metodo: 'POST', ruta: `${T(a)}/example`, cuerpo: {}, hecho: (j) => una(j.text, 300) || 'Guardada como ejemplo.' }),
    a_persona: (a) => ({ metodo: 'POST', ruta: `${T(a)}/person`, cuerpo: solo({ person: a.persona || '', why: a.texto }), hecho: (j) => (j.person ? `Ahora la tiene ${una(j.person, 60)}.` : 'Devuelta a los agentes.') }),
    empezar: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/empezar`, cuerpo: { empezar: true }, hecho: () => 'Empezada.' }),
    soltar: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/empezar`, cuerpo: { empezar: false }, hecho: () => 'Ya no está «haciendo».' }),
    cronometro: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/cronometro`, cuerpo: { accion: a.activo === false ? 'parar' : 'iniciar' }, hecho: () => (a.activo === false ? 'Cronómetro parado.' : 'Cronómetro en marcha.') }),
    paso: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/paso`, cuerpo: { paso: txt(a, 'el paso, como está escrito'), hecho: a.activo !== false }, hecho: () => (a.activo === false ? 'Paso desmarcado.' : 'Paso marcado.') }),
    nota: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/nota`, cuerpo: { texto: txt(a, 'la nota') }, hecho: () => 'Anotada en su bitácora.' }),
    bloquear: (a) => ({ metodo: 'POST', ruta: `${TA(a)}/bloqueo`, cuerpo: { tarea: a.espera_a?.[0] || falta('Falta «espera_a»: el id de la tarea que tiene que terminar antes.'), porque: a.texto || 'Tiene que terminar otra antes.' }, hecho: () => 'Espera a la otra y luego sigue sola.' }),
    varias: (a) => ({ metodo: 'POST', ruta: '/api/tareas/lote', cuerpo: { ids: a.ids?.length ? a.ids : falta('Faltan «ids».'), accion: a.cambio || falta('Falta «cambio».'), valor: a.valor === '' || a.valor === undefined ? null : a.valor }, que: `${a.cambio} en ${a.ids?.length} tareas`, hecho: (j) => `Cambiadas ${j.hechas?.length || 0}; sin cambiar ${j.saltadas?.length || 0}.` }),
    ordenar: (a) => ({ metodo: 'POST', ruta: '/api/tareas/orden', cuerpo: { id: id(a), ids: a.ids || [] }, hecho: () => 'Orden cambiado.' }),
    registrar: (a) => ({ metodo: 'POST', ruta: '/api/tareas/registro', cuerpo: solo({ dept: a.dept, titulo: a.titulo, texto: txt(a, 'qué se hizo'), proyecto: a.proyecto }), hecho: (j) => `Registrado: ${j.tarea?.id}.` }),
  } });

/* ---------- proyectos, etiquetas y rutinas ---------- */
herramienta({ nombre: 'rutinas_total', titulo: 'Rutinas, proyectos y etiquetas',
  descripcion: 'Lo que «rutinas_cambiar» y «tareas_cambiar» no cubren. RUTINAS: correr (ahora) · cambiar (texto, titulo, agente, modelo, esfuerzo, sin_ok, equipo) · borrar · de_fabrica (cuáles faltan) · poner_de_fabrica. PROYECTOS: proyecto_cambiar (datos: nombre, objetivo, limite, estado, color) · '
    + 'proyecto_borrar (sus tareas se quedan). ETIQUETAS: etiqueta_cambiar (datos: nombre, color) · etiqueta_borrar. Los avisos a otros sistemas: webhooks · webhook_encender. Los ids salen de «rutinas» y de «tareas» · proyectos.',
  propiedades: { id: { type: 'string', maxLength: 60 }, titulo: { type: 'string', maxLength: 90 }, texto: { type: 'string', maxLength: 4000 }, agente: { type: 'string', maxLength: 30 }, modelo: { type: 'string', maxLength: 40 }, esfuerzo: { type: 'string', enum: ['', 'low', 'medium', 'high', 'xhigh', 'max'] },
    sin_ok: { type: 'boolean', description: 'true: envía o publica sin pedir el OK.' }, equipo: { type: 'boolean' }, datos: { type: 'object', additionalProperties: true } },
  LEE: {
    de_fabrica: async (ctx) => { const r = await leer(ctx, '/api/routines/fabrica'); return { texto: r.faltan?.length ? `Faltan ${r.faltan.length}:\n${r.faltan.map((x) => `- ${x.id} «${una(x.title)}» · ${x.agent}`).join('\n')}` : 'No falta ninguna rutina de fábrica.' }; },
    webhooks: async (ctx) => { const r = await leer(ctx, '/api/tareas/webhooks'); return { texto: r.destinos?.length ? r.destinos.map((d) => `- ${d.id}${r.apagados?.[d.id] ? ' (apagado por fallos)' : ''}`).join('\n') : 'No hay avisos a otros sistemas.' }; },
  },
  HACE: {
    correr: (a) => ({ metodo: 'POST', ruta: `/api/routines/${id(a)}/run`, cuerpo: {}, hecho: (j) => `En marcha: ${j.task?.id || ''} «${una(j.task?.title)}».` }),
    cambiar: (a) => { const c = solo({ title: a.titulo, text: a.texto, agent: a.agente, model: a.modelo, effort: a.esfuerzo, team: a.equipo, needsOk: a.sin_ok === undefined ? undefined : !a.sin_ok }); if (!Object.keys(c).length) falta('Di qué cambiar.');
      return { metodo: 'PATCH', ruta: `/api/routines/${id(a)}`, cuerpo: c, que: `cambiar la rutina «${a.id}»${a.sin_ok ? ' para que NO pida el OK antes de enviar o publicar' : ''}`, hecho: () => 'Rutina cambiada.' }; },
    borrar: (a) => ({ metodo: 'DELETE', ruta: `/api/routines/${id(a)}`, que: `borrar la rutina «${a.id}»`, detalle: 'No tiene vuelta. Pausarla («rutinas_cambiar») la conserva.', hecho: () => 'Rutina borrada.' }),
    poner_de_fabrica: () => ({ metodo: 'POST', ruta: '/api/routines/fabrica', cuerpo: {}, hecho: (j) => `Añadidas: ${(j['añadidas'] || []).join(', ') || 'ninguna'}.` }),
    proyecto_cambiar: (a) => ({ metodo: 'PATCH', ruta: `/api/tareas/proyectos/${id(a)}`, cuerpo: a.datos || falta('Faltan «datos».'), hecho: () => 'Proyecto cambiado.' }),
    proyecto_borrar: (a) => ({ metodo: 'DELETE', ruta: `/api/tareas/proyectos/${id(a)}`, que: `borrar el proyecto «${a.id}»`, detalle: 'Sus tareas se quedan, sin proyecto.', hecho: () => 'Proyecto borrado; sus tareas siguen.' }),
    etiqueta_cambiar: (a) => ({ metodo: 'PATCH', ruta: `/api/tareas/etiquetas/${id(a)}`, cuerpo: a.datos || falta('Faltan «datos».'), hecho: () => 'Etiqueta cambiada.' }),
    etiqueta_borrar: (a) => ({ metodo: 'DELETE', ruta: `/api/tareas/etiquetas/${id(a)}`, que: `borrar la etiqueta «${a.id}»`, hecho: (j) => `Etiqueta borrada (estaba en ${j.tareas || 0} tareas).` }),
    webhook_encender: (a) => ({ metodo: 'POST', ruta: `/api/tareas/webhooks/${id(a)}/encender`, cuerpo: {}, hecho: () => 'Encendido otra vez.' }),
  } });

/* ---------- los agentes ---------- */
herramienta({ nombre: 'agentes_total', titulo: 'Hablar con un agente y decidir cómo trabaja',
  descripcion: '«hablar» le escribe a un agente y trae su respuesta; si le pides un trabajo, él crea la tarea (manda «historial» para seguir una conversación). «conexiones» dice con qué trabaja cada agente (API, en su ronda o Claude al momento) y qué le falta; «conexion» (id), el detalle y las instrucciones para pegar en su tarea programada. '
    + '«cambiar_conexion»: forma, cuenta, modelos y pedirme_el_si. El token y la dirección los pega una persona en su ficha. «probar» dispara un hilo de prueba. «olvidar» borra una lección (texto exacto, de «agentes» · ver). Instrucciones, nombre y puesto: «agentes_cambiar». Skills: «skills_cambiar».',
  propiedades: { id: { type: 'string', maxLength: 30, description: 'El id del agente.' }, texto: { type: 'string', maxLength: 4000 },
    historial: { type: 'array', maxItems: 8, items: { type: 'object', additionalProperties: false, required: ['de', 'texto'], properties: { de: { type: 'string', enum: ['dueno', 'agente'] }, texto: { type: 'string', maxLength: 1200 } } } },
    forma: { type: 'string', enum: ['api', 'ronda', 'momento'] }, cuenta: { type: 'string', maxLength: 60 }, modelo: { type: 'string', maxLength: 60, description: 'El de sus tareas por API.' }, modelo_chat: { type: 'string', maxLength: 60 }, modelo_claude: { type: 'string', maxLength: 40, description: 'Recordatorio del que usa su tarea programada.' },
    pedirme_el_si: { type: 'boolean' } },
  LEE: {
    conexiones: async (ctx) => { const r = await leer(ctx, '/api/claudes'); return { texto: [r.activo ? '' : 'APAGADO: «Cada agente con su Claude» lo enciende una persona en Ajustes → Funciones nuevas. Mientras, todos trabajan por API.', ...r.agentes.map((x) => `- ${x.id} · ${una(x.nombre, 40)} · ${x.formaNombre}${x.cuenta ? ` · ${una(x.cuenta, 60)}` : ''}${x.listo ? '' : ` · ${una(x.falta, 160)}`}`)].filter(Boolean).join('\n') }; },
    conexion: async (ctx, a) => { const r = await leer(ctx, `/api/claudes/${id(a)}`), f = r.ficha; return { texto: [`${f.id} · ${f.nombre} · ${f.formaNombre}`, `Cuenta: ${f.cuenta || '—'} · token: ${f.hayToken ? 'puesto' : 'falta'} · pedirme el sí: ${f.pideSi === false ? 'no' : 'sí'}`, `Modelo de sus tareas por API: ${f.modelo || 'el de siempre'}`, f.listo ? 'Listo para trabajar.' : `Falta: ${f.falta}`, '', 'INSTRUCCIONES PARA SU TAREA PROGRAMADA (para copiar):', r.instrucciones].join('\n') }; },
  },
  HACE: {
    hablar: (a) => ({ metodo: 'POST', ruta: '/api/chat', cuerpo: { agent: id(a), text: txt(a, 'qué le dices'), history: (a.historial || []).map((m) => ({ who: m.de === 'agente' ? 'agent' : 'user', text: m.texto })) }, hecho: (j) => String(j.reply || '(no contestó nada)') }),
    cambiar_conexion: (a) => { const c = solo({ forma: a.forma, cuenta: a.cuenta, modelo: a.modelo, modeloChat: a.modelo_chat, modeloClaude: a.modelo_claude, pideSi: a.pedirme_el_si }); if (!Object.keys(c).length) falta('Di qué cambiar.');
      return { metodo: 'PUT', ruta: `/api/claudes/${id(a)}`, cuerpo: c, que: `cambiar cómo trabaja ${a.id}: ${JSON.stringify(c)}`, detalle: a.pedirme_el_si === false ? 'Con «pedirme el sí» apagado, ese agente envía, publica o borra sin preguntar.' : undefined, hecho: (j) => `Guardado. ${j.ficha?.listo ? 'Listo para trabajar.' : `Falta: ${una(j.ficha?.falta, 200)}`}` }; },
    probar: (a) => ({ metodo: 'POST', ruta: `/api/claudes/${id(a)}/probar`, cuerpo: {}, que: `abrir un hilo de prueba en el Claude de ${a.id}`, detalle: 'Gasta un poco de esa membresía.', hecho: (j) => `Hilo de prueba abierto${j.url ? `: ${j.url}` : ''}. Mira en un momento con «conexion».` }),
    olvidar: (a) => ({ metodo: 'POST', ruta: `/api/agents/${id(a)}/forget`, cuerpo: { line: txt(a, 'la lección, tal cual') }, que: `que ${a.id} olvide una lección`, detalle: una(a.texto, 500), hecho: () => 'Olvidada.' }),
  } });

/* ---------- Dimitri ---------- */
const mensajes = async (ctx) => (await leer(ctx, '/api/sub')).messages || [];
const creativos = (m) => m.studio?.creatives || [];
const abierta = (m) => (m.plan?.tasks || []).some((t) => t.state === 'proposed') || (m.ops || []).some((o) => ['proposed', 'confirmar'].includes(o.state)) || creativos(m).some((c) => c.state === 'proposed');
const lineaCreativo = (c) => `  [${c.i}] ${c.state === 'proposed' ? '' : `(${c.state}) `}${c.kind || 'image'} «${una(c.title)}» · ${una(c.modelName || c.model, 40)}${c.n > 1 ? ` · ${c.n}` : ''} · US$${(+c.cost || 0).toFixed(2)}`;
async function propuesta(ctx, a) {
  const l = await mensajes(ctx), m = a.mensaje ? l.find((x) => x.id === a.mensaje) : [...l].reverse().find(abierta);
  return m || falta(a.mensaje ? 'Ese mensaje no está en la conversación de ahora.' : 'Dimitri no tiene ninguna propuesta abierta. Pídesela con «hablar_con_dimitri».');
}
const lineasPlan = (m) => (m.plan?.tasks || []).map((t) => `  [${t.i}] ${t.state === 'proposed' ? '' : `(${t.state}) `}${t.persona || t.agente || t.dept}: «${una(t.title)}» — ${una(t.instruction, 300)}${t.at ? ` · arranca ${hora(t.at)} UTC` : ''}`);
const lineasOps = (m) => (m.ops || []).map((o) => `  [${o.k}] ${o.state === 'proposed' ? '' : `(${o.state}) `}${o.type}: ${una(o.desc || JSON.stringify(solo({ id: o.id, titulo: o.titulo || o.title, texto: o.texto || o.text, at: o.at, cuando: o.when })), 260)}`);
herramienta({ nombre: 'dimitri_total', titulo: 'Decidir lo que propone Dimitri',
  descripcion: 'Los botones de la tarjeta de Dimitri. «propuesta» enseña la última abierta (tareas y cambios, numerados). «enviar_plan» manda las tareas a sus agentes; «hacer_cambios» aplica los del calendario y la oficina; «sin» deja fuera los números que digas. «deshacer_cambio» (numero; vale 30 segundos). '
    + '«generar» hace los creativos que propuso (gasta). «resumen» escribe el de la semana. «abrir», «recuperar» y «borrar» son para una conversación guardada (conversacion). Para hablarle: «hablar_con_dimitri»; el historial: «dimitri_chats».',
  propiedades: { mensaje: { type: 'string', maxLength: 60, description: 'El id del mensaje de la propuesta (sin él, la última abierta).' }, sin: { type: 'array', maxItems: 30, items: { type: 'integer', minimum: 0, maximum: 60 } }, numero: { type: 'integer', minimum: 0, maximum: 60 }, conversacion: { type: 'string', maxLength: 30 } },
  LEE: { propuesta: async (ctx, a) => { const m = await propuesta(ctx, a), p = lineasPlan(m), o = lineasOps(m), c = creativos(m).map(lineaCreativo);
    return { texto: [`Mensaje ${m.id} · ${hora(m.at)} UTC`, una(m.text, 1500), ...(p.length ? ['TAREAS («enviar_plan»):', ...p] : []), ...(o.length ? ['CAMBIOS («hacer_cambios»):', ...o] : []), ...(c.length ? ['CREATIVOS («generar», gasta):', ...c] : [])].join('\n') }; } },
  HACE: {
    enviar_plan: async (a, ctx) => { const m = await propuesta(ctx, a), ts = (m.plan?.tasks || []).filter((t) => t.state === 'proposed'); if (!ts.length) falta('Esa propuesta no tiene tareas por enviar.');
      return { metodo: 'POST', ruta: '/api/sub/send', cuerpo: { msg: m.id, items: ts.map((t) => ({ i: t.i, include: !(a.sin || []).includes(t.i) })) }, que: 'enviar el plan de Dimitri', detalle: lineasPlan(m).join('\n'),
        hecho: (j) => [`Enviadas ${j.tasks?.length || 0} tareas:`, ...(j.tasks || []).map((t) => `- ${t.id} «${una(t.title)}» · ${dequien(t)}`), ...(j.message?.plan?.tasks || []).filter((t) => t.error).map((t) => `- [${t.i}] no se pudo: ${una(t.error, 200)}`)].join('\n') }; },
    hacer_cambios: async (a, ctx) => { const m = await propuesta(ctx, a), os = (m.ops || []).filter((o) => o.state === 'proposed'); if (!os.length) falta('Esa propuesta no tiene cambios por hacer.');
      return { metodo: 'POST', ruta: '/api/sub/ops', cuerpo: { msg: m.id, items: os.map((o) => ({ k: o.k, include: !(a.sin || []).includes(o.k) })) }, que: 'hacer los cambios que propuso Dimitri', detalle: lineasOps({ ops: os.filter((o) => !(a.sin || []).includes(o.k)) }).join('\n'),
        hecho: (j) => [...(j.message?.ops || []).map((o) => `- [${o.k}] ${o.type}: ${{ done: 'hecho', skipped: 'fuera', failed: `no se pudo (${una(o.error, 200)})`, confirmar: 'gasta dinero: falta el segundo sí, en Anuncios o con «oficina_total»' }[o.state] || o.state}`), 'Para volver atrás: «deshacer_cambio» en los próximos 30 segundos.'].join('\n') }; },
    deshacer_cambio: async (a, ctx) => { const l = await mensajes(ctx), m = a.mensaje ? l.find((x) => x.id === a.mensaje) : [...l].reverse().find((x) => (x.ops || []).some((o) => o.k === a.numero && o.state === 'done')); if (!m || a.numero === undefined) falta('Falta «numero» de un cambio ya hecho.');
      return { metodo: 'POST', ruta: '/api/sub/ops/undo', cuerpo: { msg: m.id, k: a.numero }, hecho: () => 'Deshecho.' }; },
    generar: async (a, ctx) => { const m = await propuesta(ctx, a), cs = creativos(m).filter((c) => c.state === 'proposed'); if (!cs.length) falta('Esa propuesta no tiene creativos por generar.');
      const van = cs.filter((c) => !(a.sin || []).includes(c.i)), usd = van.reduce((n, c) => n + (+c.cost || 0), 0);
      return { metodo: 'POST', ruta: '/api/sub/studio', cuerpo: { msg: m.id, items: cs.map((c) => ({ i: c.i, include: van.includes(c) })) }, que: `generar ${van.length} ${van.length === 1 ? 'creativo' : 'creativos'} (unos US$${usd.toFixed(2)})`, detalle: van.map(lineaCreativo).join('\n'),
        hecho: (j) => (j.messages || []).map((x) => una(x.text, 600)).join('\n') || 'Mandados al Estudio.' }; },
    resumen: () => ({ metodo: 'POST', ruta: '/api/sub/weekly', cuerpo: {}, hecho: (j) => String(j.text || 'Hecho: está en tu chat con Dimitri.') }),
    abrir: (a) => ({ metodo: 'POST', ruta: '/api/sub/abrir', cuerpo: { id: id(a, 'conversacion', 'el id de «dimitri_chats» · listar') }, hecho: () => 'Abierta: es la conversación de ahora.' }),
    recuperar: (a) => ({ metodo: 'POST', ruta: '/api/sub/restore', cuerpo: { id: id(a, 'conversacion', 'el id de la conversación') }, hecho: () => 'Recuperada.' }),
    borrar: (a) => ({ metodo: 'POST', ruta: '/api/sub/borrar', cuerpo: { id: id(a, 'conversacion', 'el id de «dimitri_chats» · listar') }, que: 'borrar para siempre esa conversación con Dimitri', hecho: () => 'Borrada.' }),
  } });
