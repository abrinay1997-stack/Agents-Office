/* Cada agente con su Claude (30 dic 2026, solo la nube, solo administradores): la misma ficha en cuatro sitios —el inicio 3D, la hoja del agente, el teléfono y Ajustes → APIs y tokens—.
   nube.js lo trae la primera vez (AO_NUBE.claudes). `piel`: '3d' (sin cajas) · 'ficha' (paneles claros u oscuros) · 'movil' (tarjetas de 44 px).
   El token se manda una vez desde un campo de contraseña; el servidor nunca lo devuelve, así que aquí solo se sabe si hay uno. */
(() => {
  'use strict';
  const N = window.AO_NUBE; if (!N) return;
  const { api, esc } = N;
  const FORMAS = [['api', 'Por API', 'Anthropic o Meta AI. Contesta de inmediato y gasta saldo.'], ['ronda', 'En su ronda', 'Espera a que su Claude, ChatGPT o Grok se conecte. No abre un hilo por pedido.'], ['momento', 'Claude al momento', 'Lo despierta y abre un hilo. Gasta de tu membresía.']];
  const PROV = { anthropic: 'Anthropic', meta: 'Meta AI' };
  let nid = 0;
  const cuando = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(t).toLocaleDateString('es-PA', { day: 'numeric', month: 'short' }); };
  const opciones = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  async function copiar(texto, cont) {
    try { await navigator.clipboard.writeText(texto); return true; } catch { /* sin permiso: a la antigua */ }
    const t = document.createElement('textarea'); t.value = texto; t.setAttribute('readonly', ''); t.className = 'cx-copia'; cont.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* nada */ } t.remove(); return ok;
  }

  /** La ficha de un agente dentro de `cont`. */
  function ficha(cont, d, { piel = 'ficha', alGuardar = null, volver = null } = {}) {
    const f = d.ficha, id = `cx${++nid}`, raiz = document.createElement('div'); raiz.className = `cx cx-${piel}`; cont.replaceChildren(raiz);
    let instrucciones = d.instrucciones, base = '', vigia = 0;
    const q = (s) => raiz.querySelector(s), provDe = (m) => d.modelos.find((x) => x.id === m)?.proveedor || 'anthropic';
    const modelosDe = (p) => [['', 'El de siempre de la oficina'], ...d.modelos.filter((m) => m.proveedor === p).map((m) => [m.id, m.nombre])];
    const campo = (k, t, dentro, nota = '') => `<div class="cx-c"><label class="cx-l" for="${id}${k}">${t}</label>${dentro}${nota ? `<small class="cx-n">${nota}</small>` : ''}</div>`;
    const sel = (k, l, v) => `<select id="${id}${k}" data-c="${k}">${opciones(l, v)}</select>`;
    const claudes = [['', 'Sin anotar'], ...[...new Set([...d.modelos.filter((m) => m.proveedor === 'anthropic').map((m) => m.nombre), ...(f.modeloClaude ? [f.modeloClaude] : [])])].map((n) => [n, n])];
    const cuenta = campo('cuenta', 'Cuenta', `<input id="${id}cuenta" data-c="cuenta" list="${id}l" maxlength="60" autocomplete="off" placeholder="Claude 1" value="${esc(f.cuenta)}"><datalist id="${id}l">${d.conexiones.map((c) => `<option value="${esc(c.nombre)}"></option>`).join('')}</datalist>`, 'El nombre que le pones al conectarla.');
    raiz.innerHTML = `${volver ? '<button type="button" class="cx-v" data-a="volver">‹ Todos los agentes</button>' : ''}${volver ? `<h3 class="cx-t">${esc(f.nombre)}<small>${esc(f.rol)}</small></h3>` : ''}
      <fieldset class="cx-fs"><legend class="cx-l">Cómo hace sus trabajos</legend><div class="cx-ms">${FORMAS.map(([k, t, s]) => `<label class="cx-m"><input type="radio" name="${id}f" value="${k}"${f.forma === k ? ' checked' : ''}><i aria-hidden="true"></i><span><b>${t}</b><small>${s}</small></span></label>`).join('')}</div><p class="cx-q" aria-live="polite"></p></fieldset>
      <div class="cx-g" data-si="api"><div class="cx-d">${campo('prov', 'Proveedor', sel('prov', Object.entries(PROV), provDe(f.modelo)))}${campo('modelo', 'Modelo', sel('modelo', modelosDe(provDe(f.modelo)), f.modelo))}</div><p class="cx-n cx-sinllave" role="note" hidden></p></div>
      <div class="cx-g" data-si="ronda momento"><div class="cx-d">${cuenta}${campo('modeloClaude', 'Modelo que tiene en Claude', sel('modeloClaude', claudes, f.modeloClaude), 'Un recordatorio: se cambia en su tarea programada.')}</div></div>
      <div class="cx-g" data-si="momento"><div class="cx-d">${campo('direccion', 'Dirección de su tarea', `<input id="${id}direccion" data-c="direccion" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://api.anthropic.com/…/fire" value="${esc(f.direccion)}">`)}${campo('token', 'Token, se guarda cifrado', `<input id="${id}token" data-c="token" type="password" autocomplete="new-password" autocapitalize="none" spellcheck="false" placeholder="${f.hayToken ? 'Guardado. Pega otro para cambiarlo' : 'sk-ant-oat01-…'}">`)}</div></div>
      <div class="cx-g" data-si="ronda momento"><label class="cx-sw"><span><b>Pedirme el sí</b><small>Antes de enviar, publicar, pagar o borrar</small></span><input type="checkbox" role="switch" data-c="pideSi"${f.pideSi ? ' checked' : ''}><u aria-hidden="true"></u></label><p class="cx-n cx-directo" role="note" hidden>Apagado: este agente envía, publica, paga y borra sin preguntarte, salvo importes por encima de tu tope.</p></div>
      ${campo('modeloChat', 'Para conversar, siempre por API', sel('modeloChat', [['', 'El de siempre'], ...d.modelos.map((m) => [m.id, m.nombre])], f.modeloChat))}
      <div class="cx-a"><button type="button" class="cx-p" data-a="guardar">Guardar</button><button type="button" data-a="copiar" data-si="ronda momento">Copiar instrucciones</button><button type="button" data-a="probar" data-si="momento">Probar ahora</button></div>
      <p class="cx-e" role="status" aria-live="polite"></p>
      <details class="cx-g cx-ay" data-si="momento"><summary>Cómo crear su tarea programada</summary><ol>
        <li>Pulsa «Copiar instrucciones».</li><li>En claude.ai/code/routines crea una tarea nueva y pégalas.</li><li>Dale el conector Agents Office y los de su trabajo, como Canva.</li>
        <li>En su entorno, deja entrar a la red a <b>${esc(location.host)}</b>: por ahí sube los archivos que hace.</li>
        <li>En Activador, pulsa + y elige API. Pulsa «Generar token».</li><li>Pega aquí la dirección y el token, guarda y pulsa «Probar ahora».</li></ol></details>`;
    const forma = () => q(`input[name="${id}f"]:checked`)?.value || 'api', val = (k) => { const x = q(`[data-c="${k}"]`); return x.type === 'checkbox' ? x.checked : x.value.trim(); };
    const leer = () => ({ forma: forma(), cuenta: val('cuenta'), modeloClaude: val('modeloClaude'), modelo: val('modelo'), modeloChat: val('modeloChat'), pideSi: val('pideSi'), direccion: val('direccion'), token: val('token') });
    const di = (t, mal = false, enlace = '') => { const e = q('.cx-e'); e.textContent = t; e.classList.toggle('mal', mal); if (/^https:\/\/claude\.ai\//.test(enlace)) { const a = document.createElement('a'); a.href = enlace; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Ver el hilo'; e.append(' ', a); } };
    const sucia = () => JSON.stringify(leer()) !== base;
    const pinta = () => {
      raiz.toggleAttribute('data-sucio', !!base && sucia());
      const k = forma(); for (const x of raiz.querySelectorAll('[data-si]')) x.hidden = !x.dataset.si.split(' ').includes(k);
      q('.cx-q').textContent = FORMAS.find((x) => x[0] === k)[2]; q('.cx-directo').hidden = val('pideSi');
      const p = val('prov'), s = q('.cx-sinllave'); s.hidden = d.llaves[p] !== false; s.textContent = `La clave de ${PROV[p]} no está puesta en la oficina: con ese modelo no podrá trabajar.`;
    };
    const estado = () => {
      const p = f.prueba;
      if (f.forma === 'momento' && p && !p.contesto && Date.now() - p.at < 600000) return di('Esperando a que su Claude conteste la prueba…');
      if (f.forma === 'momento' && p && !p.contesto) return di('La prueba no tuvo respuesta. Mira el hilo en Claude: quizá le falta el conector Agents Office.', true);
      if (f.falta) return di(f.falta + (/^Falta conectar/.test(f.falta) ? '. Entra desde esa cuenta con el permiso «Trabajar por sus agentes».' : ''), true);
      di(f.forma === 'momento' && p?.contesto ? `✓ Conectado: contestó la prueba ${cuando(p.contesto)}.` : '');
    };
    const ruta = `/api/claudes/${encodeURIComponent(f.id)}`;
    let espera = 0;
    const releer = () => { clearTimeout(espera); espera = setTimeout(async () => { try { instrucciones = (await api(`${ruta}?forma=${forma()}&cuenta=${encodeURIComponent(val('cuenta'))}`)).instrucciones; } catch { /* quedan las guardadas */ } }, 250); }; // listas ANTES del clic: el teléfono solo deja copiar dentro del toque
    const vigilar = () => { clearTimeout(vigia); const p = f.prueba; if (!p || p.contesto || Date.now() - p.at > 600000) return; vigia = setTimeout(async () => { if (!raiz.isConnected) return; try { Object.assign(f, (await api(ruta)).ficha); estado(); } catch { /* otra vez */ } vigilar(); }, 5000); };
    raiz.addEventListener('input', () => { pinta(); if (sucia()) di('Sin guardar.'); else estado(); });
    raiz.addEventListener('change', (e) => { if (e.target.dataset.c === 'prov') q('[data-c="modelo"]').innerHTML = opciones(modelosDe(val('prov')), ''); if (e.target.type === 'radio' || e.target.dataset.c === 'cuenta') releer(); pinta(); });
    raiz.addEventListener('keydown', (e) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); }); // los atajos de una letra de la oficina no se disparan escribiendo
    raiz.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.getAttribute('aria-busy') === 'true') return; const a = b.dataset.a;
      if (a === 'volver') { clearTimeout(vigia); if (sucia() && b.dataset.seguro !== '1') { b.dataset.seguro = '1'; di('Hay cambios sin guardar. Púlsalo otra vez para salir sin guardarlos.', true); return; } return volver(); }
      if (a === 'copiar') return di(await copiar(instrucciones, raiz) ? '✓ Copiadas. Pégalas en su tarea programada de Claude.' : 'El navegador no dejó copiarlas.', false);
      if (a === 'probar' && sucia()) return di('Guarda antes los cambios.', true);
      const antes = b.textContent; b.setAttribute('aria-busy', 'true'); b.textContent = a === 'guardar' ? 'Guardando…' : 'Abriendo el hilo…';
      try {
        const c = leer(), k = c.forma, cuerpo = { forma: k, modeloChat: c.modeloChat, ...(k === 'api' ? { modelo: c.modelo } : { cuenta: c.cuenta, modeloClaude: c.modeloClaude, pideSi: c.pideSi }), ...(k === 'momento' ? { direccion: c.direccion, ...(c.token ? { token: c.token } : {}) } : {}) };
        const r = a === 'guardar' ? await api(ruta, { metodo: 'PUT', cuerpo }) : await api(`${ruta}/probar`, { metodo: 'POST', cuerpo: {} });
        Object.assign(f, r.ficha); instrucciones = r.instrucciones; const t = q('[data-c="token"]'); t.value = ''; if (f.hayToken) t.placeholder = 'Guardado. Pega otro para cambiarlo'; base = JSON.stringify(leer()); pinta();
        if (a === 'guardar') { if (f.falta) estado(); else di('✓ Guardado. Vale desde el próximo trabajo.'); alGuardar?.(f); }
        else { di(r.aviso || 'Se abrió un hilo. Esperando a que conteste…', !!r.aviso, r.url); vigilar(); }
      } catch (x) { di(x.message, true); }
      b.removeAttribute('aria-busy'); b.textContent = antes;
    });
    base = JSON.stringify(leer()); pinta(); estado(); vigilar();
  }

  const fila = (a, b, c, mal, id = '') => { const d = `<span><b>${esc(a)}</b><small>${esc(b)}</small></span><em${mal ? ' class="mal"' : ''}>${esc(c)}</em>`; return `<li>${id ? `<button type="button" data-ag="${esc(id)}">${d}</button>` : d}</li>`; };
  async function lista(cont, o) {
    const raiz = document.createElement('div'); raiz.className = `cx cx-lista cx-${o.piel || 'ficha'}`; raiz.innerHTML = '<p class="cx-n">Abriendo…</p>'; cont.replaceChildren(raiz);
    const d = await api('/api/claudes'), deptos = [...new Set(d.agentes.map((a) => a.dept))], n = (c) => d.agentes.filter((a) => a.forma !== 'api' && a.cuenta.toLowerCase() === c.toLowerCase()).length;
    const como = (a) => a.forma === 'api' ? `Por API · ${d.modelos.find((m) => m.id === a.modelo)?.nombre || 'el de siempre'}` : `${a.formaNombre} · ${a.cuenta || 'cualquier cuenta'}`;
    raiz.innerHTML = `<p class="sg-lead cx-lead">Con qué trabaja cada agente. Toca uno para cambiarlo.</p>
      ${d.activo ? '' : '<p class="cx-av" role="note">Está apagado: todos trabajan por API. Enciéndelo en Ajustes → Funciones nuevas → «Cada agente con su Claude».</p>'}${d.activo && !d.conector.activo ? '<p class="cx-av" role="note">El conector está apagado: enciende «Conectar Claude (MCP)» en Funciones nuevas para que los Claudes puedan entrar.</p>' : ''}${d.hayClave ? '' : '<p class="cx-av" role="note">Falta el secreto AO_CLAVE_CIFRADO en Cloudflare: sin él no se guarda ningún token.</p>'}
      <h3 class="cx-h">Claves de API</h3><ul>${Object.entries(PROV).map(([k, t]) => fila(t, 'Para conversar y trabajar por API', d.llaves[k] ? '✓ Puesta' : 'Sin poner', false)).join('')}</ul>
      <h3 class="cx-h">Cuentas conectadas</h3>${d.conexiones.length ? `<ul>${d.conexiones.map((c) => fila(c.nombre, `${n(c.nombre)} ${n(c.nombre) === 1 ? 'agente' : 'agentes'} · ${c.ultimoUso ? 'entró ' + cuando(c.ultimoUso) : 'todavía no ha entrado'}`, '✓ Conectada')).join('')}</ul>` : `<p class="cx-n">Ninguna todavía. En Claude, ChatGPT o Grok añade el conector ${esc(d.conector.url)} y elige «Trabajar por sus agentes».</p>`}
      ${deptos.map((k) => { const l = d.agentes.filter((a) => a.dept === k); return `<h3 class="cx-h">${esc(l[0].depto)}</h3><ul>${l.map((a) => fila(a.nombre, como(a), a.listo ? '✓ Listo' : a.falta.length > 34 ? 'Revisar' : a.falta, !a.listo, a.id)).join('')}</ul>`; }).join('')}
      <h3 class="cx-h">Proyecto de Claude</h3><p class="cx-n">Lo común a todos los agentes. Va en las instrucciones del proyecto donde vivan sus tareas programadas.</p><div class="cx-a"><button type="button" data-proy>Copiar instrucciones del proyecto</button></div><p class="cx-e" role="status" aria-live="polite"></p>`;
    raiz.addEventListener('click', async (e) => {
      if (e.target.closest('[data-proy]')) { raiz.querySelector('.cx-e').textContent = await copiar(d.proyecto, raiz) ? '✓ Copiadas.' : 'El navegador no dejó copiarlas.'; return; }
      const b = e.target.closest('[data-ag]'); if (!b) return; const alto = cont.scrollTop;
      if (!d.activo) { raiz.querySelector('.cx-av').scrollIntoView({ block: 'center' }); return; }
      try { ficha(cont, await api(`/api/claudes/${encodeURIComponent(b.dataset.ag)}`), { ...o, volver: () => abrir(cont, { ...o, agente: null }).then(() => { cont.scrollTop = alto; }) }); cont.scrollTop = 0; } catch (x) { raiz.querySelector('.cx-e').textContent = x.message; }
    });
  }
  /** → true si se pintó; false si esta oficina o esta cuenta no lo usan (la ficha de siempre se queda como está). */
  async function abrir(cont, o = {}) {
    if (N.yo()?.rol !== 'admin') return false;
    if (!o.agente) { await lista(cont, o); return true; }
    const d = await api(`/api/claudes/${encodeURIComponent(o.agente)}`); if (!d.activo) return false;
    ficha(cont, d, o); return true;
  }
  N.claudesPinta = { abrir };
})();
