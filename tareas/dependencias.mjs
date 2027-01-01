// Agents Office (6 oct 2026, plan T1 · §5.B) — «B está bloqueada por A». Puro, con test. A diferencia de TaskView, aquí un ciclo
// (A espera a B que espera a A) se rechaza al crearlo: dos tareas esperándose se quedarían en la cola para siempre.

// ¿añadir `nuevos` como bloqueos de `id` cierra un ciclo? → la cadena del ciclo (ids) o null
export function ciclo(tareas, id, nuevos) {
  const porId = new Map(tareas.map(t => [t.id, t]));
  const deps = x => (x === id ? nuevos : porId.get(x)?.bloqueadaPor || []);
  for (const inicio of nuevos) {
    const pila = [[inicio, [id, inicio]]], visto = new Set();
    while (pila.length) {
      const [x, camino] = pila.pop();
      if (x === id) return camino;
      if (visto.has(x)) continue; visto.add(x);
      for (const y of deps(x)) pila.push([y, [...camino, y]]);
    }
  }
  return null;
}

// los bloqueos válidos: existen, no son ella misma, sin repetir
export function limpiar(tareas, id, ids) {
  const hay = new Set(tareas.map(t => t.id));
  return [...new Set((ids || []).map(String))].filter(x => x !== id && hay.has(x));
}

// ¿terminó BIEN? Lo que falló o caducó sin el OK no suelta a quien lo esperaba (E2, 1 ene 2027)
export const terminoBien = d => d.state === 'done' && !d.error && !d.expired;
// ¿`d` ya no frena a `t`? Lo que terminó bien. Y una PARTE suya (la repartió ella: `deTarea`), también si falló o caducó: quien reparte y espera despierta cuando todas cerraron,
// con lo que falló a la vista (E7). Sale del estado: nadie tiene que quitar el vínculo ni acordarse de despertarla.
// Y la parte que el dueño ARCHIVÓ sin cerrar: en la cola nadie la arranca, así que quien la espera no despertaría nunca.
export const sueltaA = (d, t) => terminoBien(d) || (!!t && !!d.deTarea && d.deTarea === t.id && (d.state === 'done' || !!d.archived));

// al terminar `hecha`: las tareas que la esperaban y ya no esperan a nadie
export function desbloqueadas(tareas, hecha) {
  const porId = new Map(tareas.map(t => [t.id, t]));
  return tareas.filter(t => (t.bloqueadaPor || []).includes(hecha) && t.state !== 'done' && t.bloqueadaPor.every(x => { const d = porId.get(x); return !d || sueltaA(d, t); }));
}

// lo que bloquea `t` ahora mismo (para decirlo en palabras)
export const pendientes = (tareas, t) => { const porId = new Map(tareas.map(x => [x.id, x])); return (t.bloqueadaPor || []).map(id => porId.get(id)).filter(d => d && !sueltaA(d, t)); };

// las que `t` bloquea (las «siguientes»)
export const siguientes = (tareas, t) => tareas.filter(x => (x.bloqueadaPor || []).includes(t.id));

// ¿el agente pidió parar EN ESTA corrida (un bloqueo, o esperar a las partes que repartió)? Entonces la corrida no cierra la tarea: vuelve a la cola con lo que lleva, aunque lo que esperaba ya haya cerrado
// mientras corría. Si se mirara «¿queda algo pendiente?», una parte rápida dejaba a la madre cerrada con «repartí y espero», sin juntar nada.
// `parada`: esa petición ya paró una corrida; no para otra (quien llama la apunta al soltar la tarea).
export const pidioParar = (t, desde) => !!t?.pidioBloqueo && !t.pidioBloqueo.parada && t.pidioBloqueo.at >= desde;
