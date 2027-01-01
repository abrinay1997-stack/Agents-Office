// E2 del plan del puente (docs/plan-puente-final.md): lo que pasa AL TERMINAR una tarea (tareas/efectos.mjs), igual en la nube y en la oficina local.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { alTerminar, aplicarEfectos, idRepetida } from '../tareas/efectos.mjs';
import { crearAlmacenMemoria } from '../tareas/almacen-memoria.mjs';
import { crearAlmacenTareas } from '../tareas/almacen.mjs';
import { crearBus } from '../tareas/eventos.mjs';
import { crearTarea } from '../tareas/modelo.mjs';
import { despachadorDependencias } from '../tareas/rutas.mjs';
import { bloqueos } from '../tareas/estados.mjs';
import { planear } from '../tareas/cola.mjs';
import { crearAvisador } from '../telegram-core.mjs';

const AHORA = new Date('2031-01-06T10:00').getTime();
const T = (id, c = {}) => ({ ...crearTarea({ dept: 'sales', agent: 'piper', title: 'T ' + id, text: 'haz ' + id, ...c }, { id, ahora: AHORA }), ...(c.extra || {}) });
const hecha = (id, c = {}) => T(id, { ...c, extra: { state: 'done', doneAt: AHORA, ...(c.extra || {}) } });
const ID = /^[a-z0-9]{4,24}$/i; // lo que admiten las rutas (tareas/rutas.mjs, rutas-dueno.mjs, modulos/tareas.js)

test('REPETIR: al terminar bien nace UNA, con un id que sale del de la madre y que pasa por todas las rutas', () => {
  const madre = hecha('madre01', { repetir: { cada: 'semana', modo: 'fijo' }, limite: '2031-01-06' }), lista = [madre];
  const r = alTerminar(lista, madre, { a: 'done', ahora: AHORA });
  assert.equal(r.nuevas.length, 1); assert.equal(r.nuevas[0].id, idRepetida('madre01')); assert.match(r.nuevas[0].id, ID); assert.equal(r.nuevas[0].campos.repeatOf, 'madre01'); assert.equal(r.nuevas[0].campos.limite, '2031-01-13');
  assert.notEqual(idRepetida('madre01'), idRepetida('madre02')); assert.match(idRepetida('x'.repeat(24), 999), ID, 'también con el id más largo y muchas vueltas');
  // el mismo evento otra vez: ya nació (la madre la apunta en `siguiente`, aunque la hija ya esté hecha)
  const hija = hecha(r.nuevas[0].id, { extra: { repeatOf: 'madre01' } }); madre.siguiente = hija.id;
  assert.equal(alTerminar([madre, hija], madre, { a: 'done', ahora: AHORA }).nuevas.length, 0);
  // una madre vieja, sin `siguiente`, con su hija abierta: tampoco (la regla de antes)
  assert.equal(alTerminar([{ ...madre, siguiente: undefined }, T('otra0', { extra: { repeatOf: 'madre01' } })], { ...madre, siguiente: undefined }, { a: 'done', ahora: AHORA }).nuevas.length, 0);
  // si ese id ya lo tiene otra tarea, se busca el siguiente: nunca dos con el mismo
  delete madre.siguiente; assert.equal(alTerminar([madre, T(idRepetida('madre01'))], madre, { a: 'done', ahora: AHORA }).nuevas[0].id, idRepetida('madre01', 1));
});

test('NO repite ni suelta a nadie lo que falló, se detuvo o CADUCÓ sin el OK', () => {
  for (const extra of [{ error: true }, { stopped: true, error: true }, { expired: true }]) {
    const madre = hecha('madre01', { repetir: { cada: 'dia', modo: 'fijo' }, extra }), b = T('espera1', { extra: { bloqueadaPor: ['madre01'] } });
    const r = alTerminar([madre, b], madre, { a: extra.error ? 'done:error' : 'done', ahora: AHORA });
    assert.equal(r.nuevas.length, 0, JSON.stringify(extra)); assert.equal(r.desbloqueadas.length, 0, JSON.stringify(extra));
    assert.equal(bloqueos(b, id => [madre, b].find(x => x.id === id)).length, 1, 'y la cola tampoco la arranca: ' + JSON.stringify(extra));
    assert.equal(planear([madre, b], { ahora: AHORA }).puestos.espera1.why, 'bloqueada');
  }
});

test('FALLA ALGO QUE OTRA ESPERA: un aviso que nombra a las que esperan, con una clave que no se repite; una rutina no avisa', () => {
  const a = hecha('falla01', { extra: { error: true } }), b = T('espera1', { extra: { bloqueadaPor: ['falla01'] } }), c = T('espera2', { extra: { bloqueadaPor: ['falla01'] } }), d = T('suelta1');
  const r = alTerminar([a, b, c, d], a, { a: 'done:error', ahora: AHORA });
  assert.equal(r.avisos.length, 1); assert.equal(r.avisos[0].kind, 'dep-fallo'); assert.match(r.avisos[0].text, /«T falla01» falló, y la esperan «T espera1», «T espera2»/); assert.equal(r.avisos[0].opts.key, `dep-fallo-falla01-${AHORA}`);
  assert.equal(alTerminar([a, d], a, { a: 'done:error' }).avisos.length, 0, 'nadie la espera: nada que decir');
  assert.equal(alTerminar([{ ...a, routine: 'r1' }, b], { ...a, routine: 'r1' }, { a: 'done:error' }).avisos.length, 0, 'una rutina que falla ya tiene su aviso');
  assert.match(alTerminar([{ ...a, error: false, expired: true }, b], { ...a, error: false, expired: true }, { a: 'done' }).avisos[0].text, /caducó sin tu visto bueno, y la espera «T espera1»/);
});

test('DESBLOQUEAR: como siempre, las que ya no esperan a nadie', () => {
  const a = hecha('hecha01'), b = T('espera1', { extra: { bloqueadaPor: ['hecha01'] } }), c = T('espera2', { extra: { bloqueadaPor: ['hecha01', 'otra01'] } }), o = T('otra01');
  const r = alTerminar([a, b, c, o], a, { a: 'done', nombre: () => 'PIPER' });
  assert.deepEqual(r.desbloqueadas.map(t => t.id), ['espera1']); assert.match(r.avisos[0].text, /«T espera1» ya no espera a nadie: PIPER la empieza/);
});

test('SOBRE EL ALMACÉN DE MEMORIA (la nube): la madre apunta a su hija, repetir el evento no crea otra, y una sesión que solo lee no tiene nada que guardar', () => {
  const madre = T('madre01', { repetir: { cada: 'semana', modo: 'fijo' }, limite: '2031-01-06' }), b = T('espera1', { extra: { bloqueadaPor: ['madre01'] } });
  const alm = crearAlmacenMemoria({ tareas: [madre, b], ahora: () => AHORA }), avisos = [];
  assert.deepEqual(alm.cambios().subir, [], 'sin guardar nada no hay cambios');
  const altaTarea = (c, { id }) => { const t = crearTarea(c, { id }); const l = alm.load(); l.push(t); alm.save(l, { por: 'oficina' }); return t; };
  alm.cambiar('madre01', t => { t.state = 'done'; t.doneAt = AHORA; }, { por: 'dueno' });
  const ev = alm.eventos().find(([tipo]) => tipo === 'tarea.estado')[1]; assert.equal(ev.a, 'done');
  for (let i = 0; i < 2; i++) aplicarEfectos({ alm, altaTarea, avisar: (k, t) => avisos.push(k), ahora: AHORA }, ev);
  const l = alm.load(); assert.equal(l.filter(t => t.repeatOf === 'madre01').length, 1); assert.equal(l.find(t => t.id === 'madre01').siguiente, idRepetida('madre01'));
  const c = alm.cambios(); assert.equal(c.subir.length, 2, 'la madre y la hija suben juntas'); assert.equal(c.lineas.filter(x => x.tipo === 'desbloqueada').length, 2);
  alm.confirmar(); assert.deepEqual(alm.cambios().subir, [], 'ya volcado: limpio otra vez'); assert.equal(alm.eventos().length, 0);
  alm.cambiar('espera1', t => { t.prioridad = 'alta'; }, { por: 'dueno' }); assert.deepEqual(alm.cambios().subir.map(x => [x.tarea.id, x.versionAntes]), [['espera1', 1]], 'el segundo guardado parte del primero');
  const sin = crearAlmacenMemoria({ tareas: [madre, b] }); sin.save(sin.load().filter(t => t.id !== 'espera1'), { por: 'dueno' }); assert.deepEqual(sin.cambios().borrar, [{ id: 'espera1', versionAntes: 1 }]);
});

test('EN LA OFICINA LOCAL (el bus): al terminar nace la repetida una vez, y un fallo que otra espera avisa — antes el oyente no veía los fallos', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-efectos-')), bus = crearBus(), alm = crearAlmacenTareas({ file: path.join(dir, 'tasks.json'), dataDir: dir, bus }), avisos = []; let n = 0;
  const altaTarea = (c, { por, id } = {}) => { const t = crearTarea(c, { id: id || (() => 'tk' + (++n).toString().padStart(3, '0')) }); const l = alm.load(); l.push(t); alm.save(l, { por }); return t; };
  despachadorDependencias({ bus, alm, pump: () => {}, avisar: (k, t, o) => avisos.push({ k, t, o }), altaTarea });
  const m = altaTarea({ dept: 'sales', person: 'Tú', title: 'Caja', repetir: { cada: 'semana', modo: 'alcompletar' } }), f = altaTarea({ dept: 'sales', agent: 'piper', title: 'Fotos', text: 'fotos' });
  alm.save([...alm.load(), { ...T('espera1'), bloqueadaPor: [f.id] }], { por: 'dueno' });
  const eco = () => new Promise(r => setImmediate(r)); // el almacén de archivos reparte sus eventos después de guardar
  alm.cambiar(m.id, t => { t.state = 'done'; t.doneAt = Date.now(); }, { por: 'dueno' }); await eco();
  alm.cambiar(m.id, t => { t.state = 'next'; delete t.doneAt; }, { por: 'dueno' }); await eco(); alm.cambiar(m.id, t => { t.state = 'done'; t.doneAt = Date.now(); }, { por: 'dueno' }); await eco(); // reabrir y volver a cerrar
  let l = alm.load(); assert.equal(l.filter(t => t.repeatOf === m.id).length, 1); assert.equal(l.find(t => t.id === m.id).siguiente, idRepetida(m.id)); assert.match(idRepetida(m.id), ID);
  alm.cambiar(f.id, t => { Object.assign(t, { state: 'doing' }); }, { por: 'oficina' }); alm.cambiar(f.id, t => { Object.assign(t, { state: 'done', error: true, doneAt: 77, result: 'no pude' }); }, { por: 'agente:piper' }); await eco();
  assert.equal(avisos.filter(a => a.k === 'dep-fallo').length, 1); assert.equal(avisos.find(a => a.k === 'dep-fallo').o.key, `dep-fallo-${f.id}-77`);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('TELEGRAM no repite el aviso de un fallo que otra espera: el «✗ Falló» de esa tarea ya llegó', async () => {
  const enviados = [], av = crearAvisador({ tg: {}, notify: { notices: true, failures: true }, who: ['1'], approvers: {}, st: { held: [] }, saveSt: () => {}, send: async (id, text) => { enviados.push(text); } });
  await av.tarea({ id: 'falla01', title: 'Fotos', state: 'done', error: true, result: 'no pude' }); await av.aviso({ kind: 'dep-fallo', level: 'warn', text: '«Fotos» falló, y la espera «Post».' });
  assert.equal(enviados.length, 1); assert.match(enviados[0], /Falló/);
  await av.aviso({ kind: 'desbloqueada', level: 'info', text: 'otro aviso' }); assert.equal(enviados.length, 2, 'los demás avisos siguen llegando');
});
