// El tools/list COMPLETO de un token de alcance «gasto» (todas las herramientas de todos los dominios): pesa en cada conversación de Claude, así que cada carril nuevo paga con este presupuesto.
// mcp-capa1.test.mjs mide solo la Capa 1; aquí se mide el total. Si falla, acorta descripciones o esquemas (no subas el tope sin decirlo en el PR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { mundo } from './mcp-ayudas.mjs';
import { herramientas } from '../worker/lib/mcp/registro.js';

// Cuatro herramientas YA pasaban de 2.000 antes de integrar (medidas el día de la integración): pueden quedarse como están pero NO crecer; ninguna otra puede pasar de TOPE_UNA. Acortarlas las saca de aquí.
const GRANDES_CONOCIDAS = { hacer: 3700, aplicar_preset: 2250, tareas_cambiar: 2200, rutinas_cambiar: 2270,
  contenido_cambiar: 2250 }; // 16 dic 2026: +campos.cuentas (elegir la cuenta de cada borrador), subido a propósito y dicho en el PR
const TOPE_LETRAS = 71000, TOPE_HERRAMIENTAS = 53, TOPE_UNA = 2000;
test('PRESUPUESTO TOTAL: tools/list de un token de gasto', { skip: SALTAR }, async () => {
  const m = await mundo();
  const tok = (await m.conectar({ alcance: 'gasto' })).tokens.access_token;
  const tools = (await m.rpc(tok, 'tools/list')).j.result.tools;
  const total = JSON.stringify(tools).length;
  console.log(`MEDIDA tools/list gasto: ${total} letras, ${tools.length} herramientas`);
  const nombres = tools.map((t) => t.name);
  assert.equal(new Set(nombres).size, nombres.length, 'sin nombres repetidos');
  assert.equal(nombres.length, herramientas().filter((h) => h.alcance !== 'total').length, 'un token de gasto ve todas las herramientas registradas menos las de «acceso total»');
  assert.ok(total <= TOPE_LETRAS, `tools/list pesa ${total} letras (tope ${TOPE_LETRAS})`);
  assert.ok(tools.length <= TOPE_HERRAMIENTAS, `${tools.length} herramientas (tope ${TOPE_HERRAMIENTAS})`);
  const deTotal = (await m.rpc((await m.conectar({ alcance: 'total' })).tokens.access_token, 'tools/list')).j.result.tools; // las tres de «acceso total» pagan aparte y solo a quien las tiene
  assert.equal(deTotal.length, herramientas().length); assert.ok(JSON.stringify(deTotal).length - total <= 6500, `las de total pesan ${JSON.stringify(deTotal).length - total}`);
  for (const t of deTotal) { const n = (t.description || '').length + JSON.stringify(t.inputSchema).length, tope = GRANDES_CONOCIDAS[t.name] || TOPE_UNA; assert.ok(n <= tope, `${t.name}: ${n} letras entre descripción y esquema (tope ${tope})`); }
});
