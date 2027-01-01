// NIVEL A del plan del puente (docs/plan-puente-final.md): los 8 invariantes que tienen que seguir siendo verdad con cualquier cambio, probados en laboratorio (Claude y D1 son de mentira).
// Cada prueba es UN invariante y lo ataca por todos los caminos que hay: la página, un agente por API y un agente con su propia IA por el conector.
// Si una se pone roja, el cambio rompió una promesa al dueño: no se afloja la prueba, se arregla el cambio. El nivel B (en vivo, con dos IA) no está aquí.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SALTAR } from './d1-memoria.mjs';
import { crearR2 } from './r2-memoria.mjs';
import { oficina, PEDIDO, poner, avisos, aprobar, equipo, repartida, hace, corte, foto } from './claudes-ayudas.mjs';
import * as API from './agentes-ayudas.mjs';
import { leerContexto } from '../worker/lib/tareas/contexto.js';
import { cargarTareas, conSesion } from '../worker/lib/tareas/sesion.js';
import { armarEjecucion } from '../worker/lib/agentes/contexto.js';
import { herramientasInternas } from '../worker/lib/agentes/herramientas.js';
import { MODULOS } from '../worker/modulos/index.js';
import * as X from '../worker/lib/agentes/claudes.js';
import { TRABAJO, soltarIntento } from '../../tareas/trabajo-externo.mjs';
import { puedePasarA } from '../../tareas/reparto.mjs';

const O = { skip: SALTAR }, CORREO = { title: 'Correo', text: 'Envía el correo a Ana con el diseño.' };
const con = (n) => ('palabra '.repeat(Math.ceil(n / 8)).slice(0, n - 4) + ' FIN').padStart(n, 'x'); // n letras justas con una marca al final: si se corta, se nota
const fuente = (ruta) => fs.readFileSync(new URL(ruta, import.meta.url), 'utf8');
/** El reloj de la prueba va años por delante del de verdad (el que usan las rutas): sin esto, lo que queda esperando el sí caducaría en el minuto siguiente. */
const alDia = (o) => o.m.d1.prepare("update filas set json = json_set(json,'$.waitingAt',?) where coleccion = 'tareas' and json_extract(json,'$.state') = 'waiting'").bind(o.m.ahora()).run();
const callar = async (o, yo) => { await o.minuto(50 * 60_000); await o.minuto(80 * 60_000); await yo.renovar(); };

const intentos = (o, id) => o.m.db.prepare('select json from tarea_bitacora where tarea = ? order by n').all(id).map((f) => JSON.parse(f.json)).filter((l) => l.tipo === 'intento');

test('1 · UN SÍ, UN INTENTO: se suelte como se suelte un intento que podía actuar (se calla, lo detienes, pregunta, o reparte y espera), nada lo relanza sin un sí nuevo, y ese sí da exactamente UN disparo', O, async () => {
  const SOLTAR = { // → lo que, sin este invariante, lo habría puesto a trabajar otra vez
    callado: async ({ o, t, E }) => { await callar(o, E.yo); await o.m.editor('POST', `/api/tasks/${t.id}/repeat`, {}); },
    detenido: async ({ o, t }) => { await o.m.admin('POST', `/api/tasks/${t.id}/stop`, {}); await o.m.admin('POST', `/api/tasks/${t.id}/run`, {}); },
    pregunta: async ({ o, yo, t }) => { assert.equal((await yo({ accion: 'preguntar', tarea: t.id, texto: '¿A qué correo de Ana?' })).mal, false); const dep = (await o.ver(t.id)).bloqueadaPor[0]; await o.m.admin('POST', `/api/tareas/${dep}/estado`, { a: 'done' }); },
    espera: async ({ o, yo, t, E }) => {
      assert.equal((await yo({ accion: 'pasar', tarea: t.id, a: E.suyos[0].id, texto: 'Dime cuál es el correo de Ana', esperar: true })).mal, false);
      const [p] = await E.partes(t.id); assert.ok(!p.okClaude, 'el sí no viaja a la parte'); await hace(E, E.suyos[0], p, 'ana@ejemplo.test');
    },
  };
  for (const [motivo, soltar] of Object.entries(SOLTAR)) {
    const o = await oficina(), E = await equipo(o), yo = E.L, t = await o.tarea({ agent: E.lider.id, ...CORREO }); await o.minuto(); await aprobar(o, t.id);
    assert.equal(o.disparos.length, 1, motivo); assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/);
    await soltar({ o, yo, t, E }); await alDia(o); for (let k = 0; k < 3; k++) { await o.minuto(); await alDia(o); }
    let x = await o.ver(t.id); assert.equal(o.disparos.length, 1, `${motivo}: cero disparos sin el sí nuevo`); assert.equal(x.state, 'waiting', motivo); assert.ok(!x.okClaude, `${motivo}: el sí se gastó`);
    assert.equal(intentos(o, t.id).at(-1).motivo, motivo); assert.equal(intentos(o, t.id).at(-1).podia, true); assert.match(x.ask, /compruébalo antes de dar el sí/, motivo);
    assert.equal((await yo({ accion: 'tomar', tarea: t.id })).mal, true, `${motivo}: su IA no lo toma sin el sí`); assert.equal((await o.m.editor('POST', `/api/tasks/${t.id}/approve`, {})).status, 403);
    await aprobar(o, t.id); for (let k = 0; k < 3; k++) await o.minuto();
    assert.equal(o.disparos.length, 2, `${motivo}: el sí nuevo da exactamente UN disparo`); x = await o.ver(t.id); assert.ok(x.okClaude && !x.quizaSalio); assert.equal(x.intento, 2);
    assert.match((await yo({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/); assert.equal((await yo({ accion: 'entregar', tarea: t.id, resultado: 'Enviado.' })).mal, false);
    x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.ok(!x.error); for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(o.disparos.length, 2);
  }
  // un disparo que Claude rechazó no llegó a actuar: no gasta el sí
  const o = await oficina({ responde: () => new Response('{}', { status: 429, headers: { 'retry-after': '60' } }) }); await o.momento(); const t = await o.tarea(CORREO); await o.minuto(); await aprobar(o, t.id);
  const x = await o.ver(t.id); assert.equal(x.state, 'next'); assert.ok(x.okClaude && !x.quizaSalio); assert.deepEqual(intentos(o, t.id).map((l) => [l.motivo, l.podia]), [['rechazo', false]]);
});

test('2 · UN INTENTO ESCRIBE: solo el hilo del intento vigente cambia la tarea; el de un intento anterior no cambia nada por ninguna acción, ni a la vez que el nuevo, ni con la tarea cerrada', O, async () => {
  const o = await oficina({ env: { MEDIA: crearR2() } }), E = await equipo(o), yo = E.L, t = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: PEDIDO, needsOk: false }), viejo = `${t.id}-1`, nuevo = `${t.id}-2`;
  await o.minuto(); assert.equal((await yo({ accion: 'tomar', tarea: viejo })).mal, false); await callar(o, E.yo);
  assert.equal((await o.m.admin('POST', `/api/tasks/${t.id}/run`, {})).status, 200); await o.minuto(); assert.equal(o.disparos.at(-1).texto, `tarea ${nuevo} · agente ${E.lider.id}`);
  assert.equal((await yo({ accion: 'tomar', tarea: nuevo })).mal, false); const antes = await foto(o), partes = async () => (await E.partes(t.id)).length;
  const VIEJO = [{ accion: 'anotar', texto: 'nota vieja' }, { accion: 'archivo', nombre: 'v.txt', contenido: 'x' }, { accion: 'comprobante', nombre: 'Correo', texto: 'lo mandé' }, { accion: 'leer' }, { accion: 'preguntar', texto: '¿sigo?' },
    { accion: 'pasar', a: E.suyos[0].id, texto: 'hazlo tú' }, { accion: 'pasar', a: E.suyos[1].id, texto: 'y tú espera', esperar: true }];
  for (const a of VIEJO) { const r = await E.yo.pelado({ agente: E.lider.id, ...a, tarea: viejo }); assert.equal(r.mal, true, a.accion); assert.match(r.t, /intento anterior/, a.accion); }
  for (let k = 0; k < 5; k++) { const r = await E.yo.pelado({ agente: E.lider.id, accion: 'entregar', tarea: viejo, resultado: `VIEJO ${k}` }); assert.match(r.t, /guardado aparte/i); assert.ok(!/Entregado/.test(r.t)); }
  assert.deepEqual(await foto(o), antes, 'nada de lo que hizo el intento anterior cambió la tarea'); assert.equal(await partes(), 0); let x = await o.ver(t.id); assert.ok(!(x.notas || []).some((n) => n.texto === 'nota vieja')); assert.ok(!x.result);
  assert.equal(x.entregables.filter((e) => /^Entrega tardía del intento 1$/.test(e.nombre)).length, 1, 'lo suyo queda aparte, una vez');
  assert.equal((await E.yo.pelado({ agente: E.lider.id, accion: 'entregar', tarea: `${t.id}-3`, resultado: 'del futuro' })).mal, true, 'un intento que no existe no escribe');
  // a la vez: gana siempre el vigente
  const [a, b] = await Promise.all([E.yo.pelado({ agente: E.lider.id, accion: 'entregar', tarea: viejo, resultado: 'VIEJO a la vez' }), E.yo.pelado({ agente: E.lider.id, accion: 'entregar', tarea: nuevo, resultado: 'NUEVO' })]);
  assert.match(b.t, /Entregado/); assert.match(a.t, /guardado aparte/i); x = await o.ver(t.id); assert.equal(x.state, 'done'); assert.equal(x.result, 'NUEVO'); assert.ok(!x.error);
  await E.yo.pelado({ agente: E.lider.id, accion: 'entregar', tarea: viejo, resultado: 'VIEJO, después' }); x = await o.ver(t.id); assert.equal(x.result, 'NUEVO', 'ni con la tarea cerrada'); assert.equal(x.state, 'done');
});

test('3 · LOTE ENTERO: un corte ANTES de cada lote no deja nada escrito y uno DESPUÉS lo deja todo; repetir el paso lleva al mismo sitio que sin cortes (líder, 3 partes, 1 fallida, 1 pregunta, 1 cambio de cuenta)', O, async () => {
  const PASOS = [ // cada paso es UNA cosa que alguien hace; c = { o, E, j, p, dep }
    ['el líder toma', async (c) => { await c.E.L({ accion: 'tomar', tarea: c.j.id }); }],
    ...[0, 1, 2].map((i) => [`el líder reparte la parte ${i + 1}${i === 2 ? ' y espera' : ''}`, async (c) => { await c.E.L({ accion: 'pasar', tarea: c.j.id, a: c.E.suyos[i].id, texto: `Prepara la pieza ${i + 1}`, ...(i === 2 ? { esperar: true } : {}) }); }]),
    ['el primero toma su parte', async (c) => { c.p = await c.E.partes(c.j.id); await c.E.de(c.E.suyos[0])({ accion: 'tomar', tarea: c.parte(0).id }); }],
    ['el primero entrega', async (c) => { await c.E.de(c.E.suyos[0])({ accion: 'entregar', tarea: c.parte(0).id, resultado: 'PIEZA 1 LISTA' }); }],
    ['el segundo toma su parte', async (c) => { await c.E.de(c.E.suyos[1])({ accion: 'tomar', tarea: c.parte(1).id }); }],
    ['el segundo pregunta al dueño', async (c) => { await c.E.de(c.E.suyos[1])({ accion: 'preguntar', tarea: c.parte(1).id, texto: '¿Qué color?' }); }],
    ['el dueño contesta', async (c) => { const dep = (await c.o.ver(c.parte(1).id)).bloqueadaPor?.[0]; if (dep) await c.o.m.admin('POST', `/api/tareas/${dep}/estado`, { a: 'done' }); }],
    ['el segundo la retoma', async (c) => { await c.E.de(c.E.suyos[1])({ accion: 'tomar', tarea: c.parte(1).id }); }],
    ['el segundo entrega', async (c) => { await c.E.de(c.E.suyos[1])({ accion: 'entregar', tarea: c.parte(1).id, resultado: 'PIEZA 2 LISTA' }); }],
    ['el tercero toma su parte', async (c) => { await c.E.de(c.E.suyos[2])({ accion: 'tomar', tarea: c.parte(2).id }); }],
    // (antes: «el dueño detiene la tercera». Lo que detiene el dueño ya no lo reabre un líder: tests/reparto.test.mjs.) Lo que hace el reloj con un hilo callado, sin mover la hora: así el paso se puede repetir tras un corte
    ['la IA del tercero se calla', async (c) => { await conSesion(c.o.m.d1, {}, async (s) => { s.alm.cambiar(c.parte(2).id, (t) => { if (t.state !== 'doing') return false; soltarIntento(t, { motivo: 'callado', ahora: c.o.m.ahora(), texto: 'Su IA no contestó.' }); }, { por: 'oficina' }); }); }],
    // un cambio de cuenta: el líder pasa otra vez la parte que falló y la retoma la cuenta de RESERVA de ese agente
    ['el líder despierta y vuelve a pasar la tercera', async (c) => { await c.E.yo.pelado({ agente: c.E.lider.id, accion: 'tomar', tarea: c.ref() }); await c.E.yo.pelado({ agente: c.E.lider.id, accion: 'pasar', tarea: c.ref(), a: c.E.suyos[2].id, texto: 'Prepara la pieza 3', esperar: true }); }],
    ['la reserva toma la tercera', async (c) => { await c.res({ agente: c.E.suyos[2].id, accion: 'tomar', tarea: c.parte(2).id }); }],
    ['la reserva entrega', async (c) => { await c.res({ agente: c.E.suyos[2].id, accion: 'entregar', tarea: c.parte(2).id, resultado: 'PIEZA 3, POR LA RESERVA' }); }],
    ['el líder la retoma, con todo cerrado', async (c) => { await c.E.yo.pelado({ agente: c.E.lider.id, accion: 'tomar', tarea: c.ref() }); }], // como un hilo de verdad: con la referencia que le llegó en el disparo
    ['el líder entrega', async (c) => { await c.E.yo.pelado({ agente: c.E.lider.id, accion: 'entregar', tarea: c.ref(), resultado: 'CAMPAÑA LISTA' }); }],
  ];
  const sinN = (f) => f.map((x) => x.split(' | ').map((v, i) => (i === 10 ? '' : v)).join(' | ')); // el número de intento no cuenta: quien repite «tomar» porque no supo que entró abre otro intento, y es el mismo hilo
  const recorrer = async (cuando, bueno) => {
    const o = await oficina({ env: { MEDIA: crearR2() } }), E = await equipo(o), j = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: PEDIDO, needsOk: false });
    await o.guardar({ forma: 'ronda', cuenta: 'Claude 1 | Claude 2' }, E.suyos[2].id); const res = await o.conectar('Claude 2');
    const fotos = [], c = { o, E, j, res, p: [], parte: (i) => c.p.find((x) => x.agent === E.suyos[i].id), ref: () => /tarea (\S+) ·/.exec(o.disparos.at(-1).texto)[1] };
    await o.minuto(); let cortes = 0, enteros = 0;
    for (const [nombre, paso] of PASOS) {
      const previa = await foto(o);
      if (cuando) {
        const soltar = corte(o, cuando); await paso(c).catch(() => {}); const corto = soltar(); cortes += corto ? 1 : 0;
        if (corto && cuando === 'antes') assert.deepEqual(await foto(o), previa, `${nombre}: el lote que se cayó no dejó nada a medias`);
        if (corto && cuando === 'despues') { const f = await foto(o); if (JSON.stringify(f) !== JSON.stringify(previa)) { assert.deepEqual(sinN(f), sinN(bueno[fotos.length].sinReloj), `${nombre}: el lote entró entero aunque quien llamaba no lo supo`); enteros++; } }
      }
      if (!cuando || cuando === 'antes') await paso(c); else await paso(c).catch(() => {}); // «después»: quien no supo que entró lo repite, y no cambia nada
      const sinReloj = await foto(o); await o.minuto(); await o.minuto(); fotos.push({ nombre, sinReloj, f: await foto(o), disparos: o.disparos.length, fallos: avisos(o, 'dep-fallo').length });
      const yo = fotos.at(-1), ref = bueno?.[fotos.length - 1];
      if (ref) assert.deepEqual([sinN(yo.f), yo.disparos], [sinN(ref.f), ref.disparos], `${cuando} · ${nombre}: igual que sin cortes`);
      // El aviso sale DESPUÉS del lote, a propósito (un aviso que falla no tumba el guardado): un corte justo ahí lo pierde. Lo que no puede pasar nunca es que salga dos veces, ni que se pierda sin corte.
      if (ref) assert.ok(cuando === 'despues' ? yo.fallos <= ref.fallos : yo.fallos === ref.fallos, `${cuando} · ${nombre}: ${yo.fallos} avisos de fallo (sin cortes, ${ref.fallos})`);
    }
    return { fotos, cortes, enteros, o, j };
  };
  const sin = await recorrer(null), fin = sin.fotos.at(-1), madre = await sin.o.ver(sin.j.id);
  assert.equal(madre.state, 'done'); assert.equal(madre.result, 'CAMPAÑA LISTA'); assert.equal(fin.disparos, 3, 'el líder despertó una vez por cada espera'); assert.equal(fin.fallos, 1); assert.equal(fin.f.filter((x) => / \| Campaña \| /.test(x)).length, 3, 'tres partes, ni una más');
  for (const cuando of ['antes', 'despues']) {
    const r = await recorrer(cuando, sin.fotos);
    console.log(`LOTE ENTERO · ${cuando}: ${r.cortes} cortes, ${r.enteros} con el lote dentro`); assert.ok(r.cortes >= 15, `${cuando}: se cortaron ${r.cortes} de ${PASOS.length} pasos`);
    if (cuando === 'despues') assert.ok(r.enteros >= 13, `solo ${r.enteros} cortes cayeron después de un lote que escribía`);
  }
  // un CHOQUE: seis veces la misma parte a la vez, mientras el dueño comenta la tarea: una parte, la madre esperándola a ella y el comentario dentro
  const o = await oficina(), E = await equipo(o), j = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: PEDIDO, needsOk: false }); await o.minuto(); await E.L({ accion: 'tomar', tarea: j.id });
  await Promise.all([...Array.from({ length: 6 }, () => E.L({ accion: 'pasar', tarea: j.id, a: E.suyos[0].id, texto: 'Prepara la pieza 1', esperar: true })), o.m.admin('POST', `/api/tasks/${j.id}/comment`, { text: 'Ojo con el logo.' })]);
  const p = await E.partes(j.id), x = await o.ver(j.id); assert.equal(p.length, 1); assert.deepEqual(x.bloqueadaPor, [p[0].id]); assert.equal(x.state, 'next'); assert.equal(x.comments.length, 1); assert.equal(intentos(o, j.id).filter((l) => l.motivo === 'espera').length, 1);
});

test('4 · PALABRAS IDÉNTICAS O RECHAZO: por cada puerta, el texto en su tope se guarda letra por letra y con una letra más se rechaza con «te sobra 1», sin guardar nada', O, async () => {
  const o = await oficina(), { m } = o, E = await equipo(o), t = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: PEDIDO, needsOk: false });
  await o.minuto(); assert.equal((await E.L({ accion: 'tomar', tarea: t.id })).mal, false);
  const como = { por: 'agente', agente: E.lider.id }, ver = () => o.ver(t.id), partes = () => E.partes(t.id);
  const PUERTAS = { // nombre: [tope, mandar(texto) → respuesta de la página, leer() → lo guardado]
    'un comentario': [TRABAJO.LETRAS_COMENTARIO, (x) => m.admin('POST', `/api/tasks/${t.id}/comment`, { text: x }), async () => (await ver()).comments?.at(-1)?.text],
    'una nota': [TRABAJO.LETRAS_TEXTO, (x) => m.admin('POST', `/api/tareas/${t.id}/nota`, { texto: x, ...como }), async () => (await ver()).notas?.at(-1)?.texto],
    'lo que se le pide a otro agente (por API)': [TRABAJO.LETRAS_TEXTO, (x) => m.admin('POST', `/api/tareas/${t.id}/pasar`, { a: E.suyos[0].id, texto: x, ...como }), async () => (await partes()).at(-1)?.text],
    'una pregunta al dueño': [TRABAJO.LETRAS_TEXTO, (x) => m.admin('POST', `/api/tareas/${t.id}/bloqueo`, { porque: x, ...como }), async () => (await ver()).pidioBloqueo?.porque],
  };
  for (const [nombre, [tope, mandar, leer]] of Object.entries(PUERTAS)) {
    const antes = await leer(), mal = await mandar(con(tope + 1)); assert.equal(mal.status, 400, nombre); assert.match(mal.j.error, new RegExp(`pasa de ${tope} letras: te sobra 1\\b`), nombre); assert.equal(await leer(), antes, `${nombre}: lo rechazado no se guardó ni a medias`);
    const x = con(tope), ok = await mandar(x); assert.equal(ok.status, 200, `${nombre}: ${JSON.stringify(ok.j)}`); assert.equal(await leer(), x, `${nombre}: idéntico`);
  }
  // por el conector el esquema no deja pasar una letra de más, y lo que entra llega idéntico
  const largo = await E.L({ accion: 'pasar', tarea: t.id, a: E.suyos[1].id, texto: con(TRABAJO.LETRAS_TEXTO + 1) }); assert.equal(largo.mal, true); assert.equal((await partes()).filter((x) => x.agent === E.suyos[1].id).length, 0);
  const justo = con(TRABAJO.LETRAS_TEXTO - 7) + '\n  ñ «»'; assert.equal((await E.L({ accion: 'pasar', tarea: t.id, a: E.suyos[1].id, texto: justo })).mal, false);
  const parte = (await partes()).find((x) => x.agent === E.suyos[1].id); assert.equal(parte.text, justo); assert.equal(parte.pedido, PEDIDO, 'y las palabras de quien lo pidió viajan enteras a la parte');
  // …y hasta quien la hace, por los dos caminos: por API y por su IA
  const l = await cargarTareas(m.d1), api = await armarEjecucion({ db: m.d1, env: m.env, C: E.C, agente: E.suyos[1], tarea: l.find((x) => x.id === parte.id), tareas: l, modo: 'task' });
  assert.ok(api.usuario.includes(PEDIDO) && api.usuario.includes(justo), 'por API');
  const ia = await E.de(E.suyos[1])({ accion: 'tomar', tarea: parte.id }); assert.equal(ia.mal, false, ia.t); assert.ok(ia.t.includes(PEDIDO) && ia.t.includes(justo), 'por el conector');
  // la corrección, al devolver un borrador: 4.000 entera, 4.001 rechazada
  const u = await o.tarea({ title: 'Otra', needsOk: false, agent: E.suyos[2].id }), yo = E.de(E.suyos[2]), T = TRABAJO.LETRAS_CORRECCION; await yo({ accion: 'tomar', tarea: u.id }); await yo({ accion: 'entregar', tarea: u.id, resultado: 'Borrador', pide_ok: true });
  const no = await m.admin('POST', `/api/tasks/${u.id}/reject`, { feedback: con(T + 1) }); assert.equal(no.status, 400); assert.match(no.j.error, /te sobra 1\b/); assert.ok(!(await o.ver(u.id)).correccion);
  assert.equal((await m.admin('POST', `/api/tasks/${u.id}/reject`, { feedback: con(T) })).status, 200); await o.minuto(); assert.equal((await o.ver(u.id)).correccion, con(T));
});

test('5 · UNA FALLA, UN AVISO: si falla algo que otra espera se dice UNA vez, lo cierre quien lo cierre (el dueño al detenerla, una IA que se calla, un agente por API); ni cero ni dos', O, async () => {
  const fallos = (o) => avisos(o, 'dep-fallo').length;
  { // (a) una IA que se calla (nadie tomó el trabajo) y (b) el dueño la detiene
    const o = await oficina(), yo = await o.conectar(); await o.momento();
    const a = await o.tarea({ title: 'La que se calla', needsOk: false }); await o.tarea({ title: 'La espera 1', needsOk: false, bloqueadaPor: [a.id] }); await o.tarea({ title: 'La espera 2', needsOk: false, bloqueadaPor: [a.id] });
    await o.minuto(); await o.minuto(TRABAJO.SIN_TOMAR_MS + 864e5); for (let k = 0; k < 4; k++) await o.minuto();
    await yo.renovar(); assert.equal((await o.ver(a.id)).error, true); assert.equal(fallos(o), 1, 'callada: uno, no uno por minuto ni uno por cada tarea que espera');
    const b = await o.tarea({ title: 'La que detienen', needsOk: false, agent: 'riley' }); await o.tarea({ title: 'La espera 3', needsOk: false, agent: 'riley', bloqueadaPor: [b.id] });
    await o.guardar({ forma: 'ronda', cuenta: 'Claude 1' }, 'riley'); { const r = await yo({ agente: 'riley', accion: 'tomar', tarea: b.id }); assert.equal(r.mal, false, r.t); }
    assert.equal((await o.m.admin('POST', `/api/tasks/${b.id}/stop`, {})).status, 200); for (let k = 0; k < 3; k++) await o.minuto();
    assert.equal(avisos(o, 'dep-fallo').filter((x) => /La que detienen/.test(x.text)).length, 1, 'detenida: uno');
  }
  { // (c) un agente por API al que le falla el modelo
    const { d1, env } = await API.oficina({ conector: false, env: { AGENTES_MAX_CONSULTAS: '5000', AGENTES_MAX_LLAMADAS: '500' } }), mala = API.crearFetch({ fallaAnthropic: { estado: 400, mensaje: 'no' } });
    const f = await API.tarea(env, { title: 'La que falla' }); await API.tarea(env, { title: 'La que espera', bloqueadaPor: [f.id] }); await API.minutos(env, mala.fetchFn, 5);
    assert.equal((await API.tareaEnDisco(d1, f.id)).error, true); assert.equal(API.filas(d1, "select json from filas where coleccion = 'avisos'").filter((x) => JSON.parse(x.json).kind === 'dep-fallo').length, 1, 'por API: uno');
  }
  { // (d) una PARTE que falla: quien la repartió se entera una vez, y lo que cierra bien no avisa de ningún fallo
    const o = await oficina(), E = await equipo(o), { p } = await repartida(o, E);
    await hace(E, E.suyos[0], p[0], 'BIEN'); assert.equal(fallos(o), 0, 'lo que sale bien no es una falla');
    await poner(o, p[1].id, { state: 'done', doneAt: o.m.ahora(), error: true, result: 'No pude.' }); for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(fallos(o), 1);
  }
});

test('6 · EL LÍDER DESPIERTA UNA VEZ: en cualquier orden de cierre y falle la parte que falle, nunca antes de que cierren todas, exactamente una vez y con lo fallido a la vista', O, async () => {
  const ORDENES = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const [n, orden] of ORDENES.entries()) {
    const o = await oficina(), E = await equipo(o), { j, p } = await repartida(o, E), falla = n % 3; // cada parte falla en dos de los seis órdenes
    for (const [k, i] of orden.entries()) {
      if (i === falla) await poner(o, p[i].id, { state: 'done', doneAt: o.m.ahora(), error: true, result: 'No pude.' }); else await hace(E, E.suyos[i], p[i], `LISTO-${i}`);
      await o.minuto(); assert.equal(o.disparos.length, k < 2 ? 1 : 2, `orden ${orden}, falla ${falla}: tras cerrar ${k + 1} de 3`);
    }
    for (let k = 0; k < 3; k++) await o.minuto(); assert.equal(o.disparos.length, 2, `orden ${orden}: ni uno más`);
    const t = await E.L({ accion: 'tomar', tarea: j.id }); assert.equal(t.mal, false, t.t); assert.match(t.t, new RegExp(`«Prepara la pieza ${falla + 1}»: NO SE PUDO`));
    for (const i of orden) if (i !== falla) assert.match(t.t, new RegExp(`LISTO-${i}`));
  }
  // las dos últimas cierran A LA VEZ: sigue siendo una vez
  const o = await oficina(), E = await equipo(o), { j, p } = await repartida(o, E); await poner(o, p[0].id, { state: 'done', doneAt: o.m.ahora(), error: true, result: 'No pude.' });
  for (const i of [1, 2]) assert.equal((await E.de(E.suyos[i])({ accion: 'tomar', tarea: p[i].id })).mal, false);
  const r = await Promise.all([1, 2].map((i) => E.de(E.suyos[i])({ accion: 'entregar', tarea: p[i].id, resultado: `LISTO-${i}` }))); assert.ok(r.every((x) => !x.mal), JSON.stringify(r));
  for (let k = 0; k < 4; k++) await o.minuto(); assert.equal(o.disparos.length, 2); assert.equal((await o.ver(j.id)).intento, 2);
});

test('7 · MISMA REGLA POR API Y POR CONECTOR: las 870 parejas dan el mismo veredicto y la misma parte por los dos caminos; hay UNA función para repartir y UNA para cerrar', O, async () => {
  const o = await oficina(), { m } = o, C = await leerContexto(m.d1), madres = new Map(); let pasan = 0, parejas = 0;
  const madre = async (de, nueva) => {
    if (nueva || !madres.has(de.id)) { const t = await o.tarea({ dept: de.department, agent: de.id, title: 'Madre de ' + de.id, text: PEDIDO, needsOk: false, prioridad: 'alta' }); await poner(o, t.id, { state: 'doing', startedAt: m.ahora() }); madres.set(de.id, t); } return madres.get(de.id); };
  for (const de of C.agents) for (const a of C.agents) {
    if (de.id === a.id) continue; parejas++;
    const debe = puedePasarA(de, C).includes(a.id), origen = await madre(de, debe), texto = `Dime qué sabes de esto, ${a.id}`;
    const api = await m.admin('POST', `/api/tareas/${origen.id}/pasar`, { por: 'agente', agente: de.id, a: a.id, texto }), ia = await X.pasar({ db: m.d1, C, de, a: a.id, texto, origen, ahora: m.ahora() });
    assert.equal(api.status === 200, debe, `${de.id} → ${a.id} por API: ${JSON.stringify(api.j)}`); assert.equal(!ia.error, debe, `${de.id} → ${a.id} por el conector: ${ia.error}`);
    if (!debe) { assert.ok(api.j.error.startsWith(ia.error), `el mismo motivo: «${api.j.error}» / «${ia.error}»`); continue; }
    pasan++; assert.equal(api.j.ya, false); assert.equal(ia.ya, true, 'el conector reconoce la parte que nació por API: es la misma regla'); assert.equal(ia.tarea.id, api.j.tarea.id);
    assert.deepEqual([ia.tarea.agent, ia.tarea.prioridad, ia.tarea.pedido, ia.tarea.agenteOrigen, ia.tarea.deTarea, ia.tarea.camino], [a.id, 'alta', PEDIDO, de.id, origen.id, [de.id]]);
  }
  assert.equal(parejas, C.agents.length * (C.agents.length - 1)); assert.equal(parejas, 870); assert.equal(pasan, 48);
  // una sola función para repartir y una para cerrar: nadie más fabrica una parte ni decide un cierre por su cuenta
  const REPARTO = ['../../tareas/rutas.mjs', '../worker/lib/agentes/claudes.js'], CIERRE = ['../worker/lib/agentes/ejecutor.js', '../worker/lib/agentes/entrega-ia.js', '../../serve.mjs'];
  for (const f of REPARTO) assert.match(fuente(f), /import \{[^}]*\brepartir\b[^}]*\} from '[./a-z]*reparto\.mjs'/, f);
  for (const f of CIERRE) assert.match(fuente(f), /import \{[^}]*\bcerrarEntrega\b[^}]*\} from '[./a-z]*cierre\.mjs'/, f);
  for (const f of [...REPARTO, ...CIERRE, '../worker/lib/mcp/dominios/trabajo.js', '../worker/lib/agentes/chat.js', '../../tareas-tools.mjs']) assert.doesNotMatch(fuente(f), /deTarea:\s/, `${f} no arma una parte por su cuenta`);
  const h = herramientasInternas({ env: m.env, db: m.d1, agente: C.lider('marketing'), tarea: 'x', modulos: MODULOS }); assert.ok(h.defs.some((d) => /pasar_parte$/.test(d.nombre || d.name)), 'por API el agente tiene «pasar_parte»');
});

test('8 · NINGÚN CRUCE DE PERMISO: nadie entrega, lee, reparte ni aprueba lo de otro; el sí no viaja a las partes; quién aprueba y los presupuestos del conector no cambian', O, async () => {
  const o = await oficina(), { m } = o, E = await equipo(o), t = await o.tarea({ agent: E.lider.id, ...CORREO }); await o.minuto(); await aprobar(o, t.id);
  assert.match((await E.L({ accion: 'tomar', tarea: t.id })).t, /TIENES EL SÍ DEL DUEÑO/);
  // otra conexión (otra cuenta) y otro agente de la MISMA conexión: ni leen, ni anotan, ni reparten, ni entregan
  const otra = await o.conectar('Claude 2'), ajeno = E.suyos[0], antes = JSON.stringify(await o.ver(t.id));
  for (const quien of [(a) => otra({ agente: E.lider.id, ...a }), (a) => E.yo({ agente: ajeno.id, ...a })]) for (const a of [{ accion: 'tomar' }, { accion: 'leer' }, { accion: 'anotar', texto: 'x' }, { accion: 'preguntar', texto: '¿x?' },
    { accion: 'pasar', a: E.suyos[1].id, texto: 'x' }, { accion: 'archivo', nombre: 'a.txt', contenido: 'x' }, { accion: 'entregar', resultado: 'AJENO' }]) {
    const r = await quien({ ...a, tarea: `${t.id}-1` }); assert.equal(r.mal, true, `${a.accion}: ${r.t}`); assert.doesNotMatch(r.t, /Envía el correo a Ana/, 'ni una palabra del pedido');
  }
  assert.equal(JSON.stringify(await o.ver(t.id)), antes, 'la tarea no cambió en nada'); assert.equal((await E.partes(t.id)).length, 0);
  // el sí no viaja: la parte que reparte un hilo CON permiso nace sin él y, si envía, pide el suyo
  assert.equal((await E.L({ accion: 'pasar', tarea: t.id, a: ajeno.id, texto: 'Envía tú el correo a Ana' })).mal, false);
  const [p] = await E.partes(t.id); assert.ok(!p.okClaude && !p.quizaSalio); assert.equal(p.needsOk, true);
  assert.equal((await E.yo({ agente: ajeno.id, accion: 'tomar', tarea: p.id })).mal, true, 'su IA no la toma sin el sí'); assert.doesNotMatch(JSON.stringify(await E.yo({ agente: ajeno.id, accion: 'pendientes' })), new RegExp(p.id));
  // quién aprueba no cambia: ni un editor, ni un lector, ni un agente, ni el conector de trabajo
  const w = await o.tarea({ agent: E.suyos[2].id, title: 'Borrador', text: 'Prepara el texto.', needsOk: false }), yo = E.de(E.suyos[2]); await yo({ accion: 'tomar', tarea: w.id }); await yo({ accion: 'entregar', tarea: w.id, resultado: 'Borrador', pide_ok: true });
  assert.equal((await o.ver(w.id)).state, 'waiting'); await alDia(o);
  for (const quien of ['editor', 'lectura']) assert.equal((await m[quien]('POST', `/api/tasks/${w.id}/approve`, {})).status, 403, quien);
  assert.equal((await m.admin('POST', `/api/tareas/${w.id}/estado`, { a: 'done', por: 'agente', agente: E.suyos[2].id })).status, 403, 'un agente no cambia el estado');
  assert.equal((await m.admin('POST', `/api/tareas/${w.id}/pasar`, { a: E.lider.id, texto: 'x' })).status, 403, 'repartir no es una puerta de la página');
  const c = await m.conectar({ alcance: 'trabajar', nombre: 'Claude 3' }), tools = (await m.rpc(c.tokens.access_token, 'tools/list')).j.result.tools;
  assert.ok(!tools.some((x) => /aprob|total|cambiar|hacer$/.test(x.name)), 'con «trabajar» no hay herramienta que apruebe ni que mande: ' + tools.map((x) => x.name).join(','));
  assert.equal((await o.ver(w.id)).state, 'waiting');
  // los presupuestos del conector
  const mi = tools.find((x) => x.name === 'mi_trabajo'), n = mi.description.length + JSON.stringify(mi.inputSchema).length; assert.ok(n <= 2000, `mi_trabajo: ${n} letras`);
  const todas = (await m.rpc((await m.conectar({ alcance: 'gasto', nombre: 'Claude 4' })).tokens.access_token, 'tools/list')).j.result.tools, total = JSON.stringify(todas).length; assert.ok(total <= 71000, `tools/list: ${total} letras`);
});
