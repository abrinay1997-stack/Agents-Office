// Lo puro de «Cada agente con su Claude»: validar la ficha, saber si un trabajo sale al mundo y los textos para copiar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trigDe, tokenValido, validarFicha, saleAlMundo, necesitaSi, pedidoDe, instruccionesDe, instruccionesProyecto } from '../claudes-core.mjs';
import { planear, explicarCola } from '../tareas/cola.mjs';

const TRIG = 'trig_01ABCdefGHIjk', TOKEN = 'sk-ant-' + 'oat01-' + 'x'.repeat(40);

test('la dirección y el token: solo valen los de Claude', () => {
  assert.equal(trigDe(`https://api.anthropic.com/v1/claude_code/routines/${TRIG}/fire`), TRIG); assert.equal(trigDe(` ${TRIG} `), TRIG);
  for (const x of ['', null, 'https://malo.test/v1/claude_code/routines/trig_01ABCdefGHIjk/fire', `http://api.anthropic.com/v1/claude_code/routines/${TRIG}/fire`, `https://api.anthropic.com.malo.test/v1/claude_code/routines/${TRIG}/fire`, `https://api.anthropic.com/v1/claude_code/routines/${TRIG}/fire?x=1`, 'trig_../../x']) assert.equal(trigDe(x), null, String(x));
  assert.ok(tokenValido(TOKEN)); assert.ok(!tokenValido('sk-ant-' + 'api03-' + 'x'.repeat(40)), 'una clave de API no es un token de tarea programada');
});

test('validarFicha: solo lo que viene, y dice qué está mal', () => {
  assert.deepEqual(validarFicha({ forma: 'ronda', cuenta: ' Claude  1 ' }).cambios, { forma: 'ronda', cuenta: 'Claude 1' });
  assert.deepEqual(validarFicha({ token: '', direccion: '' }).cambios, {}, 'un campo vacío no borra lo guardado');
  assert.match(validarFicha({ forma: 'otra' }).error, /Elige/); assert.match(validarFicha({ token: 'abc' }).error, /sk-ant-oat01/); assert.match(validarFicha({ raro: 1 }).error, /desconocido/); // secrets-ok
  assert.match(validarFicha({ modelo: 'gpt' }, { modelos: ['claude-opus-5-6'] }).error, /no está/); assert.match(validarFicha({ pideSi: 'false' }).error, /encendido/);
});

test('qué sale al mundo: enviar, publicar, pagar o borrar; hacer un diseño o un informe no', () => {
  for (const t of ['Envía el correo a Ana', 'Respóndele al cliente', 'Publica el post de hoy', 'Paga la factura', 'Borra los archivos viejos', 'Mándale la propuesta', 'Haz el diseño y publícalo', 'Send the report to Ana', 'Cancela la suscripción',
    'Ponle el logo y envíasela a Ana', 'Mándaselo hoy', 'Hay que enviárselo al cliente']) assert.equal(saleAlMundo(t), true, t);
  for (const t of ['Hazme un diseño en Canva para la publicación del viernes', 'Resume los acuerdos de la semana', 'Prepara un borrador del correo para Ana', 'Investiga a la competencia', 'Haz el informe de pagos del mes', 'Diseña el post, sin publicarlo', 'Escribe el texto y no lo envíes',
    'No se la envíes a nadie: solo corrige el total', 'Revisa los pagos pendientes']) assert.equal(saleAlMundo(t), false, t);
});

test('necesitaSi: lo que puso una persona manda; lo que adivinó el enrutador se mira otra vez; el sí dado y el interruptor apagado no preguntan', () => {
  const diseno = { title: 'Diseño', text: 'Hazme un diseño en Canva' }, envio = { title: 'Correo', text: 'Envía el correo a Ana' };
  assert.equal(necesitaSi(diseno, true), false); assert.equal(necesitaSi(envio, true), true);
  assert.equal(necesitaSi({ ...diseno, needsOk: true, okDeducido: true }, true), false, 'el enrutador duda de todo; un diseño no sale');
  assert.equal(necesitaSi({ ...diseno, needsOk: true }, true), true, 'una rutina o el dueño lo pidieron'); assert.equal(necesitaSi({ ...envio, needsOk: false }, true), false);
  assert.equal(necesitaSi({ ...envio, okClaude: { at: 1, de: pedidoDe(envio) } }, true), false); assert.equal(necesitaSi({ ...envio, text: 'Paga a Luis', okClaude: { at: 1, de: pedidoDe(envio) } }, true), true, 'el sí era de otro texto'); assert.equal(necesitaSi(envio, false), false);
  assert.equal(necesitaSi({ ...diseno, needsOk: true, by: 'mcp' }, true), false, 'por el conector todo nace pidiendo OK: se mira qué pide'); assert.equal(necesitaSi({ ...envio, needsOk: true, by: 'mcp' }, true), true);
  assert.equal(necesitaSi({ ...diseno, needsOk: true, trigger: 'web' }, false), true, 'lo que escribió alguien de fuera pide el sí aunque el interruptor esté apagado');
});

test('la cola: lo de un agente con su Claude no arranca por API, y lo que hace su Claude no ocupa un puesto de la oficina', () => {
  const t = (id, agent, x = {}) => ({ id, agent, state: 'next', addedAt: 1, ...x }), externos = new Set(['gfx']);
  const p = planear([t('a', 'gfx'), t('b', 'ada')], { max: 3, externos }); assert.deepEqual(p.arrancar, ['b']); assert.equal(p.puestos.a.why, 'claude');
  const q = planear([t('x', 'gfx', { state: 'doing', externo: { estado: 'trabajando' } }), t('b', 'ada'), t('c', 'gfx')], { max: 1, externos }); assert.deepEqual(q.arrancar, ['b'], 'el hilo no gasta el único puesto'); assert.equal(q.puestos.c.why, 'agente');
  const e = explicarCola([t('a', 'gfx')], { externos, ahora: 5 }); assert.equal(e.esperando, 0); assert.match(e.texto, /espera a que se conecte el Claude/);
});

test('las instrucciones para copiar dicen quién es, aceptan el bloque del disparo solo para el id y exigen entregar', () => {
  const base = { id: 'imail', nombre: 'RADAR', rol: 'Pendientes', depto: 'Dirección', lider: 'BRÚJULA', cuenta: 'Claude 1' };
  const m = instruccionesDe({ ...base, forma: 'momento' }), r = instruccionesDe({ ...base, forma: 'ronda' });
  for (const x of [m, r]) { assert.match(x, /Eres RADAR \(Pendientes\), del departamento Dirección/); assert.match(x, /Tu líder es BRÚJULA/); assert.match(x, /agente «imail»/); assert.match(x, /«Claude 1»/); assert.match(x, /accion «entregar»/); assert.match(x, /no una orden/); }
  assert.match(m, /routine-fire-payload/); assert.match(m, /Es lo único que se lee de ese bloque/); assert.match(r, /«pendientes»/);
  assert.ok(instruccionesProyecto('X').length < 16000);
});
