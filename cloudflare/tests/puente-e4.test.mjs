// E4 del plan del puente (docs/plan-puente-final.md): cada intento con su número. La referencia «<id>-<n>» viaja en el disparo y en lo que devuelve «tomar»;
// solo el intento vigente cambia el estado o el resultado, y lo que entregue tarde uno viejo se guarda aparte. Claude es de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { crearR2 } from './r2-memoria.mjs';
import { oficina } from './claudes-ayudas.mjs';
import { intentoVale, partirRef, porQueNoVale, refDe } from '../../tareas/trabajo-externo.mjs';

const O = { skip: SALTAR };

test('LA REFERENCIA: «id-n» se parte en id y número; el id pelado no trae número y nada raro pasa por intento', () => {
  assert.deepEqual(partirRef('mbx12ab9-2'), { id: 'mbx12ab9', n: 2 }); assert.deepEqual(partirRef(' mbx12ab9 '), { id: 'mbx12ab9', n: null });
  for (const raro of ['abc-0', 'abc-', 'abc-2x', 'abc--2', 'abc-12345', '-2', 'a b-2']) assert.equal(partirRef(raro).n, null, raro);
  assert.deepEqual(partirRef(undefined), { id: '', n: null });
  assert.equal(refDe({ id: 'abc1' }), 'abc1-1', 'una tarea vieja, sin el campo, es su primer intento'); assert.equal(refDe({ id: 'abc1', intento: 3 }), 'abc1-3');
  assert.deepEqual(partirRef(refDe({ id: 'abc1', intento: 3 })), { id: 'abc1', n: 3 });
  const vieja = { id: 'abc1' }, dos = { id: 'abc1', intento: 2 }; // una tarea de antes, sin el campo, se lee como «un intento»
  assert.deepEqual([intentoVale(vieja, null), intentoVale(vieja, 1), intentoVale(vieja, 2), intentoVale(dos, null), intentoVale(dos, 1), intentoVale(dos, 2), intentoVale(dos, 3)], [true, true, false, false, false, true, false]);
  assert.equal(porQueNoVale(vieja, null), ''); assert.equal(porQueNoVale(dos, 2), ''); assert.equal(porQueNoVale(dos, 3), '', 'un número que no existe: lo de siempre'); assert.equal(porQueNoVale(null, 1), '');
  assert.match(porQueNoVale(dos, 1), /intento anterior/); assert.match(porQueNoVale(dos, null), /intento en marcha/); assert.ok(!/\d/.test(porQueNoVale(dos, null)), 'no dice cuál es el vigente');
});

test('EL DISPARO lleva la referencia y con ella se toma, se lee, se anota, se deja un archivo y se entrega; el id pelado sigue valiendo en el primer intento', O, async () => {
  const o = await oficina({ env: { MEDIA: crearR2() } }), yo = await o.conectar(); await o.momento(); const t = await o.tarea(), ref = `${t.id}-1`;
  await o.minuto(); assert.equal(o.disparos[0].texto, `tarea ${ref} · agente gfx`);
  const p = await yo({ accion: 'tomar', tarea: ref }); assert.equal(p.mal, false, p.t); assert.ok(p.t.startsWith(`TRABAJO ${ref} · `), p.t.slice(0, 80)); assert.ok(p.t.includes(`En «tarea» pon siempre ${ref}, tal cual.`));
  assert.ok((await yo({ accion: 'leer', tarea: ref })).t.startsWith(`TRABAJO ${ref} · `)); assert.ok((await yo.pelado({ accion: 'leer', tarea: t.id })).t.startsWith(`TRABAJO ${ref} · `), 'pelado, en el primer intento');
  assert.equal((await yo({ accion: 'anotar', tarea: ref, texto: 'Voy' })).mal, false); assert.equal((await yo.pelado({ accion: 'anotar', tarea: t.id, texto: 'Sigo' })).mal, false);
  assert.equal((await yo({ accion: 'archivo', tarea: ref, nombre: 'a.txt', contenido: 'hola' })).mal, false); assert.equal((await yo({ accion: 'preguntar', tarea: ref, texto: '¿Qué logo?' })).mal, false, 'a /api/tareas va el id, no la referencia');
  let x = await o.ver(t.id); assert.equal(x.state, 'next'); assert.deepEqual(x.notas.map((n) => n.texto).filter((s) => ['Voy', 'Sigo'].includes(s)), ['Voy', 'Sigo']); assert.equal(x.entregables.length, 1);
  const q = (await o.ver((x.bloqueadaPor || [])[0])); await o.m.admin('POST', `/api/tareas/${q.id}/estado`, { a: 'done' }); await o.minuto();
  assert.equal(o.disparos.at(-1).texto, `tarea ${t.id}-2 · agente gfx`, 'el intento nuevo sale con su número');
  assert.equal((await yo({ accion: 'tomar', tarea: `${t.id}-2` })).mal, false); const e = await yo({ accion: 'entregar', tarea: `${t.id}-2`, resultado: 'Listo.' }); assert.equal(e.mal, false, e.t);
  x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.equal(x.result, 'Listo.'); assert.equal(x.intento, 2);
});

/* ---------- se exige: solo el intento vigente escribe ---------- */
const CORREO = { title: 'Correo', text: 'Envía el correo a Ana con el diseño.' }, RONDA = { forma: 'ronda', cuenta: 'Claude 1' };
const aprobar = async (o, id) => { const r = await o.m.admin('POST', `/api/tasks/${id}/approve`, {}); assert.equal(r.status, 200, JSON.stringify(r.j)); await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(id).run(); await o.minuto(); };
const callar = async (o, yo) => { await o.minuto(50 * 60_000); await o.minuto(80 * 60_000); await yo.renovar(); };
const intentos = (o, id) => o.m.db.prepare('select json from tarea_bitacora where tarea = ? order by n').all(id).map((f) => JSON.parse(f.json)).filter((l) => l.tipo === 'intento');
const avisos = (o, re) => o.m.db.prepare("select json from filas where coleccion = 'avisos'").all().filter((f) => re.test(f.json));
const leerArchivo = async (o, id) => (await o.m.crudo(`/api/entregas/${id}/archivo`, { cookie: o.m.cookies.admin })).text();
/** Un trabajo al momento cuyo primer hilo se calló y al que el dueño le dio otra vuelta: el intento 2 lo tiene un hilo nuevo de la MISMA conexión. */
async function dosIntentos() {
  const o = await oficina({ env: { MEDIA: crearR2() } }), yo = await o.conectar(); await o.momento(); const t = await o.tarea(), viejo = `${t.id}-1`, nuevo = `${t.id}-2`;
  await o.minuto(); assert.equal((await yo({ accion: 'tomar', tarea: viejo })).mal, false); await callar(o, yo);
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/run`, {})).status, 200); await o.minuto(); assert.equal(o.disparos.at(-1).texto, `tarea ${nuevo} · agente gfx`);
  const p = await yo({ accion: 'tomar', tarea: nuevo }); assert.equal(p.mal, false, p.t);
  return { o, yo, t, viejo, nuevo };
}

test('HILO VIEJO CONTRA HILO NUEVO de la misma conexión, 20 de 20: el viejo no cambia el estado ni el resultado y lo suyo queda como «entrega tardía», con UN aviso', O, async () => {
  const { o, yo, t, viejo, nuevo } = await dosIntentos();
  for (let k = 0; k < 20; k++) {
    const r = await yo({ accion: 'entregar', tarea: viejo, resultado: `VIEJO ${k}` }); assert.equal(r.mal, false, r.t); assert.match(r.t, /guardado aparte/i); assert.ok(!/Entregado/.test(r.t));
    const x = await o.ver(t.id); assert.equal(x.state, 'doing', `vuelta ${k}`); assert.ok(!x.result, `vuelta ${k}: ${x.result}`); assert.equal(x.externo.estado, 'trabajando'); assert.equal(x.intento, 2); assert.ok(!x.hechaPor);
  }
  let x = await o.ver(t.id); const tardias = x.entregables.filter((e) => /^Entrega tardía del intento 1$/.test(e.nombre)); assert.equal(tardias.length, 1, 'una por intento: la última versión');
  assert.equal(await leerArchivo(o, tardias[0].id), 'VIEJO 19', 'entera'); assert.equal(avisos(o, new RegExp(`tardia-${t.id}-1`)).length, 1, 'UN aviso');
  const OTRAS = [{ accion: 'anotar', texto: 'nota vieja' }, { accion: 'archivo', nombre: 'v.txt', contenido: 'x' }, { accion: 'comprobante', nombre: 'Correo', texto: 'lo mandé' }, { accion: 'leer' }, { accion: 'preguntar', texto: '¿sigo?' }, { accion: 'pasar', a: 'mkt', texto: 'hazlo tú' }];
  for (const a of OTRAS) {
    const r = await yo({ ...a, tarea: viejo }); assert.equal(r.mal, true, a.accion); assert.match(r.t, /intento anterior/, a.accion);
  }
  x = await o.ver(t.id); assert.equal(x.state, 'doing'); assert.ok(!(x.notas || []).some((n) => n.texto === 'nota vieja')); assert.ok(!x.entregables.some((e) => ['v', 'Correo'].includes(e.nombre)));
  const [a, b] = await Promise.all([yo({ accion: 'entregar', tarea: viejo, resultado: 'VIEJO a la vez' }), yo({ accion: 'entregar', tarea: nuevo, resultado: 'NUEVO' })]); assert.equal(b.mal, false, b.t); assert.match(b.t, /Entregado/); assert.match(a.t, /guardado aparte/i);
  x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.equal(x.result, 'NUEVO'); assert.ok(!x.error);
  await yo({ accion: 'entregar', tarea: viejo, resultado: 'VIEJO, después' }); x = await o.ver(t.id); assert.equal(x.result, 'NUEVO', 'ni con la tarea cerrada'); assert.equal(x.state, 'done');
  assert.equal((await yo({ accion: 'entregar', tarea: `${t.id}-3`, resultado: 'del futuro' })).mal, true, 'un número que no existe no guarda nada'); assert.equal((await o.ver(t.id)).entregables.filter((e) => /tardía/.test(e.nombre)).length, 1);
});

test('ID PELADO CON DOS INTENTOS: no escribe y «leer» explica que hay un intento en marcha y cómo seguir, sin decir su número', O, async () => {
  const { o, yo, t, nuevo } = await dosIntentos();
  const l = await yo.pelado({ accion: 'leer', tarea: t.id }); assert.equal(l.mal, true); assert.match(l.t, /intento en marcha/); assert.match(l.t, /guion y (su|un) número/); assert.ok(!l.t.includes(nuevo) && !/\b2\b/.test(l.t), l.t);
  const OTRAS = [{ accion: 'entregar', resultado: 'sin número' }, { accion: 'anotar', texto: 'sin número' }, { accion: 'archivo', nombre: 's.txt', contenido: 'x' }];
  for (const a of OTRAS) { const r = await yo.pelado({ ...a, tarea: t.id }); assert.equal(r.mal, true, a.accion); assert.match(r.t, /intento en marcha/, a.accion); }
  const x = await o.ver(t.id); assert.equal(x.state, 'doing'); assert.ok(!x.result); assert.ok(!(x.notas || []).length); assert.ok(!(x.entregables || []).length, 'sin número no se sabe de qué intento es: no se guarda');
  assert.ok((await yo({ accion: 'leer', tarea: nuevo })).t.startsWith(`TRABAJO ${nuevo} · `)); assert.match((await yo({ accion: 'tomar', tarea: `${t.id}-1` })).t, /ya lo tomó un hilo/);
});

test('UN DISPARO VIEJO no toma el intento nuevo: «tomar» con la referencia de antes se niega; la tardía de un callado sin intento más nuevo sigue valiendo', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.momento(); const t = await o.tarea(); await o.minuto(); await callar(o, yo); // nadie lo tomó: callado
  await o.m.admin('POST', `/api/tasks/${t.id}/run`, {}); await o.minuto(); assert.equal(o.disparos.at(-1).texto, `tarea ${t.id}-2 · agente gfx`);
  const r = await yo({ accion: 'tomar', tarea: `${t.id}-1` }); assert.equal(r.mal, true); assert.match(r.t, /intento anterior/); assert.equal((await o.ver(t.id)).externo.estado, 'llamado');
  assert.equal((await yo({ accion: 'tomar', tarea: `${t.id}-2` })).mal, false); await callar(o, yo); let x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.equal(x.error, true);
  assert.equal((await yo.pelado({ accion: 'entregar', tarea: t.id, resultado: 'pelado' })).mal, true); const e = await yo({ accion: 'entregar', tarea: `${t.id}-2`, resultado: 'Tarde, pero aquí está.' }); assert.equal(e.mal, false, e.t);
  x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.ok(!x.error); assert.equal(x.result, 'Tarde, pero aquí está.');
});

test('RETOMAR EN SU RONDA: si la respuesta de «tomar» se perdió, la misma conexión lo toma otra vez con un intento nuevo; con notas o archivos, no', O, async () => {
  const o = await oficina({ env: { MEDIA: crearR2() } }), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea();
  assert.ok((await yo.pelado({ accion: 'tomar', tarea: t.id })).t.startsWith(`TRABAJO ${t.id}-1 · `)); assert.match((await yo.pelado({ accion: 'tomar', tarea: t.id })).t, /ya lo tomó un hilo.*«leer»/, 'en el primer intento basta «leer» con el id');
  assert.equal((await yo.pelado({ accion: 'leer', tarea: t.id })).mal, false); await callar(o, yo); await o.m.admin('POST', `/api/tasks/${t.id}/run`, {}); await o.minuto();
  assert.equal((await yo.pelado({ accion: 'tomar', tarea: t.id })).mal, false); assert.equal((await o.ver(t.id)).intento, 2); // …y esta respuesta no le llegó al hilo: solo tiene el id pelado
  assert.equal((await yo.pelado({ accion: 'leer', tarea: t.id })).mal, true); const otra = await o.conectar('Claude 2'); assert.equal((await otra({ accion: 'tomar', tarea: t.id })).mal, true, 'otra conexión no');
  const p = await yo.pelado({ accion: 'tomar', tarea: t.id }); assert.equal(p.mal, false, p.t); assert.ok(p.t.startsWith(`TRABAJO ${t.id}-3 · `), p.t.slice(0, 60));
  let x = await o.ver(t.id); assert.equal(x.intento, 3); assert.equal(x.state, 'doing'); assert.deepEqual(intentos(o, t.id).map((l) => [l.n, l.motivo]), [[1, 'callado'], [2, 'retomado']]);
  assert.match((await yo({ accion: 'anotar', tarea: `${t.id}-2`, texto: 'del perdido' })).t, /intento anterior/); assert.equal((await yo({ accion: 'anotar', tarea: `${t.id}-3`, texto: 'Voy por la mitad' })).mal, false);
  const no = await yo.pelado({ accion: 'tomar', tarea: t.id }); assert.equal(no.mal, true); assert.match(no.t, /ya lo tomó un hilo/); assert.equal((await o.ver(t.id)).intento, 3, 'con notas ya hay trabajo hecho: no se anula');
  assert.equal((await yo({ accion: 'entregar', tarea: `${t.id}-3`, resultado: 'Hecho.' })).mal, false); assert.equal((await o.ver(t.id)).result, 'Hecho.');
  const u = await o.tarea({ title: 'Con archivo' }); await yo.pelado({ accion: 'tomar', tarea: u.id }); await callar(o, yo); await o.m.admin('POST', `/api/tasks/${u.id}/run`, {}); await o.minuto(); await yo.pelado({ accion: 'tomar', tarea: u.id });
  assert.equal((await yo({ accion: 'archivo', tarea: `${u.id}-2`, nombre: 'a.txt', contenido: 'x' })).mal, false); assert.match((await yo.pelado({ accion: 'tomar', tarea: u.id })).t, /ya lo tomó un hilo/); assert.equal((await o.ver(u.id)).intento, 2);
});

test('RETOMAR CON EL SÍ DADO: se niega y se avisa al dueño (otro hilo puede estar enviando)', O, async () => {
  const o = await oficina(), yo = await o.conectar(); await o.guardar(RONDA); const t = await o.tarea(CORREO); await o.minuto(); await aprobar(o, t.id);
  assert.match((await yo.pelado({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/); await callar(o, yo); assert.ok((await o.ver(t.id)).quizaSalio);
  await o.m.admin('POST', `/api/tasks/${t.id}/run`, {}); await o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',?) where id = ?").bind(o.m.ahora(), t.id).run(); await aprobar(o, t.id);
  assert.match((await yo.pelado({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/); assert.equal((await o.ver(t.id)).intento, 2);
  const r = await yo.pelado({ accion: 'tomar', tarea: t.id }); assert.equal(r.mal, true); assert.match(r.t, /ya lo tomó un hilo/); await yo.pelado({ accion: 'tomar', tarea: t.id });
  const x = await o.ver(t.id); assert.equal(x.intento, 2); assert.ok(x.okClaude, 'el sí sigue con el hilo que lo tiene'); assert.equal(avisos(o, new RegExp(`retomar-${t.id}-2`)).length, 1, 'un aviso, no uno por intento de tomar');
  assert.ok(avisos(o, /pidió tomarlo otra vez/).length >= 1);
});

test('EL BILLETE DE SUBIDA de un intento viejo ya no vale; el del intento vigente sí', O, async () => {
  const o = await oficina({ env: { MEDIA: crearR2() } }), yo = await o.conectar(); await o.momento(); const t = await o.tarea(), nuevo = `${t.id}-2`, rutaDe = (r) => new URL(/'(https:\/\/oficina\.test\/api\/subir-entrega\/[^']+)'/.exec(r.t)[1]).pathname;
  await o.minuto(); await yo({ accion: 'tomar', tarea: `${t.id}-1` }); const ruta = rutaDe(await yo({ accion: 'archivo', tarea: `${t.id}-1`, nombre: 'Afiche.txt' }));
  await yo({ accion: 'preguntar', tarea: `${t.id}-1`, texto: '¿Qué logo?' }); await o.m.admin('POST', `/api/tareas/${(await o.ver(t.id)).bloqueadaPor[0]}/estado`, { a: 'done' }); await o.minuto(); // el hilo paró a preguntar y, con la respuesta, salió otro
  assert.equal(o.disparos.at(-1).texto, `tarea ${nuevo} · agente gfx`); assert.equal((await yo({ accion: 'tomar', tarea: nuevo })).mal, false);
  const v = await o.m.crudo(ruta, { metodo: 'PUT', cuerpo: 'del hilo viejo' }); assert.equal(v.status, 409); assert.match(await v.text(), /intento anterior/);
  assert.equal((await o.ver(t.id)).entregables.find((e) => e.nombre === 'Afiche').falta, true, 'sigue diciendo que falta');
  const r2 = rutaDe(await yo({ accion: 'archivo', tarea: nuevo, nombre: 'Afiche.txt' }));
  assert.equal((await o.m.crudo(ruta, { metodo: 'PUT', cuerpo: 'otra vez el viejo' })).status, 404, 'el billete nuevo reemplazó al viejo'); assert.equal((await o.m.crudo(r2, { metodo: 'PUT', cuerpo: 'del hilo nuevo' })).status, 200);
  assert.ok(!(await o.ver(t.id)).entregables.find((e) => e.nombre === 'Afiche').falta);
});

test('PRESUPUESTO: mi_trabajo sigue bajo su tope de 2.000 letras y no ganó campos (salvo «esperar», el indicador de «pasar» de E7)', O, async () => {
  const o = await oficina(), c = await o.m.conectar({ alcance: 'trabajar', nombre: 'Claude 1' }), h = (await o.m.rpc(c.tokens.access_token, 'tools/list')).j.result.tools.find((x) => x.name === 'mi_trabajo');
  const n = h.description.length + JSON.stringify(h.inputSchema).length; assert.ok(n <= 2000, `${n} letras`);
  assert.deepEqual(Object.keys(h.inputSchema.properties).sort(), ['a', 'accion', 'agente', 'clave_idempotencia', 'contenido', 'esperar', 'nombre', 'pagina', 'pide_ok', 'resultado', 'tarea', 'texto', 'url']);
});
