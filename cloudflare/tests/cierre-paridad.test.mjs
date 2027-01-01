// Un solo cierre (plan del puente, E6): la misma tarea y el mismo texto, entregados por API (ejecutor.js) y por la IA propia del agente (mi_trabajo → entrega-ia.js),
// terminan igual. Y lo delicado que hace su IA, que ningún jefe revisa, espera en Aprobaciones «sin revisión del jefe»: aprobarlo lo CIERRA, sin otro hilo y sin permiso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { oficina, URL_, TOKEN } from './claudes-ayudas.mjs';
import { crearFetch, texto } from './agentes-ayudas.mjs';
import { cadaMinuto } from '../worker/modulos/agentes.js';
const O = { skip: SALTAR };
const RONDA = { forma: 'ronda', cuenta: 'Claude 1' };
/** Lo que tiene que salir igual por los dos caminos. */
const foto = (t) => ({ state: t.state, person: t.person || null, needsOk: !!t.needsOk, approved: !!t.approved, revisions: t.revisions || 0, result: t.result, draft: t.state === 'waiting' ? t.draft : null, porque: t.handoff?.why || null, error: !!t.error,
  sinMarcas: !t.tomadaPor && !t.corrida && !t.approving });
/** Una oficina con `riley` por API y `gfx` con su IA (en su ronda), y un modelo de mentira que contesta lo que diga el guion. */
async function dos(guion = []) {
  const o = await oficina(), yo = await o.conectar(), f = crearFetch({ guion }); await o.guardar(RONDA);
  o.api = async (n = 1) => { for (let i = 0; i < n; i++) { o.m.avanzar(60_000); await cadaMinuto(o.m.env, { fetchFn: f.fetchFn, ahora: o.m.ahora }); } };
  o.si = async (id) => { assert.equal((await o.m.admin('POST', `/api/tasks/${id}/approve`, {})).status, 200); await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(id).run(); await o.api(2); };
  o.par = async (c = {}, cIA = {}) => [await o.tarea({ agent: 'riley', title: 'Cartel', text: 'Haz el cartel de enero.', needsOk: false, ...c }), await o.tarea({ title: 'Cartel', text: 'Haz el cartel de enero.', needsOk: false, ...c, ...cIA })];
  o.entrega = async (id, resultado, extra = {}) => { const p = await yo({ accion: 'tomar', tarea: id }); assert.equal(p.mal, false, p.t); const r = await yo({ accion: 'entregar', tarea: id, resultado, ...extra }); assert.equal(r.mal, false, r.t); return r.t; };
  return Object.assign(o, { yo, f });
}
const iguales = async (o, a, b, que) => { const [x, y] = [foto(await o.ver(a.id)), foto(await o.ver(b.id))]; assert.deepEqual(y, x, que); assert.ok(x.sinMarcas, que); return x; };

test('HECHA, ESPERA y PERSONA: lo mismo por API y por su IA', O, async () => {
  const o = await dos([texto('Listo el cartel.\nFuentes: nota de marca.'), texto('Borrador del cartel.\nSale: nada todavía, falta tu visto bueno para mandarlo a imprenta.'), texto('PASAR A UNA PERSONA: falta la firma del cliente.\nDejé el arte listo.')]);
  const [a, b] = await o.par(); await o.api(); await o.entrega(b.id, 'Listo el cartel.\nFuentes: nota de marca.');
  assert.equal((await iguales(o, a, b, 'hecha')).state, 'done');
  const [c, d] = await o.par({ title: 'Imprenta', needsOk: true }, { needsOk: false }); await o.api(); // con su IA, «pide el OK» lo dice al entregar
  assert.match(await o.entrega(d.id, 'Borrador del cartel.\nSale: nada todavía, falta tu visto bueno para mandarlo a imprenta.', { pide_ok: true }), /Espera el sí del dueño/);
  const e = await iguales(o, c, d, 'espera'); assert.equal(e.state, 'waiting'); assert.match(e.draft, /Borrador del cartel/);
  const [g, h] = await o.par({ title: 'Contrato' }); await o.api();
  assert.match(await o.entrega(h.id, 'PASAR A UNA PERSONA: falta la firma del cliente.\nDejé el arte listo.'), /una persona/);
  const p = await iguales(o, g, h, 'persona'); assert.deepEqual([p.state, p.person, p.result, p.porque], ['next', 'Tú', 'falta la firma del cliente.\nDejé el arte listo.', 'falta la firma del cliente. Dejé el arte listo.']);
  assert.equal(o.m.db.prepare("select count(*) n from filas where coleccion = 'avisos' and json like '%pasa «Contrato» a Tú%'").get().n, 2, 'un aviso por cada una');
  assert.equal(o.disparos.length, 0);
});

test('CON EL SÍ: borrador + AFTER YOUR OK + reporte, y queda aprobada, por los dos caminos', O, async () => {
  const B = 'Correo para ana@x.com: «Hola Ana, va el cartel».\nSale: un correo a ana@x.com.';
  const o = await dos([texto(B), texto('Enviado a ana@x.com.')]);
  const [a, b] = await o.par({ title: 'Correo a Ana', text: 'Prepara el correo para Ana con el cartel.', needsOk: true }, { needsOk: false });
  await o.api(); await o.entrega(b.id, B, { pide_ok: true }); await iguales(o, a, b, 'los dos esperan');
  await o.si(a.id); await o.si(b.id);
  const p = await o.yo({ accion: 'tomar', tarea: b.id }); assert.match(p.t, /TIENES EL SÍ/); assert.match(p.t, /EL BORRADOR APROBADO/);
  await o.yo({ accion: 'entregar', tarea: b.id, resultado: 'Enviado a ana@x.com.' });
  const x = await iguales(o, a, b, 'tras el sí'); assert.deepEqual([x.state, x.approved], ['done', true]); assert.equal(x.result, `${B}\n\n---\nAFTER YOUR OK\nEnviado a ana@x.com.`);
  assert.ok((await o.ver(b.id)).approvedAt);
});

test('REHECHA: la devolución cuenta y la corrección queda como lección, también con su IA (sin preguntarle a ninguna)', O, async () => {
  const o = await dos([texto('Versión uno.\nSale: nada.'), texto('Versión dos, más corta.\nSale: nada.'), texto('{"standing": false, "rule": ""}')]);
  const [a, b] = await o.par({ title: 'Texto del cartel', needsOk: true }, { needsOk: false });
  await o.api(); await o.entrega(b.id, 'Versión uno.\nSale: nada.', { pide_ok: true });
  for (const t of [a, b]) assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/reject`, { feedback: 'Más corto, sin adjetivos' })).status, 200);
  await o.api(2); const antes = o.f.registro.anthropic.length;
  const p = await o.yo({ accion: 'tomar', tarea: b.id }); assert.match(p.t, /Más corto, sin adjetivos/); await o.yo({ accion: 'entregar', tarea: b.id, resultado: 'Versión dos, más corta.\nSale: nada.' });
  const x = await iguales(o, a, b, 'rehecha'); assert.deepEqual([x.state, x.revisions], ['waiting', 1]); assert.match(x.draft, /Versión dos/);
  const lec = (id) => JSON.parse(o.m.db.prepare('select json from docs where clave = ?').get('feedback.' + id)?.json || '{}');
  assert.match(JSON.stringify(lec('riley')), /Más corto, sin adjetivos/); assert.match((lec('gfx').oneOffs || []).join('\n'), /Más corto, sin adjetivos/, 'la lección de su IA, sin clasificar');
  assert.equal(o.f.registro.anthropic.length, antes, 'la entrega de su IA no llama al modelo');
});

test('DELICADA: por API la revisa el jefe; con su IA espera «sin revisión del jefe» y aprobarla la CIERRA: 0 disparos, 0 llamadas al modelo, ningún permiso', O, async () => {
  const INFORME = 'Cierre de octubre: ingresos 12.000, gastos 9.500.\nFuentes: libro de octubre.';
  const o = await dos([texto(INFORME), texto('{"ok": true}')]); await o.guardar({ forma: 'momento', cuenta: 'Claude 1', direccion: URL_, token: TOKEN, pideSi: false }, 'invo');
  const a = await o.tarea({ dept: 'fin', agent: 'apay', title: 'Cierre del mes', text: 'Haz el cierre de octubre.', needsOk: false }); await o.api();
  const x = await o.ver(a.id); assert.equal(x.state, 'done'); assert.equal(x.review?.ok, true, 'por API: revisada por el jefe');
  const b = await o.tarea({ dept: 'fin', agent: 'invo', title: 'Cierre del mes', text: 'Haz el cierre de octubre.', needsOk: false }); await o.minuto(); assert.equal(o.disparos.length, 1);
  const yo = (q) => o.yo({ agente: 'invo', ...q });
  assert.equal((await yo({ accion: 'tomar', tarea: b.id })).mal, false); const dijo = await yo({ accion: 'entregar', tarea: b.id, resultado: INFORME }); assert.equal(dijo.mal, false, dijo.t); assert.match(dijo.t, /lo lee el dueño/);
  let y = await o.ver(b.id); assert.deepEqual([y.state, y.revisar, y.draft, !!y.needsOk], ['waiting', true, INFORME, false]); assert.match(y.ask, /sin revisión del jefe/);
  const modelo = o.modelo.length + o.f.registro.anthropic.length;
  assert.equal((await o.m.admin('POST', `/api/tasks/${b.id}/approve`, {})).status, 200); await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(b.id).run(); await o.minuto(); await o.minuto();
  y = await o.ver(b.id); assert.deepEqual([y.state, y.approved, y.result, y.error], ['done', true, INFORME, false]); assert.ok(!y.okClaude && !y.revisar && !y.corrida && !y.tomadaPor && y.externo?.estado === 'entregado' && (y.intento || 1) === 1, 'ni permiso ni intento nuevo');
  assert.equal(o.disparos.length, 1, 'aprobar no abrió otro hilo'); assert.equal(o.modelo.length + o.f.registro.anthropic.length, modelo, 'ni una llamada al modelo');
  assert.ok(y.note, 'con su nota en el Cerebro, como toda tarea hecha');
  assert.equal((await yo({ accion: 'tomar', tarea: b.id })).mal, true, 'ya está cerrada');
  // una rutina que alguien dejó «sin OK» a mano se respeta; y lo que no es delicado no se para
  const r = await o.tarea({ dept: 'fin', agent: 'invo', title: 'Lista de vencidas', text: 'Lista las facturas vencidas.', needsOk: false, routine: 'vencidas' }); await o.minuto();
  await yo({ accion: 'tomar', tarea: r.id }); await yo({ accion: 'entregar', tarea: r.id, resultado: 'Tres vencidas.' }); assert.equal((await o.ver(r.id)).state, 'done');
  // devuelta y rehecha, sigue siendo «léela y ciérrala»: cuenta la devolución y, al aprobarla, tampoco abre otro hilo
  const v = await o.tarea({ dept: 'fin', agent: 'invo', title: 'Cierre de noviembre', text: 'Haz el cierre de noviembre.', needsOk: false }); await o.minuto();
  await yo({ accion: 'tomar', tarea: v.id }); await yo({ accion: 'entregar', tarea: v.id, resultado: 'Ingresos 10.000.' }); assert.equal((await o.ver(v.id)).revisar, true);
  assert.equal((await o.m.admin('POST', `/api/tasks/${v.id}/reject`, { feedback: 'Falta el IVA' })).status, 200); await o.minuto(); await o.minuto();
  const otra = await yo({ accion: 'tomar', tarea: v.id }); assert.equal(otra.mal, false, otra.t); assert.match(otra.t, /Falta el IVA/); await yo({ accion: 'entregar', tarea: v.id, resultado: 'Ingresos 10.000, IVA 700.' });
  y = await o.ver(v.id); assert.deepEqual([y.state, y.revisar, y.revisions, !!y.needsOk], ['waiting', true, 1, false]); const hilos = o.disparos.length;
  assert.equal((await o.m.admin('POST', `/api/tasks/${v.id}/approve`, {})).status, 200); await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(v.id).run(); await o.minuto(); await o.minuto();
  y = await o.ver(v.id); assert.deepEqual([y.state, y.approved, y.result], ['done', true, 'Ingresos 10.000, IVA 700.']); assert.equal(o.disparos.length, hilos);
});

test('APROBAR LO QUE NO ENVÍA NADA lo cierra también con su IA: sin otro hilo; lo que sí envía sigue volviendo a su hilo con el sí', O, async () => {
  const o = await dos(), NADA = 'Informe de la semana: 3 carteles hechos.\nNo hay nada que enviar.';
  const t = await o.tarea({ title: 'Informe', text: 'Haz el informe de la semana.', needsOk: false }); await o.entrega(t.id, NADA, { pide_ok: true });
  await o.si(t.id); const x = await o.ver(t.id); assert.deepEqual([x.state, x.approved, x.result], ['done', true, NADA]); assert.ok(!x.okClaude);
  assert.equal((await o.yo({ accion: 'pendientes' })).t.includes(t.id), false);
  const u = await o.tarea({ title: 'Correo', text: 'Prepara el correo para Ana.', needsOk: false }); await o.entrega(u.id, 'Correo para ana@x.com.\nSale: un correo a ana@x.com.', { pide_ok: true });
  await o.si(u.id); const y = await o.ver(u.id); assert.equal(y.state, 'next'); assert.ok(y.okClaude, 'este sí vuelve a su hilo');
});

test('UNA IA CONECTADA que hace el trabajo de un agente por API cierra igual: persona, y lo delicado espera a que lo leas y se cierra al aprobarlo, sin llamar al modelo', O, async () => {
  const o = await dos(), { entregarTrabajo } = await import('../worker/lib/agentes/entrega-ia.js');
  const a = await o.tarea({ dept: 'fin', agent: 'apay', title: 'Pagos de la semana', text: 'Lista los pagos de la semana.', needsOk: false });
  const r = await entregarTrabajo({ db: o.m.d1, id: a.id, texto: 'Tres pagos: luz, agua, alquiler.', quien: 'Mi IA', ahora: o.m.ahora() });
  assert.deepEqual([r.estado, r.cierre], ['waiting', 'revisar']); assert.match((await o.ver(a.id)).ask, /sin revisión del jefe/);
  await o.si(a.id); const x = await o.ver(a.id);
  assert.deepEqual([x.state, x.approved, x.result, !!x.revisar], ['done', true, 'Tres pagos: luz, agua, alquiler.', false]); assert.equal(o.f.registro.anthropic.length, 0, 'aprobar no llamó al modelo');
  const b = await o.tarea({ agent: 'riley', title: 'Firma', text: 'Consigue la firma.', needsOk: true });
  const p = await entregarTrabajo({ db: o.m.d1, id: b.id, texto: 'PASAR A UNA PERSONA: hay que firmar en persona.', quien: 'Mi IA', ahora: o.m.ahora() });
  assert.deepEqual([p.estado, p.cierre, p.tarea.person, p.tarea.needsOk], ['next', 'persona', 'Tú', false]);
});
