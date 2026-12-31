// Entregas (31 dic 2026; SOLO la nube): el visor de lo que deja un agente y la pestaña «Entregas». Paquete suelto (dist/entregas.js, con su estilo dentro): lo trae cloudflare/public/nube.js la primera
// vez que se toca un entregable, así que la página no paga su peso. pdf.js llega solo al abrir un PDF (o dibujar su portada).
// Una página web se abre en un marco AISLADO (sandbox sin mismo origen, y el servidor la sirve con su propia CSP sin red): no puede leer la oficina ni la sesión.
import { FORMATOS, NOMBRE_GRUPO, detalleDe } from '../entregas-core.mjs';
import { filaEntrega, minis, claveMini } from './entregas-filas.js';
import { mdToHtml, escHTML as esc } from './md.js';
import CSS from './css/entregas.css';

const N = window.AO_NUBE,
  svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  baja: svg('<path d="M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14"/>'),
  comparte: svg('<path d="M12 15V4M8 7.500 12 4l4 3.500M6 12v7h12v-7"/>'),
  x: svg('<path d="m6 6 12 12M18 6 6 18"/>'),
  copia: svg('<rect x="8.500" y="8.500" width="11" height="11" rx="1.500"/><path d="M15.500 5.500v-1h-11v11h1"/>'),
};
const el = (t, c, h) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (h !== undefined) e.innerHTML = h;
  return e;
};
const estilo = el('style');
estilo.textContent = CSS;
document.head.append(estilo);
const movil = () => !!window.AO_MOVIL?.shell?.activo;
const oscuro = () => document.body.matches('.dark, .ini-ve') || !!document.querySelector('#mvRoot.en-inicio');
const dosPuntos = n => String(n).padStart(2, '0');
const hora = ms => {
  const d = new Date(ms);
  return `${dosPuntos(d.getHours())}:${dosPuntos(d.getMinutes())}`;
};
function dia(ms) {
  const d = new Date(ms),
    h = new Date();
  d.setHours(0, 0, 0, 0);
  h.setHours(0, 0, 0, 0);
  const n = Math.round((h - d) / 864e5);
  return n <= 0
    ? 'Hoy'
    : n === 1
      ? 'Ayer'
      : d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== h.getFullYear() ? { year: 'numeric' } : {}) }).replace(/^./, c => c.toUpperCase());
}
async function pide(ruta, o) {
  const r = await fetch('/api/entregas' + ruta, o),
    j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'No se pudo traer. Revisa la conexión.');
  return j;
}
const urlDe = (x, baja) => `/api/entregas/${x.id}/archivo?${baja ? 'descargar=1&' : ''}v=${x.at}`;

/* ---------- PDF ---------- */
let trayendoPdf = null;
const pdfjs = () =>
  (trayendoPdf ||= import(/* @vite-ignore */ new URL('/pdfjs/pdf.js', location.href).href).then(
    m => {
      m.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.js';
      return m;
    },
    e => {
      trayendoPdf = null;
      throw e;
    },
  ));
const abrirPdf = async x => {
  const m = await pdfjs();
  return m.getDocument({ url: urlDe(x), wasmUrl: '/pdfjs/', useWasm: false, enableXfa: false }).promise;
};
async function dibuja(pag, canvas, ancho) {
  const v = pag.getViewport({ scale: 1 }),
    px = Math.min(ancho * Math.min(devicePixelRatio || 1, 2), 2400),
    vp = pag.getViewport({ scale: px / v.width });
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  await pag.render({ canvas, viewport: vp }).promise;
}
/** Las portadas de los PDF que se ven: una a la vez, y solo una vez por versión. */
let dibujando = false;
async function pintaMinis() {
  if (dibujando) return;
  dibujando = true;
  try {
    for (;;) {
      const n = [...document.querySelectorAll('[data-mini]')].find(e => !minis().has(e.dataset.mini) && e.getClientRects().length);
      if (!n) break;
      const k = n.dataset.mini,
        [id, at] = k.split('@');
      minis().set(k, '');
      try {
        const doc = await abrirPdf({ id, at }),
          c = el('canvas');
        await dibuja(await doc.getPage(1), c, 60);
        minis().set(k, c.toDataURL('image/jpeg', 0.8));
        doc.loadingTask?.destroy?.();
      } catch {
        /* se queda el icono */
      }
      const m = minis().get(k);
      if (m)
        for (const e of document.querySelectorAll(`[data-mini="${CSS_ESC(k)}"]`)) {
          e.className = 'en-m foto';
          e.removeAttribute('data-mini');
          e.innerHTML = `<img src="${m}" alt="">`;
        }
    }
  } finally {
    dibujando = false;
  }
}
const CSS_ESC = s => window.CSS.escape(s);

/* ---------- lo de dentro ---------- */
const aviso = (z, titulo, texto, mas = '') => {
  z.innerHTML = `<div class="en-d"><b>${esc(titulo)}</b><p>${esc(texto)}</p>${mas}</div>`;
};
/** Doble toque: acercar y volver. */
function acercable(z, alCambiar) {
  let s = 1;
  z.addEventListener('dblclick', e => {
    const r = z.getBoundingClientRect(),
      fx = (z.scrollLeft + e.clientX - r.left) / z.scrollWidth,
      fy = (z.scrollTop + e.clientY - r.top) / z.scrollHeight;
    s = s === 1 ? 2.2 : 1;
    alCambiar(s);
    z.scrollLeft = fx * z.scrollWidth - r.width / 2;
    z.scrollTop = fy * z.scrollHeight - r.height / 2;
  });
}
async function pintaPdf(z, x, vivo) {
  z.innerHTML = '<div class="en-d"><p role="status">Abriendo…</p></div>';
  const doc = await abrirPdf(x);
  if (!vivo()) return doc.loadingTask?.destroy?.();
  const hojas = el('div', 'en-hojas'),
    n = el('div', 'en-n'),
    total = doc.numPages;
  let escala = 1,
    base = 0;
  const p1 = (await doc.getPage(1)).getViewport({ scale: 1 }),
    prop = p1.height / p1.width,
    H = Array.from({ length: total }, (_, i) => {
      const h = el('div', 'en-hoja');
      h.dataset.n = i + 1;
      h.setAttribute('role', 'img');
      h.setAttribute('aria-label', `Página ${i + 1} de ${total}`);
      h._p = prop;
      return h;
    });
  const mide = () => {
    base = Math.max(200, Math.min(z.clientWidth - 28, 900, prop < 1 ? 1400 : 900));
    for (const h of H) {
      h.style.width = base * escala + 'px';
      h.style.height = base * escala * h._p + 'px';
    }
  };
  const ver = new IntersectionObserver(
    l => {
      for (const e of l) {
        const h = e.target;
        if (!e.isIntersecting) {
          if (h._c && Math.abs(h.dataset.n - actual) > 8) {
            h._c.width = 0;
            h.replaceChildren();
            h._c = null;
          }
          continue;
        }
        if (h._c?._e === escala) continue;
        const c = el('canvas');
        c._e = escala;
        h._c = c;
        doc
          .getPage(+h.dataset.n)
          .then(async g => {
            const v = g.getViewport({ scale: 1 });
            h._p = v.height / v.width;
            h.style.height = base * escala * h._p + 'px';
            await dibuja(g, c, base * escala);
            if (h._c === c) h.replaceChildren(c);
          })
          .catch(() => {
            h._c = null;
          });
      }
    },
    { root: z, rootMargin: '900px 0px' },
  );
  let actual = 1;
  const cuenta = () => {
    const m = z.scrollTop + z.clientHeight / 3;
    actual = 1;
    for (const h of H) if (h.offsetTop <= m) actual = +h.dataset.n;
    n.textContent = `${actual} de ${total}`;
  };
  hojas.append(...H);
  z.replaceChildren(hojas);
  z.after(n);
  mide();
  H.forEach(h => ver.observe(h));
  cuenta();
  z.addEventListener('scroll', cuenta, { passive: true });
  const rehace = () => {
    ver.disconnect();
    mide();
    H.forEach(h => ver.observe(h));
  };
  acercable(z, s => {
    escala = s;
    rehace();
  });
  const ro = new ResizeObserver(() => {
    const w = z.clientWidth;
    if (w && Math.abs(w - ro._w) > 2) {
      ro._w = w;
      for (const h of H) if (h._c) h._c._e = 0;
      rehace();
    }
  });
  ro._w = z.clientWidth;
  ro.observe(z);
  return () => {
    ver.disconnect();
    ro.disconnect();
    n.remove();
    doc.loadingTask?.destroy?.();
  };
}
function pintaFoto(z, x) {
  const caja = el('div', 'en-foto'),
    i = new Image();
  i.alt = x.nombre;
  i.src = urlDe(x);
  let s = 1;
  const mide = () => {
    if (!i.naturalWidth) return;
    const f = Math.min(z.clientWidth / i.naturalWidth, z.clientHeight / i.naturalHeight, x.ext === 'svg' ? 99 : 1.5) * s;
    i.style.width = i.naturalWidth * f + 'px';
  };
  i.onload = mide;
  i.onerror = () => aviso(z, 'No se pudo abrir la imagen', 'Descárgala para verla.');
  caja.append(i);
  z.replaceChildren(caja);
  acercable(z, e => {
    s = e;
    mide();
  });
  const ro = new ResizeObserver(mide);
  ro.observe(z);
  return () => ro.disconnect();
}
async function pinta(z, x, vivo) {
  if (x.falta)
    return void aviso(
      z,
      'Este archivo no llegó',
      'El agente lo hizo o lo intentó, pero su Claude no pudo mandarlo a la oficina. Ábrelo en su hilo o pídele que lo entregue otra vez.',
      x.hilo ? `<a class="en-b" href="${esc(x.hilo)}" target="_blank" rel="noopener noreferrer">Abrir el hilo de Claude</a>` : '',
    );
  if (x.texto !== undefined) {
    const c = x.tipo === 'comprobante';
    z.innerHTML = `<article class="en-t"><h1>${esc(x.nombre)}</h1>${mdToHtml(x.texto)}${c && x.url ? `<p><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Abrir donde quedó</a></p>` : ''}</article>`;
    return;
  }
  if (x.tipo === 'pdf') {
    try {
      return await pintaPdf(z, x, vivo);
    } catch (e) {
      if (vivo()) aviso(z, 'No se pudo enseñar este PDF', /password/i.test(e?.name + e?.message) ? 'Tiene contraseña. Descárgalo para abrirlo.' : 'Descárgalo para abrirlo.');
      return;
    }
  }
  if (x.tipo === 'imagen') return pintaFoto(z, x);
  if (x.tipo === 'web') {
    const f = el('iframe');
    f.setAttribute('sandbox', 'allow-scripts');
    f.title = x.nombre;
    f.src = urlDe(x);
    z.replaceChildren(f);
    return;
  }
  if (x.tipo === 'video' || x.tipo === 'audio') {
    const v = el(x.tipo);
    v.controls = true;
    v.playsInline = true;
    v.preload = 'metadata';
    v.src = urlDe(x);
    z.replaceChildren(v);
    return () => {
      v.pause();
      v.removeAttribute('src');
      v.load();
    };
  }
  if (x.tipo === 'texto') {
    const r = await fetch(urlDe(x)),
      t = await r.text();
    if (!r.ok) throw new Error('No se pudo traer el archivo.');
    if (vivo())
      z.innerHTML =
        x.ext === 'md'
          ? `<article class="en-t">${mdToHtml(t)}</article>`
          : `<article class="en-t"><pre>${esc(t.slice(0, 400_000))}</pre>${t.length > 400_000 ? '<p>Es muy largo para enseñarlo entero: descárgalo para leer el resto.</p>' : ''}</article>`;
    return;
  }
  aviso(z, x.nombre, `${detalleDe(x)}. Se abre en su programa: descárgalo.`, `<a class="en-b" href="${urlDe(x, 1)}" download>Descargar</a>`);
}

/* ---------- el visor (ventana o panel) ---------- */
function bajaTexto(x) {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([x.texto], { type: 'text/markdown' }));
  a.download = x.nombre.replace(/[\\/:*?"<>|]/g, ' ') + '.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/** Llena `v` con la entrega `id`. → soltar() */
function llena(v, id, { cerrar = null, alBorrar = null, verTarea = null } = {}) {
  let vivo = true,
    suelta = null;
  const fuera = () => {
    vivo = false;
    suelta?.();
  };
  v.classList.toggle('osc', oscuro());
  v.innerHTML = `<header class="en-c"><div><h2>Abriendo…</h2><small></small></div>${cerrar ? `<button type="button" class="en-i" data-v="x" aria-label="Cerrar">${I.x}</button>` : ''}</header><div class="en-m-z"><div class="en-z" tabindex="0" role="region" aria-label="Contenido"></div></div>`;
  const cab = v.firstChild,
    z = cab.nextSibling.firstChild,
    bx = cab.querySelector('[data-v=x]');
  if (bx) bx.onclick = cerrar;
  (async () => {
    let x;
    try {
      x = await pide('/' + encodeURIComponent(id));
    } catch (e) {
      if (!vivo) return;
      cab.querySelector('h2').textContent = 'No se pudo abrir';
      aviso(z, 'No se pudo abrir', e.message, '<button type="button" class="en-b">Reintentar</button>');
      z.querySelector('button').onclick = () => {
        suelta = llena(v, id, { cerrar, alBorrar, verTarea });
      };
      return;
    }
    if (!vivo) return;
    cab.querySelector('h2').textContent = x.nombre;
    cab.querySelector('small').textContent = [x.agenteNombre, `${dia(x.at).toLowerCase()} ${hora(x.at)}`, x.texto === undefined ? (movil() && x.paginas ? `${x.paginas} páginas` : detalleDe(x)) : '']
      .filter(Boolean)
      .join(' · ');
    if (v.tagName === 'DIALOG') v.setAttribute('aria-label', x.nombre);
    const tel = movil() || v.clientWidth < 620,
      archivo = x.bytes && !x.falta,
      acc = []; // en el teléfono, compartir y descargar arriba; lo demás, abajo
    const b = (k, t, i) =>
      tel && i ? `<button type="button" class="en-i" data-v="${k}" aria-label="${t}">${i}</button>` : `<button type="button" class="en-b${k === 'borrar' ? ' mal' : ''}" data-v="${k}">${t}</button>`;
    if (x.texto !== undefined) acc.push(b('copiar', 'Copiar', I.copia));
    if (navigator.share && tel && (archivo || x.texto !== undefined)) acc.push(b('compartir', 'Compartir', I.comparte));
    if (archivo) acc.push(tel ? `<a class="en-i" href="${urlDe(x, 1)}" download aria-label="Descargar">${I.baja}</a>` : `<a class="en-b" href="${urlDe(x, 1)}" download>Descargar</a>`);
    else if (x.texto !== undefined && !tel) acc.push(b('bajar', 'Descargar'));
    const mas = [
      x.editar ? `<a class="en-b" href="${esc(x.editar.url)}" target="_blank" rel="noopener noreferrer">${esc(x.editar.nombre)}</a>` : '',
      x.tarea && x.hayTarea !== false && (verTarea || !v.closest('#tvOv')) ? b('tarea', 'Ver la tarea') : '',
      !/^t-/.test(x.id) && N.yo?.()?.rol === 'admin' ? b('borrar', 'Borrar') : '',
    ].filter(Boolean);
    const h = tel ? acc.join('') : mas.filter(m => !/data-v="borrar"/.test(m)).join('') + acc.join('') + mas.filter(m => /data-v="borrar"/.test(m)).join('');
    if (bx) bx.insertAdjacentHTML('beforebegin', h);
    else cab.insertAdjacentHTML('beforeend', h);
    if (tel && mas.length) v.append(el('footer', 'en-pie', mas.join('')));
    let blob = null;
    if (archivo && navigator.share && tel && x.bytes < 15e6)
      fetch(urlDe(x))
        .then(r => r.blob())
        .then(d => {
          blob = d;
        })
        .catch(() => {}); // compartir solo se deja dentro del toque: el archivo tiene que estar ya aquí
    let seguro = 0;
    v.onclick = async e => {
      const k = e.target.closest('[data-v]')?.dataset.v;
      if (!k || k === 'x') return;
      const bt = e.target.closest('[data-v]');
      try {
        if (k === 'copiar') {
          await navigator.clipboard.writeText(x.texto);
          N.aviso('Copiado.');
        }
        if (k === 'bajar') bajaTexto(x);
        if (k === 'compartir') {
          if (x.texto !== undefined) await navigator.share({ title: x.nombre, text: x.texto });
          else {
            const f = blob && new File([blob], `${x.nombre}.${x.ext}`, { type: FORMATOS[x.ext].mime });
            if (!f) return N.aviso('Todavía está llegando: prueba en un momento.');
            if (!navigator.canShare?.({ files: [f] })) return N.aviso('Este teléfono no deja compartir ese archivo: descárgalo.');
            await navigator.share({ files: [f], title: x.nombre });
          }
        }
        if (k === 'tarea') {
          if (verTarea) return verTarea(x.tarea);
          cerrar?.();
          setTimeout(() => (movil() ? window.AO_MOVIL.shell.navegar('tareas', { t: x.tarea }) : dispatchEvent(new CustomEvent('ao:abrir-tarea', { detail: { id: x.tarea } }))), 60);
        }
        if (k === 'borrar') {
          if (Date.now() - seguro > 5000) {
            seguro = Date.now();
            bt.textContent = '¿Borrar para siempre?';
            setTimeout(() => {
              if (bt.isConnected) bt.textContent = 'Borrar';
            }, 5000);
            return;
          }
          bt.disabled = true;
          await pide('/' + x.id, { method: 'DELETE' });
          N.aviso('Borrado.');
          (alBorrar || cerrar)?.();
        }
      } catch (er) {
        if (er?.name !== 'AbortError') {
          bt.disabled = false;
          N.aviso(er?.message || 'No se pudo.');
        }
      }
    };
    try {
      const s = await pinta(z, x, () => vivo);
      if (typeof s === 'function') {
        if (vivo) suelta = s;
        else s();
      }
    } catch (e) {
      if (vivo) aviso(z, 'No se pudo abrir', e.message);
    }
  })();
  return fuera;
}
let abierto = null;
/** A pantalla completa, encima de lo que haya. «Atrás» del teléfono y Esc lo cierran. */
function abrir(id, { alBorrar } = {}) {
  abierto?.();
  const d = el('dialog', 'en-v'),
    foco = document.activeElement;
  let capa = null,
    ya = false,
    soltar = null;
  const cerrar = () => {
    if (ya) return;
    ya = true;
    abierto = null;
    soltar?.();
    d.close();
    d.remove();
    capa?.soltar();
    foco?.isConnected && foco.focus({ preventScroll: true });
  };
  document.body.append(d);
  d.showModal();
  abierto = cerrar;
  soltar = llena(d, id, {
    cerrar,
    alBorrar: () => {
      cerrar();
      alBorrar?.();
    },
  });
  d.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      cerrar();
    }
  });
  d.addEventListener('cancel', e => {
    e.preventDefault();
    cerrar();
  }); // las teclas de la oficina no actúan debajo
  if (movil()) capa = window.AO_MOVIL.shell.capaExterna(cerrar);
}

/* ---------- la pestaña «Entregas» ---------- */
/** Pinta la lista en `cont`. `piel`: 'pc' (lista y visor al lado) | 'movil'. → { soltar, refrescar } */
function lista(cont, { piel = 'pc', verTarea = null } = {}) {
  let grupo = '',
    agente = '',
    L = [],
    mas = false,
    agentes = [],
    elegida = null,
    soltar = null,
    pedido = 0,
    llega = false;
  const filtros = [['', 'Todo'], ...Object.entries(NOMBRE_GRUPO)].map(([k, n]) => `<button type="button" data-gr="${k}" aria-pressed="${!k}">${n}</button>`).join('');
  cont.innerHTML = `<div class="en-g ${piel === 'movil' ? 'en-movil' : 'en-dos'}"><div class="en-lista"><div class="en-f" role="group" aria-label="Qué ver">${filtros}<select aria-label="De qué agente"><option value="">Todos los agentes</option></select></div>
    <div class="en-l" aria-live="polite"></div></div>${piel === 'movil' ? '' : '<section class="en-v" aria-label="La entrega elegida"></section>'}</div>`;
  const caja = cont.querySelector('.en-l'),
    sel = cont.querySelector('select'),
    panel = cont.querySelector('.en-v'),
    aLado = () => panel && getComputedStyle(panel).display !== 'none';
  const fila = x => filaEntrega(x, { quien: x.agenteNombre, lado: hora(x.at), elegida: aLado() && x.id === elegida });
  function pintar() {
    if (!L.length) {
      caja.innerHTML = `<div class="en-vacio"><b>${grupo || agente ? 'Nada con ese filtro' : 'Todavía no hay entregas'}</b><p>${grupo || agente ? 'Prueba con otro tipo o con todos los agentes.' : 'Aquí queda lo que terminan tus agentes: archivos, textos, enlaces y comprobantes.'}</p></div>`;
      return;
    }
    let h = '',
      d = '';
    for (const x of L) {
      const n = dia(x.at);
      if (n !== d) {
        h += `${d ? '</ul>' : ''}<h3 class="en-h">${esc(n)}</h3><ul class="en">`;
        d = n;
      }
      h += fila(x);
    }
    caja.innerHTML = h + '</ul>' + (mas ? '<button type="button" class="en-mas">Ver más</button>' : '');
  }
  function elige(id) {
    elegida = id;
    soltar?.();
    soltar = llena(panel, id, {
      verTarea,
      alBorrar: () => {
        elegida = null;
        trae();
      },
    });
    for (const b of caja.querySelectorAll('[data-entrega]')) b.toggleAttribute('aria-current', b.dataset.entrega === id);
    caja.querySelector('[aria-current]')?.setAttribute('aria-current', 'true');
  }
  async function trae(sigue = false) {
    const p = ++pedido;
    if (!L.length) caja.innerHTML = '<p class="en-vacio" role="status">Abriendo…</p>';
    try {
      const j = await pide('?' + new URLSearchParams({ grupo, agente, ...(sigue ? { antes: L.at(-1).at } : {}) }));
      if (p !== pedido) return;
      L = sigue ? [...L, ...j.entregas.filter(x => !L.some(y => y.id === x.id))] : j.entregas;
      mas = j.mas;
      llega = true;
      if (j.agentes.map(a => a.id).join() !== agentes.map(a => a.id).join()) {
        agentes = j.agentes;
        sel.innerHTML = '<option value="">Todos los agentes</option>' + agentes.map(a => `<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join('');
        sel.value = agente;
      }
      const f = document.activeElement?.closest?.('.en-l') && document.activeElement.dataset.entrega;
      pintar();
      if (f) caja.querySelector(`[data-entrega="${CSS_ESC(f)}"]`)?.focus({ preventScroll: true });
      if (panel && !sigue) {
        if (!L.length) {
          soltar?.();
          soltar = null;
          elegida = null;
          panel.replaceChildren();
        } else if (aLado() && !L.some(x => x.id === elegida)) {
          const x = L.find(y => y.bytes && !y.falta) || L.find(y => y.tipo !== 'enlace');
          if (x) elige(x.id);
        }
      }
    } catch (e) {
      if (p !== pedido || (llega && L.length)) return;
      caja.innerHTML = `<div class="en-vacio" role="alert"><b>No se pudieron traer las entregas</b><p>${esc(e.message)}</p><button type="button" class="en-mas" data-otra>Reintentar</button></div>`;
    }
  }
  cont.onclick = e => {
    const g = e.target.closest('[data-gr]'),
      b = e.target.closest('[data-entrega]');
    if (g) {
      grupo = g.dataset.gr;
      for (const x of cont.querySelectorAll('[data-gr]')) x.setAttribute('aria-pressed', String(x === g));
      L = [];
      trae();
    } else if (b && caja.contains(b)) {
      e.stopPropagation();
      if (aLado()) elige(b.dataset.entrega);
      else abrir(b.dataset.entrega, { alBorrar: () => trae() });
    } else if (e.target.closest('[data-otra]')) trae();
    else if (e.target.closest('.en-mas')) trae(true);
  };
  sel.onchange = () => {
    agente = sel.value;
    L = [];
    trae();
  };
  trae();
  return {
    soltar: () => {
      pedido++;
      soltar?.();
    },
    refrescar: () => trae(),
  };
}
N.entregasPinta = { abrir, lista, minis: pintaMinis };
