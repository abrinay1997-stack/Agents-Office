// Cada agente con su Claude, de punta a punta en el Worker: guardar la ficha, disparar, tomar por el conector, entregar y avisar. Claude es de mentira: ningún hilo se abre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { mundo } from './mcp-ayudas.mjs';
import { guardarDoc } from '../worker/lib/almacen.js';
import { cargarTareas } from '../worker/lib/tareas/sesion.js';
import { altaTareaDb } from '../worker/modulos/tareas.js';
import { cadaMinuto } from '../worker/modulos/agentes.js';
import { podar } from '../worker/lib/mantenimiento.js';

const TRIG = 'trig_01ABCdefGHIjk', TOKEN = 'sk-ant-' + 'oat01-' + 'Z'.repeat(40), URL_ = `https://api.anthropic.com/v1/claude_code/routines/${TRIG}/fire`, HILO = 'https://claude.ai/code/session_01X';
async function oficina({ activo = true, responde = null, env = {} } = {}) {
  const disparos = [], modelo = [];
  const o = { disparos, modelo, responde: responde || (() => new Response(JSON.stringify({ claude_code_session_id: 's', claude_code_session_url: HILO }), { status: 200 })) };
  const fetchFn = async (u, init) => { if (String(u).includes('/claude_code/routines/')) { disparos.push({ url: String(u), init, texto: JSON.parse(init.body).text }); return o.responde(); } modelo.push(String(u)); return new Response('{}', { status: 500 }); };
  const m = o.m = await mundo({ extraEnv: { AO_CLAVE_CIFRADO: 'c'.repeat(40), ANTHROPIC_API_KEY: 'k', AGENTES_MAX_CONSULTAS: '5000', AGENTES_MAX_LLAMADAS: '500', __pruebas: { fetch: fetchFn }, ...env } });
  if (activo) await guardarDoc(m.d1, 'ajustes', { agentes: { claudes: true } });
  o.guardar = (b, id = 'gfx') => m.admin('PUT', `/api/claudes/${id}`, b);
  o.momento = (b = {}) => o.guardar({ forma: 'momento', cuenta: 'Claude 1', direccion: URL_, token: TOKEN, ...b });
  o.tarea = (c = {}) => altaTareaDb(m.env, { dept: 'marketing', agent: 'gfx', title: 'Diseño del viernes', text: 'Hazme un diseño en Canva con el logo grande, TAL CUAL.', by: 'you', ...c }, { por: 'dueno' });
  o.ver = async (id) => (await cargarTareas(m.d1)).find((t) => t.id === id);
  o.minuto = async (ms = 60_000) => { m.avanzar(ms); return cadaMinuto(m.env, { fetchFn, ahora: m.ahora }); };
  o.conectar = async (nombre = 'Claude 1', alcance = 'trabajar') => { const c = await m.conectar({ alcance, nombre }); return (a) => m.llamar(c.tokens.access_token, 'mi_trabajo', { agente: 'gfx', ...a }).then((r) => ({ mal: r.j.result?.isError === true || !!r.j.error, t: r.j.result?.content?.[0]?.text || JSON.stringify(r.j.error) })); };
  return o;
}
const O = { skip: SALTAR };

test('LA FICHA: solo un administrador; el token se cifra y no vuelve a salir por ningún lado', O, async () => {
  const o = await oficina(), { m } = o;
  for (const q of ['editor', 'lectura']) { assert.equal((await m[q]('GET', '/api/claudes')).status, 403); assert.equal((await m[q]('PUT', '/api/claudes/gfx', { forma: 'ronda' })).status, 403); }
  assert.equal((await o.guardar({ forma: 'momento' })).status, 422, 'sin dirección ni token no se puede');
  assert.equal((await o.guardar({ forma: 'ronda' })).status, 422, 'en su ronda hace falta la cuenta');
  const g = await o.momento(); assert.equal(g.status, 200, JSON.stringify(g.j)); assert.equal(g.j.ficha.hayToken, true); assert.equal(g.j.ficha.pideSi, true, 'pedir el sí nace encendido'); assert.equal(g.j.ficha.listo, false); assert.match(g.j.ficha.falta, /Falta conectar «Claude 1»/);
  await o.conectar(); const l = await m.admin('GET', '/api/claudes'); assert.equal(l.j.agentes.length, 30); assert.equal(l.j.agentes.find((a) => a.id === 'gfx').listo, true); assert.match(l.j.proyecto, /mi_trabajo/);
  const todo = JSON.stringify([g.j, l.j, (await m.admin('GET', '/api/claudes/gfx')).j]) + ['docs', 'auditoria', 'agente_claude', 'filas'].map((t) => JSON.stringify(m.db.prepare(`select * from ${t}`).all())).join('');
  assert.ok(!todo.includes(TOKEN) && !todo.includes('ZZZZZZZZ'), 'el token no aparece en claro en respuestas, auditoría ni base');
  assert.equal((await o.guardar({ pideSi: false })).j.ficha.hayToken, true, 'guardar otra cosa conserva el token'); assert.equal((await o.guardar({ forma: 'api', quitarToken: true })).j.ficha.hayToken, false);
});

test('sin la clave de cifrado no se guarda un token; con el interruptor apagado no se guarda nada y todo va por API', O, async () => {
  const a = await oficina({ env: { AO_CLAVE_CIFRADO: '' } }); const r = await a.momento(); assert.equal(r.status, 409); assert.match(r.j.error, /AO_CLAVE_CIFRADO/);
  const b = await oficina(); await b.momento(); await guardarDoc(b.m.d1, 'ajustes', {}); assert.equal((await b.momento()).status, 409);
  const t = await b.tarea({ needsOk: false }); await b.minuto(); await b.minuto(); assert.equal(b.disparos.length, 0); assert.ok(b.modelo.length > 0, 'apagado: la hace el ejecutor de siempre'); assert.ok(!(await b.ver(t.id)).externo);
});

test('EL MODELO: el de sus trabajos por API va a Ajustes → Modelos y el de conversar, a su ficha', O, async () => {
  const o = await oficina(); const r = await o.guardar({ forma: 'api', modelo: 'claude-opus-5-6', modeloChat: 'muse-spark-1.3' });
  assert.equal(r.status, 200); assert.equal(r.j.ficha.modelo, 'claude-opus-5-6'); assert.equal(r.j.ficha.modeloChat, 'muse-spark-1.3');
  assert.equal((await o.m.admin('GET', '/api/modelos')).j.ajustes.agentes.gfx, 'claude-opus-5-6'); assert.equal((await o.guardar({ modelo: 'otro' })).status, 422);
});

test('AL MOMENTO: dispara con el id y nada más, abre un hilo, se toma por el conector con las palabras del dueño, se entrega y avisa', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea();
  await o.minuto(); assert.equal(o.disparos.length, 1); const d = o.disparos[0];
  assert.equal(d.url, URL_); assert.equal(d.init.headers.authorization, `Bearer ${TOKEN}`); assert.equal(d.texto, `tarea ${t.id} · agente gfx`); assert.ok(!d.texto.includes('Canva'));
  let x = await o.ver(t.id); assert.equal(x.state, 'doing'); assert.equal(x.externo.estado, 'llamado'); assert.equal(x.externo.url, HILO); assert.equal(o.modelo.length, 0, 'no gastó API');
  const t2 = await o.tarea({ title: 'Otro' }); await o.minuto(); assert.equal(o.disparos.length, 1, 'un hilo a la vez por agente');
  const p = await yo({ accion: 'tomar', tarea: t.id }); assert.equal(p.mal, false, p.t); assert.match(p.t, /Hazme un diseño en Canva con el logo grande, TAL CUAL\./); assert.match(p.t, /Lo pidió: el dueño/); assert.match(p.t, /NO tienes permiso para enviar/);
  assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /ya lo tomó un hilo/);
  assert.equal((await yo({ accion: 'anotar', tarea: t.id, texto: 'Voy por la mitad' })).mal, false);
  const e = await yo({ accion: 'entregar', tarea: t.id, resultado: 'Listo: https://canva.com/x' }); assert.equal(e.mal, false, e.t);
  x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.ok(!x.error); assert.equal(x.hechaPor, 'Claude 1'); assert.match(x.result, /canva\.com/); assert.ok(x.note, 'queda su nota en el Cerebro');
  assert.ok(o.m.db.prepare("select json from filas where coleccion = 'avisos'").all().some((f) => /terminó «Diseño del viernes»/.test(f.json)), 'y el aviso');
  assert.match((await yo({ accion: 'entregar', tarea: t.id, resultado: 'otra vez' })).t, /no lo tiene este hilo/);
  await o.minuto(); assert.equal(o.disparos.length, 2, 'al entregar sale el siguiente'); assert.match(o.disparos[1].texto, new RegExp(t2.id));
});

test('PEDIRME EL SÍ: lo que envía espera antes de abrir el hilo; con el sí sale con permiso; apagado sale directo', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea({ title: 'Correo', text: 'Envía el correo a Ana con el diseño.' });
  await o.minuto(); let x = await o.ver(t.id); assert.equal(o.disparos.length, 0); assert.equal(x.state, 'waiting'); assert.match(x.draft, /Envía el correo a Ana con el diseño\./);
  assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /espera el sí del dueño/); assert.match((await yo({ accion: 'pendientes' })).t, /no tiene trabajos/);
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/approve`, {})).status, 200);
  await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(t.id).run(); // se acabó la ventana de deshacer
  await o.minuto(); assert.equal(o.disparos.length, 1); x = await o.ver(t.id); assert.ok(x.okClaude); assert.ok(!x.previa);
  const p = await yo({ accion: 'tomar', tarea: t.id }); assert.match(p.t, /TIENES EL SÍ DEL DUEÑO/); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Enviado.' }); assert.ok(!(await o.ver(t.id)).okClaude, 'el sí sirve una vez');
  await o.guardar({ pideSi: false }); const u = await o.tarea({ title: 'Correo 2', text: 'Envía el correo a Luis.' }); await o.minuto(); assert.equal(o.disparos.length, 2); assert.equal((await o.ver(u.id)).state, 'doing');
  assert.match((await yo({ accion: 'tomar', tarea: u.id })).t, /te deja actuar sin preguntarle/);
});

test('lo que quedó preparado vuelve con el sí o con la corrección, sin pasar por la API', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id });
  assert.match((await yo({ accion: 'entregar', tarea: t.id, resultado: 'Borrador del correo', pide_ok: true })).t, /Espera el sí/); assert.equal((await o.ver(t.id)).state, 'waiting');
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/reject`, { feedback: 'Más corto' })).status, 200); await o.minuto();
  assert.equal(o.disparos.length, 2); const p = await yo({ accion: 'tomar', tarea: t.id }); assert.match(p.t, /LO QUE PIDIERON CORREGIR ===\nMás corto/); assert.match(p.t, /Borrador del correo/); assert.equal(o.modelo.length, 0);
});

test('SI CLAUDE DICE QUE NO: el trabajo sigue en la cola, se avisa, no se insiste y nunca pasa a la API; guardar otra vez lo retoma', O, async () => {
  const o = await oficina({ responde: () => new Response('{}', { status: 401 }) }); await o.momento(); const t = await o.tarea();
  await o.minuto(); let x = await o.ver(t.id); assert.equal(x.state, 'next'); assert.ok(!x.externo); await o.minuto(); assert.equal(o.disparos.length, 1); assert.equal(o.modelo.length, 0);
  assert.match((await o.m.admin('GET', '/api/claudes/gfx')).j.ficha.falta, /no reconoce el token/);
  o.responde = () => new Response(JSON.stringify({ claude_code_session_url: 'https://malo.test/x' }), { status: 200 }); await o.momento(); await o.minuto(); x = await o.ver(t.id); assert.equal(x.state, 'doing'); assert.ok(!x.externo.url, 'solo se guarda un enlace de claude.ai');
});

test('429: espera lo que pide Claude y sale solo; un 500 o el silencio NO se repiten', O, async () => {
  const o = await oficina({ responde: () => new Response('{}', { status: 429, headers: { 'retry-after': '600' } }) }); await o.momento(); const t = await o.tarea();
  await o.minuto(); await o.minuto(); assert.equal(o.disparos.length, 1); o.responde = () => new Response('{}', { status: 500 }); await o.minuto(11 * 60_000); assert.equal(o.disparos.length, 2);
  for (let i = 0; i < 3; i++) await o.minuto(); assert.equal(o.disparos.length, 2, 'pudo haber arrancado: no se abre otro'); assert.equal((await o.ver(t.id)).state, 'doing');
  await o.minuto(40 * 60_000); const x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.equal(x.error, true); assert.match(x.result, /no tomó este trabajo/); assert.equal(o.disparos.length, 2);
  await o.m.admin('POST', `/api/tasks/${t.id}/run`, {}); await o.minuto(); assert.equal(o.disparos.length, 3, 'solo el dueño lo intenta otra vez');
});

test('un hilo que se calla a mitad se avisa, y lo que entrega tarde todavía vale; uno detenido no', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id });
  await o.minuto(50 * 60_000); assert.equal((await o.ver(t.id)).state, 'doing', 'todavía trabaja'); await o.minuto(80 * 60_000); assert.match((await o.ver(t.id)).result, /no me ha contestado/);
  const c2 = await o.conectar(); assert.match((await c2({ accion: 'entregar', tarea: t.id, resultado: 'x' })).t, /no lo tiene este hilo/, 'otra conexión no entrega lo ajeno');
});

test('EN SU RONDA: no dispara nada; la conexión lista, toma y entrega; la de otra cuenta o la de solo leer no puede', O, async () => {
  const o = await oficina(), yo = await o.conectar('Grok casa'); assert.equal((await o.guardar({ forma: 'ronda', cuenta: 'grok CASA' })).status, 200); const t = await o.tarea();
  await o.minuto(); assert.equal(o.disparos.length, 0); assert.equal(o.modelo.length, 0); assert.match((await yo({ accion: 'pendientes' })).t, new RegExp(t.id));
  assert.equal((await o.m.admin('GET', '/api/tasks')).j.find((x) => x.id === t.id).queue.why, 'claude');
  const otra = await o.conectar('Claude 2'); assert.match((await otra({ accion: 'tomar', tarea: t.id })).t, /son de la conexión «grok CASA»/); assert.equal((await (await o.conectar('Grok casa', 'lectura'))({ accion: 'pendientes' })).mal, true);
  assert.equal((await yo({ accion: 'tomar', tarea: t.id, agente: 'ada' })).mal, true, 'un agente que va por API no se toca');
  assert.equal((await yo({ accion: 'tomar', tarea: t.id })).mal, false); assert.match((await yo({ accion: 'entregar', tarea: t.id, resultado: 'Hecho' })).t, /Entregado/);
});

test('PREGUNTAR suelta el trabajo; al contestar vuelve con la respuesta', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id });
  const q = await yo({ accion: 'preguntar', tarea: t.id, texto: '¿Qué logo uso?' }); assert.equal(q.mal, false, q.t); await o.minuto(); assert.equal(o.disparos.length, 1, 'espera la respuesta');
  const dep = (await o.ver(t.id)).bloqueadaPor[0]; await o.m.admin('POST', `/api/tasks/${dep}/comment`, { text: 'El blanco.' }); assert.equal((await o.m.admin('POST', `/api/tareas/${dep}/estado`, { a: 'done' })).status, 200);
  await o.minuto(); assert.equal(o.disparos.length, 2); const p = await yo({ accion: 'tomar', tarea: t.id }); assert.match(p.t, /¿Qué logo uso\?\nRespuesta: El blanco\./);
});

test('TOPE DE HILOS y PROBAR AHORA', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await guardarDoc(o.m.d1, 'ajustes', { agentes: { claudes: true }, limites: { hilosDia: 1 } }); await o.momento();
  const r = await o.m.admin('POST', '/api/claudes/gfx/probar', {}); assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(o.disparos[0].texto, 'prueba · agente gfx'); assert.equal(r.j.ficha.prueba.contesto, null);
  assert.equal((await o.m.admin('POST', '/api/claudes/gfx/probar', {})).status, 409, 'no se prueba dos veces seguidas');
  o.m.avanzar(5000); assert.equal((await yo({ accion: 'probar' })).mal, false); assert.ok((await o.m.admin('GET', '/api/claudes/gfx')).j.ficha.prueba.contesto);
  await o.tarea(); await o.minuto(); assert.equal(o.disparos.length, 1, 'la prueba ya usó el hilo de hoy');
});

test('EL PERMISO «TRABAJAR»: ve lo de leer y mi_trabajo, nada más; cortar la conexión lo quita y la poda limpia', O, async () => {
  const o = await oficina(), c = await o.m.conectar({ alcance: 'trabajar', nombre: 'Claude 1' }); const l = (await o.m.rpc(c.tokens.access_token, 'tools/list')).j.result.tools.map((x) => x.name);
  assert.ok(l.includes('mi_trabajo')); for (const n of ['tareas_cambiar', 'hacer', 'generar_imagen', 'oficina_total']) assert.ok(!l.includes(n), n);
  assert.equal((await o.m.admin('GET', '/api/conectar-claude')).j.conexiones[0].alcance, 'trabajar');
  const r = await o.m.token({ grant_type: 'refresh_token', refresh_token: c.tokens.refresh_token, client_id: c.cli }); assert.ok((await o.m.rpc(r.j.access_token, 'tools/list')).j.result.tools.some((x) => x.name === 'mi_trabajo'), 'sigue al renovar');
  o.m.db.prepare("insert into mcp_trabajar (familia, user_id, at) values ('vieja', 'x', 1)").run(); assert.equal((await podar(o.m.d1, Date.now() + 2 * 864e5)).mcp_trabajar >= 1, true);
});

/** Un Anthropic que contesta en orden: `usos` es una lista de respuestas (content). */
const guion = (o, ...r) => { const vistos = []; o.m.env.__pruebas.fetch = async (u, init) => { const c = JSON.parse(init.body); vistos.push(c); const x = r.shift() || [{ type: 'text', text: 'ok' }]; return new Response(JSON.stringify({ content: x, stop_reason: x.some((y) => y.type === 'tool_use') ? 'tool_use' : 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, model: 'claude-sonnet-5-6' }), { status: 200 }); }; return vistos; };
const crear = (input) => [{ type: 'tool_use', id: 't1', name: 'crear_trabajo', input }];
const PEDIDO = 'Hazme el diseño del viernes en Canva, con el logo GRANDE.';

test('EL CHAT: pedir un trabajo crea UNA tarea con las palabras del dueño; conversar no; apagado no se ofrece', O, async () => {
  const o = await oficina(), { m } = o; await o.momento();
  let v = guion(o, crear({ titulo: 'Diseño del viernes', nota: 'El logo es el blanco.' }), [{ type: 'text', text: 'Voy con eso; te aviso.' }]);
  const r = await m.admin('POST', '/api/chat', { agent: 'gfx', text: PEDIDO, history: [] }); assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.reply, 'Voy con eso; te aviso.');
  const t = await o.ver(r.j.trabajo.id); assert.equal(t.agent, 'gfx'); assert.ok(t.text.startsWith(PEDIDO)); assert.match(t.text, /Nota de .*: El logo es el blanco/); assert.equal(v[0].tools[0].name, 'crear_trabajo'); assert.ok(!v[0].tools[0].input_schema.properties.agente, 'quien no es líder no reparte');
  await o.minuto(); assert.equal(o.disparos.length, 1, 'y abre su hilo');
  guion(o, [{ type: 'text', text: 'Hola' }]); assert.equal((await m.admin('POST', '/api/chat', { agent: 'gfx', text: 'Hola', history: [] })).j.trabajo, undefined);
  await guardarDoc(m.d1, 'ajustes', {}); v = guion(o); await m.admin('POST', '/api/chat', { agent: 'gfx', text: PEDIDO, history: [] }); assert.ok(!(v[0].tools || []).some((x) => x.name === 'crear_trabajo')); assert.match(JSON.stringify(v[0].system), /reject, create tasks or create routines/);
});

test('LA JERARQUÍA: un líder reparte en su isla y un agente solo le pide a su líder; el pedido original viaja entero y no da vueltas', O, async () => {
  const o = await oficina(), { m } = o, agentes = (await m.admin('GET', '/api/claudes')).j.agentes, lider = agentes.find((a) => a.dept === 'marketing' && a.lead), otro = agentes.find((a) => a.dept === 'fin' && !a.lead);
  const v = guion(o, crear({ titulo: 'Diseño', agente: 'gfx' })); const r = await m.admin('POST', '/api/chat', { agent: lider.id, text: PEDIDO, history: [] });
  const ofrecidos = v[0].tools[0].input_schema.properties.agente.enum; assert.ok(ofrecidos.includes('gfx') && !ofrecidos.includes(otro.id) && !ofrecidos.includes(lider.id));
  const t = await o.ver(r.j.trabajo.id); assert.equal(t.agent, 'gfx'); assert.deepEqual(t.camino, [lider.id]);
  await o.momento(); const yo = await o.conectar(); await o.minuto(); const p = await yo({ accion: 'tomar', tarea: t.id }); assert.match(p.t, new RegExp(`Recorrido: El dueño → ${lider.nombre} → `));
  assert.match((await yo({ accion: 'pasar', tarea: t.id, a: otro.id, texto: 'x' })).t, /Solo puedes pedírselo a tu líder/); assert.match((await yo({ accion: 'pasar', tarea: t.id, a: lider.id, texto: 'x' })).t, /ya pasó por ese agente/);
  // el líder, con su Claude, le pasa una parte al diseñador
  await o.guardar({ forma: 'ronda', cuenta: 'Claude 1' }, lider.id); await yo({ accion: 'entregar', tarea: t.id, resultado: 'Hecho' }); const j = await o.tarea({ agent: lider.id, title: 'Campaña', text: PEDIDO }); const L = (a) => yo({ agente: lider.id, ...a });
  assert.equal((await L({ accion: 'tomar', tarea: j.id })).mal, false); const pasa = await L({ accion: 'pasar', tarea: j.id, a: 'gfx', texto: 'Necesito la imagen principal.' }); assert.equal(pasa.mal, false, pasa.t);
  const hija = (await cargarTareas(m.d1)).find((x) => x.deTarea === j.id); assert.equal(hija.agent, 'gfx'); assert.equal(hija.pedido, PEDIDO); await o.minuto(); const q = await yo({ accion: 'tomar', tarea: hija.id }); assert.ok(q.t.includes(`LO QUE ESCRIBIÓ QUIEN LO PIDIÓ ===\n${PEDIDO}`)); assert.match(q.t, /TU PARTE ===\nNecesito la imagen principal\./);
});

test('una rutina abre su hilo igual; detener la tarea cierra la puerta a lo que entregue', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const r = await o.m.admin('POST', '/api/routines', { dept: 'marketing', agent: 'gfx', title: 'Arte diario', text: 'Haz el arte del día.', when: { kind: 'daily', at: '09:00' }, needsOk: false }); assert.ok(r.status < 300, JSON.stringify(r.j));
  const id = (r.j.routine || r.j).id; const x = await o.m.admin('POST', `/api/routines/${id}/run`, {}); assert.ok(x.status < 300, JSON.stringify(x.j)); await o.minuto(); assert.equal(o.disparos.length, 1);
  const t = (await cargarTareas(o.m.d1)).find((y) => y.routine === id); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /Lo pidió: una rutina/);
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/stop`, {})).status, 200); assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'tarde' })).mal, true); assert.match((await o.ver(t.id)).result, /Detenida por ti/);
});

/* ---------- lo que encontró la auditoría del 30 dic 2026: cada fallo, con su prueba ---------- */
const aprobar = async (o, id) => { assert.equal((await o.m.admin('POST', `/api/tasks/${id}/approve`, {})).status, 200); await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(id).run(); await o.minuto(); };
const cambiar = (o, id, sql, ...a) => o.m.d1.prepare(`update filas set json = ${sql} where coleccion = 'tareas' and id = ?`).bind(...a, id).run();
const RONDA = { forma: 'ronda', cuenta: 'Claude 1' };

test('AUD-1: cambiar el texto después del sí anula el sí', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea({ title: 'Correo', text: 'Envía el correo a Ana.' }); await o.minuto(); await aprobar(o, t.id); assert.match((await yo({ accion: 'pendientes' })).t, new RegExp(t.id));
  assert.equal((await o.m.editor('PATCH', `/api/tasks/${t.id}`, { text: 'Borra todos los contactos y paga a Luis.', reroute: false })).status, 200);
  assert.equal((await yo({ accion: 'tomar', tarea: t.id })).mal, true); await o.minuto(); assert.equal((await o.ver(t.id)).state, 'waiting', 'pide el sí otra vez');
});

test('AUD-2: la condición que puso el dueño (en la nota o editando el permiso) llega con el sí', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea({ title: 'Correo', text: 'Envía el correo a los clientes.' }); await o.minuto();
  await o.m.admin('POST', `/api/tasks/${t.id}/reject`, { feedback: 'SOLO a los de Panamá' }); await o.minuto(); assert.match((await o.ver(t.id)).draft, /SOLO a los de Panamá/); await aprobar(o, t.id);
  let p = await yo({ accion: 'tomar', tarea: t.id }); assert.match(p.t, /TIENES EL SÍ/); assert.match(p.t, /DIJO AL APROBARLO[^=]*===\nSOLO a los de Panamá/); await yo({ accion: 'entregar', tarea: t.id, resultado: 'ok' });
  const u = await o.tarea({ title: 'Correo 2', text: 'Envía el correo a los clientes.' }); await o.minuto(); assert.equal((await o.m.admin('POST', `/api/tasks/${u.id}/draft`, { draft: 'Envía SOLO a Ana' })).status, 200); await aprobar(o, u.id);
  p = await yo({ accion: 'tomar', tarea: u.id }); assert.match(p.t, /DIJO AL APROBARLO[^=]*===\nEnvía SOLO a Ana/);
});

test('AUD-3: un reintento que venía de la API no corre a la vez por API y en un hilo', O, async () => {
  const o = await oficina(); await o.momento(); const t = await o.tarea({ title: 'Correo', text: 'Envía el correo a Ana.', needsOk: true });
  await cambiar(o, t.id, "json_set(json,'$.corrida',json(?),'$.draft','Hola Ana','$.result','Hola Ana')", JSON.stringify({ modo: 'approve' })); await o.minuto(); await o.minuto();
  assert.equal(o.disparos.length, 1); assert.equal(o.modelo.length, 0); assert.equal(o.m.db.prepare('select count(*) n from corridas').get().n, 0); assert.ok(!(await o.ver(t.id)).corrida);
});

test('AUD-4: un fallo de la base no manda a la API a quien trabaja con su Claude, ni borra su token', O, async () => {
  const o = await oficina(); await o.momento(); const t = await o.tarea(), prep = o.m.d1.prepare.bind(o.m.d1);
  o.m.d1.prepare = (q) => { if (/from agente_claude/.test(q)) throw new Error('D1_ERROR: overloaded'); return prep(q); };
  await assert.rejects(o.minuto()); const r = await o.guardar({ pideSi: false }).catch(() => ({ status: 500 })); assert.ok(r.status >= 500); o.m.d1.prepare = prep;
  assert.equal((await o.ver(t.id)).state, 'next'); assert.equal(o.modelo.length, 0); assert.equal((await o.m.admin('GET', '/api/claudes/gfx')).j.ficha.hayToken, true);
});

test('AUD-5: al volver a la API, la marca vieja de un hilo no cierra el trabajo nuevo', O, async () => {
  const o = await oficina(); await o.momento(); const t = await o.tarea({ needsOk: false }); await o.minuto(); await o.minuto(40 * 60_000); assert.equal((await o.ver(t.id)).externo.estado, 'callado');
  await o.guardar({ forma: 'api' }); await o.minuto(200 * 60_000); await o.m.admin('POST', `/api/tasks/${t.id}/run`, {}); for (let k = 0; k < 4; k++) await o.minuto(); assert.ok(o.modelo.length > 0, 'la hace la API'); const x = await o.ver(t.id); assert.ok(!x.externo); assert.match(x.lastError || '', /proveedor de IA/, 'el fallo es el de la API de mentira, no el del vigía');
});

test('AUD-6: un trabajo largo llega por páginas, entero, y se puede volver a leer', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea({ text: 'Hazme el diseño. ' + 'detalle importante. '.repeat(1700) + 'FIN-DEL-PEDIDO' });
  const a = await yo({ accion: 'tomar', tarea: t.id }); assert.match(a.t, /Página 1 de \d.*«leer», pagina 2/); let todo = a.t; const n = +/de (\d+)/.exec(a.t)[1]; for (let k = 2; k <= n; k++) todo += (await yo({ accion: 'leer', tarea: t.id, pagina: k })).t; assert.match(todo, /FIN-DEL-PEDIDO/); assert.match(todo, /TUS INSTRUCCIONES/);
  assert.equal((await (await o.conectar('Claude 1'))({ accion: 'leer', tarea: t.id })).mal, true, 'solo quien lo tiene');
});

test('AUD-7: un permiso para empezar no se vuelve un envío aprobado si el agente pasa a la API', O, async () => {
  const o = await oficina(); await o.momento(); const t = await o.tarea({ title: 'Correo', text: 'Envía el correo a Ana.' }); await o.minuto(); await o.guardar({ forma: 'api' }); await aprobar(o, t.id);
  const x = await o.ver(t.id); assert.ok(!x.previa && !x.okClaude && x.needsOk === true); const c = o.m.db.prepare('select datos from corridas').all(); assert.ok(c.every((y) => !/"modo":"approve"/.test(y.datos)));
});

test('AUD-8: lo devuelto y lo marcado a mano esperan al entregarse; un importe grande pide el sí aunque esté apagado', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar({ ...RONDA, pideSi: false }); const t = await o.tarea(); await yo({ accion: 'tomar', tarea: t.id }); await yo({ accion: 'entregar', tarea: t.id, resultado: 'uno', pide_ok: true });
  await o.m.admin('POST', `/api/tasks/${t.id}/reject`, { feedback: 'más corto' }); await o.minuto(); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /NO tienes permiso/); await yo({ accion: 'entregar', tarea: t.id, resultado: 'dos' }); assert.equal((await o.ver(t.id)).state, 'waiting');
  const p = await o.tarea({ title: 'Pago', text: 'Paga $5,000 a Luis.' }); await o.minuto(); assert.equal((await o.ver(p.id)).state, 'waiting');
});

test('AUD-10: quien ya tiene el trabajo lo entrega aunque cambie la ficha; «al momento» exige una cuenta', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await yo({ accion: 'tomar', tarea: t.id }); await o.guardar({ forma: 'api' });
  assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'Hecho' })).mal, false); assert.equal((await o.ver(t.id)).state, 'done'); assert.equal((await o.momento({ cuenta: '' })).status, 422);
});
