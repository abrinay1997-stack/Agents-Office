// Agents Office (29 dic 2026) — LOS MENÚS DE «PUBLICAR» (diseño aprobado por el dueño): una sola ventanita flotante que se ancla al botón que la
// abre (en un ancho estrecho, una hoja abajo). Aquí viven las redes y su formato, Importar, los cinco detalles de Instagram (música, portada,
// ubicación, etiquetas y colaboradores), «Más opciones» y «Más acciones». Borrar y quitar van siempre de último.
//   crearFlotante({ host, esc, datos, cur, set, pinta, setState, cuentasMeta, pickMedia, apuntar, openSettings, redes, agregar })
//     → { abrir(clave, boton), cerrar({ foco }), abierto(), repintar() }
// Un botón con `data-fx` se atiende aquí; uno con `data-a` o `data-pop` cierra la ventanita y sigue hasta el manejador de pieza.js.
// Este archivo viaja en el paquete del editor: no importa src/modal.js (guarda una pila) ni nada que la página ya tenga con estado.
import { RED, nbRed, mediaUrl } from './pieza-base.js';
import { FORMATOS_RED, formatoDe, nombreFormato, ponFormato, formatosConRedes } from './contenido-reglas.js';
import { cuentaDe, nombreCorto, cuentasLimpias } from './contenido-cuentas.js';
import { CADA, MAX_VECES } from './contenido-repetir.js';
import { MAX_COLAB, MAX_ETIQUETAS, limpiarInstagram, admite, resumenDetalle, tiempoDe, usuarioIG } from './contenido-instagram.js';

const T = d => `<svg class="ic" viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
export const IC = {
  mas: T('<path d="M10 4v12M4 10h12"/>'), puntos: T('<circle cx="4.5" cy="10" r=".9" class="fill"/><circle cx="10" cy="10" r=".9" class="fill"/><circle cx="15.5" cy="10" r=".9" class="fill"/>'),
  x: T('<path d="M5 5l10 10M15 5 5 15"/>'), ck: T('<path d="m4 10.5 4 4 8-9"/>'), fl: T('<path d="m8 5 5 5-5 5"/>'), ab: T('<path d="m5 8 5 5 5-5"/>'),
  foto: T('<rect x="3" y="4.5" width="14" height="11" rx="2"/><path d="m4 13 3.4-3.4 2.6 2.6 2-2 4 4"/>'), camara: T('<path d="M3 7h3l1.4-2.2h5.2L14 7h3v9H3z"/><circle cx="10" cy="11.2" r="2.8"/>'),
  subir: T('<path d="M10 13V3.5M6 7l4-3.8L14 7M4 13v3.5h12V13"/>'), estudio: T('<rect x="3" y="3.5" width="14" height="13" rx="2"/><path d="m3.5 14 4-4 3 3 2.5-2.5 3.5 3.5"/><circle cx="12.7" cy="7.3" r="1.2"/>'),
  musica: T('<path d="M7.5 15V5l9-1.5v10"/><circle cx="5.3" cy="15" r="2.2"/><circle cx="14.3" cy="13.5" r="2.2"/>'), portada: T('<rect x="5.5" y="2.5" width="9" height="15" rx="2"/><path d="m8.8 7.8 3.2 2.2-3.2 2.2Z"/>'),
  lugar: T('<path d="M10 17.5S4.5 12.3 4.5 8.2a5.5 5.5 0 0 1 11 0c0 4.1-5.5 9.3-5.5 9.3Z"/><circle cx="10" cy="8.2" r="1.9"/>'), etiqueta: T('<circle cx="10" cy="7" r="3.2"/><path d="M4 16.8c.6-3 3-4.6 6-4.6s5.4 1.600 6 4.600"/>'),
  colab: T('<circle cx="7.300" cy="7.300" r="2.700"/><path d="M2.500 16c.5-2.700 2.400-4 4.800-4s4.300 1.300 4.800 4M12.600 4.800a2.700 2.700 0 0 1 0 5M14.500 12.300c1.600.5 2.700 1.700 3 3.700"/>'),
  com: T('<path d="M17 9.500a6.500 6.500 0 0 1-9.600 5.700L3.500 16.500l1.300-3.600A6.500 6.500 0 1 1 17 9.500Z"/>'), hash: T('<path d="M8 3 6.500 17M13.500 3 12 17M3.500 7.500h14M2.500 12.500h14"/>'),
  guardados: T('<path d="M5 2.500h10v15l-5-3.600-5 3.600Z"/>'),
  historia: T('<circle cx="10" cy="10" r="7" stroke-dasharray="3 2"/><path d="M10 7v6M7 10h6"/>'), texto: T('<path d="M4 5h12M4 9h12M4 13h7"/>'), nota: T('<path d="M4.500 3h8l3 3v11h-11ZM7 9h6M7 12.500h6"/>'),
  copiar: T('<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/>'), plantilla: T('<rect x="3" y="3.500" width="14" height="13" rx="2"/><path d="M3 8h14M8 8v8.500"/>'),
  borrar: T('<path d="M4 5.500h12M8 5.500V3.500h4v2M5.500 5.500l.8 11h7.400l.8-11"/>'), oir: T('<path d="m7 4.500 8 5.500-8 5.500Z"/>'), menos: T('<path d="M4 10h12"/>'),
};
/** Cómo sale en Instagram: imagen · carrusel · reel · historia (lo que admite cada detalle depende de esto). */
export const comoIG = p => { const f = formatoDe(p, 'instagram'); return f === 'post' ? ((p.medios || []).length > 1 ? 'carrusel' : 'imagen') : f; };
export const esVideo = m => /\.(mp4|webm|mov|m4v)$/i.test(String(m || ''));
const TITULOS = { cancion: 'Música de Instagram', portada: 'Portada', lugar: 'Ubicación', gente: 'Etiquetar o colaborar', opciones: 'Más opciones', mas: 'Más acciones', duplicar: 'Duplicar', plantilla: 'Guardar como plantilla', importar: 'Agregar foto o video',
  masredes: 'Más redes' };
const ANCHAS = new Set(['cancion', 'portada', 'gente']);
const TOPE = { image: 12, video: 25 }; // MB: los mismos topes de la subida del Estudio
const leer = f => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(new Error('No pude leer ese archivo.')); r.readAsDataURL(f); });

export function crearFlotante({ host, esc, datos, cur, set, pinta, setState, cuentasMeta = () => null, pickMedia, apuntar = () => {}, openSettings = () => {}, redes = () => [], agregar = () => {}, otras = () => [], sinCuenta = () => false, cargando = () => {}, urlDe = mediaUrl, telefono = null }) {
  let clave = '', arg = '', ancla = null, el = null, busca = { q: '', items: null, motivo: '', cargando: false }, espera = 0, vuelta = 0, foto = 0, punto = null, ocupado = '', encuadre = null;
  const ig = () => cur()?.instagram || {};
  const setIG = patch => { const v = limpiarInstagram({ ...ig(), ...patch }); set({ instagram: v ? { musica: null, portada: null, lugar: null, etiquetas: null, colaboradores: null, ...v } : null }); };
  const mi = ({ ic = '', logo = '', t, s = '', fx = '', a = '', pop = '', on = null, mal = false, off = '', fl = false, rol = '' }) =>
    `<button type="button" class="pz-fm${mal ? ' mal' : ''}"${fx ? ` data-fx="${esc(fx)}"` : ''}${a ? ` data-a="${a}"` : ''}${pop ? ` data-pop="${pop}"` : ''}${rol ? ` role="${rol}"` : ''}${on === null ? '' : rol ? ` aria-checked="${on}"` : ` aria-pressed="${on}"`}${off ?
      ` aria-disabled="true" title="${esc(off)}"` : ''}>${logo || ic}<span>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</span>${on ? IC.ck : ''}${fl ? IC.fl : ''}</button>`;
  const nota = t => `<p class="pz-fn">${esc(t)}</p>`;
  const quitar = (fx, t) => `<hr>${mi({ ic: IC.borrar, t, fx, mal: true })}`;
  const buscador = (id, ph) => `<input class="pz-in pz-fb" type="search" data-fb="${id}" value="${esc(busca.q)}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off">`;
  const estadoBusca = vacio => (busca.cargando ? nota('Buscando…') : busca.motivo ? nota(busca.motivo) : busca.items ? (busca.items.length ? '' : nota('Nada con ese nombre. Prueba con otra palabra.')) : vacio ? nota(vacio) : '');

  const llano = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** Los lugares que ya usaste (en otras publicaciones) y los que da Meta, sin repetir. */
  function lugares() {
    const q = llano(busca.q.trim()), ya = new Set();
    return [...otras().map(o => o.instagram?.lugar).filter(x => x?.id && llano(x.nombre).includes(q)).map(x => ({ ...x, donde: 'Ya la usaste' })).slice(0, 8), ...(busca.items || [])].filter(x => !ya.has(x.id) && ya.add(x.id));
  }
  /** A quién ofrecer: tus cuentas y las personas que ya etiquetaste o invitaste. Meta no deja buscar a cualquiera desde fuera de Instagram. */
  function sugiere(q) {
    const p = cur(), info = cuentasMeta(), propia = info?.cuentas?.length ? cuentaDe(p, 'instagram', info)?.usuario : '', L = new Map(), busco = llano(q).replace(/^@/, '');
    for (const c of info?.cuentas || []) if (c.red === 'instagram' && c.usuario) L.set(usuarioIG(c.usuario), c.nombre || 'Tu cuenta');
    for (const o of otras()) for (const u of [...(o.instagram?.etiquetas || []).map(x => x.usuario), ...(o.instagram?.colaboradores || [])]) if (!L.has(u)) L.set(u, 'Ya la usaste');
    const ya = new Set([usuarioIG(propia), ...(arg === 'colab' ? ig().colaboradores || [] : (ig().etiquetas || []).map(x => x.usuario))]);
    return [...L].filter(([u, n]) => u && !ya.has(u) && (u.includes(busco) || llano(n).includes(busco))).slice(0, 8).map(([u, n]) => mi({ ic: IC.etiqueta, t: '@' + u, s: n, fx: `sug:${u}` })).join('');
  }
  /** Instagram recorta la portada al centro y no deja moverla: se arma una de 1080×1920 con la parte elegida justo en ese centro. */
  async function componer(y) {
    const f = el.querySelector('[data-fenc] :is(img, video)'), w = f.naturalWidth || f.videoWidth, h = f.naturalHeight || f.videoHeight; if (!w || !h) throw new Error('La imagen todavía no ha cargado.');
    const c = document.createElement('canvas'), x = c.getContext('2d'), m = document.createElement('canvas'), s = Math.max(1080 / w, 1440 / h), H = h * s; c.width = 1080; c.height = 1920; m.width = 24; m.height = 43;
    const e = Math.max(24 / w, 43 / h); m.getContext('2d').drawImage(f, (24 - w * e) / 2, (43 - h * e) / 2, w * e, h * e); x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, 1080, 1920); // lo que falte arriba o abajo, difuminado
    x.drawImage(f, (1080 - w * s) / 2, 240 - y * (H - 1440), w * s, H);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92)); if (!b) throw new Error('No pude preparar la portada.');
    const a = new File([b], 'Portada del perfil.jpg', { type: 'image/jpeg' }), r = telefono ? await telefono.subir(a) : await datos.subir(a.name, await leer(a)), it = r?.item || r; if (!it?.file) throw new Error('La portada no llegó a la galería.');
    apuntar(it); return it.file;
  }

  const V = {
    red() {
      const p = cur(), k = arg, ops = FORMATOS_RED[k] || ['post'], ya = nombreFormato(k, formatoDe(p, k));
      const info = cuentasMeta(), c = info?.cuentas?.length ? cuentaDe(p, k, info) : null, todas = (info?.cuentas || []).filter(x => x.red === k);
      return `<div role="group" aria-label="Formato">${ops.map(o => mi({ t: nombreFormato(k, o), fx: `fmt:${o}`, on: nombreFormato(k, o) === ya, rol: 'menuitemradio' })).join('')}</div>`
        + (todas.length ? `<hr><div role="group" aria-label="Cuenta"><p class="pz-fh">Sale en</p>${todas.map(x => mi({ t: nombreCorto(x), s: x.puedePublicar === false ? x.motivo || 'No puede publicar' : (x.usuario && x.nombre) || '', fx: `cta:${x.id}`, on: c?.id === x.id,
          rol: 'menuitemradio', off: x.puedePublicar === false ? x.motivo || 'No puede publicar' : '' })).join('')}</div>`
          : ['instagram', 'facebook'].includes(k) ? `<hr>${nota('Sin Meta conectada: saldrá por la cuenta de Ajustes.')}` : '')
        + quitar('red-no', `No publicar en ${RED[k].name}`);
    },
    masredes: () => redes().map(k => mi({ logo: nbRed(k), t: RED[k].name, s: sinCuenta(k) ? 'Sin cuenta conectada' : 'Agregar', fx: sinCuenta(k) ? 'conectar' : `red-si:${k}` })).join('') || nota('Ya las tienes todas.'),
    importar: () => telefono ? mi({ ic: IC.estudio, t: 'Del Estudio', fx: 'estudio' }) + mi({ ic: IC.foto, t: 'Fotos del teléfono', fx: 'archivos:fotos' }) + mi({ ic: IC.camara, t: 'Cámara', fx: 'archivos:camara' }) + mi({ ic: IC.subir, t: 'Archivos', fx: 'archivos' }) : mi({
      ic: IC.estudio, t: 'Del Estudio', fx: 'estudio' }) + mi({ ic: IC.subir, t: 'Importar', s: 'JPG, PNG o WebP · MP4 o WebM', fx: 'archivos' }),
    cancion() {
      const m = ig().musica;
      return (m ? `<div class="pz-felg">${IC.musica}<span><b>${esc(m.titulo || 'Canción')}</b><small>${esc(m.artista || '')}</small></span></div>
        <label class="pz-frg">Tu video <input type="range" min="1" max="100" value="${m.volVideo}" data-fr="volVideo"><output>${m.volVideo}</output></label>
        <label class="pz-frg">Música <input type="range" min="1" max="100" value="${m.volMusica}" data-fr="volMusica"><output>${m.volMusica}</output></label>` : '')
        + buscador('musica', 'Busca una canción o artista')
        + `<div class="pz-flist">${(busca.items || []).map((x, i) => `<div class="pz-fcan">${mi({ t: x.titulo || 'Sin título', s: [x.artista, x.segundos ? tiempoDe(x.segundos * 1000) : ''].filter(Boolean).join(' · '), fx: `cancion:${i}`,
          on: m?.id === x.id })}${/^https:/.test(x.escuchar || '') ? `<a class="pz-foir" href="${esc(x.escuchar)}" target="_blank" rel="noopener noreferrer" aria-label="Oír ${esc(x.titulo || 'la canción')}" title="Oír">${IC.oir}</a>` : ''}</div>`).join('')}</div>`
        + estadoBusca('') + nota('Solo en reels. Meta no deja oír la mezcla antes, y puede faltar alguna canción que sí ves en la app.')
        + (m ? quitar('ig-no:musica', 'Quitar la música') : '');
    },
    portada() {
      const v = cur().medios.find(esVideo), po = ig().portada, u = v && urlDe(v), img = po?.medio ? urlDe(po.base || po.medio) || '' : '', y = encuadre ?? po?.y ?? .5, dur = Math.max(1000, Math.round((cur().medidas?.[v]?.duracion || 15) * 1000));
      const pos = `style="object-position:50% ${(y * 100).toFixed(1)}%"`;
      return (img || u ? `<div class="pz-fport pz-fenc" data-fenc>${img ? `<img src="${esc(img)}" ${pos} alt="Así se ve la portada en tu perfil" draggable="false">`
        : `<video src="${esc(u)}#t=${((po?.ms || 0) / 1000).toFixed(2)}" ${pos} preload="auto" muted playsinline aria-label="El cuadro elegido"></video>`}</div>
          <label class="pz-frg">Arrastra la imagen: así se ve en tu perfil <input type="range" min="0" max="100" value="${Math.round(y * 100)}" data-fr="y" aria-label="Qué parte se ve en el perfil, de arriba abajo"><output hidden></output></label>
          <button type="button" class="pz-go pz-fok" data-fx="encuadre"${encuadre === null ? ' hidden' : ''}>Dejar así</button>` : nota('Pon primero el video.'))
        + (u && !img ? `<label class="pz-frg">Cuadro del video <input type="range" min="0" max="${dur}" step="100" value="${po?.ms || 0}" data-fr="ms" aria-valuetext="${tiempoDe(po?.ms || 0)}"><output>${tiempoDe(po?.ms || 0)}</output></label>` : '')
        + mi({ ic: IC.estudio, t: 'Usar otra imagen', fx: 'portada-img' }) + (po ? quitar('ig-no:portada', 'Quitar la portada') : '');
    },
    lugar() {
      const l = ig().lugar, L = lugares();
      return (l ? `<div class="pz-felg">${IC.lugar}<span><b>${esc(l.nombre || 'Lugar')}</b></span></div>` : '') + buscador('lugar', 'Busca un lugar')
        + `<div class="pz-flist">${L.map((x, i) => mi({ ic: IC.lugar, t: x.nombre || 'Lugar', s: x.donde || '', fx: `lugar:${i}`, on: l?.id === x.id })).join('')}</div>`
        + (busca.cargando ? nota('Buscando…') : busca.motivo ? nota(busca.motivo) : L.length ? '' : nota(busca.q.trim().length < 2 ? 'Escribe un barrio, un centro comercial o una ciudad.' : 'Nada con ese nombre. Prueba con otra palabra.'))
        + (l ? quitar('ig-no:lugar', 'Quitar la ubicación') : '');
    },
    gente() {
      const colab = arg === 'colab', p = cur(), reel = comoIG(p) === 'reel', fotos = p.medios.filter(m => !esVideo(m)), l = ig().etiquetas || [], co = ig().colaboradores || [];
      foto = Math.min(foto, Math.max(0, fotos.length - 1)); const m = fotos[foto], suya = e => (e.medio ? e.medio === m : foto === 0), cabe = colab ? co.length < MAX_COLAB : reel || !!m;
      const tab = (k, t, s) => `<button type="button" role="tab" data-fx="gente:${k}" aria-selected="${colab === (k === 'colab')}">${t}<small>${s}</small></button>`;
      const lista = colab ? co : l.map(e => e.usuario);
      return `<div class="pz-ftabs" role="tablist" aria-label="Etiquetar o colaborar">${tab('et', 'Etiquetar', 'Sale nombrada')}${tab('colab', 'Colaborar', 'Sale también en su perfil')}</div>`
        + (!colab && !reel && m ? `<div class="pz-fet" data-fx-foto><img src="${esc(urlDe(m) || '')}" alt="Foto ${foto + 1}. Toca donde está la persona." draggable="false">${
          l.map(e => (suya(e) ? `<span class="pz-fpt" style="left:${e.x * 100}%;top:${e.y * 100}%">@${esc(e.usuario)}</span>` : '')).join('')}${
          punto ? `<span class="pz-fpt nuevo" style="left:${punto.x * 100}%;top:${punto.y * 100}%">Aquí</span>` : ''}</div>${
          fotos.length > 1 ? `<div class="pz-fpag">${fotos.map((_, i) => `<button type="button" data-fx="foto:${i}" aria-label="Foto ${i + 1}" aria-pressed="${i === foto}">${i + 1}</button>`).join('')}</div>` : ''}` : '')
        + lista.map((u, i) => `<div class="pz-fper"><span>@${esc(u)}</span><button type="button" data-fx="${colab ? 'co' : 'et'}-no:${i}" aria-label="Quitar a @${esc(u)}">${IC.x}</button></div>`).join('')
        + (cabe ? `<form class="pz-ffila" data-ff="${colab ? 'colab' : 'etiqueta'}"><input class="pz-in" name="u" placeholder="@usuario" aria-label="Usuario de Instagram" maxlength="31" autocapitalize="none" autocomplete="off" spellcheck="false">
          <button class="pz-btn">Agregar</button></form><div class="pz-flist pz-fsug">${sugiere('')}</div>`
          + nota(colab ? `Hasta ${MAX_COLAB}. Cada quien acepta en su Instagram.` : reel ? 'Escribe su usuario tal como sale en Instagram.' : 'Toca la foto donde está la persona y elige o escribe su usuario.')
          : nota(colab ? `Ya están las ${MAX_COLAB} que admite Instagram.` : 'Pon primero la foto.'));
    },
    opciones() {
      const p = cur(), igFeed = p.redes.includes('instagram') && formatoDe(p, 'instagram') !== 'historia';
      return mi({ ic: IC.com, t: 'Primer comentario', a: 'comentario' }) + mi({ ic: IC.hash, t: 'Hashtags en el comentario', fx: 'hash-com', on: !!p.hashtagsEnComentario })
        + mi({ ic: IC.guardados, t: 'Textos guardados', pop: 'guardados' })
        + (igFeed ? mi({ ic: IC.historia, t: 'Publicar también como historia', fx: 'historia', on: !!p.historiaTambien }) : '')
        + mi({ ic: IC.texto, t: 'Texto distinto por red', a: 'por-red' }) + mi({ ic: IC.nota, t: 'Notas del equipo', a: 'notas' });
    },
    mas: () => mi({ ic: IC.copiar, t: 'Duplicar', s: 'Una vez o cada semana', fx: 'ir:duplicar', fl: true }) + mi({ ic: IC.plantilla, t: 'Guardar como plantilla', fx: 'ir:plantilla', fl: true }) + `<hr>${mi({ ic: IC.borrar, t: 'Eliminar', a: 'delete', mal: true })}`,
    duplicar() {
      const p = cur(); if (!arg) arg = 'una';
      const ops = [['una', 'Una vez'], ...Object.entries(CADA).filter(([k]) => k !== 'dia')];
      return ops.map(([k, t]) => mi({ t, fx: `cada:${k}`, on: arg === k, rol: 'menuitemradio' })).join('') + '<hr>'
        + (arg === 'una' ? `<button type="button" class="pz-go pz-fok" data-a="dup">Duplicar</button>`
          : p.fecha ? `<input type="hidden" data-rep="cada" value="${arg}"><label class="pz-frg">Veces <select class="pz-sel" data-rep="veces">${Array.from({
            length: MAX_VECES }, (_, i) => `<option${i === 3 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label><button type="button" class="pz-go pz-fok" data-a="rep-ok">Crear los borradores</button>${nota('Salen como borradores: cada una se revisa y se aprueba.')}`
            : nota('Ponle un día primero: las copias se cuentan desde ese día.'));
    },
    plantilla: () => `<input class="pz-in" data-tpl="nombre" maxlength="60" aria-label="Nombre de la plantilla" value="${esc((cur().titulo || '').slice(0,
      60))}" placeholder="Por ejemplo: Promo del mes"><button type="button" class="pz-go pz-fok" data-a="tpl-ok">Guardar la plantilla</button>${nota('Guarda el formato, las redes y el texto; no los archivos ni la fecha. La ve todo el equipo: nada privado.')}`,
  };

  const titulo = () => (clave === 'red' ? RED[arg]?.name || '' : TITULOS[clave] || '');
  function pintar() {
    if (!el || !clave || !cur()) return;
    const act = document.activeElement, sel = el.contains(act) ? (act.dataset.fx ? `[data-fx="${CSS.escape(act.dataset.fx)}"]` : act.dataset.fb ? '[data-fb]' : act.dataset.fr ? `[data-fr="${act.dataset.fr}"]` : act.name === 'u' ? '[name="u"]' : '') : '', y = el.scrollTop, car = act?.selectionStart;
    const sinTitulo = ['mas', 'importar', 'opciones'].includes(clave);
    el.classList.toggle('ancha', ANCHAS.has(clave)); el.setAttribute('aria-label', titulo());
    el.innerHTML = `<div class="pz-fhead${sinTitulo ? ' oculto' : ''}">${['duplicar', 'plantilla'].includes(clave) ? `<button type="button" class="pz-fx" data-fx="ir:mas" aria-label="Volver">${IC.fl}</button>` : ''}<h3>${esc(titulo())}</h3></div>${ocupado ? nota(ocupado) : V[clave]()}`;
    if (sel) { const f = el.querySelector(sel); if (f) { f.focus({ preventScroll: true }); if (f.dataset.fb && car != null) try { f.setSelectionRange(car, car); } catch { /* un campo sin cursor */ } } }
    el.scrollTop = y; colocar();
  }
  function colocar() {
    if (!el) return; const panel = el.offsetParent; if (!panel) return;
    if (panel.clientWidth < 780) { el.classList.add('hoja'); el.style.cssText = ''; return; }
    el.classList.remove('hoja'); if (!ancla?.isConnected) return;
    const P = panel.getBoundingClientRect(), a = ancla.getBoundingClientRect(), w = el.offsetWidth, abajo = P.bottom - a.bottom - 14, arriba = a.top - P.top - 14, sobre = abajo < Math.min(300, el.scrollHeight) && arriba > abajo;
    el.style.maxHeight = Math.max(160, sobre ? arriba : abajo) + 'px';
    el.style.left = Math.max(10, Math.min(a.left - P.left, P.width - w - 12)) + 'px';
    if (sobre) { el.style.bottom = (P.bottom - a.top + 6) + 'px'; el.style.top = 'auto'; } else { el.style.top = (a.bottom - P.top + 6) + 'px'; el.style.bottom = 'auto'; }
  }
  /** Un repintado del panel cambia los botones por otros iguales: se vuelve a encontrar el suyo. */
  function reanclar() { if (ancla && !ancla.isConnected && ancla.dataset.f0) ancla = host.querySelector(ancla.dataset.f0) || ancla; marca(true); }
  const marca = v => { if (ancla?.isConnected) ancla.setAttribute('aria-expanded', String(v)); };

  function abrir(k, boton, a = '') {
    if (clave === k && arg === a && el) { cerrar({ foco: true }); return; }
    cerrar(); clave = k; arg = a; ancla = boton; busca = { q: '', items: null, motivo: '', cargando: false }; foto = 0; punto = null; ocupado = ''; encuadre = null;
    if (boton) boton.dataset.f0 = boton.dataset.red ? `[data-red="${boton.dataset.red}"]` : boton.dataset.det ? `[data-det="${boton.dataset.det}"]` : `[data-a="${boton.dataset.a}"]`;
    el = document.createElement('div'); el.className = 'pz-float'; el.setAttribute('role', 'dialog'); el.tabIndex = -1; host.appendChild(el);
    pintar(); marca(true); (el.querySelector('input:not([type=hidden]):not([type=range]), button, a') || el).focus({ preventScroll: true });
    if (k === 'cancion' || k === 'lugar') buscar(''); // sin escribir nada: las canciones que Instagram recomienda y los lugares de tus páginas
  }
  function cerrar({ foco = false } = {}) { clearTimeout(espera); vuelta++; if (!el) return; const b = ancla; el.remove(); el = null; clave = ''; if (b?.isConnected) { b.setAttribute('aria-expanded', 'false'); if (foco) b.focus({ preventScroll: true }); } ancla = null; }
  /** Tras cambiar la pieza: el panel se pinta y la ventanita queda donde estaba. */
  function cambia(patch) { if (patch) set(patch); pinta(); reanclar(); pintar(); }

  async function buscar(q) {
    const n = ++vuelta, lugar = clave === 'lugar'; busca.q = q;
    busca.cargando = true; busca.motivo = ''; pintar();
    let r; try { const c = cuentaDe(cur(), 'instagram', cuentasMeta() || { cuentas: [] }); r = lugar ? await datos.buscarLugares(q.trim()) : await datos.buscarMusica(q.trim(), c?.id || ''); } catch (e) { r = { items: [], motivo: e?.message || 'No pude buscar ahora. Prueba otra vez.' }; }
    if (n !== vuelta || !el) return; busca = { q: busca.q, items: r?.items || [], motivo: r?.motivo || '', cargando: false }; pintar();
  }
  async function importar(files) {
    const nuevos = [], fallas = []; cerrar(); let i = 0; const de = cur()?.id; setState('');
    for (const f of files) {
      cargando(files.length - i); i++; const tipo = f.type.split('/')[0], tope = TOPE[tipo];
      if (telefono) { setState(files.length > 1 ? `Subiendo ${i} de ${files.length}…` : 'Subiendo…'); try { const it = await telefono.subir(f); apuntar(it); nuevos.push(it.file); }
        catch (e) { fallas.push(`${f.name || 'El archivo'}: ${e?.datos?.error || e?.message || 'no se pudo subir'}`); } continue; } // las fotos del teléfono se reducen antes de subir
      if (!/^(image\/(png|jpeg|webp)|video\/(mp4|webm))$/.test(f.type)) { fallas.push(`${f.name}: usa JPG, PNG, WebP, MP4 o WebM`); continue; }
      if (f.size > tope * 1048576) { fallas.push(`${f.name}: pesa más de ${tope} MB`); continue; }
      setState(files.length > 1 ? `Subiendo ${i} de ${files.length}…` : 'Subiendo…');
      try { const r = await datos.subir(f.name, await leer(f)); const it = r?.item || r; if (!it?.file) throw new Error('no llegó a la galería'); apuntar(it); nuevos.push(it.file); } catch (e) { fallas.push(`${f.name}: ${e?.message || 'no se pudo subir'}`); }
    }
    if (cur()?.id !== de && de) return; // cerraron o cambiaron de publicación: los archivos quedan en la galería
    cargando(0); if (nuevos.length) agregar(nuevos);
    if (fallas.length) setState(fallas.join('. '), true);
  }
  const elegirArchivos = (que = '') => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'image/png,image/jpeg,image/webp,video/mp4,video/webm'; if (que) i.accept = 'image/*,video/*'; if (que === 'camara') { i.multiple = false;
    i.setAttribute('capture', 'environment'); } i.hidden = true; i.addEventListener('change', () => { const l = [...i.files]; i.remove(); if (l.length) importar(l); }); 
    i.addEventListener('cancel', () => i.remove()); host.append(i); i.click(); }; // en la página: Safari pierde el aviso de un campo suelto

  function agregarUsuario(tipo, v) {
    const u = usuarioIG(v); if (!u) { setState('Escribe un usuario de Instagram, por ejemplo @pana.claw.', true); return; }
    if (tipo === 'colab') setIG({ colaboradores: [...(ig().colaboradores || []), u] });
    else {
      const l = ig().etiquetas || []; if (l.length >= MAX_ETIQUETAS) { setState(`Instagram admite hasta ${MAX_ETIQUETAS} etiquetas.`, true); return; }
      const p = cur(), m = p.medios.filter(x => !esVideo(x))[foto], reel = comoIG(p) === 'reel';
      setIG({ etiquetas: [...l, { usuario: u, x: punto?.x ?? .5, y: punto?.y ?? .5, ...(reel || !m ? {} : { medio: m }) }] }); punto = null;
    }
    cambia(); const f = el?.querySelector('[name="u"]'); if (f) { f.value = ''; f.focus(); }
  }

  async function fx(v) {
    const i = v.indexOf(':'), k = i < 0 ? v : v.slice(0, i), a = i < 0 ? '' : v.slice(i + 1), p = cur();
    if (k === 'fmt') return cambia(ponFormato(p, arg, a));
    if (k === 'cta') return cambia({ cuentas: { ...cuentasLimpias(p.cuentas), [arg]: a } });
    if (k === 'red-no') { const next = p.redes.filter(r => r !== arg); if (!next.length) { setState('Elige al menos una red.', true); return; } const r = arg; cerrar(); set({ redes: next, ...formatosConRedes(p, next) }); pinta(); host.querySelector(`[data-red="${r}"]`)?.focus(); return; }
    if (k === 'red-si') { const next = [...p.redes, a]; cerrar(); set({ redes: next, ...formatosConRedes(p, next) }); pinta(); host.querySelector(`[data-red="${a}"]`)?.focus(); return; }
    if (k === 'gente') { arg = a; punto = null; pintar(); el.querySelector(`[data-fx="gente:${a}"]`)?.focus(); return; }
    if (k === 'sug') return agregarUsuario(arg === 'colab' ? 'colab' : 'etiqueta', a);
    if (k === 'encuadre') {
      const y = encuadre, po = ig().portada; if (y === null || ocupado) return; const b = el.querySelector('[data-fx="encuadre"]'); b.disabled = true; b.textContent = 'Guardando…'; b.setAttribute('aria-busy', 'true');
      try { const medio = await componer(y); setIG({ portada: { medio, ...(po?.medio ? { base: po.base || po.medio, y } : {}) } }); encuadre = null; cambia(); setState('La portada quedó así en tu perfil.'); } catch (e) { setState(e?.message || 'No pude guardar la portada.', true); pintar(); }
      return;
    }
    if (k === 'conectar') { cerrar(); openSettings('contenido'); return; }
    if (k === 'estudio') { cerrar(); const ids = await pickMedia(cur()?.medios); if (ids?.length) agregar(ids); return; }
    if (k === 'archivos') { elegirArchivos(a); return; }
    if (k === 'cancion') { const x = busca.items?.[+a], m = ig().musica; if (x) { setIG({ musica: { id: x.id, titulo: x.titulo, artista: x.artista, volVideo: m?.volVideo ?? 100, volMusica: m?.volMusica ?? 100 } }); cambia(); } return; }
    if (k === 'lugar') { const x = lugares()[+a]; if (x) { setIG({ lugar: { id: x.id, nombre: x.nombre } }); cambia(); } return; }
    if (k === 'portada-img') { const ids = await pickMedia([]), m = (ids || []).find(x => !esVideo(x)); if (m) { encuadre = null; setIG({ portada: { medio: m } }); cambia(); } else if (ids?.length) setState('La portada tiene que ser una imagen.', true); return; }
    if (k === 'ig-no') { encuadre = null; setIG({ [a]: null }); return cambia(); }
    if (k === 'foto') { foto = +a; punto = null; return pintar(); }
    if (k === 'et-no') { setIG({ etiquetas: (ig().etiquetas || []).filter((_, n) => n !== +a) }); return cambia(); }
    if (k === 'co-no') { setIG({ colaboradores: (ig().colaboradores || []).filter((_, n) => n !== +a) }); return cambia(); }
    if (k === 'hash-com') return cambia({ hashtagsEnComentario: !p.hashtagsEnComentario });
    if (k === 'historia') return cambia({ historiaTambien: !p.historiaTambien });
    if (k === 'cada') { arg = a; return pintar(); }
    if (k === 'ir') { clave = a; arg = ''; pintar(); el.querySelector('input:not([type=hidden]), button:not(.pz-fx)')?.focus(); }
  }

  host.addEventListener('click', e => {
    if (!el) return;
    if (!el.contains(e.target)) { if (!ancla?.contains(e.target)) cerrar(); return; } // fuera: se cierra, y el botón tocado hace lo suyo
    const im = e.target.closest('[data-fx-foto]'); if (im) { const r = im.getBoundingClientRect(); punto = { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; pintar();
      el.querySelector('[name="u"]')?.focus(); e.stopImmediatePropagation(); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.fx) { e.stopImmediatePropagation(); if (b.getAttribute('aria-disabled') !== 'true') fx(b.dataset.fx); return; }
    if (b.dataset.pop || ['comentario', 'por-red', 'notas', 'delete', 'dup'].includes(b.dataset.a)) setTimeout(() => cerrar(), 0); // lo hace pieza.js; la ventanita se va
  }, true);
  host.addEventListener('submit', e => { const f = e.target.closest('[data-ff]'); if (!f) return; e.preventDefault(); agregarUsuario(f.dataset.ff, f.elements.u.value); });
  const ponY = y => { encuadre = Math.min(1, Math.max(0, y)); const f = el?.querySelector('[data-fenc] :is(img, video)'), r = el?.querySelector('[data-fr="y"]'), b = el?.querySelector('[data-fx="encuadre"]');
    if (f) f.style.objectPosition = `50% ${(encuadre * 100).toFixed(1)}%`; if (r) r.value = Math.round(encuadre * 100); if (b) b.hidden = false; };
  host.addEventListener('pointerdown', e => { // la portada se mueve con el dedo o el ratón, como en Instagram
    const c = el && e.target.closest('[data-fenc]'); if (!c) return; const f = c.querySelector('img, video'), w = f.naturalWidth || f.videoWidth, h = f.naturalHeight || f.videoHeight, sobra = w && h ? h * Math.max(c.clientWidth / w, c.clientHeight / h) - c.clientHeight : 0;
    e.preventDefault(); if (sobra < 2) return; const y0 = encuadre ?? ig().portada?.y ?? .5, p0 = e.clientY, mueve = v => ponY(y0 - (v.clientY - p0) / sobra), fin = () => { c.removeEventListener('pointermove', mueve); };
    c.setPointerCapture(e.pointerId); c.addEventListener('pointermove', mueve); c.addEventListener('pointerup', fin, { once: true }); c.addEventListener('pointercancel', fin, { once: true });
  });
  host.addEventListener('input', e => {
    const t = e.target; if (!el || !el.contains(t)) return;
    if (t.name === 'u') { const s = el.querySelector('.pz-fsug'); if (s) s.innerHTML = sugiere(t.value); return; }
    if (t.dataset.fb) { busca.q = t.value; clearTimeout(espera); espera = setTimeout(() => buscar(t.value), 400); e.stopImmediatePropagation(); }
    else if (t.dataset.fr === 'y') { ponY(+t.value / 100); e.stopImmediatePropagation(); }
    else if (t.dataset.fr) { const v = +t.value; t.nextElementSibling.textContent = t.dataset.fr === 'ms' ? tiempoDe(v) : v; const vid = el.querySelector('video'); if (t.dataset.fr === 'ms' && vid) vid.currentTime = v / 1000; e.stopImmediatePropagation(); }
  }, true);
  host.addEventListener('change', e => { const t = e.target; if (!el || !el.contains(t) || !t.dataset.fr) return; e.stopImmediatePropagation();
    if (t.dataset.fr === 'y') return; if (t.dataset.fr === 'ms') setIG({ portada: { ms: +t.value } }); else setIG({ musica: { ...ig().musica, [t.dataset.fr]: +t.value } }); cambia(); }, true);
  host.addEventListener('keydown', e => {
    if (!el) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); cerrar({ foco: true }); return; }
    if (['ArrowDown', 'ArrowUp'].includes(e.key) && el.contains(e.target) && e.target.matches('.pz-fm')) { const l = [...el.querySelectorAll('.pz-fm')]; e.preventDefault(); l[(l.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); }
  }, true);
  addEventListener('resize', colocar);
  return { abrir, cerrar, abierto: () => !!el && clave, repintar: () => { reanclar(); pintar(); } };
}

/** Las filas de «Detalles de Instagram»: solo lo que esa forma de publicar admite. → [{ k, det, ic, t, v, vacio }] */
export function filasIG(p) {
  if (!p.redes.includes('instagram')) return [];
  const si = admite(comoIG(p)), F = [['musica', 'cancion', IC.musica, 'Música', 'Agregar'], ['portada', 'portada', IC.portada, 'Portada', 'Elegir'], ['lugar', 'lugar', IC.lugar, 'Ubicación', 'Agregar'], ['etiquetas', 'gente', IC.colab, 'Etiquetar o colaborar', 'Agregar']];
  return F.filter(([k]) => si[k]).map(([k, det, ic, t, vacio]) => ({ k, det, ic, t, vacio, v: (k === 'etiquetas' ? ['etiquetas', 'colaboradores'] : [k]).map(x => resumenDetalle(p.instagram, x)).filter(Boolean).join(' · ') }));
}
