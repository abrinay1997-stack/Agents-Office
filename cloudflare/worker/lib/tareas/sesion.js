// Una SESIÓN de tareas: lo que serve.mjs hace con data/tasks.json (leer, cambiar, guardar), pero contra D1.
// Las rutas de tareas/ (rutas.mjs, rutas-dueno.mjs) son síncronas y hablan con un almacén que tiene load/save/cambiar. D1 es asíncrona. El puente:
//   1. abrir()   → lee todas las tareas, los proyectos y las etiquetas, y los pone en un almacén EN MEMORIA (tareas/almacen-memoria.mjs);
//   2. la ruta corre tal cual contra esa copia (misma lógica que en la oficina local, sin una línea duplicada);
//   3. commit()  → vuelca a D1 solo lo que cambió, tarea por tarea, con su versión: si otro cambió esa tarea entre medias, NO se pisa — se avisa con
//      `Conflicto` y quien llamó repite la petición desde cero (con la copia nueva). Así "mezclar en vez de pisar" también vale en la nube.
// Lo que pasa al terminar una tarea (repetir, desbloquear, avisar) se hace ANTES de volcar, sobre la copia en memoria (tareas/efectos.mjs): todo entra en un lote.
// Los eventos del almacén (tarea.estado, tarea.creada…) se reparten DESPUÉS de volcar, para quien solo escucha.
import { crearAlmacenMemoria } from '../../../../tareas/almacen-memoria.mjs';
import { crearCatalogoCon } from '../../../../tareas/catalogo-core.mjs';
import { crearBus } from '../../../../tareas/eventos.mjs';
import { LIGHT_KEEP } from '../../../../tareas/ligera.mjs';
import { Conflicto, leerDoc, guardarDoc } from '../almacen.js';
import { emitirAvisos } from '../avisos.js';
import { crearTarea } from '../../../../tareas/modelo.mjs';
import { aplicarEfectos } from '../../../../tareas/efectos.mjs';
import { overLimit } from '../../../../approvals.mjs';

export const TAREAS = 'tareas';
/** En los parámetros de `sesion.exigir`: se cambia, al guardar, por un JSON con los ids de las tareas que ESTA sesión escribe (su estado bueno es el de memoria, no el de la base). */
export const TOCADAS = Symbol('tocadas');
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** LA forma de que nazca una tarea en la nube (plan T0). La regla de la oficina (un importe grande pide el OK) se aplica aquí, una vez. El mismo id otra vez (un reintento): ya nació. */
export const altaCon = (alm, C) => function altaTarea(campos, { por = null, id = null, ahora = undefined } = {}) {
  const task = crearTarea(campos, { id: id || nid, ahora });
  if (overLimit(task.text, C.aprobaciones.amountLimit).length) { task.needsOk = true; delete task.okDeducido; }
  const list = alm.load(), ya = list.find(t => t.id === task.id); if (ya) return ya;
  list.push(task); alm.save(list, { por: por || undefined });
  return task;
};
/** Las reglas del reparto que van DENTRO del lote (tareas/reparto.mjs → repartir, `alCrear`): «5 partes» y «la misma parte no nace dos veces», también si llegan varias a la vez.
 *  Las usan la ruta de los agentes por API (servicios.js) y el conector (lib/agentes/claudes.js → pasar). */
export const guardasDeReparto = (sesion, partes) => ({ de, origen, a, texto }) => {
  sesion.exigir("select 1 where (select count(*) from filas where coleccion = 'tareas' and json_extract(json,'$.agenteOrigen') = ? and json_extract(json,'$.deTarea') = ?) >= ?", [de, origen, partes]);
  sesion.exigir("select 1 from filas where coleccion = 'tareas' and json_extract(json,'$.agenteOrigen') = ? and json_extract(json,'$.deTarea') = ? and json_extract(json,'$.agent') = ? and json_extract(json,'$.state') <> 'done' and json_extract(json,'$.text') = ?", [de, origen, a, texto]);
};
export const DOC_PROYECTOS = 'tareas.proyectos';
export const DOC_ETIQUETAS = 'tareas.etiquetas';
const LOTE_IDS = 90; // D1: como mucho 100 parámetros por sentencia (1 es la colección)

/** Todas las tareas. Con `ligera` (el sondeo de cada 6 s), lo archivado llega solo con lo que la página lee de ello (tareas/ligera.mjs): su trabajo entregado, que es lo más
 *  pesado, ni sale de D1. Una sesión con la lista ligera es solo para LEER (lo archivado quedaría recortado si se guardara). */
export async function cargarTareas(db, { ligera = false } = {}) {
  const ok = t => t && typeof t === 'object' && t.id;
  const out = [];
  if (!ligera) {
    const { results } = await db.prepare('select json from filas where coleccion = ? order by orden, id').bind(TAREAS).all();
    for (const r of results) { try { const t = JSON.parse(r.json); if (ok(t)) out.push(t); } catch { /* una fila rota no tumba la oficina */ } }
    return out;
  }
  const cols = LIGHT_KEEP.filter(k => k !== 'id' && k !== 'archived');
  const { results } = await db.prepare(`select id, case when json_extract(json,'$.archived') then null else json end as json, json_extract(json,'$.archived') as _a${cols.map((k, i) => `, json_extract(json,'$.${k}') as _c${i}`).join('')} from filas where coleccion = ? order by orden, id`).bind(TAREAS).all();
  for (const r of results) {
    try {
      if (r.json) { const t = JSON.parse(r.json); if (ok(t)) out.push(t); }
      else { const t = { id: r.id, archived: true }; cols.forEach((k, i) => { if (r['_c' + i] !== null && r['_c' + i] !== undefined) t[k] = r['_c' + i]; }); out.push(t); }
    } catch { /* */ }
  }
  return out;
}

async function lineasDeBitacora(db, { tareas = [], desde = null, tipos = null, limite = 4000 } = {}) {
  const lineas = [];
  for (const id of tareas) {
    const { results } = await db.prepare('select json from tarea_bitacora where tarea = ? order by n desc limit 300').bind(String(id)).all();
    for (const r of results.reverse()) { try { lineas.push(JSON.parse(r.json)); } catch { /* */ } }
  }
  if (desde !== null) {
    const { results } = await db.prepare('select json from tarea_bitacora where t >= ? order by n desc limit ?').bind(desde, limite).all();
    for (const r of results.reverse()) { try { const j = JSON.parse(r.json); if (!tipos || tipos.includes(j.tipo)) lineas.push(j); } catch { /* */ } }
  }
  return lineas;
}

/** { alm, cat, commit(), bus, avisos } — `bitacora`: qué líneas de la bitácora hacen falta ({ tareas: [id], desde, tipos }); nada por defecto (es lo caro).
 *  `contexto`: el de leerContexto, si quien llama ya lo tiene (lo usan los efectos al terminar; si falta y hay un cierre, se lee entonces). */
export async function abrirSesion(db, { ahora = () => Date.now(), bitacora = null, ligera = false, contexto = null } = {}) {
  const [tareas, proy, etiq] = await Promise.all([cargarTareas(db, { ligera }), leerDoc(db, DOC_PROYECTOS, { lista: [] }), leerDoc(db, DOC_ETIQUETAS, { lista: [] })]);
  const lineas = bitacora ? await lineasDeBitacora(db, bitacora) : [];
  let P = Array.isArray(proy.valor?.lista) ? proy.valor.lista : [], E = Array.isArray(etiq.valor?.lista) ? etiq.valor.lista : [];
  let vP = proy.version, vE = etiq.version, sucioP = false, sucioE = false;
  const alm = crearAlmacenMemoria({ tareas, bitacora: lineas, ahora });
  const cat = crearCatalogoCon({
    proyectos: { leer: () => P, escribir: l => { P = JSON.parse(JSON.stringify(l)); sucioP = true; } },
    etiquetas: { leer: () => E, escribir: l => { E = JSON.parse(JSON.stringify(l)); sucioE = true; } },
  }, { ahora });
  const bus = crearBus({ registrar: (tipo, e) => console.warn(`eventos: ${tipo}:`, e?.message ?? e) });
  const avisos = []; // lo que la oficina quiere decir (avisar): se guarda al volcar
  const extra = []; // sentencias de D1 que deben entrar en el MISMO lote que el cambio de las tareas (p. ej. la auditoría de una aprobación): si el cambio se repite por un choque, no se duplican
  const reglas = []; // lo que `exigir` pide que siga siendo verdad al guardar
  const sesion = { db, alm, cat, bus, avisos, extra, contexto, avisar: (kind, text, { level = 'info', task = null, key = null, ...resto } = {}) => { avisos.push({ kind, level, text, task, key, ...resto }); }, ahora };

  /** Una regla ENTRE tareas que tiene que seguir siendo verdad al guardar («este agente no tiene otro trabajo en marcha», «van menos de 5 partes»). `sql` es un SELECT que
   *  devuelve una fila cuando la regla está ROTA (mirando la base de ANTES del lote: lo que esta sesión cambia se excluye con TOCADAS). Va dentro del mismo lote: si otro la rompió mientras tanto, no entra nada y es un choque (quien llamó repite y la regla, ya
   *  con la copia nueva, contesta en palabras). */
  sesion.exigir = (sql, binds = []) => { reglas.push({ sql, binds }); };

  /** Vuelca a D1 lo que cambió, TODO en un lote. Lanza Conflicto si otra petición cambió una de esas tareas (o rompió una regla de `exigir`) mientras tanto; entonces no entra nada. */
  sesion.commit = async function commit() {
    const c = alm.cambios();
    // La GUARDIA, primera sentencia del lote. D1 deshace un lote ante un error, no ante un UPDATE de 0 filas: por eso un choque a mitad dejaba escrita la primera tarea y la
    // bitácora. Esto inserta un json inválido (que el CHECK de `filas` rechaza) solo si alguna versión no es la que se leyó. Las versiones van en UN parámetro (D1 admite 100).
    const versiones = {}, guardias = [];
    for (const x of c.subir) versiones[x.tarea.id] = x.versionAntes; // null = tiene que NO existir (nace ahora)
    for (const x of c.borrar) versiones[x.id] = x.versionAntes;
    const VIEJA = `from json_each(?) e left join filas f on f.coleccion = 'tareas' and f.id = e.key where case when e.type = 'null' then f.id is not null else f.id is null or coalesce(json_extract(f.json,'$.version'),1) <> e.value end limit 1`;
    const rota = (sel) => `insert into filas (coleccion, id, json, orden, actualizado) select 'tareas', '~guardia', 'x{', 0, '' ${sel}`;
    if (c.subir.length || c.borrar.length) guardias.push(db.prepare(rota(VIEJA)).bind(JSON.stringify(versiones)));
    const tocadas = JSON.stringify(Object.keys(versiones)), exigidas = reglas.splice(0).map(r => ({ sql: r.sql, binds: r.binds.map(b => (b === TOCADAS ? tocadas : b)) }));
    for (const r of exigidas) guardias.push(db.prepare(rota(`where exists (${r.sql})`)).bind(...r.binds));
    // Cada tarea, además, solo si sigue en la versión que se leyó. La bitácora va en el MISMO lote: o entra todo o no entra nada.
    const t0 = ahora(), sentencias = [...guardias];
    for (const x of c.subir) {
      const json = JSON.stringify(x.tarea);
      sentencias.push(x.versionAntes === null
        ? db.prepare('insert into filas (coleccion, id, json, orden, actualizado) values (?,?,?,?,?) on conflict (coleccion, id) do nothing').bind(TAREAS, x.tarea.id, json, t0, new Date(t0).toISOString())
        : db.prepare("update filas set json = ?, actualizado = ? where coleccion = ? and id = ? and coalesce(json_extract(json,'$.version'),1) = ?").bind(json, new Date(t0).toISOString(), TAREAS, x.tarea.id, x.versionAntes));
    }
    for (const x of c.borrar) sentencias.push(db.prepare("delete from filas where coleccion = ? and id = ? and coalesce(json_extract(json,'$.version'),1) = ?").bind(TAREAS, x.id, x.versionAntes));
    const g = guardias.length, hayTareas = c.subir.length + c.borrar.length;
    for (const l of c.lineas) sentencias.push(db.prepare('insert into tarea_bitacora (t, tarea, json) values (?,?,?)').bind(+l.t || ahora(), String(l.tarea), JSON.stringify(l)));
    for (const e of extra.splice(0)) sentencias.push(e);
    if (sentencias.length > g) { // UN solo lote: D1 lo corre como una transacción
      let res;
      try { res = await db.batch(sentencias); } catch (e) {
        // Solo el error de la guardia es un choque. Un CHECK puede venir de otra sentencia del lote: se vuelve a mirar, y si ninguna versión ni regla lo explica, sale tal cual.
        if (!g || !/CHECK constraint/i.test(String(e?.message ?? e))) throw e;
        const v = guardias.length > exigidas.length ? await db.prepare(`select e.key id ${VIEJA}`).bind(JSON.stringify(versiones)).first() : null;
        if (v) throw new Conflicto(v.id);
        for (const r of exigidas) if (await db.prepare(`select 1 x where exists (${r.sql})`).bind(...r.binds).first()) throw new Conflicto('regla');
        throw e;
      }
      for (let k = 0; k < hayTareas; k++) { // (la guardia ocupa las primeras posiciones del resultado)
        if ((res[g + k]?.meta?.changes ?? 0) !== 1) { const x = k < c.subir.length ? c.subir[k].tarea : c.borrar[k - c.subir.length]; throw new Conflicto(x?.id || 'tareas'); }
      }
    }
    if (sucioP) { await guardarDoc(db, DOC_PROYECTOS, { lista: P }, { espera: vP }); vP += 1; sucioP = false; }
    if (sucioE) { await guardarDoc(db, DOC_ETIQUETAS, { lista: E }, { espera: vE }); vE += 1; sucioE = false; }
    if (avisos.length) await emitirAvisos(db, avisos.splice(0), { ahora: ahora() }); // el dedupe de 6 h y el lote, en lib/avisos.js (N0.0)
    const eventos = c.eventos; alm.confirmar();
    return eventos;
  };

  /** Lo que pasa AL TERMINAR una tarea (repetirla, soltar a las que la esperaban, avisar si falló algo que otra espera: tareas/efectos.mjs) se hace sobre la copia en memoria
   *  ANTES del único lote, la cierre quien la cierre: así el cierre y lo que provoca entran juntos o no entra nada. Un efecto que falla no tumba el guardado: se avisa.
   *  Después de guardar, los eventos se reparten al bus para quien solo escucha. */
  sesion.terminar = async function terminar() {
    const hechos = new Set(); let n = 0;
    for (let vuelta = 0; vuelta < 4; vuelta++) { // un efecto puede cerrar otra cosa: se repite hasta que no salga nada nuevo, con tope
      const ev = alm.eventos(); if (ev.length <= n) break;
      const cierres = ev.slice(n).filter(([tipo, d]) => tipo === 'tarea.estado' && String(d.a).startsWith('done')); n = ev.length;
      for (const [tipo, d] of cierres) {
        const k = `${tipo}|${d.tarea.id}|${d.a}`; if (hechos.has(k)) continue; hechos.add(k);
        try {
          const C = sesion.contexto || (sesion.contexto = await (await import('./contexto.js')).leerContexto(db)); // solo si hay un cierre, y una vez
          aplicarEfectos({ alm, altaTarea: altaCon(alm, C), avisar: sesion.avisar, nombre: C.nombreAgente, ahora: ahora() }, d);
        } catch (e) {
          console.warn('tareas: al terminar', d.tarea.id, e?.message ?? e);
          sesion.avisar('efecto-fallo', `«${d.tarea.title}» quedó guardada, pero no pude hacer lo que seguía (repetirla, soltar a las que la esperaban o avisar): ${e?.message ?? e}`, { level: 'warn', task: d.tarea.id, key: 'efecto-fallo-' + d.tarea.id });
        }
      }
    }
    const eventos = await sesion.commit();
    for (const [tipo, datos] of eventos) bus.emit(tipo, datos);
  };
  return sesion;
}

/** Corre `fn(sesion)` y vuelca; si otra petición cambió lo mismo en medio, lo repite desde cero (hasta INTENTOS veces, con una espera al azar que crece: sin ella, varias
 *  personas —o una persona y el reloj— que escriben la MISMA tarea a la vez chocan otra vez, todas al mismo tiempo, y las últimas se quedaban sin nada tras 3 intentos).
 *  `fn` debe poder repetirse. */
export const INTENTOS = 6;
export async function conSesion(db, opciones, fn) {
  if (typeof opciones === 'function') { fn = opciones; opciones = {}; }
  let ultimo;
  for (let i = 0; i < INTENTOS; i++) {
    if (i) await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 12 * (2 ** i)))); // 0–24, 0–48, 0–96, 0–192… ms
    const s = await abrirSesion(db, opciones);
    try { const r = await fn(s); await s.terminar(); return r; }
    catch (e) { if (!e?.conflicto) throw e; ultimo = e; }
  }
  throw ultimo;
}
