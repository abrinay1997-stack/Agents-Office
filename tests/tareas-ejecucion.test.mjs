// Plan T0 (6 oct 2026) contra el serve.mjs de verdad (una carpeta desechable; Claude, un doble local de la API de Mensajes):
// lo que el dueño hace MIENTRAS un agente trabaja (un comentario, la prioridad, una etiqueta) ya no se pierde cuando el agente
// termina; cada paso queda en la bitácora con quién; una tarea nace con los campos de T1 por POST /api/tasks; y la cola respeta
// la prioridad y los bloqueos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const espera = ms => new Promise(r => setTimeout(r, ms));

async function office(t, { lento = 0, roto = null } = {}) { // `roto.si`: el modelo rechaza el trabajo (un fallo que no se reintenta solo)
  const claude = http.createServer((rq, rs) => {
    let b = ''; rq.on('data', d => { b += d; }); rq.on('end', async () => {
      const body = JSON.parse(b || '{}'); const sys = typeof body.system === 'string' ? body.system : JSON.stringify(body.system || '');
      const router = /You are the router for/.test(sys);
      const text = router ? JSON.stringify({ agent: '', title: 'Tarea de prueba', plan: ['Leer', 'Escribir'], eta: 10, why: 'prueba', needsOk: false }) : 'ENTREGA LISTA\nFuentes: —';
      if (!router && lento) await espera(lento);
      if (!router && roto?.si) { rs.writeHead(400, { 'content-type': 'application/json' }); return rs.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'prueba: pedido rechazado' } })); }
      rs.writeHead(200, { 'content-type': 'application/json' });
      rs.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-4-5', stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 10, output_tokens: 10 } }));
    });
  });
  const cport = await listen(claude);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-tareas-run-')), brain = path.join(dir, 'brain');
  fs.mkdirSync(path.join(brain, '20-Brand'), { recursive: true }); fs.writeFileSync(path.join(brain, '20-Brand', 'voice.md'), '# Voz\nDirecta.\n');
  const probe = http.createServer(), port = await listen(probe); await new Promise(r => probe.close(r));
  const env = { ...process.env, PORT: String(port), AO_DATA: path.join(dir, 'data'), AO_BRAIN: brain, AO_LOCAL_CONFIG: path.join(dir, 'office.config.local.json'),
    ANTHROPIC_API_KEY: 'test-key-not-real', ANTHROPIC_BASE_URL: `http://127.0.0.1:${cport}`, CLAUDE_BIN: path.join(dir, 'no-claude.exe'), // secrets-ok
    TELEGRAM_BOT_TOKEN: '', META_ACCESS_TOKEN: '', GEMINI_API_KEY: '', HF_KEY: '', HF_API_KEY: '', FAL_KEY: '', OPENAI_API_KEY: '', XAI_API_KEY: '', META_API_KEY: '', MODEL_API_KEY: '', MINIMAX_API_KEY: '', VOYAGE_API_KEY: '', METRICOOL_USER_TOKEN: '', METRICOOL_USER_ID: '' };
  const srv = spawn(process.execPath, ['serve.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
  t.after(() => { srv.kill(); claude.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await espera(250); }
  const call = async (p, b, method = b ? 'POST' : 'GET') => { const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json' }, ...(b ? { body: JSON.stringify(b) } : {}) }); return { status: r.status, j: await r.json() }; };
  const tarea = async id => (await call('/api/tasks')).j.find(x => x.id === id);
  const hasta = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await espera(150); } throw new Error('no llegó: ' + log.split('\n').slice(-6).join(' | ')); };
  return { call, tarea, hasta, log: () => log };
}

test('server: un comentario, la prioridad y una etiqueta puestos mientras el agente trabaja siguen ahí cuando termina; la bitácora dice quién', { timeout: 60000 }, async t => {
  const o = await office(t, { lento: 2500 });
  const et = (await o.call('/api/tareas/etiquetas', { nombre: 'urgente-cliente' })).j.etiqueta;
  const pr = (await o.call('/api/tareas/proyectos', { nombre: 'Lanzamiento' })).j.proyecto;
  const c = await o.call('/api/tasks', { dept: 'sales', text: 'Escribe la propuesta para Acme', limite: '2026-12-01', proyecto: pr.id });
  assert.equal(c.status, 200, JSON.stringify(c.j)); assert.equal(c.j.limite, '2026-12-01'); assert.equal(c.j.proyecto, pr.id); assert.equal(c.j.v, 2);
  assert.deepEqual(c.j.pasos.map(p => p.texto), ['Leer', 'Escribir'], 'el plan del enrutador llega como pasos');
  const id = c.j.id;
  await o.hasta(async () => (await o.tarea(id))?.state === 'doing');
  assert.equal((await o.tarea(id)).tomadaPor?.startsWith('agente:'), true, 'tomada por su agente');
  await o.call(`/api/tasks/${id}/comment`, { text: 'Ojo: el precio subió' });
  const org = await o.call(`/api/tareas/${id}/organizar`, { prioridad: 'alta', etiquetas: [et.id] }); assert.equal(org.status, 200, JSON.stringify(org.j));
  const fin = await o.hasta(async () => { const x = await o.tarea(id); return x?.state === 'done' ? x : null; });
  assert.match(fin.result, /ENTREGA LISTA/);
  assert.equal(fin.comments?.length, 1, 'el comentario no se perdió'); assert.equal(fin.prioridad, 'alta'); assert.deepEqual(fin.etiquetas, [et.id]);
  assert.ok(!fin.tomadaPor, 'al terminar se suelta');
  const bit = (await o.call(`/api/tareas/${id}/bitacora`)).j.lineas.map(x => `${x.tipo}${x.campo ? ':' + x.campo : ''}${x.a ? '>' + x.a : ''}@${x.por.split(':')[0]}`);
  for (const l of ['creada@dueno', 'estado>doing@oficina', 'comentario@dueno', 'campo:prioridad@dueno', 'estado>done@agente']) assert.ok(bit.includes(l), `${l} en ${bit.join(', ')}`);
  const cat = (await o.call('/api/tareas/catalogo')).j; assert.equal(cat.proyectos[0].progreso.hechas, 1);
});

test('server: la cola espera a la bloqueada y arranca la de prioridad alta primero; un círculo se rechaza al crear', { timeout: 60000 }, async t => {
  const o = await office(t, { lento: 1500 });
  const a = (await o.call('/api/tasks', { dept: 'sales', text: 'Primero las fotos' })).j;
  const b = (await o.call('/api/tasks', { dept: 'sales', text: 'Luego el post', bloqueadaPor: [a.id] })).j;
  assert.deepEqual(b.bloqueadaPor, [a.id]);
  // 8 oct 2026: con la máquina cargada, A y B podían terminar entre dos miradas (cada 150 ms) y el test fallaba aunque el orden era el
  // bueno. Lo que importa —que B no arranque antes de que A termine— lo prueba `startedAt >= doneAt` abajo, que no depende de mirar a tiempo.
  const q = await o.hasta(async () => { const l = (await o.call('/api/tasks')).j; const x = l.find(y => y.id === b.id); return x?.queue?.why === 'bloqueada' || x?.state === 'done' ? x : null; });
  assert.ok(q.state === 'done' || q.queue.why === 'bloqueada', 'mientras A trabaja, B dice que está bloqueada');
  await o.hasta(async () => (await o.tarea(b.id))?.state === 'done', 30000);
  const ta = await o.tarea(a.id), tb = await o.tarea(b.id); assert.ok(tb.startedAt >= ta.doneAt, 'empezó después de que la otra terminara');
  const det = (await o.call(`/api/tareas/${b.id}`)).j; assert.ok(det.bitacora.some(x => x.tipo === 'desbloqueada'));
  const circ = await o.call(`/api/tasks/${a.id}`, { bloqueadaPor: [b.id] }, 'PATCH'); assert.ok([400, 409].includes(circ.status));
});

test('server: «Reintentar» una fallida reabre LA MISMA tarea (con su pedido, su camino y quien la esperaba); repetir una que salió bien crea otra', { timeout: 60000 }, async t => {
  const roto = { si: true }, o = await office(t, { roto });
  const a = (await o.call('/api/tasks', { dept: 'sales', text: 'Primero las fotos' })).j, b = (await o.call('/api/tasks', { dept: 'sales', text: 'Luego el post', bloqueadaPor: [a.id] })).j;
  const mal = await o.hasta(async () => { const x = await o.tarea(a.id); return x?.state === 'done' ? x : null; }); assert.equal(mal.error, true, JSON.stringify(mal).slice(0, 300));
  assert.equal((await o.tarea(b.id)).state, 'next', 'la que espera no arranca con una fallida');
  // por Dimitri o por una IA conectada es lo mismo, y SIN «deshacer»: deshacer borraría la tarea original con su historia
  const op = await o.call('/api/oficina/accion', { op: { type: 'tarea_repetir', id: a.id } }); assert.equal(op.status, 200, JSON.stringify(op.j)); assert.equal(op.j.op.task, a.id); assert.ok(!op.j.deshacer); assert.match(op.j.aviso, /no se puede deshacer/);
  await o.hasta(async () => { const x = await o.tarea(a.id); return x?.state === 'done' && x.error && x.doneAt > mal.doneAt ? x : null; });
  roto.si = false;
  const r = await o.call(`/api/tasks/${a.id}/repeat`, {}); assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.id, a.id, 'la misma tarea, no una nueva'); assert.equal(r.j.reabierta, true); assert.equal(r.j.title, a.title);
  const bien = await o.hasta(async () => { const x = await o.tarea(a.id); return x?.state === 'done' && !x.error ? x : null; }); assert.match(bien.result, /ENTREGA LISTA/); assert.equal(bien.text, 'Primero las fotos');
  const fin = await o.hasta(async () => { const x = await o.tarea(b.id); return x?.state === 'done' ? x : null; }); assert.ok(!fin.error, 'quien la esperaba siguió enlazada y arrancó');
  assert.equal((await o.call('/api/tasks')).j.filter(x => x.text === 'Primero las fotos').length, 1, 'no nació ninguna copia');
  const otra = await o.call(`/api/tasks/${a.id}/repeat`, {}); assert.notEqual(otra.j.id, a.id, 'una que salió bien se repite como tarea nueva'); assert.ok(!otra.j.reabierta); assert.equal(otra.j.repeatOf, a.id);
});

// E7 del plan del puente: en la oficina local, un agente reparte su tarea en curso por la misma ruta y con el mismo reparto (tareas/reparto.mjs) y, con `esperar`, se para hasta que cierren sus partes
test('server: un agente le pasa una parte a otro y ESPERA: su corrida se para con lo que lleva, la parte hereda y, cerrada, la madre sigue sola y termina', { timeout: 60000 }, async t => {
  const o = await office(t, { lento: 2500 }), AG = JSON.parse(fs.readFileSync(path.join(ROOT, 'office.agents.json'), 'utf8')).agents;
  const c = (await o.call('/api/tasks', { dept: 'sales', text: 'Prepara la propuesta para Acme', prioridad: 'alta', limite: '2031-02-01' })).j, id = c.id;
  await o.hasta(async () => (await o.tarea(id))?.state === 'doing');
  const de = AG.find(a => a.id === (c.agent)), a = AG.find(x => x.department === 'sales' && x.id !== de.id && (de.lead || x.lead));
  assert.equal((await o.call(`/api/tareas/${id}/pasar`, { a: a.id, texto: 'Dime qué fotos hay' })).status, 403, 'repartir es del agente que la tiene, no de la página');
  const largo = await o.call(`/api/tareas/${id}/pasar`, { por: 'agente', agente: de.id, a: a.id, texto: 'x'.repeat(650) }); assert.equal(largo.status, 400); assert.match(largo.j.error, /te sobran 50\b/);
  const fuera = await o.call(`/api/tareas/${id}/pasar`, { por: 'agente', agente: de.id, a: AG.find(x => x.department === 'fin').id, texto: 'Dime qué fotos hay' }); assert.equal(fuera.status, 403);
  const r = await o.call(`/api/tareas/${id}/pasar`, { por: 'agente', agente: de.id, a: a.id, texto: 'Dime qué fotos hay', esperar: true });
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.ya, false); assert.deepEqual(r.j.espera, [r.j.tarea.id]);
  const otra = await o.call(`/api/tareas/${id}/pasar`, { por: 'agente', agente: de.id, a: a.id, texto: ' dime qué FOTOS hay ' }); assert.equal(otra.j.ya, true); assert.equal(otra.j.tarea.id, r.j.tarea.id, 'la misma parte no nace dos veces');
  const parte = await o.tarea(r.j.tarea.id); assert.deepEqual([parte.agent, parte.prioridad, parte.limite, parte.deTarea, parte.agenteOrigen, parte.pedido], [a.id, 'alta', '2031-02-01', id, de.id, 'Prepara la propuesta para Acme']);
  // (la parte y la madre tardan casi lo mismo: la madre está «en cola» un instante. Lo que importa —que se paró y siguió DESPUÉS de su parte— lo dicen la bitácora y las horas, no mirar a tiempo)
  const fin = await o.hasta(async () => { const x = await o.tarea(id); return x?.state === 'done' && x.doneAt > (x.pidioBloqueo?.at || 0) + 4000 ? x : null; }, 30000), hecha = await o.tarea(parte.id);
  assert.equal(fin.pidioBloqueo.tipo, 'partes'); assert.deepEqual(fin.bloqueadaPor, [parte.id]);
  const bit = (await o.call(`/api/tareas/${id}`)).j.bitacora; assert.ok(bit.some(x => x.tipo === 'estado' && x.de === 'doing' && x.a === 'next'), 'se paró con lo que lleva, no se cerró'); assert.ok(bit.some(x => x.tipo === 'desbloqueada' && x.por_tarea === parte.id));
  assert.equal(hecha.state, 'done'); assert.ok(fin.startedAt >= hecha.doneAt, 'la madre siguió después de que cerrara su parte'); assert.ok(!fin.error);
});

// Auditoría de E7 (1 ene 2027): las partes corren a la vez que quien las repartió. Si la parte CIERRA antes de que termine la corrida del que espera, la madre no se cierra con «repartí y espero»
test('server: la parte cierra ANTES de que termine la corrida del que espera: la madre vuelve a la cola con lo que lleva y corre otra vez (antes: doing → done, sin juntar nada)', { timeout: 60000 }, async t => {
  const o = await office(t, { lento: 2500 }), AG = JSON.parse(fs.readFileSync(path.join(ROOT, 'office.agents.json'), 'utf8')).agents;
  const c = (await o.call('/api/tasks', { dept: 'sales', text: 'Prepara la propuesta para Acme' })).j, id = c.id; await o.hasta(async () => (await o.tarea(id))?.state === 'doing');
  const de = AG.find(a => a.id === c.agent), a = AG.find(x => x.department === 'sales' && x.id !== de.id && (de.lead || x.lead));
  const r = await o.call(`/api/tareas/${id}/pasar`, { por: 'agente', agente: de.id, a: a.id, texto: 'Dime qué fotos hay', esperar: true }); assert.equal(r.status, 200, JSON.stringify(r.j));
  await o.hasta(async () => (await o.tarea(r.j.tarea.id))?.state === 'doing'); assert.equal((await o.call(`/api/tasks/${r.j.tarea.id}/stop`, {})).status, 200); // la parte cierra (detenida) con la madre todavía corriendo
  assert.equal((await o.tarea(id)).state, 'doing', 'la madre sigue en su primera corrida');
  const fin = await o.hasta(async () => { const x = await o.tarea(id); return x?.state === 'done' ? x : null; }, 30000), bit = (await o.call(`/api/tareas/${id}`)).j.bitacora;
  assert.ok(bit.some(x => x.tipo === 'estado' && x.de === 'doing' && x.a === 'next'), 'se paró con lo que lleva: ' + JSON.stringify(bit.filter(x => x.tipo === 'estado')));
  assert.equal(bit.filter(x => x.tipo === 'estado' && x.a === 'done').length, 1, 'y cerró una vez, en la segunda corrida'); assert.ok(fin.pidioBloqueo.parada, 'esa petición ya paró una corrida: no para otra'); assert.ok(!fin.error);
});
