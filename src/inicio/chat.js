// Hablar con un agente al lado de su personaje: nombre, puesto, la conversación de verdad y, en el mismo lugar, su ficha.
// La conversación es la de siempre: el nodo #mChat de la página se muda aquí mientras se ve (archivos, aprobaciones, modelo y «revisa: …» funcionan igual).
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const MODELO = { spark: 'Muse Spark', ember: 'Muse Ember', sonnet: 'Claude Sonnet', opus: 'Claude Opus', fable: 'Claude Fable' };
const lineas = t => String(t || '').split(/\n+/).map(x => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);

/** La respuesta de GET /api/agents/<id> → [{ titulo, lineas:[texto | {texto, tarea}] }]. Pura: la prueba tests/inicio.test.mjs. */
export function secciones(d) {
  const a = d.agent || {}, S = [], L = d.lessons || {}, reglas = L.rules || [], s = d.stats || {};
  S.push({ titulo: 'Instrucciones', lineas: [a.does, ...lineas(a.brief)].filter(Boolean) });
  const sk = (d.skills || []).map(x => (x.description ? `${x.name}: ${x.description}` : x.name)), bib = (d.biblioteca || []).filter(x => x.suya).map(x => x.titulo);
  S.push({ titulo: 'Habilidades', lineas: [...sk, ...(bib.length ? ['De la biblioteca: ' + bib.join(' · ')] : [])] });
  if (reglas.length) S.push({ titulo: 'Lo que le has enseñado', lineas: reglas.map(x => (typeof x === 'string' ? x : x.text || x.rule || '')).filter(Boolean) });
  const con = (d.connectors || []).map(c => (typeof c === 'string' ? c : c.name || c.nombre || '')).filter(Boolean);
  S.push({ titulo: 'Modelo y conexiones', lineas: [MODELO[a.model] || a.model || 'El modelo de siempre de la oficina', con.length ? con.join(' · ') : 'Sin conectores'] });
  const e = { done: 'hecho', doing: 'en curso', waiting: 'espera tu OK', next: 'en cola', scheduled: 'programado', idea: 'idea' };
  S.push({ titulo: 'Historial', lineas: [...(s.done ? [`${s.done} ${s.done === 1 ? 'trabajo hecho' : 'trabajos hechos'}`] : []), ...(d.recent || []).slice(0, 8).map(t => ({ texto: `${t.title} · ${t.error ? 'falló' : e[t.state] || t.state}`, tarea: t.id }))] });
  for (const x of S) if (!x.lineas.length) x.lineas = [x.titulo === 'Historial' ? 'Todavía no tiene trabajos.' : 'Nada todavía.'];
  return S;
}

export class Chat {
  constructor(raiz, { api, cerrar }) {
    this.r = raiz; this.api = api; this.id = null;
    const q = s => raiz.querySelector(s); this.h = q('h2'); this.p = q('.pu'); this.sw = q('.sw'); this.caja = q('.co'); this.fi = q('.fi'); this.pi = q('.pide');
    this.sw.onclick = () => this.ficha(!this.enFicha); q('.x').onclick = () => cerrar();
  }
  abre(id, color, pestana) {
    clearTimeout(this.t0); this.id = id; const a = this.api.agente(id);
    this.r.style.setProperty('--ac', color); this.h.textContent = a.name; this.p.textContent = a.role; this.r.setAttribute('aria-label', `Conversación con ${a.name}`);
    this.caja.append(this.api.chat.toma(id)); this.i = this.caja.querySelector('textarea'); this.i.placeholder = 'Escríbele a ' + a.name;
    this.fi.replaceChildren(); this.ficha(pestana === 'ficha', 1); this.r.classList.add('on'); this.r.inert = false; const m = this.caja.querySelector('#mMsgs'); m.scrollTop = m.scrollHeight;
    if (!this.enFicha) this.t0 = setTimeout(() => { if (matchMedia('(pointer:fine)').matches && !document.activeElement.closest('input,textarea,[role=dialog]')) this.i.focus({ preventScroll: true }); }, 900);
  }
  /** Lo que te vino a decir y no está ya en la conversación (el visto bueno sí está: trae sus botones). `l`: src/atencion.js, o null. */
  pide(l, texto) {
    this.pi.hidden = !l || l.tipo === 'ok'; if (this.pi.hidden) return this.pi.replaceChildren();
    const b = el('button', '', l.tipo === 'sugerencia' ? 'Aceptar o descartar' : 'Abrir la tarea'); b.type = 'button'; b.onclick = () => this.api.abreMia(l.id); this.pi.replaceChildren(el('p', '', texto), b);
  }
  cierra() {
    clearTimeout(this.t0); if (this.id) this.api.chat.suelta(); this.id = null; this.r.classList.remove('on'); this.r.inert = true;
    if (this.r.contains(document.activeElement)) document.activeElement.blur();
  }
  ficha(si, ya) {
    this.enFicha = si; this.sw.textContent = si ? 'Conversación' : 'Ficha'; this.r.classList.toggle('f', si); this.fi.inert = !si; this.caja.inert = si;
    if (si) this.trae(); else if (!ya) this.i.focus({ preventScroll: true });
  }
  async trae() {
    const id = this.id; if (!this.fi.childElementCount) this.fi.replaceChildren(el('p', 'leyendo', 'Abriendo su ficha…'));
    try { const d = await this.api.ficha(id); if (this.id === id && this.enFicha) this.pinta(secciones(d), id); }
    catch (e) {
      if (this.id !== id) return; const b = el('button', 'otra', 'Reintentar'); b.type = 'button'; b.onclick = () => { this.fi.replaceChildren(); this.trae(); };
      const p = el('p', '', `No pude abrir su ficha: ${e.message}`); p.setAttribute('role', 'alert'); this.fi.replaceChildren(p, b);
    }
  }
  pinta(S, id) {
    const abierta = Math.max(0, [...this.fi.querySelectorAll('section')].findIndex(s => s.classList.contains('ab')));
    this.fi.replaceChildren(...S.map((x, i) => {
      const s = el('section'), b = el('button', '', x.titulo), c = el('div'), k = el('div'); b.type = 'button';
      for (const l of x.lineas) { if (typeof l === 'string') k.append(el('p', '', l)); else { const t = el('button', 'tr', l.texto); t.type = 'button'; t.onclick = () => this.api.abreTarea(l.tarea); k.append(t); } }
      c.append(k); s.append(b, c); s.pon = v => { s.classList.toggle('ab', v); b.setAttribute('aria-expanded', v); c.inert = !v; }; s.pon(i === abierta);
      b.onclick = () => { const v = !s.classList.contains('ab'); for (const o of this.fi.querySelectorAll('section')) o.pon(false); s.pon(v); }; return s;
    }));
    const ed = el('button', 'otra', 'Editar su ficha'); ed.type = 'button'; ed.onclick = () => this.api.editaFicha(id); this.fi.append(ed);
  }
}
