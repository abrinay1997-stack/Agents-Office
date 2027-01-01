// E5 contra el serve.mjs de verdad (carpeta desechable; Claude, un doble local): en la oficina local el agente también recibe de dónde viene el pedido y lo que hizo el agente del que dependía,
// y las palabras entran enteras o se rechazan con «te sobran N».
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

async function office(t, { lento = 0, roto = null, vistos = [], dice = () => 'ENTREGA LISTA\nFuentes: —' } = {}) { // `roto.si`: el modelo rechaza el trabajo (un fallo que no se reintenta solo)
  const claude = http.createServer((rq, rs) => {
    let b = ''; rq.on('data', d => { b += d; }); rq.on('end', async () => {
      const body = JSON.parse(b || '{}'); const sys = typeof body.system === 'string' ? body.system : JSON.stringify(body.system || '');
      const router = /You are the router for/.test(sys);
      const pedido = JSON.stringify(body.messages || []); if (!router) vistos.push(pedido);
      const text = router ? JSON.stringify({ agent: '', title: /cartel/i.test(pedido) ? 'Cartel' : 'Precios de enero', plan: [], eta: 10, why: 'prueba', needsOk: false }) : dice(pedido);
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

test('local: quien espera a otro recibe su ficha por la dependencia, y el pedido dice quién lo pidió; un comentario de 1.501 letras se rechaza', { timeout: 60000 }, async t => {
  const vistos = [], o = await office(t, { vistos, dice: (p) => (/tabla/i.test(p) ? 'Tabla lista: CLAVE-777.\nFuentes: —' : 'ENTREGA LISTA\nFuentes: —') });
  const a = (await o.call('/api/tasks', { dept: 'sales', text: 'Saca la tabla de enero' })).j;
  const b = (await o.call('/api/tasks', { dept: 'sales', text: 'Haz el cartel con eso', bloqueadaPor: [a.id] })).j;
  await o.hasta(async () => (await o.tarea(b.id))?.state === 'done');
  const deB = vistos.find((v) => /Haz el cartel con eso/.test(v)); assert.ok(deB, 'B corrió');
  assert.match(deB, /LO QUE HICIERON OTROS AGENTES PARA ESTE TRABAJO[^]*Tabla lista: CLAVE-777\./); assert.match(deB, /Lo pidió: el dueño\./); assert.match(deB, /EL PEDIDO, TAL COMO LLEGÓ ===\\nHaz el cartel con eso/); assert.doesNotMatch(deB, /Owner's request/);
  const mal = await o.call(`/api/tasks/${b.id}/comment`, { text: "x".repeat(2001) }); assert.equal(mal.status, 400); assert.match(mal.j.error, /El comentario pasa de 2000 letras: te sobra 1\b/);
  assert.equal((await o.call(`/api/tasks/${b.id}/comment`, { text: "y".repeat(2000) })).status, 200); assert.equal((await o.tarea(b.id)).comments.at(-1).text.length, 2000); // el tope es el de las cajas de la página (2.000): antes decía 1.500 y lo escrito entre medias se perdía
  const e = await o.call(`/api/tareas/${b.id}/entrega?de=${a.id}`); assert.equal(e.status, 200); assert.match(e.j.texto, /CLAVE-777/); assert.equal((await o.call(`/api/tareas/${a.id}/entrega?de=${b.id}`)).status, 404, 'al revés no: B no alimenta a A');
});
