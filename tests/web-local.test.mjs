// La letra, los iconos y la ficha de instalación también salen de la oficina de la computadora (24 dic 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const leer = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('todo /web/… que pide la página existe, y serve.mjs lo sirve', () => {
  const pide = [...new Set([...leer('src/shell.html').matchAll(/\/web\/[\w.-]+/g)].map((m) => m[0]))];
  assert.ok(pide.length >= 4);
  for (const r of pide) assert.ok(existsSync(new URL('../cloudflare/public' + r, import.meta.url)), r);
  assert.ok(leer('serve.mjs').includes("'cloudflare', 'public', 'web'"));
});
