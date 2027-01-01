// Un solo cierre (plan del puente, E6), en la oficina LOCAL: el serve.mjs de verdad (una carpeta desechable; Claude, un doble de la API de Mensajes) cierra una ejecución
// con la misma función que la nube (tareas/cierre.mjs): pasar a una persona, esperar el OK, borrador + AFTER YOUR OK + reporte y contar una devolución.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const listen = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const SIN_LLAVES = Object.fromEntries(['TELEGRAM_BOT_TOKEN', 'META_ACCESS_TOKEN', 'GEMINI_API_KEY', 'HF_KEY', 'HF_API_KEY', 'FAL_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY', 'META_API_KEY', 'MODEL_API_KEY', 'MINIMAX_API_KEY',
  'VOYAGE_API_KEY', 'METRICOOL_USER_TOKEN', 'METRICOOL_USER_ID', 'SCRAPECREATORS_API_KEY'].map((k) => [k, '']));
const BORRADOR = 'Correo para ana@x.com: «Hola Ana».\nSale: un correo a ana@x.com.';
/** Lo que contesta el Claude de mentira, según lo que se le pide. */
function dice(sys, user) {
  if (/You are the router for/.test(sys)) return JSON.stringify({ agent: '', title: /firma/i.test(user) ? 'Firma' : 'Correo a Ana', plan: [], eta: 10, why: 'prueba', needs_ok: /correo/i.test(user) });
  if (/"standing"/.test(sys + user)) return '{"standing": false, "rule": ""}';
  if (/Approved draft/.test(sys + user)) return 'Enviado a ana@x.com.';
  if (/asked for changes/.test(user)) return 'Versión dos.\nSale: un correo a ana@x.com.';
  return /firma/i.test(user) ? 'PASAR A UNA PERSONA: falta la firma del cliente.\nDejé el contrato listo.' : BORRADOR;
}
async function office(t) {
  const claude = http.createServer((rq, rs) => {
    let b = ''; rq.on('data', (d) => { b += d; }); rq.on('end', () => {
      const body = JSON.parse(b || '{}'), sys = typeof body.system === 'string' ? body.system : JSON.stringify(body.system || ''), user = JSON.stringify(body.messages || []);
      rs.writeHead(200, { 'content-type': 'application/json' });
      rs.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-4-5', stop_reason: 'end_turn', content: [{ type: 'text', text: dice(sys, user) }], usage: { input_tokens: 10, output_tokens: 10 } }));
    });
  });
  const cport = await listen(claude), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-cierre-')), brain = path.join(dir, 'brain'), local = path.join(dir, 'office.config.local.json');
  fs.mkdirSync(path.join(brain, '20-Brand'), { recursive: true }); fs.writeFileSync(path.join(brain, '20-Brand', 'voice.md'), '# Voz\nDirecta.\n'); fs.writeFileSync(local, JSON.stringify({ approvals: { undoSeconds: 0 } }));
  const probe = http.createServer(), port = await listen(probe); await new Promise((r) => probe.close(r));
  const env = { ...process.env, ...SIN_LLAVES, PORT: String(port), AO_DATA: path.join(dir, 'data'), AO_BRAIN: brain, AO_LOCAL_CONFIG: local,
    ANTHROPIC_API_KEY: 'test-key-not-real', ANTHROPIC_BASE_URL: `http://127.0.0.1:${cport}`, CLAUDE_BIN: path.join(dir, 'no-claude.exe') }; // secrets-ok
  const srv = spawn(process.execPath, ['serve.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  t.after(() => { srv.kill(); claude.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await espera(250); }
  const call = async (p, b) => { const r = await fetch(base + p, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, ...(b ? { body: JSON.stringify(b) } : {}) }); return { status: r.status, j: await r.json() }; };
  const tarea = async (id) => (await call('/api/tasks')).j.find((x) => x.id === id);
  const hasta = async (id, ok, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await tarea(id); if (v && ok(v)) return v; await espera(150); } throw new Error('no llegó: ' + log.split('\n').slice(-6).join(' | ')); };
  return { call, hasta };
}

test('local: «PASAR A UNA PERSONA» la deja en manos de alguien; un borrador espera, una devolución cuenta y, tras el sí, queda borrador + AFTER YOUR OK + reporte', { timeout: 90000 }, async (t) => {
  const o = await office(t);
  const f = await o.call('/api/tasks', { dept: 'sales', text: 'Consigue la firma del contrato' }); assert.equal(f.status, 200, JSON.stringify(f.j));
  const p = await o.hasta(f.j.id, (x) => !!x.person);
  assert.deepEqual([p.state, p.person, p.needsOk, p.result, p.handoff.why, p.deAgente], ['next', 'Tú', false, 'falta la firma del cliente.\nDejé el contrato listo.', 'falta la firma del cliente. Dejé el contrato listo.', p.agent]);
  assert.ok(!p.tomadaPor && !p.revisions && p.cost >= 0);
  const r = await o.call('/api/routines', { dept: 'sales', title: 'Correo a Ana', text: 'Prepara el correo para Ana', when: { kind: 'daily', at: '09:00' }, needsOk: true }); assert.ok(r.status < 300, JSON.stringify(r.j));
  const x = await o.call(`/api/routines/${(r.j.routine || r.j).id}/run`, {}); assert.equal(x.status, 200, JSON.stringify(x.j)); const c = { j: x.j.task }; // en la local piden el OK las rutinas y lo programado
  let w = await o.hasta(c.j.id, (x) => x.state === 'waiting');
  assert.deepEqual([w.draft, w.result, w.needsOk, !!w.risk, !!w.preview, w.error], [BORRADOR, BORRADOR, true, true, true, false]); assert.match(w.ask, /espera tu visto bueno/); assert.ok(!w.tomadaPor);
  assert.equal((await o.call(`/api/tasks/${c.j.id}/reject`, { feedback: 'Más corto' })).status, 200);
  w = await o.hasta(c.j.id, (x) => x.state === 'waiting' && x.revisions === 1); assert.match(w.draft, /Versión dos/);
  assert.equal((await o.call(`/api/tasks/${c.j.id}/approve`, {})).status, 200);
  const d = await o.hasta(c.j.id, (x) => x.state === 'done');
  assert.equal(d.result, 'Versión dos.\nSale: un correo a ana@x.com.\n\n---\nAFTER YOUR OK\nEnviado a ana@x.com.'); assert.deepEqual([d.approved, !!d.approvedAt, d.revisions, d.error, !!d.note], [true, true, 1, false, true]);
});
