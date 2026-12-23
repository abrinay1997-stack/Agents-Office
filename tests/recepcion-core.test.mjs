// La recepción de Dimitri: cuándo se pregunta, cómo se lee la respuesta y qué se dice (recepcion-core.mjs). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as rc from '../recepcion-core.mjs';
import { derivarHTML, toqueDerivar } from '../src/sub-recepcion.js';

const DEPTS = { marketing: { name: 'PANACLAW' }, fin: { name: 'PATRIMONIO' } };
const AG = [
  { id: 'ada', name: 'PUBLICIDAD', department: 'marketing', role: 'Anuncios', does: 'Lleva Meta', brief: 'x' },
  { id: 'invo', name: 'COBROS', department: 'fin', role: 'Cobros', does: 'Cobra', brief: 'x' },
  { id: 'crep', name: 'CLIENT REPORTS', department: 'fin', role: 'Reports', does: '', brief: '' },
];
const PREGUNTA = '¿Cuánto debería gastar en anuncios este mes?';

test('apagada salvo con true de verdad', () => {
  for (const v of [undefined, false, 'true', 1]) assert.equal(rc.recepcionEncendida({ deputy: { recepcion: v } }), false);
  assert.equal(rc.recepcionEncendida({ deputy: { recepcion: true } }), true); assert.equal(rc.recepcionEncendida(null), false);
});

test('qué mensajes pasan por la recepción y cuáles van directo a Dimitri', () => {
  const pasa = (x) => rc.pasaPorRecepcion({ texto: PREGUNTA, ...x });
  assert.equal(pasa({}), true);
  for (const x of [{ directo: true }, { adjuntos: 1 }, { elegida: true }, { estudio: true }, { context: { view: 'tareas', id: 't1' } }, { texto: 'ok dale' }, { texto: 'Mejor contéstame tú.' }, { texto: 'Dimitri, ¿qué opinas de esto?' }]) assert.equal(pasa(x), false, JSON.stringify(x));
  assert.equal(pasa({ mensajes: [{ who: 'sub', plan: { questions: ['¿Cuál producto?'] } }] }), false, 'está contestando una pregunta de Dimitri');
  assert.equal(pasa({ mensajes: [{ who: 'sub', plan: { questions: ['¿Cuál?'], answers: [{}] } }] }), true);
  assert.equal(pasa({ texto: rc.DIRECTO }), false, 'el botón de «Que me conteste Dimitri»');
});

test('la lista sale del roster vivo y deja fuera los puestos sin instrucciones', () => {
  const s = rc.sistemaRecepcion({ nombre: 'Dimitri', negocio: 'PanaClaw', agents: AG, depts: DEPTS });
  assert.match(s, /ada \| PUBLICIDAD \| PANACLAW/); assert.doesNotMatch(s, /crep/);
  assert.equal(rc.agentesReferibles(AG.map((a) => ({ ...a, brief: '' }))).length, 3, 'oficina recién estrenada: todos');
});

test('leer la respuesta: ids de verdad, sin repetidos; lo dudoso es de Dimitri', () => {
  const lee = (x) => rc.leerRecepcion(typeof x === 'string' ? x : JSON.stringify(x), AG);
  assert.deepEqual(lee('```json\n{"a":"agentes","agentes":[{"id":"ada","por":"Ve tu cuenta de Meta"},{"id":"ada"},{"id":"nadie"}]}\n```'), [{ id: 'ada', name: 'PUBLICIDAD', dept: 'marketing', por: 'Ve tu cuenta de Meta' }]);
  for (const x of [{ a: 'dimitri' }, { a: 'agentes', agentes: [{ id: 'crep' }] }, { a: 'agentes' }, 'no sé', '', '{roto']) assert.equal(lee(x), null, JSON.stringify(x));
});

test('lo que se le dice al dueño: uno o varios', () => {
  const uno = rc.textoRecepcion([{ id: 'ada', name: 'PUBLICIDAD', dept: 'marketing', por: 'Ve tu cuenta de Meta.' }], DEPTS);
  assert.match(uno, /Eso le toca a \*\*PUBLICIDAD\*\* \(PANACLAW\): Ve tu cuenta de Meta\.\n/); assert.match(uno, /pregúntale/); assert.match(uno, /contéstame tú/);
  const dos = rc.textoRecepcion([{ name: 'PUBLICIDAD', dept: 'marketing', por: '' }, { name: 'COBROS', dept: 'fin', por: 'x' }], DEPTS);
  assert.match(dos, /a 2 agentes/); assert.match(dos, /dime «reúnelos»/); assert.match(dos, /te contesta PUBLICIDAD, que lleva el asunto/);
});

test('«pregúntale»: por botón o escrito, solo para lo último que refirió', () => {
  const mensajes = [{ who: 'user', text: PREGUNTA }, { who: 'sub', derivar: [{ id: 'ada', name: 'PUBLICIDAD' }, { id: 'invo', name: 'COBROS' }] }];
  const p = (x) => rc.preguntaAlAgente({ texto: '', mensajes, ...x });
  assert.deepEqual(p({ texto: 'Pregúntale' }), { id: 'ada', pregunta: PREGUNTA }); assert.equal(p({ texto: 'Sí, pregúntale a Cobros' }).id, 'invo'); assert.equal(p({ agente: 'invo' }).id, 'invo');
  assert.equal(p({ agente: 'crep' }), null, 'un agente que no se refirió'); assert.equal(p({ texto: 'otra cosa' }), null);
  assert.equal(p({ texto: 'pregúntale', mensajes: [...mensajes, { who: 'user', text: 'x' }, { who: 'sub', text: 'y' }] }), null, 'ya se habló de otra cosa');
  assert.deepEqual(rc.historialDelAgente([{ who: 'sub', agente: { id: 'ada' }, pregunta: 'P', text: 'R' }, { who: 'sub', text: 'z' }], 'ada'), [{ who: 'user', text: 'P' }, { who: 'agent', text: 'R' }]);
});

test('los botones: solo en el último mensaje, con el nombre escapado', () => {
  const esc = (s) => String(s).replace(/</g, '&lt;'), m = { derivar: [{ id: 'ada', name: '<b>X' }] };
  assert.equal(derivarHTML(m, { esc }), ''); assert.equal(derivarHTML({}, { esc, activo: true }), '');
  const h = derivarHTML(m, { esc, activo: true }); assert.match(h, /data-rc-agente="ada"/); assert.doesNotMatch(h, /<b>X/); assert.match(h, /Que me conteste Dimitri/);
  const boton = (d, attrs = []) => ({ dataset: d, hasAttribute: (a) => attrs.includes(a) });
  assert.deepEqual(toqueDerivar(boton({ rcAgente: 'ada', rcNombre: 'PUBLICIDAD' })), { texto: 'Pregúntale a PUBLICIDAD.', extra: { agente: 'ada' } });
  assert.deepEqual(toqueDerivar(boton({}, ['data-rc-directo'])).extra, { directo: true }); assert.equal(toqueDerivar(boton({})), null); assert.equal(toqueDerivar(null), null);
});
