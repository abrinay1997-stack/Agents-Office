// Agents Office V4.7 (30 sep 2026) — el dock en el teléfono. A 440 px o menos caben seis botones y el aviso de aprobaciones, no once: Analíticas, Salud,
// Negocio y Ajustes se recogen en un solo «⋯» que abre un menú. Los cuatro siguen existiendo (y sus atajos R, O, N y «,» también): el menú solo les hace clic.
// Arriba de 440 px no cambia nada. La luz de Salud se copia al «⋯» para que un fallo no se esconda dentro del menú.
// Auditoría 1 oct 2026 (A11-04): Dimitri entra al dock (fuera del «⋯»: es lo más importante en el teléfono) y el Cerebro, que en el
// teléfono se usa menos, pasa al «⋯» para que el dock siga cabiendo a 320 px con el aviso «⚠ N».
const FOLDED = ['topAnaliticas', 'topAnuncios', 'topTareas', 'topBrain', 'topBiz', 'topSettings']; // 8 oct 2026: «Estado» is now Ajustes → Estado (no button of its own) // plan T2 (6 oct 2026): Tareas también (en el teléfono queda el panel T) · Fase A1 (9 oct 2026): Anuncios también
const KEY_OF = { topTareas: 'H', topAnaliticas: 'R', topAnuncios: 'J', topBrain: 'G', topBiz: 'N', topSettings: ',' };

/** «<» despliega las herramientas y «>» las guarda (28 dic 2026, pedido de Abrinay). La flecha va delante de todas: al abrir corre hacia la izquierda y los
 *  iconos aparecen a su paso, detrás de ella; al guardar vuelve a la derecha y se ocultan hasta que queda sola. Un segundo toque a mitad de camino da la vuelta ahí mismo.
 *  Empieza recogido en cada carga y queda abierto hasta tocar «>». Un navegador automático lo encuentra abierto salvo `ao.barra` = `cerrada`. */
function initPlegar(dock) {
  const btn = document.getElementById('topPlegar'); if (!btn) return;
  const dentro = () => [...dock.children].filter(e => !['topPlegar', 'topDimitri', 'topSettings', 'topmodels', 'topMore', 'nbChatBtn'].includes(e.id));
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  let abierta = false, p = 0, cuadro = 0, sitio = null; // p: 0 recogida, 1 desplegada
  const medir = () => { // con todo a la vista y sin mover: cuánto corre la flecha y dónde queda cada icono
    btn.style.transform = ''; const f = btn.getBoundingClientRect(), l = dentro().filter(e => e.offsetWidth).map(e => ({ e, r: e.getBoundingClientRect() }));
    return { x: f.left, largo: l.length ? Math.max(...l.map(o => o.r.right)) - f.right : 0, l: l.map(o => ({ e: o.e, x: o.r.left })) };
  };
  const pinta = () => {
    const s = p * p * (3 - 2 * p), d = sitio.largo * (1 - s); btn.style.transform = `translateX(${d.toFixed(1)}px)`;
    for (const { e, x } of sitio.l) { const v = Math.max(0, Math.min(1, (x - sitio.x - d) / 34)); e.style.opacity = v.toFixed(3); e.style.transform = `translateX(${((v - 1) * 10).toFixed(1)}px)`; }
  };
  const fin = () => {
    cancelAnimationFrame(cuadro); cuadro = 0; p = +abierta; dock.classList.toggle('plegado', !abierta); btn.classList.toggle('fuera', abierta); btn.style.transform = '';
    for (const e of dentro()) { e.style.opacity = ''; e.style.transform = ''; } sitio = null; aviso();
  };
  const poner = (abre, anima) => {
    abierta = abre; btn.setAttribute('aria-expanded', String(abre));
    if (!anima || quieto.matches) return fin();
    if (!cuadro) { dock.classList.remove('plegado'); sitio = medir(); if (sitio.largo <= 0) return fin(); pinta(); }
    aviso(); cancelAnimationFrame(cuadro); let antes = 0;
    const paso = t => { p = Math.max(0, Math.min(1, p + (antes ? Math.min(50, t - antes) / 460 : 0) * (abierta ? 1 : -1))); antes = t; if (p === +abierta) return fin(); pinta(); cuadro = requestAnimationFrame(paso); };
    cuadro = requestAnimationFrame(paso);
  };
  // recogido, un punto dice que dentro hay algo que te espera: un borrador, un aviso o una novedad de Contenido
  const aviso = () => {
    const ap = document.getElementById('topAppr'), hay = (ap && ap.style.display !== 'none') || !!dock.querySelector('.nt-n, .ct-news');
    if (btn.hasAttribute('data-aviso') !== hay) btn.toggleAttribute('data-aviso', hay);
    const plegado = !abierta, n = plegado ? 'Mostrar las herramientas' + (hay ? ': hay algo que te espera' : '') : 'Guardar las herramientas';
    if (btn.getAttribute('aria-label') !== n) { btn.setAttribute('aria-label', n); btn.title = n; btn.dataset.tip = plegado ? 'Herramientas' : 'Guardar'; }
  };
  btn.addEventListener('click', () => poner(!abierta, true));
  new MutationObserver(aviso).observe(dock, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
  let forzado = ''; try { forzado = localStorage.getItem('ao.barra') || ''; } catch { /* sin almacén */ }
  poner(!!navigator.webdriver && forzado !== 'cerrada');
}

export function initDock() {
  const dock = document.getElementById('topdock'), anchor = document.getElementById('topPanel');
  if (dock) initPlegar(dock);
  const real = FOLDED.map(id => document.getElementById(id)).filter(Boolean);
  if (!dock || !anchor || !real.length) return null;
  const btn = document.createElement('button');
  btn.id = 'topMore'; btn.className = 'tb-ic'; btn.type = 'button';
  btn.setAttribute('aria-label', 'Más herramientas: analíticas, anuncios, tareas, Cerebro, negocio y ajustes (con el estado de la oficina)'); btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'topMoreMenu');
  btn.title = 'Más — analíticas, anuncios, tareas, el Cerebro, negocio y ajustes (con el estado de la oficina)'; btn.dataset.tip = 'Más';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg><i class="hl-badge" aria-hidden="true"></i>';
  dock.insertBefore(btn, anchor);
  const menu = document.createElement('div');
  menu.id = 'topMoreMenu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Más herramientas'); menu.hidden = true;
  menu.innerHTML = real.map(b => `<button type="button" role="menuitem" tabindex="-1" data-for="${b.id}"><span>${(b.getAttribute('aria-label') || '').replace(/</g, '&lt;')}</span><kbd>${KEY_OF[b.id]}</kbd></button>`).join('');
  document.body.appendChild(menu);

  const items = () => [...menu.querySelectorAll('[role="menuitem"]')];
  const open = () => {
    if (!menu.hidden) return;
    const r = btn.getBoundingClientRect();
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    menu.style.top = Math.round(r.bottom + 6) + 'px'; menu.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px';
    items()[0]?.focus();
  };
  const close = (back = true) => { if (menu.hidden) return; menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
  btn.addEventListener('click', () => (menu.hidden ? open() : close()));
  menu.addEventListener('click', e => {
    const it = e.target.closest('[data-for]'); if (!it) return;
    const target = document.getElementById(it.dataset.for);
    close(); // el foco vuelve al «⋯»: la ventana que se abra lo guarda como su origen y ahí vuelve al cerrarse
    target?.click();
  });
  menu.addEventListener('keydown', e => {
    const list = items(), i = list.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); list[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); list.at(-1).focus(); }
    else if (e.key === 'Tab') close(false);
  });
  document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) close(false); });
  addEventListener('resize', () => close(false));

  // la luz del estado de la oficina también en el «⋯»: si algo falla, se ve aunque Ajustes (que la lleva desde el 8 oct 2026) esté recogido
  const health = document.getElementById('topSettings');
  if (health) {
    const mirror = () => { btn.dataset.state = health.dataset.state || ''; };
    new MutationObserver(mirror).observe(health, { attributes: true, attributeFilter: ['data-state'] }); mirror();
  }
  return { open, close, button: btn, menu };
}
