// Agents Office V3.6 — the three models, by name. Shared by the page and the server.
// AJ (9 Sep 2026): "it is either Opus, Sonnet, or Fable. That's it." Sonnet is the default for
// everything, including the routing call. Effort lives inside the name (Opus runs at high); nobody
// sees an effort setting. Four places, one precedence: the task beats the routine beats the agent
// beats the office default.
// V3.6.1 (10 Sep 2026): AJ asked for an EFFORT selection beside the model. Five levels as the CLI
// names them; AUTO (empty) = the model's own default (Opus runs at high). Same four places, same
// precedence as the model, then the model's own.
export const MODELS = {
  sonnet: { key: 'sonnet', name: 'Sonnet', flag: 'sonnet', id: 'claude-sonnet-5-6' },
  opus:   { key: 'opus',   name: 'Opus',   flag: 'opus',   id: 'claude-opus-5-6', effort: 'high' },
  fable:  { key: 'fable',  name: 'Fable',  flag: 'fable',  id: 'claude-fable-5-2' },
  spark:  { key: 'spark',  name: 'Muse Spark', id: 'muse-spark-1.3', nube: true }, // 24 dic 2026: solo la oficina de la nube, que habla con Meta (aquí corre la CLI de Claude)
};
export const MODEL_KEYS = ['sonnet', 'opus', 'fable'];
/** Lo que se puede elegir en la nube «solo para esta vez», en una tarea, una rutina o un mensaje a un agente. */
export const MODEL_KEYS_NUBE = ['spark', ...MODEL_KEYS];
export const DEFAULT_MODEL = 'sonnet';
export const FROM_TEXT = { task: 'esta tarea', routine: 'esta rutina', agent: 'este agente', office: 'valor de la oficina', model: 'el propio del modelo', ajuste: 'Ajustes → Modelos' };
export const EFFORT_KEYS = ['low', 'medium', 'high', 'xhigh', 'max'];
export const EFFORT_NAME = { low: 'Bajo', medium: 'Medio', high: 'Alto', xhigh: 'Extra alto', max: 'Máximo' };

/** "High" · "xhigh" · "extra high" → the CLI level; empty/auto/unknown → null. */
export function normEffort(s) {
  const t = String(s || '').toLowerCase().replace(/[\s_-]+/g, '').trim();
  if (!t || t === 'auto' || t === 'default') return null;
  if (t === 'extrahigh' || t === 'veryhigh') return 'xhigh';
  if (t === 'maximum') return 'max';
  return EFFORT_KEYS.includes(t) ? t : null;
}
export const effortName = k => EFFORT_NAME[k] || 'Automático';

/** The effort that wins, and where it was set; falls through to the model's own default (may be null = the CLI decides). */
export function effortFor({ task, routine, agent, office, model } = {}) {
  if (normEffort(task)) return { effort: normEffort(task), from: 'task' };
  if (normEffort(routine)) return { effort: normEffort(routine), from: 'routine' };
  if (normEffort(agent)) return { effort: normEffort(agent), from: 'agent' };
  if (normEffort(office)) return { effort: normEffort(office), from: 'office' };
  const m = MODELS[normModel(model)] || MODELS[DEFAULT_MODEL];
  return { effort: m.effort || null, from: 'model' };
}

/** "opus" · "Opus" · "claude-opus-5" → "opus"; anything else → null. */
export function normModel(s, keys = MODEL_KEYS) {
  const t = String(s || '').toLowerCase().trim();
  if (!t) return null;
  for (const k of keys) if (t === k || t.includes(k)) return k;
  return null;
}
export const normModelNube = s => normModel(s, MODEL_KEYS_NUBE);
export const modelName = k => (k === '' ? 'El de siempre' : (MODELS[k] || MODELS[DEFAULT_MODEL]).name); // '' = sin elegir en la nube: lo decide Ajustes → Modelos
/** Los <option> para elegir modelo «solo para esta vez» en la nube: primero el de siempre (el que toque por Ajustes → Modelos). */
export const opcionesModelo = (keys, sel = '') => ['', ...keys].map(k => `<option value="${k}"${k === sel ? ' selected' : ''}>${k ? modelName(k) : 'El modelo de siempre'}</option>`).join('');
export const modelId = k => (MODELS[k] || MODELS[DEFAULT_MODEL]).id;

/** The one that wins, and where it was set. Each argument is a model key or empty. */
export function modelFor({ task, routine, agent, office } = {}, keys = MODEL_KEYS) {
  const n = s => normModel(s, keys);
  if (n(task)) return { model: n(task), from: 'task' };
  if (n(routine)) return { model: n(routine), from: 'routine' };
  if (n(agent)) return { model: n(agent), from: 'agent' };
  return { model: n(office) || DEFAULT_MODEL, from: 'office' };
}

/** The CLI flags for a model key (+ an explicit effort level, else the model's own). */
export function modelArgs(key, effort) {
  const m = MODELS[normModel(key)] || MODELS[DEFAULT_MODEL];
  const a = ['--model', m.flag];
  const e = normEffort(effort) || m.effort;
  if (e) a.push('--effort', e);
  return a;
}
