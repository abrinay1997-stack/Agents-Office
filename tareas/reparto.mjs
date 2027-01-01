// Repartir un trabajo entre agentes (plan del puente, E7): quién puede pasarle una parte a quién, qué hereda la parte, y esperar a las partes. Puro, con test (tests/reparto.test.mjs).
// UNA regla para los dos caminos: la ruta POST /api/tareas/:id/pasar (los agentes por API, en la nube y en la oficina local) y el conector («pasar» de mi_trabajo, lib/agentes/claudes.js).
// Despertar a quien espera no vive aquí: sale del estado (tareas/dependencias.mjs → sueltaA).
import { TRABAJO, reabrir } from './trabajo-externo.mjs';
import { ciclo } from './dependencias.mjs';

const lista = (agentes) => (Array.isArray(agentes) ? agentes : agentes?.agents || []);
const norma = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
/** ¿A quién le puede pasar trabajo un agente? Un líder, a los de su departamento; los demás, solo a su líder. `agentes`: la lista, o el contexto que la trae. → ids */
export const puedePasarA = (a, agentes) => lista(agentes).filter((x) => x.department === a.department && x.id !== a.id && (a.lead || x.lead)).map((x) => x.id);
/** Por qué manos pasó el pedido, contando a quien lo pasa ahora. */
export const recorrido = (origen, de) => [...(origen.camino || []), de.id];
/** Las partes que `de` repartió de `origen`. */
export const partesDe = (tareas, origen, de) => tareas.filter((x) => x.deTarea === origen.id && x.agenteOrigen === de.id);

/** Lo que nace cuando `de` le pasa a `a` una parte de `origen`. Las palabras de quien lo pidió viajan enteras (`pedido`); lo que añade el agente va aparte, con su nombre.
 *  La parte hereda la prioridad, la fecha límite, las referencias, el proyecto y el disparador. Consultar a quien te lo dio (`agenteOrigen`) se permite UNA vez, aunque ya esté en el recorrido.
 *  → { campos, consulta } | { existente, hecha? } (la misma parte, abierta o ya entregada: no nace otra) | { reabrir } (la misma, que falló) | { error, status } */
export function partePara(origen, { de, a, texto, agentes, tareas = [], lider = () => null, adivinarOk = () => false }) {
  const todos = lista(agentes);
  if (origen.ensayo) return { status: 409, error: 'Esto es un ENSAYO: no se reparte, porque las partes correrían de verdad. Hazlo tú y di en tu entrega qué le pasarías a quién.' };
  if (!puedePasarA(de, todos).includes(a)) return { status: 403, error: de.lead ? 'Solo puedes pasarles trabajo a los agentes de tu departamento. Para otro departamento, díselo al dueño en tu entrega.' : `Solo puedes pedírselo a tu líder: ${lider(de.department)?.name || '—'}.` };
  const camino = recorrido(origen, de), consulta = camino.includes(a) && a === origen.agenteOrigen;
  const suyas = partesDe(tareas, origen, de), mismas = suyas.filter((x) => x.agent === a && norma(x.text) === norma(texto)), igual = mismas.find((x) => x.state !== 'done');
  if (igual) return { existente: igual };
  const bien = mismas.find((x) => !x.error && !x.expired); // ya la entregó: pedirla otra vez con las mismas palabras (una respuesta que se perdió) no hace el trabajo dos veces
  if (bien) return { existente: bien, hecha: true };
  const fallida = mismas.find((x) => x.error); // la MISMA parte, que falló: se reabre esa, marcada para la cuenta de reserva
  if (fallida) return fallida.quizaSalio ? { status: 409, error: 'Esa parte pudo haber enviado algo antes de fallar: solo el dueño decide si se reintenta (en la tarea, «Reintentar»).' }
    : fallida.stopped ? { status: 409, error: 'El dueño detuvo esa parte: sigue sin ella y dilo en tu entrega, o pregúntale.' }
    : (fallida.vueltas || 0) >= TRABAJO.VUELTAS ? { status: 409, error: 'Esa parte ya se reintentó y volvió a fallar: sigue sin ella y dilo en tu entrega, o pregunta al dueño. Reintentarla otra vez es cosa suya.' } : { reabrir: fallida };
  if (consulta && origen.consultado) return { status: 409, error: 'Ya le consultaste una vez a quien te dio este trabajo: sigue con lo que te contestó, o pregunta al dueño.' };
  if ((camino.includes(a) && !consulta) || camino.length > TRABAJO.MANOS) return { status: 409, error: 'Ese trabajo ya pasó por ese agente o por demasiadas manos: entrégalo tú o pregunta al dueño.' };
  if (suyas.length >= TRABAJO.PARTES) return { status: 409, error: `Ya pasaste ${TRABAJO.PARTES} partes de este trabajo: entrega lo que tienes.` };
  const destino = todos.find((x) => x.id === a), ok = adivinarOk(texto);
  return { consulta, campos: { dept: destino.department, agent: a, title: texto.split('\n')[0].slice(0, 90), text: texto, by: 'agente', why: `Se lo pasó ${de.name}`, camino, pedido: origen.pedido || origen.text || origen.title,
    agenteOrigen: de.id, deTarea: origen.id, ...(ok ? { needsOk: true, okDeducido: true } : {}), ...(origen.trigger ? { trigger: origen.trigger, needsOk: true } : {}),
    proyecto: origen.proyecto, prioridad: origen.prioridad, limite: origen.limite, refs: origen.refs } };
}

/** El reparto, hecho sobre un almacén (el de archivos o el de memoria de una sesión). `altaTarea(campos, { por, ahora })`: la fábrica de quien llama. `alCrear({ de, origen, a, texto })`: en la nube,
 *  las reglas que van dentro del lote («5 partes» y «la misma parte no nace dos veces», también si llegan varias a la vez).
 *  Con `esperar`, el trabajo queda esperando a sus partes ABIERTAS (`bloqueadaPor`) y lo apunta en `pidioBloqueo` (tipo «partes»): quien lo ejecuta lo suelta con lo que lleva.
 *  → { tarea, ya, espera: [ids], reabierta?, hecha? (ya la había entregado) } | { error, status } */
export function repartir({ alm, altaTarea, agentes, lider, adivinarOk, alCrear = null, ahora = Date.now() }, { origen: id, de, a, texto, esperar = false }) {
  const origen = alm.load().find((x) => x.id === id); if (!origen) return { status: 404, error: 'Ese trabajo ya no existe.' };
  const r = partePara(origen, { de, a, texto, agentes, tareas: alm.load(), lider, adivinarOk }); if (r.error) return r;
  const por = 'agente:' + de.id;
  if (r.reabrir) alm.cambiar(r.reabrir.id, (x) => { reabrir(x, { ahora }); Object.assign(x, { conReserva: { at: ahora, por }, vueltas: (x.vueltas || 0) + 1 }); }, { por }); // `vueltas`: las que decide un agente tienen tope; el dueño reintenta cuando quiera
  else if (!r.existente) alCrear?.({ de: de.id, origen: id, a, texto });
  const tarea = r.reabrir ? alm.load().find((x) => x.id === r.reabrir.id) : r.existente || altaTarea(r.campos, { por, ahora });
  const todas = alm.load(), espera = esperar ? partesDe(todas, origen, de).filter((x) => x.state !== 'done' && !x.archived && !ciclo(todas, id, [x.id])).map((x) => x.id) : []; // a la parte que ya espera a este trabajo no se la espera: sería un círculo y las dos quedarían en la cola para siempre
  if ((r.consulta && !r.existente) || espera.length) alm.cambiar(id, (x) => {
    if (r.consulta) x.consultado = { at: ahora, a };
    if (espera.length) Object.assign(x, { bloqueadaPor: [...new Set([...(x.bloqueadaPor || []), ...espera])], pidioBloqueo: { at: ahora, por, porque: 'Espera a las partes que repartió.', tipo: 'partes' } });
  }, { por });
  return { tarea, ya: !!r.existente, espera, ...(r.reabrir ? { reabierta: true } : {}), ...(r.hecha ? { hecha: true } : {}) };
}
