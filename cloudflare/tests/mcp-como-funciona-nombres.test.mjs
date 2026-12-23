import test from 'node:test';
import assert from 'node:assert/strict';
import { textoComoFunciona } from '../worker/lib/mcp/base/como-funciona.js';
import { DEPTS, CLAVES_DEPTO } from '../worker/lib/tareas/roster.js';

const PROPIOS = { emails: 'DIRECCIÓN', sales: 'BUKOFLOW', marketing: 'PANACLAW', ops: 'CLIENTES', fin: 'PATRIMONIO', delivery: 'ATELIER' };
const deptos = Object.fromEntries(CLAVES_DEPTO.map((k) => [k, { ...DEPTS[k], name: PROPIOS[k] }]));

test('el mapa usa los nombres de departamento del dueño', () => {
  const t = textoComoFunciona('', deptos);
  for (const [k, n] of Object.entries(PROPIOS)) assert.ok(t.includes(`${k} (${n})`), k);
  assert.ok(!t.includes('emails (Emails)'));
});

test('el tema «departamentos» también los usa', () => {
  const t = textoComoFunciona('departamentos y agentes', deptos);
  assert.ok(t.includes('DIRECCIÓN, BUKOFLOW, PANACLAW, CLIENTES, PATRIMONIO y ATELIER'), t.slice(0, 600));
});

test('sin nombres propios sale la guía de fábrica', () => {
  assert.ok(textoComoFunciona('').includes('emails (Emails)'));
});
