// Una oficina de prueba con «Cada agente con su Claude» encendido y un Claude de mentira (ningún hilo se abre). La usan claudes-agentes.test.mjs y puente-e1.test.mjs.
import { mundo } from './mcp-ayudas.mjs';
import { guardarDoc } from '../worker/lib/almacen.js';
import { cargarTareas, conSesion } from '../worker/lib/tareas/sesion.js';
import { leerContexto } from '../worker/lib/tareas/contexto.js';
import { altaTareaDb } from '../worker/modulos/tareas.js';
import { cadaMinuto } from '../worker/modulos/agentes.js';

export const TRIG = 'trig_01ABCdefGHIjk', TOKEN = 'sk-ant-' + 'oat01-' + 'Z'.repeat(40), URL_ = `https://api.anthropic.com/v1/claude_code/routines/${TRIG}/fire`, HILO = 'https://claude.ai/code/session_01X';
export async function oficina({ activo = true, responde = null, env = {} } = {}) {
  const disparos = [], modelo = [];
  const o = { disparos, modelo, responde: responde || (() => new Response(JSON.stringify({ claude_code_session_id: 's', claude_code_session_url: HILO }), { status: 200 })) };
  const fetchFn = async (u, init) => { if (String(u).includes('/claude_code/routines/')) { disparos.push({ url: String(u), init, texto: JSON.parse(init.body).text }); return o.responde(); } modelo.push(String(u)); return new Response('{}', { status: 500 }); };
  const m = o.m = await mundo({ extraEnv: { AO_CLAVE_CIFRADO: 'c'.repeat(40), ANTHROPIC_API_KEY: 'k', AGENTES_MAX_CONSULTAS: '5000', AGENTES_MAX_LLAMADAS: '500', __pruebas: { fetch: fetchFn }, ...env } });
  if (activo) await guardarDoc(m.d1, 'ajustes', { agentes: { claudes: true } });
  o.guardar = (b, id = 'gfx') => m.admin('PUT', `/api/claudes/${id}`, b);
  o.momento = (b = {}) => o.guardar({ forma: 'momento', cuenta: 'Claude 1', direccion: URL_, token: TOKEN, ...b });
  o.tarea = (c = {}) => altaTareaDb(m.env, { dept: 'marketing', agent: 'gfx', title: 'Diseño del viernes', text: 'Hazme un diseño en Canva con el logo grande, TAL CUAL.', by: 'you', ...c }, { por: 'dueno' });
  o.ver = async (id) => (await cargarTareas(m.d1)).find((t) => t.id === id);
  o.minuto = async (ms = 60_000) => { m.avanzar(ms); return cadaMinuto(m.env, { fetchFn, ahora: m.ahora }); };
  o.conectar = async (nombre = 'Claude 1', alcance = 'trabajar') => {
    const c = await m.conectar({ alcance, nombre }); let tok = c.tokens;
    const pelado = (a) => m.llamar(tok.access_token, 'mi_trabajo', { agente: 'gfx', ...a }).then((r) => ({ mal: r.j.result?.isError === true || !!r.j.error, t: r.j.result?.content?.[0]?.text || JSON.stringify(r.j.error) }));
    // Como una IA que sigue sus instrucciones: copia la referencia que le dio «tomar» («abc-2») y la usa en todo lo demás de ese trabajo. `yo.pelado` manda lo que se le pasa, sin tocarlo.
    const refs = new Map(), yo = async (a) => {
      const r = await pelado(a.accion === 'tomar' || !refs.has(a.tarea) ? a : { ...a, tarea: refs.get(a.tarea) }), ref = a.accion === 'tomar' && !r.mal && /TRABAJO (\S+) ·/.exec(r.t)?.[1];
      if (ref) refs.set(ref.split('-')[0], ref); return r;
    };
    yo.pelado = pelado;
    yo.renovar = async () => { tok = (await m.token({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: c.cli })).j; }; // el acceso vale una hora: la MISMA conexión sigue tras un rato largo
    return yo;
  };
  return o;
}

/* ---------- repartir y esperar (E7) y los invariantes del puente: un líder con su IA y tres de los suyos ---------- */
export const PEDIDO = 'Quiero la campaña de enero con el logo NUEVO, tal cual.';
const bien = (r) => { if (r.mal) throw new Error('la IA de mentira recibió un no: ' + r.t); return r; };
/** Cambia una tarea como lo haría la oficina: por una sesión, con lo que pasa al terminar. */
export const poner = (o, id, campos) => conSesion(o.m.d1, {}, async (s) => { s.alm.cambiar(id, (t) => { Object.assign(t, campos); }, { por: 'oficina' }); });
export const avisos = (o, clase) => o.m.db.prepare("select json from filas where coleccion = 'avisos'").all().map((f) => JSON.parse(f.json)).filter((a) => a.kind === clase);
export const aprobar = async (o, id) => { const r = await o.m.admin('POST', `/api/tasks/${id}/approve`, {}); if (r.status !== 200) throw new Error('no se pudo aprobar: ' + JSON.stringify(r.j));
  await o.m.d1.prepare("update filas set json = json_set(json,'$.approving.sendAt',1) where id = ?").bind(id).run(); await o.minuto(); };
/** El líder de Marketing con su IA «al momento» (cada vez que despierta es UN disparo) y tres de los suyos en su ronda, todos por la misma conexión. */
export async function equipo(o, fichaLider = {}) {
  const C = await leerContexto(o.m.d1), lider = C.lider('marketing'), suyos = C.agents.filter((a) => a.department === 'marketing' && !a.lead).slice(0, 3);
  await o.guardar({ forma: 'momento', cuenta: 'Claude 1', direccion: URL_, token: TOKEN, ...fichaLider }, lider.id);
  for (const a of suyos) await o.guardar({ forma: 'ronda', cuenta: 'Claude 1' }, a.id);
  const yo = await o.conectar(), como = (id) => (a) => yo({ agente: id, ...a });
  return { C, lider, suyos, yo, L: como(lider.id), de: (a) => como(a.id), partes: async (id) => (await cargarTareas(o.m.d1)).filter((x) => x.deTarea === id) };
}
/** El líder toma «Campaña» y reparte tres partes; con la tercera, espera. → { j, p: [las tres partes] } */
export async function repartida(o, E, extra = {}) {
  const j = await o.tarea({ agent: E.lider.id, title: 'Campaña', text: PEDIDO, needsOk: false, ...extra });
  await o.minuto(); const t = await E.L({ accion: 'tomar', tarea: j.id }); bien(t);
  for (const [i, a] of E.suyos.entries()) { const r = await E.L({ accion: 'pasar', tarea: j.id, a: a.id, texto: `Prepara la pieza ${i + 1}`, ...(i === 2 ? { esperar: true } : {}) }); bien(r); }
  const p = await E.partes(j.id); return { j, p: E.suyos.map((a) => p.find((x) => x.agent === a.id)) };
}
export const hace = async (E, a, parte, resultado) => { const q = E.de(a); bien(await q({ accion: 'tomar', tarea: parte.id })); bien(await q({ accion: 'entregar', tarea: parte.id, resultado })); };


/** UN CORTE: el próximo lote de una sesión de tareas (sesion.js) se cae «antes» (no entra nada) o «despues» (entró todo, pero quien llamaba no lo supo). → () => ¿llegó a cortar? */
export function corte(o, cuando) {
  const d1 = o.m.d1, real = d1.batch; let hecho = false;
  d1.batch = async (l) => {
    if (hecho || !l.some((x) => /tarea_bitacora|json_extract\(json,'\$\.version'\)|on conflict \(coleccion, id\) do nothing/.test(x._sql || ''))) return real(l);
    hecho = true; d1.batch = real; if (cuando === 'despues') await real(l); throw new Error('corte de prueba (' + cuando + ')');
  };
  return () => { d1.batch = real; return hecho; };
}
/** Lo que importa de la oficina, sin ids ni horas: para comparar dos recorridos. */
export async function foto(o) {
  const l = await cargarTareas(o.m.d1), t = (id) => l.find((x) => x.id === id)?.title;
  return l.map((x) => [x.title, x.state, !!x.error, x.agent || x.person, (x.bloqueadaPor || []).map(t).sort().join('+'), t(x.deTarea) || '', x.result || '',
    x.pidioBloqueo?.tipo || (x.pidioBloqueo ? 'dato' : ''), x.quizaSalio?.motivo || '', !!x.okClaude, x.intento || 0, x.externo?.estado || '', x.conReserva ? 'reserva' : ''].join(' | ')).sort();
}
