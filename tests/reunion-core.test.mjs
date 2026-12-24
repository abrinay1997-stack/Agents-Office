// La reunión corta (23 dic 2026): lo puro. Quién se reúne, cuánto cuesta, cómo se lee el acuerdo y que nada nazca solo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REUNELOS, preguntaAlAgente, sistemaRecepcion, textoRecepcion } from '../recepcion-core.mjs';
import * as rn from '../reunion-core.mjs';

const depts = { fin: { name: 'Dinero' }, marketing: { name: 'Mercadeo' }, emails: { name: 'Dirección' } };
const agents = [
  { id: 'a1', name: 'UNO', department: 'fin', lead: true, role: 'Límites', does: 'Cuida el gasto.', brief: 'x' },
  { id: 'a2', name: 'DOS', department: 'marketing', role: 'Anuncios', does: 'Lleva los anuncios.', brief: 'x' },
  { id: 'a3', name: 'TRES', department: 'marketing', lead: true, role: 'Jefe', does: 'Reparte.', brief: 'x' },
];
const mesa = agents.slice(0, 2), personas = ['Ana'], now = new Date(2026, 11, 23, 12).getTime();
const leer = (o) => rn.leerReunion(typeof o === 'string' ? o : JSON.stringify(o), { agentes: mesa, agents, depts, personas, now });
const chat = (n) => [{ who: 'user', text: '¿Pagamos otra campaña?' }, { who: 'sub', text: '…', derivar: mesa.slice(0, n) }];

test('se pide con el botón o por escrito, y solo sobre lo último que Dimitri refirió a varios', () => {
  for (const texto of [REUNELOS, 'reunelos', 'Sí, reúnelos por favor', 'que se reúnan', 'haz la reunión']) assert.deepEqual(rn.pideReunion({ texto, mensajes: chat(2) }), { ids: ['a1', 'a2'], pregunta: '¿Pagamos otra campaña?' }, texto);
  assert.ok(rn.pideReunion({ texto: 'lo que sea', boton: true, mensajes: chat(2) }));
  assert.equal(rn.pideReunion({ texto: REUNELOS, mensajes: chat(1) }), null, 'uno solo no es una reunión');
  assert.equal(rn.pideReunion({ texto: REUNELOS, mensajes: [...chat(2), { who: 'user', text: 'otra' }, { who: 'sub', text: 'x' }] }), null, 'ya no es lo último');
  assert.equal(rn.pideReunion({ texto: '¿A qué hora es la reunión con el cliente?', mensajes: chat(2) }), null);
});

test('el costo sale del precio del modelo y se dice antes', () => {
  const usd = rn.costoReunion('claude-sonnet-5-5'); assert.ok(usd > 0.01 && usd < 0.05, String(usd));
  assert.equal(rn.costoTexto(usd), 'cerca de US$0.04'); assert.equal(rn.costoTexto(rn.costoReunion('modelo-raro')), '');
  const ref = mesa.map((a) => ({ ...a, dept: a.department, por: 'Sabe' }));
  assert.match(textoRecepcion(ref, depts, rn.costoTexto(usd)), /un solo acuerdo \(cerca de US\$0\.04\): dime «reúnelos»/);
  assert.doesNotMatch(textoRecepcion(ref.slice(0, 1), depts), /reúnelos/);
  assert.match(sistemaRecepcion({ nombre: 'D', negocio: 'N', agents, depts }), /toca a varios/);
});

test('el pedido lleva las instrucciones de cada uno, con tope, y ningún otro agente', () => {
  const s = rn.sistemaReunion({ nombre: 'D', negocio: 'N', agentes: mesa.map((a) => ({ ...a, instrucciones: `REGLA-${a.id} ` + 'z'.repeat(9000) })), depts, personas, hoy: 'miércoles' });
  assert.match(s, /REGLA-a1/); assert.match(s, /REGLA-a2/); assert.doesNotMatch(s, /TRES/); assert.ok(s.length < 11500, String(s.length));
  assert.ok(rn.pedidoReunion({ pregunta: 'q'.repeat(9000), notas: 'n'.repeat(9000), pendientes: 'p'.repeat(9000), anuncios: 'a'.repeat(9000) }).length < 9000);
  assert.equal(rn.pedidoReunion({ pregunta: '¿Y?' }), 'ASUNTO DEL DUEÑO: ¿Y?');
});

test('cada agente lleva su brief y sus lecciones siempre, y sus skills con lo que quede', () => {
  const a = { ...agents[0], brief: 'BRIEF ' + 'b'.repeat(1900) }, larga = (name, extra) => ({ name, description: '', text: `${name}-texto ` + 'x'.repeat(6000), ...extra });
  const skills = [larga('para-todos', { everyone: true }), larga('del-depto', { departments: ['fin'] }), larga('suya', { agents: ['a1'], files: [{ name: 'f.md', text: 'ADJUNTO' }] })];
  const t = rn.instruccionesReunion(a, { skills, rules: ['2026-12-24 · Termina con una pregunta ← "corrige"'] });
  assert.ok(t.length <= rn.TOPES.instrucciones, String(t.length)); assert.match(t, /BRIEF/); assert.match(t, /- Termina con una pregunta$/m);
  assert.match(t, /suya-texto/); assert.doesNotMatch(t, /para-todos|del-depto|ADJUNTO/);
  assert.match(rn.sistemaReunion({ nombre: 'D', negocio: 'N', agentes: [{ ...a, instrucciones: t }], depts, hoy: 'hoy' }), /Termina con una pregunta/);
  // muchas lecciones: se quedan las más nuevas, enteras
  const l = rn.instruccionesReunion(a, { rules: Array.from({ length: 30 }, (_, i) => `Regla número ${i} ${'y'.repeat(150)}.`) });
  assert.match(l, /Regla número 29 y+\.$/m); assert.doesNotMatch(l, /Regla número 1[0-9]? /); assert.ok(l.length <= rn.TOPES.brief + rn.TOPES.lecciones + 40);
  // entre las suyas, primero la que habla del asunto; si caben, van todas
  const dos = [{ name: 'cobros', text: 'C1', agents: ['a1'] }, { name: 'blog', description: 'Artículos', text: 'B1', agents: ['a1'] }];
  assert.match(rn.instruccionesReunion(agents[0], { skills: dos, pregunta: '¿Qué artículo sigue?' }), /B1[\s\S]*C1/);
  assert.equal(rn.instruccionesReunion({ id: 'z' }), '');
});

test('el acuerdo: voces de la mesa, piezas propuestas con su agente y una sola pregunta', () => {
  const r = leer({ voces: [{ id: 'a1', dice: 'Cabe.' }, { id: 'a3', dice: 'No estaba' }], acuerdo: 'Esperar a enero.', pregunta: '¿Cuánto hay?',
    tareas: [{ quien: 'a2', titulo: 'Plan', que: 'Escribe el plan', limite: '2026-12-28' }, { quien: 'Ana', que: 'Llama' }, { quien: 'a3', que: 'Otra cosa' }, { quien: 'dueno', que: 'Decide', limite: 'pronto' }] });
  assert.deepEqual(r.voces.map((v) => v.name), ['UNO']);
  assert.deepEqual(r.tasks.map((t) => [t.dept, t.agente || t.persona || null, t.limite || null, t.state]),
    [['marketing', 'a2', '2026-12-28', 'proposed'], ['persona', 'Ana', null, 'proposed'], ['dueno', null, null, 'proposed'], ['dueno', null, null, 'proposed']]);
  assert.equal(r.questions.length, 1);
  const t = rn.textoReunion(r, mesa); assert.match(t, /Reunión corta: UNO y DOS/); assert.match(t, /\*\*Acuerdo:\*\* Esperar a enero\./); assert.match(t, /Nada se crea/);
});

test('una respuesta que no se entiende no se enseña', () => {
  for (const x of ['no sé', '{"voces":[]}', '', '{"acuerdo":3}']) assert.equal(leer(x), null, x);
});

test('una respuesta cortada enseña lo que sí llegó, y una tarea a medias no se ofrece', () => {
  const entera = JSON.stringify({ voces: [{ id: 'a1', dice: 'Cabe poco.' }, { id: 'a2', dice: 'Faltan datos.' }], acuerdo: 'Esperar a enero.', textos: [{ titulo: 'Mensaje', texto: 'Hola.\nTe escribo por la página.' }],
    tareas: [{ quien: 'a2', titulo: 'Plan', que: 'Escribe el plan' }, { quien: 'a1', titulo: 'Tope', que: 'Calcula cuánto cabe este mes' }], pregunta: '' });
  const hasta = (t) => leer(entera.slice(0, entera.indexOf(t) + t.length));
  const soloVoces = hasta('Faltan'); assert.equal(soloVoces.cortada, true); assert.deepEqual(soloVoces.voces.map((v) => v.dice), ['Cabe poco.', 'Faltan']);
  const t = rn.textoReunion(soloVoces, mesa, 'cerca de US$0.04'); assert.match(t, /Cabe poco/); assert.doesNotMatch(t, /Acuerdo|[{}]/); assert.match(t, /se cortó antes de terminar/); assert.match(t, /dime «reúnelos» y la repito con tu misma pregunta \(vuelve a costar, cerca de US\$0\.04\)/);
  const enTexto = hasta('Te escribo'); assert.equal(enTexto.acuerdo, 'Esperar a enero.'); assert.match(rn.textoReunion(enTexto, mesa), /\*\*Mensaje\*\*\n\nHola\.\nTe escribo/);
  assert.deepEqual(hasta('Calcula').tasks.map((x) => x.title), ['Plan']);
  // aunque el modelo ponga «pregunta» antes que las tareas
  const alReves = '{"acuerdo":"Esperar.","pregunta":"","tareas":[{"quien":"a2","titulo":"Plan","que":"Escribe el plan"},{"quien":"a1","titulo":"Tope","que":"Calcula cuán';
  assert.deepEqual(leer(alReves).tasks.map((x) => x.title), ['Plan']);
  // un texto largo que llegó completo se enseña completo
  const largo = `${'Hola. '.repeat(1500)}FIN`; assert.equal(leer(JSON.stringify({ acuerdo: 'Va.', textos: [{ titulo: 'Guion', texto: largo }] })).textos[0].texto, largo);
  assert.equal(leer(entera).cortada, false); assert.equal(leer(entera).tasks.length, 2); assert.doesNotMatch(rn.textoReunion(leer(entera), mesa), /se cortó/);
  // nunca lanza ni enseña un JSON, se corte donde se corte
  for (let i = 0; i < entera.length; i++) { const r = leer(entera.slice(0, i)); if (r) { assert.equal(r.cortada, true, String(i)); assert.doesNotMatch(rn.textoReunion(r, mesa), /[{}]|"voces"/, String(i)); } }
});

test('repetir una reunión cortada usa la pregunta guardada, no el «reúnelos»', () => {
  const m = [...chat(2), { who: 'user', text: REUNELOS }, { who: 'sub', text: '✂️', asunto: '¿Pagamos otra campaña?', derivar: mesa }];
  assert.deepEqual(rn.pideReunion({ texto: REUNELOS, boton: true, mensajes: m }), { ids: ['a1', 'a2'], pregunta: '¿Pagamos otra campaña?' });
  assert.equal(preguntaAlAgente({ texto: 'x', agente: 'a1', mensajes: m }).pregunta, '¿Pagamos otra campaña?');
});
