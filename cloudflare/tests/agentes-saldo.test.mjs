// Sin saldo en la cuenta de IA no se pierde nada (24 dic 2026): ni la cola, ni un OK ya dado, ni una corrección, ni un informe bueno. Y un fallo pasajero conserva la orden del dueño.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { oficina, tarea, tareaEnDisco, crearFetch, texto, usar, minutos, filas, pagina } from './agentes-ayudas.mjs';
import { estado } from '../worker/modulos/agentes.js';
import { errorDeApi } from '../worker/lib/agentes.js';

const GRANDE = { AGENTES_MAX_CONSULTAS: '5000', AGENTES_MAX_LLAMADAS: '500' };
const SIN_SALDO = { estado: 400, mensaje: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing.' };
const MIN = 60_000;
const avisos = d1 => filas(d1, "select json from filas where coleccion = 'avisos'").map(a => JSON.parse(a.json));
const CORREO = { to: 'ana@cliente.com', subject: 'Hola', body: 'Hola Ana, va la propuesta.' };
const ENVIO = { search_threads: { salida: 'nada' }, send_email: { salida: 'enviado', esquema: { type: 'object', properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } } } } };

/** Una tarea con su borrador esperando el OK. */
async function esperando(env, d1, campos = {}) {
  const t = await tarea(env, { needsOk: true, title: 'Escribir a Ana', ...campos });
  const f = crearFetch({ guion: [texto('Para: ana@cliente.com\nAsunto: Hola\n\nHola Ana, va la propuesta.\nFuentes: —')], herramientasMcp: ENVIO });
  await minutos(env, f.fetchFn);
  assert.equal((await tareaEnDisco(d1, t.id)).state, 'waiting');
  return t;
}

test('SIN SALDO: 3 en cola, 1 aprobada y 1 devuelta → una llamada, un aviso y nada se pierde; al recargar, todo sigue y el envío sale una vez', { skip: SALTAR }, async () => {
  const { d1, env } = await oficina({ env: GRANDE, ajustes: { approvals: { undoSeconds: 0 }, concurrency: 8 } });
  const web = await pagina({ d1, env });
  const ap = await esperando(env, d1), dev = await esperando(env, d1, { agent: 'imail', title: 'Resumen' });
  const cola = []; for (const agent of ['cmail', 'vmail', 'kmail']) cola.push(await tarea(env, { agent, title: 'Informe ' + agent }));
  assert.equal((await web.admin('POST', `/api/tasks/${ap.id}/approve`, {})).status, 200);
  assert.equal((await web.admin('POST', `/api/tasks/${dev.id}/revise`, { feedback: 'Más corto.' })).status, 200);
  let ahora = Date.now() + MIN;
  const mal = crearFetch({ fallaAnthropic: SIN_SALDO, herramientasMcp: ENVIO });
  for (let i = 0; i < 10; i++) { await minutos(env, mal.fetchFn, 1, { ahora: () => ahora }); ahora += MIN; }
  assert.equal(mal.registro.anthropic.length, 1, 'una sola llamada en diez minutos');
  assert.equal(avisos(d1).filter(a => a.kind === 'saldo').length, 1); assert.equal(avisos(d1).filter(a => a.kind === 'failed').length, 0);
  for (const t of [ap, dev, ...cola]) { const d = await tareaEnDisco(d1, t.id); assert.ok(['doing', 'next'].includes(d.state), `${d.title}: ${d.state}`); assert.ok(!d.error); assert.ok(!d.attempts); }
  const c = (await estado(env, d1)).checks.find(x => x.id === 'claude'); assert.equal(c.state, 'bad'); assert.match(c.detail, /Sin saldo/);
  ahora += 30 * MIN; // la prueba de la media hora: sigue sin saldo, una llamada más y ningún aviso nuevo
  await minutos(env, mal.fetchFn, 1, { ahora: () => ahora }); assert.equal(mal.registro.anthropic.length, 2); assert.equal(avisos(d1).filter(a => a.kind === 'saldo').length, 1);
  ahora += 31 * MIN;
  const base = crearFetch({ herramientasMcp: ENVIO });
  const bien = async (url, init) => { // quien trae el OK envía; los demás entregan
    if (String(url).includes('anthropic')) { const c = JSON.parse(init.body); const envio = (c.tools || []).find(x => /send_email/.test(x.name)); if (envio && c.messages.length === 1) base.guion.push(usar([envio.name, CORREO])); }
    return base.fetchFn(url, init);
  };
  for (let i = 0; i < 6; i++) { await minutos(env, bien, 1, { ahora: () => ahora }); ahora += MIN; }
  assert.equal(ENVIO.send_email.llamadas, 1, 'el correo aprobado salió una sola vez');
  const a = await tareaEnDisco(d1, ap.id); assert.equal(a.state, 'done'); assert.equal(a.approved, true); assert.match(a.result, /va la propuesta/);
  const dv = await tareaEnDisco(d1, dev.id); assert.equal(dv.state, 'waiting'); assert.equal(dv.revisions, 1);
  assert.ok(base.registro.anthropic.some(x => JSON.stringify(x.cuerpo).includes('Más corto.')), 'la corrección llegó al agente');
  for (const t of cola) assert.equal((await tareaEnDisco(d1, t.id)).state, 'done');
  assert.equal(avisos(d1).filter(x => x.kind === 'saldo-ok').length, 1);
  assert.equal((await estado(env, d1)).checks.find(x => x.id === 'claude').state, 'ok');
});

test('SIN SALDO en Claude: lo que corre con Meta sigue', { skip: SALTAR }, async () => {
  const { d1, env } = await oficina({ env: { ...GRANDE, META_API_KEY: 'meta-de-prueba' }, conector: false });
  d1._db.prepare("insert into docs (clave, json, version, actualizado) values ('agentes.saldo', ?, 1, 'x')").run(JSON.stringify({ anthropic: { desde: Date.now(), proximo: Date.now() + 20 * MIN } }));
  const c = await tarea(env), m = await tarea(env, { agent: 'imail', title: 'Con Meta' });
  d1._db.prepare("insert into docs (clave, json, version, actualizado) values ('modelos', ?, 1, 'x')").run(JSON.stringify({ agentes: { imail: 'muse-spark-1.3' } }));
  const { leerModelos } = await import('../worker/lib/modelos.js');
  const { elegirModelo } = await import('../worker/lib/agentes/llm.js');
  const vale = elegirModelo({ agent: { id: 'imail', department: 'emails' }, modelos: await leerModelos(d1) }).meta;
  assert.equal(vale, true, 'el ajuste pone a imail en Meta');
  let anthropic = 0; const fetchFn = async url => { if (String(url).includes('anthropic.com')) anthropic++; return new Response(JSON.stringify(texto('Listo.\nFuentes: —')), { status: 200 }); };
  await minutos(env, fetchFn, 2);
  assert.equal((await tareaEnDisco(d1, m.id)).state, 'done'); assert.equal((await tareaEnDisco(d1, c.id)).state, 'next'); assert.equal(anthropic, 0);
  // y se mira el modelo de cada TAREA: con Meta sin saldo, la de un agente de Meta que pide Claude corre, y la suya espera
  d1._db.prepare("update docs set json = ? where clave = 'agentes.saldo'").run(JSON.stringify({ meta: { desde: Date.now(), proximo: Date.now() + 20 * MIN } })); // secrets-ok: es el nombre de un documento
  const pide = await tarea(env, { agent: 'imail', title: 'Pide Claude', model: 'sonnet' }), espera = await tarea(env, { agent: 'imail', title: 'Con lo suyo' });
  await minutos(env, fetchFn, 3);
  assert.equal((await tareaEnDisco(d1, pide.id)).state, 'done'); assert.equal((await tareaEnDisco(d1, espera.id)).state, 'next');
});

test('SIN SALDO en Claude: la tarea que pediste con Muse sale aunque su agente sea de Claude, y la que pediste con Claude espera aunque su agente sea de Muse', { skip: SALTAR }, async () => {
  const { d1, env } = await oficina({ env: { ...GRANDE, META_API_KEY: 'meta-de-prueba' }, conector: false });
  const pon = (k, v) => d1._db.prepare("insert into docs (clave, json, version, actualizado) values (?, ?, 1, 'x')").run(k, JSON.stringify(v));
  pon('agentes.saldo', { anthropic: { desde: Date.now(), proximo: Date.now() + 20 * MIN } }); pon('modelos', { agentes: { imail: 'muse-spark-1.3' } });
  const siempre = await tarea(env), conMuse = await tarea(env, { title: 'Esta con Muse', model: 'spark' }), conClaude = await tarea(env, { agent: 'imail', title: 'Esta con Claude', model: 'sonnet' });
  let anthropic = 0; const fetchFn = async url => { if (String(url).includes('anthropic.com')) anthropic++; return new Response(JSON.stringify(texto('Listo.\nFuentes: —')), { status: 200 }); };
  await minutos(env, fetchFn, 2);
  const estado = async t => (await tareaEnDisco(d1, t.id)).state;
  assert.equal(await estado(conMuse), 'done'); assert.equal(await estado(siempre), 'next'); assert.equal(await estado(conClaude), 'next'); assert.equal(anthropic, 0);
});

test('APROBAR + saturado: el reintento conserva el OK y el correo sale una vez, sin pedirte otro', { skip: SALTAR }, async () => {
  const { d1, env } = await oficina({ env: GRANDE, ajustes: { approvals: { undoSeconds: 0 } } });
  const web = await pagina({ d1, env }), t = await esperando(env, d1);
  await web.admin('POST', `/api/tasks/${t.id}/approve`, {});
  let ahora = Date.now() + MIN;
  await minutos(env, crearFetch({ fallaAnthropic: { estado: 529, mensaje: 'Overloaded' }, herramientasMcp: ENVIO }).fetchFn, 1, { ahora: () => ahora });
  let d = await tareaEnDisco(d1, t.id); assert.equal(d.state, 'next'); assert.equal(d.corrida.modo, 'approve');
  const mcp = { ...ENVIO, send_email: { ...ENVIO.send_email, llamadas: 0 } };
  const f = crearFetch({ guion: [usar(['mcp__gmail__send_email', CORREO]), texto('Enviado.')], herramientasMcp: mcp });
  ahora = d.retryAt + MIN; await minutos(env, f.fetchFn, 2, { ahora: () => ahora });
  d = await tareaEnDisco(d1, t.id); assert.equal(d.state, 'done'); assert.equal(d.approved, true); assert.equal(mcp.send_email.llamadas, 1); assert.equal(d.corrida, undefined);
});

test('APROBAR + un fallo sin remedio: el borrador vuelve a esperar tu OK, entero', { skip: SALTAR }, async () => {
  const { d1, env } = await oficina({ env: GRANDE, ajustes: { approvals: { undoSeconds: 0 } } });
  const web = await pagina({ d1, env }), t = await esperando(env, d1), antes = (await tareaEnDisco(d1, t.id)).draft;
  await web.admin('POST', `/api/tasks/${t.id}/approve`, {});
  await minutos(env, crearFetch({ fallaAnthropic: { estado: 400, mensaje: 'bad request' }, herramientasMcp: ENVIO }).fetchFn, 1, { ahora: () => Date.now() + MIN });
  const d = await tareaEnDisco(d1, t.id); assert.equal(d.state, 'waiting'); assert.equal(d.draft, antes); assert.ok(!d.error); assert.match(d.lastError, /No se pudo/);
});

test('DEVOLVER + saturado: el reintento lleva la corrección; y si falla del todo, el trabajo bueno sigue ahí', { skip: SALTAR }, async () => {
  const { d1, env } = await oficina({ env: GRANDE });
  const web = await pagina({ d1, env }), t = await tarea(env);
  await minutos(env, crearFetch({ guion: [texto('El informe bueno.\nFuentes: —')] }).fetchFn);
  await web.admin('POST', `/api/tasks/${t.id}/revise`, { feedback: 'Agrega el teléfono.' });
  await minutos(env, crearFetch({ fallaAnthropic: { estado: 529, mensaje: 'Overloaded' } }).fetchFn);
  let d = await tareaEnDisco(d1, t.id); assert.equal(d.state, 'next'); assert.match(d.result, /informe bueno/);
  const fatal = crearFetch({ fallaAnthropic: { estado: 400, mensaje: 'bad request' } }), ahora = d.retryAt + 1;
  await minutos(env, fatal.fetchFn, 1, { ahora: () => ahora });
  assert.ok(JSON.stringify(fatal.registro.anthropic[0].cuerpo).includes('Agrega el teléfono.'));
  d = await tareaEnDisco(d1, t.id); assert.equal(d.state, 'done'); assert.match(d.result, /informe bueno/); assert.ok(!d.error);
});

test('El motivo es el saldo aunque el estado HTTP sea otro, y el tope de gasto de la consola cuenta igual', () => {
  for (const e of [400, 403]) assert.match(errorDeApi(e, { error: { message: SIN_SALDO.mensaje } }), /sin saldo/);
  assert.match(errorDeApi(400, { error: { message: 'You have reached your specified API usage limits. You will regain access on 2027-01-01.' } }), /sin saldo/);
  assert.match(errorDeApi(401, {}), /rechazó la clave/);
});
