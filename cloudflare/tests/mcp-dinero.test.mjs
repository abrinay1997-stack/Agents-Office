// LA REGLA DEL DINERO del conector MCP (no negociable): un token de MCP NUNCA canjea un testigo de gasto. El alcance «gasto» solo permitirá, en fases futuras, PREPARAR un gasto; el segundo paso
// lo da una persona en la oficina o en Telegram. Este test falla si el registro deja pasar una herramienta que canjee un testigo, o un argumento que lo lleve, o un nombre que suene a aprobar/enviar/publicar/pagar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearRegistro, PROPIEDADES_PROHIBIDAS, herramientas } from '../worker/lib/mcp/registro.js';
import '../worker/lib/mcp/servidor.js'; // carga todas las herramientas reales

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ok = (extra = {}) => ({ dominio: 'prueba', nombre: 'dinero_prueba', descripcion: 'Una herramienta de prueba.', esquema: { type: 'object', properties: {}, additionalProperties: false }, alcance: 'gasto', soloLectura: false, soloPrepara: true, ejecutar: async () => 'x', ...extra });

test('el registro NO admite una herramienta que canjee un testigo de gasto', () => {
  const r = crearRegistro();
  assert.throws(() => r.registrar(ok({ canjeaGasto: true })), /nunca canjea|ninguna herramienta MCP canjea/);
  assert.throws(() => r.registrar(ok({ canjeaTestigo: true })), /canjea/);
  r.registrar(ok()); // una que PREPARA el gasto (sin testigo) sí cabe en el alcance «gasto»
});

test('…ni un argumento que lleve o reciba el testigo (a cualquier profundidad, con cualquier mayúscula)', () => {
  for (const p of PROPIEDADES_PROHIBIDAS) {
    const r = crearRegistro();
    assert.throws(() => r.registrar(ok({ esquema: { type: 'object', properties: { [p]: { type: 'string' } }, additionalProperties: false } })), /testigo de un gasto/, p);
    assert.throws(() => r.registrar(ok({ esquema: { type: 'object', properties: { datos: { type: 'object', properties: { [p.toUpperCase()]: { type: 'string' } } } }, additionalProperties: false } })), /testigo de un gasto/, p + ' anidado');
  }
  assert.ok(['confirmacion', 'testigo'].every((p) => PROPIEDADES_PROHIBIDAS.includes(p)), '`confirmacion` es el argumento con que anuncios/acciones.mjs canjea el segundo paso');
});

test('…ni un nombre que suene a aprobar, enviar, publicar, pagar o restablecer (como tests/control-oficina.test.mjs)', () => {
  for (const n of ['aprobar_gasto', 'canjear_testigo', 'confirmar_gasto', 'enviar_correo', 'publicar_pieza', 'pagar_factura', 'restablecer_oficina', 'borrar_cuenta', 'aprueba_todo']) {
    assert.throws(() => crearRegistro().registrar(ok({ nombre: n })), /nombre/, n);
  }
});

test('el registro REAL del Worker cumple lo mismo: ninguna herramienta que gaste hoy, ninguna con esos argumentos ni esos nombres', () => {
  const todas = herramientas(); assert.ok(todas.length >= 1);
  // P3b: las del Estudio que gastan existen, pero SOLO PREPARAN (alcance «gasto» + soloPrepara); ninguna otra lleva ese alcance
  assert.deepEqual(todas.filter((h) => h.alcance === 'gasto').map((h) => h.nombre).sort(), ['aplicar_preset', 'crear_lote', 'generar_imagen', 'generar_musica', 'generar_video', 'generar_voz']);
  for (const h of todas.filter((x) => x.alcance === 'gasto')) assert.equal(h.soloPrepara, true, `${h.nombre}: por MCP solo prepara`);
  for (const h of todas) {
    const json = JSON.stringify(h.esquema).toLowerCase();
    for (const p of PROPIEDADES_PROHIBIDAS) assert.ok(!json.includes(`"${p}"`), `${h.nombre} lleva «${p}»`);
    assert.doesNotMatch(h.nombre, /(aprobar|canjear|enviar|publicar|pagar|restablecer)/);
  }
});

test('el código del conector no sabe canjear un testigo de gasto: no importa anuncios/acciones ni toca `confirmacion` fuera del registro que lo prohíbe', () => {
  const arch = (d, acc = []) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) arch(p, acc); else if (n.endsWith('.js')) acc.push(p); } return acc; };
  const fuentes = [...arch(join(RAIZ, 'worker/lib/mcp')), join(RAIZ, 'worker/modulos/mcp.js')];
  for (const f of fuentes) {
    const t = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    // ÚNICA excepción (P5, carril anuncios): `dominios/anuncios.js` llama a `acc.accion` con `por: 'asistente'` para PAUSAR y BAJAR un presupuesto (el módulo HTTP borraría `por` y trataría el token como el dueño).
    // El papel «asistente» no puede gastar ni confirmar (anuncios/acciones.mjs: 403) y mcp-anuncios.test.mjs fija que ese archivo solo tiene esa llamada, con tipo literal y sin testigos.
    const excepcion = /dominios[\\/]anuncios\.js$/.test(f);
    if (excepcion) assert.equal((t.match(/anuncios-nube/g) || []).length, 1, `${f}: solo el import perezoso de conAnuncios/asegurarCuentas`);
    else assert.doesNotMatch(t, /anuncios\/acciones|anuncios-nube|lib\/anuncios/, `${f}: el conector no llama al ejecutor de gasto`);
    // SEGUNDA excepción (28 dic 2026, pedida por el dueño): `total/puente.js`, el del alcance «total». Solo lo llaman las herramientas de ese alcance (abajo) y mcp-total.test.mjs fija que pregunta antes y que el testigo no sale.
    if (!/registro\.js$|total[\\/]puente\.js$/.test(f)) assert.doesNotMatch(t, /\bconfirmacion\b|\bcanjear\b|testigo de gasto/i, `${f}: un token de MCP no maneja el testigo de un gasto`);
  }
});

test('el puente que sí da el segundo paso solo lo importan dominios/total.js y dominios/mando.js, y todas las herramientas de esos dominios piden el alcance «total»', async () => {
  const arch = (d, acc = []) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) arch(p, acc); else if (n.endsWith('.js')) acc.push(p); } return acc; };
  const quien = arch(join(RAIZ, 'worker')).filter((f) => /total\/puente\.js'/.test(readFileSync(f, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '')));
  assert.deepEqual(quien.map((f) => f.split(/[\\/]/).at(-1)).sort(), ['mando.js', 'total.js']);
  const { herramientasDe } = await import('../worker/lib/mcp/registro.js'); await import('../worker/lib/mcp/dominios/index.js');
  const t = herramientasDe('total', 'mando'); assert.ok(t.length >= 8); for (const h of t) assert.equal(h.alcance, 'total', h.nombre);
});

test('el registro del dinero está escrito: el contrato de registro.js dice que el segundo paso es de una persona', () => {
  const t = readFileSync(join(RAIZ, 'worker/lib/mcp/registro.js'), 'utf8');
  assert.match(t, /LA REGLA DEL DINERO/); assert.match(t, /paso 2 lo da una persona/);
});

test('LISTA BLANCA: un objeto raíz abierto no entra, y una herramienta de gasto debe declarar soloPrepara', () => {
  const r = crearRegistro();
  assert.throws(() => r.registrar(ok({ esquema: { type: 'object', properties: {} } })), /additionalProperties/, 'sin additionalProperties');
  assert.throws(() => r.registrar(ok({ esquema: { type: 'object', properties: {}, additionalProperties: true } })), /additionalProperties/, 'objeto libre');
  assert.throws(() => r.registrar(ok({ soloPrepara: undefined })), /soloPrepara/, 'gasto sin declarar que solo prepara');
  assert.throws(() => r.registrar(ok({ soloPrepara: false })), /soloPrepara/);
  const buena = r.registrar(ok()); assert.equal(buena.soloPrepara, true);
  const oficina = r.registrar(ok({ nombre: 'otra_cosa', alcance: 'oficina', soloPrepara: undefined })); assert.equal(oficina.soloPrepara, false, 'las de oficina no lo necesitan');
});

test('más nombres y argumentos que huelen a gastar o a canjear: gastar, activar, subir_presupuesto, token, confirm, ok', () => {
  for (const n of ['gastar', 'gastar_ya', 'activar', 'activar_campana', 'subir_presupuesto', 'reanudar_anuncio', 'relanzar']) assert.throws(() => crearRegistro().registrar(ok({ nombre: n })), /nombre/, n);
  for (const a of ['token', 'confirm', 'ok', 'Token', 'OK']) assert.throws(() => crearRegistro().registrar(ok({ esquema: { type: 'object', properties: { [a]: { type: 'boolean' } }, additionalProperties: false } })), /testigo de un gasto/, a);
});
