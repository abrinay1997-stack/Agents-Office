// Agents Office (E2 del plan del puente, 1 ene 2027) — lo que pasa AL TERMINAR una tarea, la cierre quien la cierre (el dueño en la página, un agente por API o un agente
// con su propia IA): nace la siguiente si se repite, se sueltan las que la esperaban y, si falló algo que otra espera, se avisa UNA vez. Puro, con test.
// Lo usan la nube (lib/tareas/sesion.js: antes de guardar, todo en el mismo lote) y la oficina local (tareas/rutas.mjs → despachadorDependencias, al oír el bus).
import { siguiente } from './ritmo.mjs';
import { desbloqueadas } from './dependencias.mjs';

const fnv = (s, h) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36).padStart(7, '0'); };
/** El id de la repetida sale del de la madre: la misma madre da siempre el mismo, así un reintento no crea dos. Cumple [a-z0-9]{4,24}, lo que piden las rutas. */
export const idRepetida = (madre, n = 0) => 'r' + fnv(String(madre), 2166136261) + fnv(String(madre), 84696351) + n;

/** `tarea` acaba de pasar a `a` ('done' o 'done:error'). → { nuevas: [{ id, campos }], desbloqueadas: [tarea], avisos: [{ kind, text, opts }] }. No cambia nada. */
export function alTerminar(lista, tarea, { a = 'done', ahora = Date.now(), nombre = id => id } = {}) {
  const out = { nuevas: [], desbloqueadas: [], avisos: [] };
  if (!tarea || tarea.state !== 'done') return out;
  if (a === 'done:error' || tarea.error || tarea.expired) { // falló o caducó: no repite ni suelta a nadie; si otra la espera, se dice una vez (una rutina que falla ya tiene su propio aviso)
    const esperan = lista.filter(t => (t.bloqueadaPor || []).includes(tarea.id) && t.state !== 'done' && !t.archived);
    const paso = tarea.expired ? 'caducó sin tu visto bueno' : 'falló', quienes = `${esperan.length === 1 ? 'la espera' : 'la esperan'} ${esperan.map(t => `«${t.title}»`).join(', ')}`;
    if (esperan.length && !tarea.routine) out.avisos.push({ kind: 'dep-fallo', text: `«${tarea.title}» ${paso}, y ${quienes}. Reinténtala, o quítales el bloqueo para que sigan sin ella.`,
      opts: { level: 'warn', task: tarea.id, key: `dep-fallo-${tarea.id}-${tarea.doneAt || 0}` } });
    return out;
  }
  if (tarea.repetir && !(tarea.siguiente && lista.some(t => t.id === tarea.siguiente)) && !lista.some(t => t.repeatOf === tarea.id && t.state !== 'done')) {
    const campos = siguiente(tarea, ahora);
    if (campos) { let n = 0; while (lista.some(t => t.id === idRepetida(tarea.id, n))) n++; out.nuevas.push({ id: idRepetida(tarea.id, n), campos }); }
  }
  out.desbloqueadas = desbloqueadas(lista, tarea.id);
  for (const t of out.desbloqueadas) if (t.state === 'next' && !t.person) out.avisos.push({ kind: 'desbloqueada', text: `«${t.title}» ya no espera a nadie: ${nombre(t.agent)} la empieza.`, opts: { task: t.id } });
  return out;
}

/** Lo mismo, hecho sobre un almacén (el de archivos o el de memoria). `altaTarea(campos, { por, id })` es la fábrica de tareas de quien llama. → lo que devolvió alTerminar, o null. */
export function aplicarEfectos({ alm, altaTarea = null, avisar = () => {}, nombre = id => id, ahora = Date.now() }, { tarea, a }) {
  const lista = alm.load(), t = lista.find(x => x.id === tarea?.id); if (!t || t.state !== 'done') return null;
  const r = alTerminar(lista, t, { a: t.error ? 'done:error' : a, ahora, nombre });
  if (altaTarea) for (const n of r.nuevas) { const hija = altaTarea(n.campos, { por: 'oficina', id: n.id }); alm.cambiar(t.id, x => { x.siguiente = hija.id; }, { por: 'oficina' }); }
  if (r.desbloqueadas.length) alm.anotar(r.desbloqueadas.map(x => ({ t: ahora, tarea: x.id, por: 'oficina', tipo: 'desbloqueada', por_tarea: t.id })));
  for (const v of r.avisos) avisar(v.kind, v.text, v.opts);
  return r;
}
