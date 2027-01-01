// Una oficina de prueba con «Cada agente con su Claude» encendido y un Claude de mentira (ningún hilo se abre). La usan claudes-agentes.test.mjs y puente-e1.test.mjs.
import { mundo } from './mcp-ayudas.mjs';
import { guardarDoc } from '../worker/lib/almacen.js';
import { cargarTareas } from '../worker/lib/tareas/sesion.js';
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
