// El mando por el chat (dominios/mando.js): aprobar, devolver, contestar a un agente y manejar tareas, rutinas, agentes y a Dimitri desde una IA con «Acceso total». Contra el Worker real de lib/rutas.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { mundo } from './mcp-ayudas.mjs';
import { crearFetch } from './agentes-ayudas.mjs';
import { herramientasDe } from '../worker/lib/mcp/registro.js';
import { clasificar } from '../worker/lib/mcp/total/reglas.js';
import { guardarDoc } from '../worker/lib/almacen.js';
import { cargarTareas, conSesion } from '../worker/lib/tareas/sesion.js';
import { altaTareaDb } from '../worker/modulos/tareas.js';
import { prepararTrabajo } from '../worker/lib/agentes/entrega-ia.js';
import * as chat from '../worker/lib/dimitri/chat.js';
import * as sub from '../../sub-core.mjs';

const O = { skip: SALTAR };
async function oficina({ alcance = 'total', env = {} } = {}) {
  const m = await mundo({ extraEnv: { ANTHROPIC_API_KEY: 'k', AO_CLAVE_CIFRADO: 'c'.repeat(40), ...env } }), tok = (await m.conectar({ alcance, nombre: 'Claude' })).tokens.access_token;
  const o = { m, tok };
  o.usar = async (h, a) => { const r = await m.llamar(tok, h, a); return { mal: r.j.result?.isError === true || !!r.j.error, t: r.j.result?.content?.[0]?.text || JSON.stringify(r.j.error) }; };
  o.si = async (h, a) => { const p = await o.usar(h, a); assert.match(p.t, /TODAVÍA NO SE HIZO/, `${h} ${a.accion}: ${p.t}`); const r = await o.usar(h, { ...a, confirmado: true }); assert.equal(r.mal, false, r.t); return { pide: p.t, ...r }; };
  o.va = async (h, a) => { const r = await o.usar(h, a); assert.equal(r.mal, false, `${h} ${a.accion}: ${r.t}`); assert.doesNotMatch(r.t, /TODAVÍA NO/, `${h} ${a.accion} no debería preguntar`); return r.t; };
  o.lista = () => cargarTareas(m.d1); o.ver = async (id) => (await o.lista()).find((t) => t.id === id);
  o.tarea = (c = {}) => altaTareaDb(m.env, { dept: 'marketing', agent: 'gfx', title: 'Correo a Ana', text: 'Escríbele a Ana.', by: 'you', ...c }, { por: 'dueno' });
  o.poner = (id, c) => conSesion(m.d1, {}, async (s) => { s.alm.cambiar(id, (t) => { Object.assign(t, c); }, { por: 'oficina' }); });
  o.espera = async (draft = 'Para: ana@cliente.test\nAsunto: Tu pedido\n\nHola Ana, llega el viernes.', c = {}) => { const t = await o.tarea({ needsOk: true, ...c }); await o.poner(t.id, { state: 'waiting', draft, result: draft }); return t.id; };
  return o;
}

test('QUIÉN: solo las ve y las usa una conexión con «Acceso total»', O, async () => {
  const o = await oficina({ alcance: 'gasto' }), id = await o.espera(), l = (await o.m.rpc(o.tok, 'tools/list')).j.result.tools.map((t) => t.name);
  for (const h of herramientasDe('mando')) { assert.equal(h.alcance, 'total', h.nombre); assert.ok(!l.includes(h.nombre), h.nombre); }
  assert.equal((await o.usar('aprobaciones', { accion: 'aprobar', id })).mal, true); assert.ok(!(await o.ver(id)).approving);
});

test('APROBAR: enseña qué sale y a quién, no hace nada sin el sí, y el sí es de ESE borrador', O, async () => {
  const o = await oficina(), id = await o.espera(), l = await o.va('aprobaciones', { accion: 'pendientes' }); assert.match(l, new RegExp(`ESPERAN TU OK[\\s\\S]*${id}`));
  assert.match(await o.va('aprobaciones', { accion: 'ver', id }), /ana@cliente\.test[\s\S]*Hola Ana/);
  const p = await o.usar('aprobaciones', { accion: 'aprobar', id, confirmado: true }); assert.match(p.t, /TODAVÍA NO/); assert.match(p.t, /Lo que saldrá: por Correo · a ana@cliente\.test/); assert.match(p.t, /llega el viernes/); assert.ok(!(await o.ver(id)).approving);
  await o.poner(id, { draft: 'Para: otro@cliente.test\nAsunto: Otro\n\nOtra cosa.' });
  const q = await o.usar('aprobaciones', { accion: 'aprobar', id, confirmado: true }); assert.match(q.t, /TODAVÍA NO/, 'el borrador cambió: el sí de antes no vale'); assert.match(q.t, /otro@cliente\.test/); assert.ok(!(await o.ver(id)).approving);
  const r = await o.usar('aprobaciones', { accion: 'aprobar', id, confirmado: true }); assert.equal(r.mal, false, r.t); assert.match(r.t, /Aprobada/); assert.ok((await o.ver(id)).approving);
  assert.match(await o.va('aprobaciones', { accion: 'deshacer', id }), /Deshecho/); assert.ok(!(await o.ver(id)).approving);
  assert.equal((await o.usar('aprobaciones', { accion: 'aprobar', id: 'noexiste1' })).mal, true);
});

test('VARIAS A LA VEZ: cada una con su borrador; una que cambió no sale', O, async () => {
  const o = await oficina(), a = await o.espera(), b = await o.espera('Para: beto@cliente.test\nAsunto: B\n\nHola Beto.');
  const r = await o.si('aprobaciones', { accion: 'aprobar', ids: [a, b] }); assert.match(r.pide, /ana@cliente[\s\S]*beto@cliente/); assert.match(r.t, /Aprobadas 2 de 2/);
  const c = await o.espera(), j = await o.m.admin('POST', '/api/tasks/approve-batch', { ids: [c], huellas: { [c]: 'otra' } }); assert.equal(j.j.approved, 0); assert.ok(!(await o.ver(c)).approving);
});

test('DEVOLVER, CORREGIR y EDITAR van directo: no sale nada', O, async () => {
  const o = await oficina(), id = await o.espera(); await o.va('aprobaciones', { accion: 'editar', id, texto: 'Borrador nuevo' }); assert.equal((await o.ver(id)).draft, 'Borrador nuevo');
  await o.va('aprobaciones', { accion: 'devolver', id, texto: 'Más corto' }); let t = await o.ver(id); assert.equal(t.state, 'doing'); assert.equal(t.corrida.feedback, 'Más corto');
  const h = (await o.tarea()).id; await o.poner(h, { state: 'done', result: 'Listo' }); await o.va('aprobaciones', { accion: 'corregir', id: h, texto: 'Con precios' }); t = await o.ver(h); assert.equal(t.corrida.feedback, 'Con precios');
  assert.equal((await o.usar('aprobaciones', { accion: 'devolver', id: h })).mal, true, 'sin decir qué cambiar, no');
});

test('RESPONDER: la respuesta cierra la pregunta y el agente la LEE al seguir', O, async () => {
  const o = await oficina(), id = (await o.tarea({ title: 'Folleto', text: 'Haz el folleto' })).id; await o.poner(id, { state: 'doing', startedAt: Date.now(), tomadaPor: 'agente:gfx' });
  assert.equal((await o.m.admin('POST', `/api/tareas/${id}/bloqueo`, { porque: '¿Qué precio pongo?', por: 'agente', agente: 'gfx' })).status, 200); await o.poner(id, { state: 'next' });
  assert.match(await o.va('aprobaciones', { accion: 'pendientes' }), /PREGUNTAS DE TUS AGENTES[\s\S]*Qué precio pongo/);
  await o.va('aprobaciones', { accion: 'responder', id, texto: 'Pon 1.250 dólares' });
  const q = (await o.lista()).find((t) => t.person); assert.equal(q.state, 'done');
  const p = await prepararTrabajo({ env: o.m.env, db: o.m.d1, id, ahora: Date.now() }); assert.match(p.usuario, /What people answered[\s\S]*El dueño: Pon 1\.250 dólares/);
  assert.equal((await o.usar('aprobaciones', { accion: 'responder', id, texto: 'otra' })).mal, true, 'ya no hay pregunta abierta');
});

test('TAREAS: el resto de los botones; borrar y soltar sin OK preguntan', O, async () => {
  const o = await oficina(), h = (a) => o.va('tareas_total', a);
  const id = /Creada: (\S+)/.exec(await h({ accion: 'crear', dept: 'marketing', agente: 'gfx', texto: 'Una portada' }))[1];
  await h({ accion: 'cambiar', id, prioridad: 'alta', limite: '2031-02-01' }); assert.equal((await o.ver(id)).prioridad, 'alta'); await h({ accion: 'cambiar', id, titulo: 'Portada azul' }); assert.equal((await o.ver(id)).title, 'Portada azul');
  await h({ accion: 'a_ideas', id }); assert.equal((await o.ver(id)).state, 'idea'); await h({ accion: 'pedir_idea', id }); assert.equal((await o.ver(id)).state, 'next'); await h({ accion: 'correr', id }); await h({ accion: 'nota', id, texto: 'ojo' });
  await o.poner(id, { state: 'doing' }); await h({ accion: 'detener', id }); assert.equal((await o.ver(id)).stopped, true);
  await o.poner(id, { error: undefined, result: 'Hecho' }); await h({ accion: 'valorar', id, voto: 'up' }); assert.equal((await o.ver(id)).vote, 'up'); await h({ accion: 'ejemplo', id }); await h({ accion: 'repetir', id });
  await h({ accion: 'archivar', id }); assert.equal((await o.ver(id)).archived, true); await h({ accion: 'sacar_del_archivo', id }); assert.ok(!(await o.ver(id)).archived);
  const r = await o.si('tareas_total', { accion: 'borrar', id }); assert.match(r.pide, /borrar para siempre «Portada azul»/); assert.equal(await o.ver(id), undefined);
  const s = await o.si('tareas_total', { accion: 'crear', dept: 'marketing', agente: 'gfx', texto: 'Publica la portada', sin_ok: true }); assert.match(s.pide, /NO pide el OK/); assert.equal((await o.ver(/Creada: (\S+)/.exec(s.t)[1])).needsOk, false);
  const x = (await o.tarea()).id, y = (await o.tarea()).id; await h({ accion: 'varias', ids: [x, y], cambio: 'prioridad', valor: 'baja' }); assert.equal((await o.ver(y)).prioridad, 'baja'); await h({ accion: 'bloquear', id: y, espera_a: [x] }); assert.ok((await o.ver(y)).bloqueadaPor.includes(x));
  await h({ accion: 'cerrar', id: x }); assert.equal((await o.ver(x)).state, 'done'); await h({ accion: 'registrar', dept: 'marketing', texto: 'Llamé a la imprenta' });
  assert.equal((await o.usar('tareas_total', { accion: 'correr', id: '../settings' })).mal, true);
});

test('RUTINAS Y PROYECTOS: correr, cambiar, quitar el OK (pregunta) y borrar (pregunta)', O, async () => {
  const o = await oficina(), r = await o.m.admin('POST', '/api/routines', { dept: 'marketing', agent: 'gfx', text: 'Resumen de la semana', when: { kind: 'daily', at: '09:00' }, needsOk: true }); assert.equal(r.status, 200, JSON.stringify(r.j)); const id = r.j.routine?.id || r.j.routines?.[0]?.id;
  await o.va('rutinas_total', { accion: 'correr', id }); assert.ok((await o.lista()).some((t) => t.routine)); await o.va('rutinas_total', { accion: 'cambiar', id, titulo: 'Semana' });
  await o.si('rutinas_total', { accion: 'cambiar', id, sin_ok: true }); await o.si('rutinas_total', { accion: 'borrar', id }); assert.equal((await o.m.admin('GET', '/api/routines')).j.routines.length, 0);
  const p = (await o.m.admin('POST', '/api/tareas/proyectos', { nombre: 'Feria' })).j.proyecto.id; await o.va('rutinas_total', { accion: 'proyecto_cambiar', id: p, datos: { nombre: 'Feria 2031' } }); await o.si('rutinas_total', { accion: 'proyecto_borrar', id: p });
});

test('AGENTES: conversar, y con qué Claude trabaja; el token nunca pasa por el chat', O, async () => {
  const f = crearFetch(), o = await oficina({ env: { __pruebas: { fetch: f.fetchFn } } });
  assert.ok((await o.va('agentes_total', { accion: 'hablar', id: 'gfx', texto: 'Hola, ¿cómo vas?', historial: [{ de: 'dueno', texto: 'Buenas' }] })).length > 1);
  assert.match(await o.va('agentes_total', { accion: 'conexiones' }), /APAGADO[\s\S]*gfx/); await guardarDoc(o.m.d1, 'ajustes', { agentes: { claudes: true } });
  await o.si('agentes_total', { accion: 'cambiar_conexion', id: 'gfx', forma: 'ronda', cuenta: 'Claude 1' }); assert.match(await o.va('agentes_total', { accion: 'conexion', id: 'gfx' }), /En su ronda[\s\S]*Claude 1[\s\S]*INSTRUCCIONES[\s\S]*mi_trabajo/);
  assert.match((await o.si('agentes_total', { accion: 'cambiar_conexion', id: 'gfx', pedirme_el_si: false })).pide, /publicar[\s\S]*sin preguntar/);
  for (const k of ['token', 'direccion', 'quitarToken']) assert.ok(clasificar('PUT', '/api/claudes/gfx', { [k]: 'x' }).veto, k); assert.equal((await o.usar('oficina_total', { accion: 'llamar', metodo: 'PUT', ruta: '/api/claudes/gfx', cuerpo: { token: 'x' }, confirmado: true })).mal, true);
});

test('DIMITRI: ver su propuesta, enviarla sin una pieza y hacer sus cambios', O, async () => {
  const o = await oficina(), uid = o.m.db.prepare("select id from users where rol = 'admin'").get().id, sala = chat.sala(o.m.d1, uid);
  assert.equal((await o.usar('dimitri_total', { accion: 'enviar_plan' })).mal, true, 'sin propuesta');
  const pieza = (i, title) => ({ i, dept: 'marketing', title, instruction: `${title}, por favor`, state: 'proposed' });
  await sala.anexar(sub.message('sub', 'Esto propongo', { mode: 'plan', plan: { tasks: [pieza(0, 'Fotos'), pieza(1, 'Textos')] } }));
  assert.match(await o.va('dimitri_total', { accion: 'propuesta' }), /\[0\] marketing: «Fotos»[\s\S]*\[1\]/);
  assert.match(await o.va('dimitri_total', { accion: 'enviar_plan', sin: [1] }), /Enviadas 1 tareas[\s\S]*Fotos/); assert.deepEqual((await o.lista()).filter((t) => t.by === 'sub').map((t) => t.title), ['Fotos']);
  const id = (await o.tarea()).id; await sala.anexar(sub.message('sub', 'Muevo una', { ops: [{ k: 0, type: 'tarea_cancelar', id, state: 'proposed' }] }));
  const r = await o.si('dimitri_total', { accion: 'hacer_cambios' }); assert.match(r.t, /\[0\] tarea_cancelar: (hecho|no se pudo)/);
});

test('AUDITORÍA: queda qué se hizo y si llevaba el sí; nunca el texto', O, async () => {
  const o = await oficina(), id = await o.espera('CENTINELA para ana@cliente.test'); await o.si('aprobaciones', { accion: 'aprobar', id }); await o.va('aprobaciones', { accion: 'deshacer', id }); await o.va('aprobaciones', { accion: 'devolver', id, texto: 'CENTINELA' });
  const l = o.m.db.prepare("select detalle from auditoria where tipo = 'mcp'").all().map((f) => f.detalle).join('\n'); assert.match(l, /approve[\s\S]*"resultado":"hecha"/); assert.doesNotMatch(l, /CENTINELA/);
});
