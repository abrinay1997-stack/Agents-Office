// Agents Office — the ESTUDIO on the page (E, or the clapperboard in the bar): generate images and video by hand or in
// batches, and see everything the agents generated. The work happens on the server (media.mjs) as background jobs.
//   initStudio(ctx) → { open, close, toggle, isOpen, forTarget, selection, openFile }
//   ctx: isLive() · esc · agentName(id) · openTask?(taskSid) · askDimitri?(files) · studioDepts?: [{ key, name }]
// V2 (24 Sep 2026, after open-higgsfield): a catalog of models with their own settings, start/end frames and references,
// «Animar», live tiles, a masonry gallery, multi-select with ZIP and undo, an Uploads tab.
// V2.1 (same day, the owner: «organizar esta suite… más intuitivo»): a guided composer — 1 what, 2 model (a picker that
// says what each model is good at), 3 the idea, 4 starting material, 5 format as shapes + «más ajustes» folded — with the
// quantity and GENERAR fixed at the bottom; card actions as icons over the picture; clear names everywhere.
import { pintarTema } from './tema-estudio.js';
import { listaDeptos } from './deptos-nombre.js';
import { modal } from './modal.js'; // V4.1: the page outside an open window is inert
import { views } from './views.js'; // V4.5: the Estudio, the calendar and the Brain take turns under the top bar
import { textoFalloPapelera, sePuedeQuitar, textoQuitar, textoCarpeta, vaciarTodo, soltarCopia, huecoDeBorradas } from './estudio-papelera.js'; // EST-08: el motivo del 409 de la papelera
import { LOGO_SEDA } from './logo-seda.js';
const NB = () => !!globalThis.AO_NUBE, minus = t => String(t || '').replace(/^G/, 'g'); // en la nube una key es un secreto del repositorio en GitHub (el servidor trae la frase en `how`), no un comando de Windows
import * as SV from './studio-voz.js'; // V5.0: voice and music (MiniMax) — the words, limits, voices and sound cards, as tested functions
import * as GF from './galeria-filtro.js';
import * as LN from './studio-linea.js';
import * as BR from './studio-borrador.js'; // 6 Oct 2026 (audit IMG-01/02): the composer's draft with DESHACER, and Variar as a request of its own
import * as AV from './studio-avisos.js';
import * as AC from './studio-acciones.js';
import { avisoPrecio } from './aviso-precio.js';
import { dinero, vasACrear } from './precio-texto.js';
import * as CMP from './studio-comparar.js'; // 6 Oct 2026 (audit IMG-14): compare 2–4 pictures, or a version with its original
import { elegirAuto } from './studio-auto.js'; // 6 Oct 2026 (audit IMG-36): «Automático» in Básico picks the model by what is asked
import { ignorar as ignorarTecla } from './teclas1.js'; // IMG-26: single-key shortcuts can be turned off // 6 Oct 2026 (audit IMG-11): a spend is confirmed with a second click, not the browser's confirm() // 6 Oct 2026 (audit IMG-09/48): one list of what can be done with a file — card, «⋯», group card and viewer // 6 Oct 2026 (audit IMG-03): what the Estudio says when jobs end, with its plurals // Auditoría 1 oct 2026 (INF-03): the gallery's filters, the same on the server and here
import * as VC from './studio-clonar.js'; // 1 Oct 2026 (audit EST): cloning a voice as a guided flow — prices, script, meter, id, advice
// 1 Oct 2026 (banco de presets F1, F2): the bank and the Lotes tab live in their own modules; here only their hooks. They load on demand
// (INF-09: the page's budget): dist/estudio-extra.js comes the first time the Studio shows the image composer (its Presets step), or the
// bank, the 3D stage or Lotes is asked for — never with the office alone. Until then a stand-in with the same face
// (src/estudio-carga.js) says «Cargando…», or why it failed with «Reintentar»
import { initPaneles } from './studio-paneles.js';
import { necesitaJpeg, aJpegArchivo } from './imagen-jpeg.js'; // CON-02: gif/avif/bmp/tiff/heic → JPEG al subir
import { bancoDiferido as initBanco, lotesDiferidos as initLotes } from './estudio-carga.js';
const LBL = { seed: 'Semilla (vacía = al azar; un número repite el resultado)', aspectRatio: 'Formato', resolution: 'Resolución', duration: 'Duración (segundos)', batchSize: 'Imágenes por pedido', enhancePrompt: 'Que el motor mejore el prompt', sound: 'Con sonido', cfgScale: 'Fidelidad al prompt', multiShots: 'Varias tomas', generateAudio: 'Con audio', outputFormat: 'Archivo', quality: 'Calidad', keepOriginalSound: 'Mantener el sonido del video', characterOrientation: 'Orientación del personaje',
  imageSize: 'Tamaño', mode: 'Modo', renderingSpeed: 'Velocidad', promptOptimizer: 'Que el motor mejore el prompt', promptExtend: 'Que el motor amplíe el prompt', cameraMovement: 'Movimiento', fps: 'Cuadros por segundo', genre: 'Género', era: 'Época', light: 'Luz', pacing: 'Ritmo', cameraModel: 'Equipo', cameraLens: 'Lente', cameraAperture: 'Apertura', colorPalette: 'Paleta de color', bitrateMode: 'Calidad del archivo',
  voiceId: 'Voz', emotion: 'Emoción', speed: 'Velocidad', vol: 'Volumen', pitch: 'Tono', format: 'Archivo', languageBoost: 'Reforzar el idioma', instrumental: 'Instrumental (sin voz)', sampleRate: 'Frecuencia de muestreo', bitrate: 'Calidad (bitrate)', channel: 'Canales', style: 'Estilo de la música', promptExpansion: 'Que el motor amplíe el prompt' }; // V5.0: MiniMax's voice and music // V4.4: the settings Higgsfield's own schemas bring
const CALIDAD = ['imageSize', 'resolution', 'quality', 'renderingSpeed']; // 6 Oct 2026: shown as buttons for a picture
const VAL = { '': 'El motor decide', auto: 'Auto', adaptive: 'Se adapta', low: 'Baja', medium: 'Media', high: 'Alta', xhigh: 'Muy alta', max: 'Máxima', standard: 'Estándar', video: 'la del video', image: 'la de la imagen', std: 'Estándar', pro: 'Pro', '4k': '4K', TURBO: 'Rápida', DEFAULT: 'Normal', QUALITY: 'Máxima calidad',
  epic: 'Épico', drama: 'Drama', noir: 'Noir', comedy: 'Comedia', horror: 'Terror', action: 'Acción', calm: 'Calmado', dynamic: 'Dinámico', chaotic: 'Caótico', 'single-shot': 'Un solo plano', static: 'Fija', dolly_in: 'Acercarse', dolly_out: 'Alejarse', dolly_left: 'A la izquierda', dolly_right: 'A la derecha', jib_up: 'Subir', jib_down: 'Bajar', focus_shift: 'Cambio de foco',
  happy: 'Alegre', sad: 'Triste', angry: 'Enfadada', fearful: 'Con miedo', disgusted: 'Con asco', surprised: 'Sorprendida', neutral: 'Neutra', fluent: 'Fluida', whisper: 'Susurro', mp3: 'MP3', wav: 'WAV', flac: 'FLAC', pcm: 'PCM', Spanish: 'Español', English: 'Inglés', Portuguese: 'Portugués', French: 'Francés', Italian: 'Italiano', German: 'Alemán' }; // V5.0
const RATIO_WORD = { '1:1': 'Cuadrado', '4:5': 'Publicación', '9:16': 'Historia o reel', '16:9': 'Horizontal', '3:4': 'Vertical', '4:3': 'Clásico', '2:3': 'Póster', '3:2': 'Foto', '21:9': 'Cine', auto: 'Auto' }; // V4.2 (audit A15): one word that fits; the use goes in the title
// V4.2 (audit A5): the engine beside the model only when it adds something («Kling 3 · Higgsfield», not «Prueba (gratis) · Prueba (gratis)»)
const engineAdds = m => m.engineName && !m.name.toLowerCase().includes(m.engineName.toLowerCase().split(/[\s.(]/)[0]);
// The media a model takes. Fotogramas (start, end) are video-only: the first and the last picture of the clip. An image model takes
// references only — the photo to edit, a product, a logo, a face, a style — and the catalog never gives an image model a frame.
const ROLE = { start: 'Fotograma inicial', end: 'Fotograma final', reference: 'Referencias', video: 'Video de origen' };
const ROLE_HELP = { start: 'la primera imagen del video: empieza así', end: 'la última imagen: el video termina así', reference: 'tu producto, logo, personaje o estilo', video: 'el video que se cambia o se alarga' };
const helpFor = (r, m) => r === 'reference' && m && m.kind === 'image' ? 'la foto que quieres editar, o tu producto, logo, personaje o estilo' : r === 'video' && m && (m.needs || []).includes('start') ? 'el video cuyo movimiento se copia' : ROLE_HELP[r];
const I = { // line icons (stroke = currentColor)
  img: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-8 9"/>',
  vid: '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', up: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  plus: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>', ref: '<rect x="3" y="7" width="13" height="13" rx="2.5"/><circle cx="7.8" cy="11.6" r="1.4"/><path d="m16 17-3.5-3.5L6 20"/><path d="M19.5 2.5v7M16 6h7"/>', again: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.2h7.5A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5Z"/>', spark: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', chat: '<path d="M4 5.5h16v10.5H9.5L4 20z"/><path d="M8 9.5h8M8 12.5h5"/>', send: '<path d="M4 12h12M11 6l6 6-6 6"/><path d="M20.5 4v16"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  play: '<path d="M7.5 4.8v14.4L19 12z"/>', mas: '<path d="M12 5v14M5 12h14"/>', cambia: '<path d="M7 4 3.5 7.5 7 11M3.5 7.5H18M17 13l3.5 3.5L17 20M20.5 16.5H6"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>', note: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  anim: '<rect x="2.5" y="5" width="14" height="14" rx="3"/><path d="m7.8 9.3 4.4 2.7-4.4 2.7z"/><path d="M19 8.5v7M21.5 10.5v3"/>', // IMG-18: Animar has its own icon (the clapperboard is the Estudio and «Video»)
  panel: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M15.5 9.5 13 12l2.5 2.5"/>', // IMG-51: fold the composer
  copiar: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
  lapiz: '<path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 3 3L8.5 19 4 20z"/>',
  cal: '<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/><path d="M12 13v5M9.5 15.5h5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', filtro: '<path d="M4 6h16M7 12h10M10 18h4"/>', importar: '<path d="M12 15V4M8 8l4-4 4 4M4 15v5h16v-5"/>', todas: '<path d="M4 7.5 10 13M3 12.5l3.5 3.5L15 7M10.5 16 21 7"/>', zip: '<path d="M5 3h14v18H5zM12 3v2M12 7v2M12 11v2M10.5 16h3"/>', comparar: '<path d="M4 5h7v14H4zM13 5h7v14h-7z"/>', lote: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7"/>', corazon: '<path d="M12 20S4 15.2 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15.2 12 20 12 20z"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', izq: '<path d="m14.5 5-7 7 7 7"/>', der: '<path d="m9.5 5 7 7-7 7"/>', abajo: '<path d="m6 9.5 6 6 6-6"/>', ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4"/>', reloj: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5V12l3 2"/>',
  dots: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
};
const svg = (k, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const store = { get(k, d) { try { const v = localStorage.getItem('ao.st.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('ao.st.' + k, JSON.stringify(v)); } catch {} } };

export function initStudio(ctx) {
  huecoDeBorradas();
  const { isLive, esc, agentName } = ctx;
  // V4.7: the Estudio and Contenido work together. A picture or a video can be sent to the content calendar (ctx.toCalendar), and the calendar can open
  // the Estudio «for a piece» (forTarget): the cards then offer «Usar en la pieza» and «Volver a la pieza» hands back what was chosen.
  let pickFor = null; // { target: { id, titulo, para? }, onPick(ids), ids: [] } — para: 'anuncio' (Anuncios, A3) cambia las palabras
  const forW = () => (pickFor?.target?.para === 'anuncio' ? { en: 'en el anuncio', En: 'En el anuncio', a: 'al anuncio', para: 'Para el anuncio' } : { en: 'en la pieza', En: 'En la pieza', a: 'a la pieza', para: 'Para la pieza' });
  const el = document.createElement('div'); el.id = 'studioOv'; el.setAttribute('role', 'dialog'); el.setAttribute('data-view', ''); el.setAttribute('aria-labelledby', 'stTitle'); el.tabIndex = -1; el.hidden = true;
  el.innerHTML = `
    <div class="st-head">
      <h1 class="st-name" id="stTitle">Estudio</h1>
      <div class="st-ptabs" role="tablist" aria-label="Estudio"><button type="button" role="tab" data-pt="gen" aria-selected="true">Crear</button><button type="button" role="tab" data-pt="gal" aria-selected="false">Galería <b class="st-ptn"></b></button></div>
      <button type="button" class="st-b st-volver" data-pt="gen">${svg('izq')}<span>Volver a la galería</span></button>
      <span class="sp"></span><span class="st-chips"></span>
      <span class="st-popw st-solo"><button type="button" class="st-b" data-pop="filtrar" aria-haspopup="menu" aria-expanded="false">${svg('filtro')}<span>Filtrar</span></button><div class="st-pop st-pfiltrar" role="menu" aria-label="Filtrar" hidden></div></span>
      <span class="st-popw st-solo"><button type="button" class="st-b" data-pop="carpetas" aria-haspopup="true" aria-expanded="false">${svg('folder')}<span>Carpetas</span></button><div class="st-pop" hidden><div class="st-folders" role="toolbar" aria-label="Carpetas: arrastra imágenes a una carpeta para guardarlas ahí"></div></div></span>
      <button type="button" class="st-b st-upbtn st-solo" title="Trae fotos, videos o audios de tu computadora">${svg('importar')}<span>Importar</span></button>
      <span class="st-popw st-solo"><button type="button" class="st-b st-ic" data-pop="mas" aria-haspopup="menu" aria-expanded="false" aria-label="Más" title="Más">${svg('dots')}</button><div class="st-pop" role="menu" aria-label="Más" hidden>
        <button type="button" class="st-m" role="menuitem" data-pt="lotes" title="Muchas fotos con la misma receta (L)">${svg('lote')}<span>Lotes</span><small class="st-ptl"></small></button>
        <button type="button" class="st-m st-histbtn" role="menuitem">${svg('reloj')}<span>Historial</span></button>
        <button type="button" class="st-m st-engbtn" role="menuitem">${svg('ajustes')}<span>Motores</span></button><hr>
        <button type="button" class="st-m st-binbtn" role="menuitem">${svg('trash')}<span>Papelera</span></button></div></span>
      <div class="st-selbar" hidden role="toolbar" aria-label="Lo elegido"><button type="button" class="st-b st-ic" data-b="none" aria-label="Terminar de elegir" title="Terminar de elegir (Esc)">${svg('x')}</button><b class="st-seln" aria-live="polite"></b><button type="button" class="st-b" data-b="all">${svg('todas')}<span>Todas</span></button><button type="button" class="st-b" data-b="fav">${svg('corazon')}<span>Favoritas</span></button><button type="button" class="st-b" data-b="dl">${svg('down')}<span>Descargar</span></button><button type="button" class="st-b" data-b="zip">${svg('zip')}<span>ZIP</span></button><label class="st-b st-mvw">${svg('folder')}<select class="st-mv" aria-label="Mover las elegidas a una carpeta"></select></label><button type="button" class="st-b" data-b="cmp">${svg('comparar')}<span>Comparar</span></button><button type="button" class="st-b" data-b="lote" title="Aplica la misma receta a todas las elegidas">${svg('lote')}<span>Editar en lote</span></button><button type="button" class="st-b" data-b="del">${svg('trash')}<span>Papelera</span></button></div>
    </div>
    <div class="st-forpiece" hidden role="status"></div>
    <div class="st-body">
      <section class="st-gen" aria-label="Crear">
        <button type="button" class="st-unfold" title="Mostrar Crear" aria-label="Mostrar Crear">${svg('spark')}<span>Crear</span></button>
        <div class="st-scroll">
          <div class="st-fila">
            <span class="st-popw"><button type="button" class="st-op st-tipo" data-pop="tipo" aria-haspopup="menu" aria-expanded="false"></button><div class="st-pop st-kind" role="menu" aria-label="Tipo" hidden>${[['image', 'img', 'Imagen'], ['video', 'vid', 'Video'], ['audio', 'mic', 'Voz'], ['music', 'note', 'Música']].map(([k, ic, t]) => `<button type="button" class="st-m" role="menuitemradio" aria-checked="false" data-kind="${k}">${svg(ic)}<span>${t}</span>${svg('check', 'st-ck')}</button>`).join('')}</div></span>
            <span class="st-popw st-nvw"><button type="button" class="st-op st-nv" data-pop="nivel" aria-haspopup="menu" aria-expanded="false"></button><div class="st-pop st-nivel" role="menu" aria-label="Nivel" hidden>${[['basico', 'Básico', 'Tu idea y lo esencial'], ['avanzado', 'Avanzado', 'Lo mismo, y debajo presets y escenario 3D']].map(([k, t, d]) => `<button type="button" class="st-m" role="menuitemradio" aria-checked="false" data-nivel="${k}"><span>${t}<small>${d}</small></span>${svg('check', 'st-ck')}</button>`).join('')}</div></span>
            <span class="sp"></span>
            <span class="st-popw"><button type="button" class="st-b st-ic" data-pop="crearmas" aria-haspopup="menu" aria-expanded="false" aria-label="Más de Crear" title="Más">${svg('dots')}</button><div class="st-pop" role="menu" aria-label="Más de Crear" hidden><button type="button" class="st-m st-plsave" role="menuitem">${svg('star')}<span>Guardar como plantilla</span></button><button type="button" class="st-m st-new" role="menuitem">${svg('x')}<span>Vaciar</span></button></div></span>
            <button type="button" class="st-b st-ic st-fold" title="Plegar: más sitio para la galería" aria-label="Plegar Crear">${svg('panel')}</button>
          </div>
          <div class="st-step st-s3">
            <div class="st-pwrap"><textarea class="st-prompt" rows="5" aria-label="Qué quieres crear"></textarea>
              <div class="st-ferr" hidden role="alert"></div>
              <div class="st-prow"><button type="button" class="st-b st-dic" hidden>${svg('mic')}<span>Dictar</span></button><button type="button" class="st-b st-enh" title="Ordena tu idea para que el modelo la entienda">${svg('spark')}<span>Mejorar</span></button>
                <span class="st-popw st-partes" hidden><button type="button" class="st-b" data-pop="partes" aria-haspopup="menu" aria-expanded="false"><span>Partes de la canción</span></button><div class="st-pop st-ltags" role="menu" aria-label="Partes de la canción" hidden>${SV.LYRIC_TAGS.map(t => `<button type="button" class="st-m" role="menuitem" data-ltag="${t}" title="Añadir ${t} en una línea nueva"><span>${t}</span></button>`).join('')}</div></span>
                <span class="st-popw st-plant"><button type="button" class="st-b" data-pop="plantillas" aria-haspopup="menu" aria-expanded="false"><span>Plantillas</span></button><div class="st-pop st-pllist" role="menu" aria-label="Plantillas" hidden></div></span><span class="sp"></span><span class="st-plen"></span></div></div>
            <div class="st-sug" hidden role="status"><p class="st-sugt"></p><small>Ordena tu idea para que el modelo la entienda. No cambia lo que pediste ni pone una marca que no nombraste.</small><span class="st-sugb"><button type="button" data-sug="usar" class="pri">Usar este texto</button><button type="button" data-sug="no">Dejar el mío</button></span></div>
            <div class="st-plform" hidden><input type="text" class="st-plname" maxlength="48" aria-label="Nombre de la plantilla" placeholder="Nombre, p. ej. Catálogo 4:5"><button type="button" class="st-plok pri">Guardar</button><button type="button" class="st-plno">Cancelar</button></div></div>
          <div class="st-step st-matstep"><div class="st-slots"></div></div>
          <div class="st-step st-s2"><div class="st-mwrap"><button type="button" class="st-mpick" aria-haspopup="listbox" aria-expanded="false"></button><div class="st-mlist" hidden></div></div>
            <p class="st-mnote" hidden role="note"><b>Aviso:</b> MiniMax cerró su API de música a usuarios nuevos el 20 de agosto de 2026. Si tu cuenta no la tiene, el error lo dirá.</p></div>
          <div class="st-ops"><span class="st-popw st-fw"><button type="button" class="st-op st-fb" data-pop="formato" aria-haspopup="true" aria-expanded="false"></button><div class="st-pop st-ratios" hidden></div></span><span class="st-popw st-dw"><button type="button" class="st-op st-db" data-pop="dura" aria-haspopup="true" aria-expanded="false"></button><div class="st-pop st-durs" hidden></div></span><span class="st-popw st-cw"><button type="button" class="st-op st-cb" data-pop="cantidad" aria-haspopup="true" aria-expanded="false"></button><div class="st-pop st-qch st-qn" role="radiogroup" aria-label="Cantidad" hidden></div></span></div>
          <div class="st-avanz"><h2>Avanzado</h2>
            <div class="st-step st-calw"><button type="button" class="st-op st-calb" aria-expanded="false" aria-controls="stCalc"></button><div class="st-calc" id="stCalc" hidden><div class="st-sets"></div><details class="st-more"><summary>Más ajustes</summary><div class="st-sets2"></div></details></div></div>
            <button type="button" class="st-op st-vcta st-vopen" hidden>${svg('mic')}<span>Clonar una voz</span></button></div>
        </div>
        <div class="st-foot">
          <button type="button" class="st-go" title="Generar (Ctrl + Enter desde la idea)" aria-keyshortcuts="Control+Enter"></button>
          <div class="st-est" id="stEst"></div>
          <div class="st-keyhelp" hidden role="alert"></div>
          <div class="st-msg" aria-live="polite"></div>
        </div>
      </section>
      <section class="st-gal" aria-label="Galería">
        <div class="st-picking" hidden></div>
        <div class="st-count" aria-live="polite"></div>
        <div class="st-grid"></div>
      </section>
    </div>
    <div class="st-lotes" hidden></div>
    <div class="st-light" hidden role="dialog" aria-modal="true" aria-label="Vista ampliada"></div>
    <div class="st-hist" hidden role="dialog" aria-modal="true" aria-labelledby="stHistT"></div>
    <div class="st-hist st-binov" hidden role="dialog" aria-modal="true" aria-labelledby="stBinT"></div>
    <div class="st-hist st-vocov" hidden role="dialog" aria-modal="true" aria-labelledby="stVocT"></div>
    <div class="st-hist st-cmpov" hidden role="dialog" aria-modal="true" aria-labelledby="stCmpT"></div>
    <div class="st-hist st-engov" hidden role="dialog" aria-modal="true" aria-labelledby="stEngT"><div class="st-hbox"><div class="st-hhead"><h2 id="stEngT">Motores y keys</h2><span class="sp"></span><button type="button" class="st-hx" aria-label="Cerrar">${svg('x')}</button></div>
      <p class="st-hsub">Cada motor se enciende con su key, guardada en Windows una sola vez. Lo que ya está listo sale con ●.</p><div class="st-engs"></div>
      <p class="st-hsub">La key se guarda en Windows una sola vez (con el comando de su línea en una ventana de comandos, o en «Editar las variables de entorno de esta cuenta») y se reinicia la oficina con el iniciador. Nunca va en un archivo. Pon también un límite de gasto en la web de cada servicio.</p>
      <p class="st-hsub">El tope de generaciones al día y el gasto máximo (del día y del mes) se cambian en <button type="button" class="st-lk" data-open="settings">Ajustes → Estudio</button> (un video cuenta como 5 imágenes).</p></div></div>
    <div class="st-selpie" hidden role="toolbar" aria-label="Qué hacer con lo elegido"><span class="st-popw"><button type="button" class="st-b" data-pop="selmas" aria-haspopup="menu" aria-expanded="false">${svg('dots')}<span>Más</span></button><div class="st-pop" role="menu" aria-label="Más" hidden></div></span></div>
    <div class="st-toast" hidden role="status"><span></span><button type="button">DESHACER</button><button type="button" class="st-tback" hidden>VOLVER A LA IMAGEN</button></div>
    <input type="file" class="st-file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/heic,image/heif,.heic,.heif,video/mp4,video/webm,audio/mpeg,audio/wav,audio/mp4,audio/x-m4a,.m4a" multiple hidden>`;
  document.body.appendChild(el);
  const $ = s => el.querySelector(s);
  if (window.SpeechRecognition || window.webkitSpeechRecognition) { // el micrófono, solo donde el navegador sabe dictar; lo que hace lo hace el botón de siempre (src/dictado.js) y aquí se ve si escucha
    const dic = $('.st-dic'); dic.hidden = false; dic.title = 'Dictar'; dic.setAttribute('aria-pressed', 'false');
    new MutationObserver(() => { const on = document.getElementById('aoDictado')?.getAttribute('aria-pressed') === 'true' && document.activeElement === $('.st-prompt'); if (dic.getAttribute('aria-pressed') !== String(on)) { dic.setAttribute('aria-pressed', String(on)); dic.title = on ? 'Dejar de dictar' : 'Dictar'; } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  }
  let items = [], models = [], engines = [], budget = null, jobs = [], def = {}, loadErr = '', catalogSig = '';
  // INF-03: `items` is what is loaded of the view (filter · folder · search), page by page, never the whole gallery. The server
  // searches, filters and counts over everything: `total` is how many match, `counts` the tabs and «Sin carpeta» over the whole
  // gallery, `nextCur` the cursor of the next page. `known` keeps every record seen, so a reference, a version or a selection
  // outside the loaded pages is still found. `gone`: files sent to the bin here (a reference to them is dropped).
  const PAGE = 120; let total = 0, counts = null, nextCur = null, loadedKey = null, moreBusy = false, audioPool = []; const known = new Map(), gone = new Set(), jumped = new Map(); // jumped (file → its place in the view): an old file opened from afar (Ctrl+K), placed at the end before the pages between reach it
  const remember = l => { for (const it of l) if (it && it.file) known.set(it.file, it); return l; };
  let voices = { mine: [], system: [] }; // V5.0: the owner's MiniMax voices and the system's, for the voice picker (from /api/media, refreshed by the Voces panel)
  let deptIni = '', depts = []; // V4.9: the models that edit a picture (on), the engines to switch on when none is (a 409 says which), the departments a picture can be sent to
  // V4.6 (27 Sep 2026, the owner): folders — labels on each file (nothing moves on disk); drag pictures onto one, rename it, remove it
  let folders = [], folderF = store.get('folder', 'all'), dragFiles = null, fdEdit = null, fdNewFor = null; // fdEdit: 'new' or a folder id being renamed · fdNewFor: files waiting for the new folder
  const folderName = id => (folders.find(f => f.id === id) || {}).name || '';
  const inFolder = it => (it.folder && folders.some(f => f.id === it.folder) ? it.folder : null);
  let estilo = new Set(), plSel = ''; // estilo: las referencias de las que solo se toma el estilo · plSel: la plantilla cargada
  const nuevos = new Set(); let nuevosT = 0; // IMG-07: the files that just came out, marked «Nuevo» for a few seconds
  let kind = store.get('kind', 'image'), filter = 'all', q = '', sel = new Set(), selecting = false, tel = false, lastPick = -1, picking = null, uploadRole = null, busy = false, opener = null, lightIdx = -1, lightAt = null, lightFrom = null, qty = 1;
  let nivel = store.get('modo', 'basico') === 'avanzado' ? 'avanzado' : 'basico'; // 2 Oct 2026: images in Básico (the plain composer) or Avanzado (presets and the 3D stage)
  const modelOf = { image: store.get('model.image', ''), video: store.get('model.video', ''), audio: store.get('model.audio', ''), music: store.get('model.music', '') };
  if (!SV.KINDS.includes(kind)) kind = 'image';
  const setsOf = store.get('sets', {}); // model id → its settings
  let media = { start: [], end: [], reference: [], video: [] };
  let banco = null; // banco de presets (F1): src/studio-banco.js, created once the composer exists (below)
  let lotesUI = null; // banco de presets (F2): src/studio-lotes.js, the Lotes tab (below)

  // IMG-36 (6 Oct 2026): «Automático» (on by default) picks the image model by what is asked; the owner's own choice stays in modelOf
  let auto = store.get('auto.image', true), autoSel = null;
  const autoOn = () => kind === 'image' && auto && !!autoSel;
  const cur = () => models.find(m => m.id === (kind === 'image' && autoOn() ? autoSel.id : modelOf[kind])) || null;
  /** Picks the automatic model again; true when it changed. `masRefs`: an image is about to be added. */
  function aplicarAuto(masRefs = 0) {
    if (kind !== 'image' || !auto) return false;
    const prev = autoSel && autoSel.id; autoSel = elegirAuto(models, { refs: (media.reference || []).length + masRefs, prompt: $('.st-prompt').value, def: def.image });
    return (autoSel && autoSel.id) !== prev;
  }
  const roleName = r => ROLE[r];
  const roleHelp = (r, m = cur()) => helpFor(r, m);
  const itemOf = f => items.find(x => x.file === f) || known.get(f);
  // V4.9: who made it — the owner, an agent, or Dimitri (the plan the owner OK'd); «De agentes» shows the agents' and Dimitri's
  const fromBots = x => x.by === 'agent' || x.by === 'dimitri';
  const who = x => (x.by === 'agent' ? agentName(x.agent) || 'agente' : x.by === 'dimitri' ? 'Dimitri' : 'tú');
  // V4.9: what was used is what was liked — a reference, a piece, the calendar teach the office's memory (it never blocks the action)
  const learn = (file, used) => { if (isLive() && location.protocol.startsWith('http')) api('PATCH', '/api/media/item/' + encodeURIComponent(file), { used }).catch(() => {}); };
  // the address carries the file's own moment (?v=): a picture never shows another one that once had its name (the browser keeps them a day)
  const src = it => { const f = String(it.file || it), x = typeof it === 'object' && it.at ? it : itemOf(f); return '/media/' + f.split('/').map(encodeURIComponent).join('/') + (x && x.at ? '?v=' + x.at : ''); };
  const isVid = f => /\.(mp4|webm)$/i.test(f);
  const sound = () => SV.SOUND(kind); // V5.0: the composer makes a voice or a song
  const mmxOn = () => !!(engines.find(e => e.id === 'minimax') || {}).on;
  const offModel = (k = kind) => models.find(m => m.kind === k && !m.on) || null; // a model of this kind whose engine has no key yet: shown dimmed, with how to switch it on
  const ar = r => (r && /^\d+:\d+$/.test(r) ? r.replace(':', ' / ') : '');
  const dlName = it => { const d = new Date(it.at || Date.now()), ext = String(it.file).split('.').pop(); return `${String(it.prompt || 'estudio').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'estudio'}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.${ext}`; }; // V4.2 (audit A37)
  const ratioOf = it => (it.w && it.h ? `${it.w} / ${it.h}` : ar(it.ratio) || '');
  function fieldErr(where, text) { // V4.2 (audit A4): the field that is missing lights up and says so, in view — not a red line at the foot
    const step = where === 'slot' ? $('.st-matstep') : $('.st-prompt').closest('.st-step');
    step.classList.add('st-need'); step.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (where === 'slot') { const sl = el.querySelector('.st-slot.need') || el.querySelector('.st-slot'), b = sl && sl.querySelector('button'); $('.st-msg').id = 'stMsg'; if (b) { b.setAttribute('aria-describedby', 'stMsg'); b.focus({ preventScroll: true }); } say(text, true); } // IMG-25: the button that fixes it carries the reason
    else { const fe = $('.st-ferr'); fe.id = 'stFerr'; fe.textContent = text; fe.hidden = false; const pr = $('.st-prompt'); pr.setAttribute('aria-invalid', 'true'); pr.setAttribute('aria-describedby', 'stFerr'); pr.focus({ preventScroll: true }); say(''); } // IMG-25
    showPane('gen');
  }
  function clearFieldErr() { el.querySelectorAll('.st-need').forEach(n => n.classList.remove('st-need')); $('.st-ferr').hidden = true; const pr = $('.st-prompt'); pr.removeAttribute('aria-invalid'); pr.removeAttribute('aria-describedby'); }
  const say = (t, bad) => { $('.st-msg').textContent = t; $('.st-msg').className = 'st-msg' + (bad ? ' bad' : ''); };
  const fmtDur = ms => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const api = async (method, url, body) => { const r = await fetch(url, body === undefined ? { method } : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || r.statusText); e.status = r.status; if (j.piezas) e.piezas = j.piezas; e.puedeQuitar = !!j.puedeQuitar; e.saliendo = !!j.saliendo; e.datos = j; throw e; } return j; };
  const price = m => SV.priceText(m); // V5.0: per image, video, audio, song, second or 1000 characters
  const tags = m => [m.roles.reference && (m.kind === 'image' ? 'Edita o combina imágenes' : 'Referencias'), m.kind === 'video' && m.roles.start && 'Anima una imagen', m.kind === 'video' && m.roles.end && 'Fotograma final', m.roles.video && 'Parte de un video',
    (m.settings.sound || m.settings.generateAudio) && 'Sonido', /texto/i.test(m.note) && 'Texto legible', m.cost && m.cost < 0.012 && m.per !== 's' && 'Muy barato'].filter(Boolean);

  /* ---------- banco de presets (F1, docs/propuesta-banco-presets.md §7): a step of the composer and a sheet over the gallery ---------- */
  banco = initBanco({ esc, api, src: f => src(f), live: () => isLive() && location.protocol.startsWith('http'), say,
    pick: (label, take) => { picking = { label, take }; renderSel(); showPane('gal'); say(`${label}: haz clic en una imagen de la galería.`); },
    subir: files => uploadFiles(files, null), idea: () => $('.st-prompt').value.trim(), n: () => qty, onState: () => bancoState(),
    abrirArchivo: f => lightFile(f), mostrarGaleria: () => { if (phone()) showPane('gal'); },
    confirmar: (c, o) => okCosto(c, o), // el mismo aviso de precio, siempre
    trabajos: (js, b) => { jobs.unshift(...js); if (b) budget = b; renderHead(); renderGrid(); watch(); }, recargar: () => load({ full: false }),
    pedirDimitri: ctx.askDimitri ? () => ctx.askDimitri([]) : null,
    // the model and the format are always the composer's (2 Oct 2026): the bank reads them and never picks them
    modelo: () => cur()?.id || '', proporcion: () => ratioNow(), kind: () => kind,
    material: () => JSON.parse(JSON.stringify(media)), verMaterial: () => { const b = $('.st-slots button'); $('.st-matstep').scrollIntoView({ block: 'center' }); b?.focus(); },
    usarModelo: id => { if (kind === 'image') { auto = false; store.set('auto.image', false); } modelOf[kind] = id; store.set('model.' + kind, id); renderModels(); },
    elegir: r => { const m = cur(); if (!(m && m.roles[r] > 0)) return say(`${m ? m.name : 'Ese modelo'} no toma «${roleName(r)}»: elige otro en «Modelo».`, true); picking = r; renderSel(); showPane('gal'); },
    ajustes: () => { const m = cur(); return m && { id: m.id, name: m.name, settings: m.settings, valores: settingsOf(m) }; }, ponerAjustes: o => { for (const k in o) setSetting(k, o[k]); renderModel(); }, // F6: Voz and Música quick cards
    setProporcion: v => { const m = cur(), vals = m?.settings.aspectRatio?.values || []; if (vals.includes(v)) { setSetting('aspectRatio', v); renderModel(); } else { say(m ? `${m.name} no hace ${v}: el cuadro se queda en el de «Formato».` : 'Elige antes un modelo.', true); banco.replan(); } } });
  $('.st-avanz h2').after(banco.el); $('.st-gal').appendChild(banco.sheet);
  // IMG-42 (6 Oct 2026): with room, the bank's sheet is a panel beside the gallery, not over it — the class says when it is open
  $('.st-plname').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); guardarPlantilla(e.target.value); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('.st-plform').hidden = true; $('[data-pop="crearmas"]').focus(); } }); // IMG-46
  new MutationObserver(() => el.classList.toggle('st-hoja', !!el.querySelector('.st-gal > .st-bank:not([hidden])'))).observe($('.st-gal'), { attributes: true, attributeFilter: ['hidden'], subtree: true, childList: true });
  initPaneles({ el, store }); // 6 Oct 2026 (the owner): both side panels widen by dragging their edge; the right one hides or fills the window
  /* ---------- lotes (F2, §6 y §7.4): many photos with the same recipe, in their own tab. Nothing is spent until PROBAR or GENERAR there ---------- */
  const esImg = f => /\.(png|jpe?g|webp)$/i.test(String(f));
  lotesUI = initLotes($('.st-lotes'), { esc, api, say, live: () => isLive() && location.protocol.startsWith('http'), src: f => src(f),
    carpetas: () => folders.map(f => ({ id: f.id, name: f.name, n: f.n ?? items.filter(it => it.folder === f.id).length })),
    seleccion: () => [...sel].filter(esImg), subir: async files => (await uploadFiles(files, null)).map(it => it.file).filter(esImg),
    compositor: () => banco.estado(), modelos: () => models.filter(m => m.on && m.kind === 'image' && m.roles?.reference).map(m => ({ id: m.id, name: m.name, cost: m.cost })),
    abrirArchivo: f => lightFile(f), aviso: ({ n, costo, nota }) => avisoPrecio({ titulo: vasACrear('image', n), costo, nota, budget }),
    onCambio: c => { const b = $('.st-ptl'); if (b) { const n = c.activos + c.espera; b.textContent = n ? String(n) : ''; b.title = n ? `${c.activos} en marcha${c.espera ? ` · ${c.espera} esperan tu OK` : ''}${c.revisar ? ` · ${c.revisar} fotos para revisar` : ''}` : ''; } } });
  addEventListener('ao:ver-lote', e => { const id = e.detail && e.detail.id; if (!id) return; open(); showPane('lotes'); lotesUI?.seguir(id); }); // F3: «Ver el lote» on Dimitri's card
  /** «Editar en lote…» in the selection bar: the Lotes tab, with these photos as its first step done (§6.1). */
  function editarEnLote(files) {
    const ids = files.filter(esImg);
    if (!ids.length) { say('Para un lote, selecciona fotos (PNG, JPG o WEBP).', true); return; }
    if (ids.length < files.length) say(`${files.length - ids.length} de las seleccionadas no son fotos: el lote lleva las ${ids.length} que sí.`);
    showPane('lotes'); lotesUI.nuevo({ tipo: 'seleccion', files: ids });
  }
  /** The chosen format, when it is a ratio (the bank and the 3D stage follow it). */
  function ratioNow() { const m = cur(), v = m && m.settings.aspectRatio ? String(settingsOf(m).aspectRatio || '') : ''; return /^\d+(\.\d+)?:\d+$/.test(v) ? v : null; }
  /** Avanzado shows the bank's step; with presets in it, GENERAR is the bank's (its plan and its cost), with the model and the format still yours. */
  const VB = () => kind === 'image' || kind === 'video'; // F5: the bank serves images and video (Avanzado); Voz and Música get its quick cards
  const avanzado = () => VB() && nivel === 'avanzado';
  const bancoManda = () => !!banco && avanzado() && banco.activo();
  /** Lo que el banco usa de «+ Imagen»: la primera que se conserva es tu foto; las demás, referencias (cada una con lo que presta). */
  function materialBanco() {
    const refs = media.reference, foto = refs.find(f => !estilo.has(f)) || null;
    // «Solo el estilo» no fija qué copia: si un preset dice «solo el color», manda él (y puede salir gratis, sin IA)
    const PRO = { estilo: 0, color: 0, composicion: 0, luz: 0, fondo: 0, pose: 0, producto: 3 };
    return { foto, refs: refs.filter(f => f !== foto).slice(0, 3).map(f => ({ id: f, papel: estilo.has(f) ? 'estilo' : 'conserva', ejes: estilo.has(f) ? null : PRO })) };
  }
  function bancoState() {
    if (!banco) return;
    const av = avanzado(), son = sound(), nv = $('.st-nv');
    $('.st-nvw').hidden = !VB(); el.querySelectorAll('[data-nivel]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.nivel === nivel)));
    nv.innerHTML = `<span>${nivel === 'avanzado' ? 'Avanzado' : 'Básico'}</span>${svg('abajo')}`;
    banco.el.hidden = !av && !son; if (!av) banco.cerrar(false);
    if ((av || son) && document.body.classList.contains('studioOpen')) banco.preparar(); // llega al entrar en Avanzado; Básico nunca lo descarga
    const A = $('.st-avanz'); A.hidden = !av && !son; A.classList.toggle('st-son', son); A.querySelector('h2').hidden = son;
    if (av && kind === 'image') banco.ponerMaterial?.(materialBanco());
    const go = $('.st-go'), on = av && banco.activo();
    if (!on) { go.classList.remove('st-go-falta'); go.removeAttribute('aria-describedby'); return; }
    const err = banco.error ? banco.error() : '', bl = banco.bloqueado ? banco.bloqueado() : '', E = $('.st-est');
    E.textContent = err || ''; E.classList.toggle('over', !!err);
    go.innerHTML = bl ? `<span>${esc(bl)}</span>` : `<span>Generar</span><span class="st-precio">${esc(banco.costo())}</span>`;
    go.classList.toggle('st-go-falta', !!bl); // IMG-41: el botón dice qué falta; su clic lleva ahí
    if (bl) go.setAttribute('aria-describedby', 'stEst'); else go.removeAttribute('aria-describedby');
  }
  function setNivel(v) { if (v === nivel || !['basico', 'avanzado'].includes(v)) return; nivel = v; store.set('modo', v); if (v === 'basico' && picking && typeof picking === 'object') { picking = null; renderSel(); } /* a pick for the bank's photo ends with Avanzado */ bancoState(); renderModel(); }

  /* ---------- the composer ---------- */
  function pickModel(k = kind) { // the remembered one if it is on, else the office's default, else the first that is on
    const on = models.filter(m => m.kind === k && m.on);
    if (!on.some(m => m.id === modelOf[k])) modelOf[k] = (on.find(m => m.id === def[k]) || on.find(m => m.engine !== 'prueba') || on[0] || {}).id || '';
  }
  function settingsOf(m) {
    const s = { ...(setsOf[m.id] || {}) };
    for (const [k, f] of Object.entries(m.settings)) if (s[k] === undefined || (f.type === 'enum' && !f.values.includes(String(s[k])))) s[k] = f.default;
    return s;
  }
  function setSetting(k, v) { const m = cur(); if (!m) return; const s = settingsOf(m); s[k] = v; setsOf[m.id] = s; store.set('sets', setsOf); }
  function renderModels() {
    pickModel(); aplicarAuto(); pintarPlantillas();
    el.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.kind === kind)));
    { const [ic, t] = { image: ['img', 'Imagen'], video: ['vid', 'Video'], audio: ['mic', 'Voz'], music: ['note', 'Música'] }[kind]; $('.st-tipo').innerHTML = `${svg(ic)}<span>${t}</span>${svg('abajo')}`; $('.st-tipo').setAttribute('aria-label', `Tipo: ${t}`); }
    renderPick(); renderModel(); bancoState();
  }
  function renderPick() {
    const m = cur(), b = $('.st-mpick');
    b.innerHTML = m ? `<span class="st-mp-top"><span class="st-mp-name">${autoOn() ? `Automático · ${esc(m.name)}` : esc(m.name)}</span>${engineAdds(m) ? `<span class="st-mp-eng">${esc(m.engineName)}</span>` : ''}<span class="sp"></span><span class="st-mp-cost">${price(m)}</span><span class="st-mp-caret">${svg('abajo')}</span></span>${autoOn() ? `<span class="st-mp-why">Elegido porque ${esc(autoSel.porque)}. Puedes cambiarlo aquí.</span>` : ''}${m.note ? `<span class="st-mp-note">${esc(m.note)}</span>` : ''}${tags(m).length ? `<span class="st-tags">${tags(m).map(t => `<i>${t}</i>`).join('')}</span>` : ''}`
      : offModel() ? offPick(offModel()) // V5.0: Voz and Música show their model even without the key — dimmed, with how to switch it on
      : `<span class="st-mp-top"><span class="st-mp-name">Ningún modelo de ${SV.words(kind).none} encendido</span><span class="sp"></span><span class="st-mp-caret">${svg('abajo')}</span></span><span class="st-mp-note">Mira «Motores», en «Más».</span>`;
    b.classList.toggle('st-mp-off', !m && !!offModel());
  }
  function offPick(o) {
    const e = engines.find(x => x.id === o.engine) || {};
    return `<span class="st-mp-top"><span class="st-mp-name">${esc(o.name)}</span><span class="st-mp-eng">${esc(o.engineName || e.name || '')} · sin activar</span><span class="sp"></span><span class="st-mp-cost">${price(o)}</span><span class="st-mp-caret">${svg('abajo')}</span></span><span class="st-mp-note">Para activarlo: ${e.site ? `crea la key en <b>${esc(e.site)}</b>, ` : ''}${NB() ? esc(minus(e.how)) : `pega <code>${esc(e.how || '')}</code> en una ventana de comandos y reinicia la oficina.`}</span>`;
  }
  // V4.4 (27 Sep 2026): the model list sorts (recommended, best quality, cheapest, most expensive, fastest, by maker) and
  // filters by maker; each model says its maker, its quality (1–4), its speed and what it is good for. The ones without a
  // key stay in the list, apart and dimmed, with how to switch their engine on.
  const SORTS = [['rec', 'Recomendado'], ['tier', 'Mejor calidad'], ['cheap', 'Más barato'], ['dear', 'Más caro'], ['fast', 'Más rápido'], ['maker', 'Por creador']];
  const SPEED = { 'muy rápido': 0, 'rápido': 1, normal: 2, lento: 3 };
  const TIER = { 1: 'básica', 2: 'buena', 3: 'alta', 4: 'la mejor' };
  const dots = n => `<span class="st-tier" title="Calidad ${TIER[n] || ''}" aria-label="Calidad ${TIER[n] || ''}">${'●'.repeat(n)}<span aria-hidden="true">${'●'.repeat(4 - n)}</span></span>`;
  function renderList(qs = '') {
    const L = $('.st-mlist'), w = qs.toLowerCase(), sort = store.get('msort', 'rec'), maker = store.get('mmaker', '');
    const all = models.filter(x => x.kind === kind);
    const makers = [...new Set(all.map(x => x.maker))].sort((a, b) => a.localeCompare(b, 'es'));
    const mine = all.filter(x => (!maker || x.maker === maker) && (!w || `${x.name} ${x.engineName} ${x.note} ${x.maker} ${(x.uses || []).join(' ')}`.toLowerCase().includes(w)));
    const unit = x => x.cost || 0;
    const cmp = { tier: (a, b) => b.tier - a.tier || unit(a) - unit(b), cheap: (a, b) => unit(a) - unit(b) || b.tier - a.tier, dear: (a, b) => unit(b) - unit(a) || b.tier - a.tier, fast: (a, b) => SPEED[a.speed] - SPEED[b.speed] || b.tier - a.tier, maker: (a, b) => a.maker.localeCompare(b.maker, 'es') || b.tier - a.tier }[sort];
    const row = x => `<button type="button" role="option" class="st-mo${!autoOn() && x.id === modelOf[kind] ? ' on' : ''}" data-id="${x.id}" aria-selected="${!autoOn() && x.id === modelOf[kind]}"${x.on ? '' : ' aria-disabled="true" disabled'} tabindex="-1"><span class="st-mo-top"><b>${esc(x.name)}</b><span class="sp"></span><span class="st-mp-cost">${price(x)}</span></span>
      <span class="st-mo-meta">${dots(x.tier)}<span>${esc(x.maker)}</span><span>· ${esc(x.speed)}</span>${x.legacy ? '<span class="st-old">· antiguo</span>' : ''}</span>
      ${x.note ? `<span class="st-mo-note">${esc(x.note)}</span>` : ''}${(x.uses || []).length ? `<span class="st-mo-uses"><b>Para:</b> ${x.uses.map(esc).join(' · ')}</span>` : ''}${tags(x).length ? `<span class="st-tags">${tags(x).map(t => `<i>${t}</i>`).join('')}</span>` : ''}</button>`;
    const how = e => `<div class="st-mg-how">Para activarlo: ${e.site ? `crea la key en <b>${esc(e.site)}</b> y ` : ''}${NB() ? esc(minus(e.how)) : `pega <code>${esc(e.how || '')}</code> en una ventana de comandos; luego reinicia la oficina.`}</div>`;
    let body = '';
    if (sort === 'rec') { // as before: by engine, the ones that are on first
      const engs = engines.filter(e => mine.some(x => x.engine === e.id)).sort((a, b) => (b.on - a.on) || (a.id === 'prueba') - (b.id === 'prueba'));
      body = engs.filter(e => e.on).map(e => `<div class="st-mg" role="group" aria-label="${esc(e.name)}, listo"><div class="st-mg-h" aria-hidden="true">${esc(e.name)} <span class="ok">● listo</span></div>${mine.filter(x => x.engine === e.id).map(row).join('')}</div>`).join('') +
        (n => n ? `<details class="st-moff"><summary>Ver los ${n} sin activar</summary>` : '')(mine.filter(x => !x.on).length) + engs.filter(e => !e.on).map(e => `<div class="st-mg off" role="group" aria-label="${esc(e.name)}, sin activar"><div class="st-mg-h">${esc(e.name)} <span class="st-mg-off">sin activar</span></div>${how(e)}${mine.filter(x => x.engine === e.id).map(row).join('')}</div>`).join('') + (mine.some(x => !x.on) ? '</details>' : '');
    } else if (sort === 'maker') {
      const ms = [...new Set(mine.slice().sort(cmp).map(x => x.maker))];
      body = ms.map(mk => { const l = mine.filter(x => x.maker === mk).sort((a, b) => (b.on - a.on) || cmp(a, b)); return `<div class="st-mg" role="group" aria-label="${esc(mk)}"><div class="st-mg-h" aria-hidden="true">${esc(mk)} <span class="st-mg-n">${l.length}</span></div>${l.map(row).join('')}</div>`; }).join('');
    } else {
      const on = mine.filter(x => x.on).sort(cmp), off = mine.filter(x => !x.on).sort(cmp);
      body = (on.length ? `<div class="st-mg" role="group" aria-label="Listos"><div class="st-mg-h" aria-hidden="true">Listos para usar <span class="ok">● ${on.length}</span></div>${on.map(row).join('')}</div>` : '') +
        (off.length ? `<details class="st-moff"><summary>Ver los ${off.length} sin activar</summary><div class="st-mg off" role="group" aria-label="Sin activar"><div class="st-mg-h">Sin activar <span class="st-mg-off">${off.length} · su motor necesita una key</span></div>${off.map(row).join('')}</div></details>` : '');
    }
    L.innerHTML = `<label class="st-mq">${svg('search')}<input type="search" placeholder="Buscar modelo, creador o uso…" aria-label="Buscar modelo" value="${esc(qs)}"></label>` +
      `<div class="st-mctl"><label>Ordenar<select data-msort aria-label="Ordenar los modelos">${SORTS.map(([k, t]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label>Creador<select data-mmaker aria-label="Filtrar por creador"><option value="">Todos (${all.length})</option>${makers.map(mk => `<option${mk === maker ? ' selected' : ''}>${esc(mk)}</option>`).join('')}</select></label></div>` +
      `<div role="listbox" aria-label="Modelos">${kind === 'image' && !w ? `<div class="st-mg" role="group" aria-label="Automático"><button type="button" role="option" class="st-mo st-moauto${auto ? ' on' : ''}" data-id="auto" aria-selected="${auto}" tabindex="-1"><span class="st-mo-top"><b>Automático (recomendado)</b></span><span class="st-mo-note">La oficina elige por lo que pides: con una imagen tuya, uno que edita; con texto que se tiene que leer, uno que lo escribe bien; si no, el de uso general. Siempre dice cuál usó.</span></button></div>` : ''}${body}</div>` + (mine.length ? '' : '<div class="st-empty-s">Ningún modelo con eso.</div>');
  }
  function openList(on) {
    const L = $('.st-mlist'), b = $('.st-mpick');
    if (on === undefined) on = L.hidden;
    L.hidden = !on; b.setAttribute('aria-expanded', on); b.hidden = on; // V4.2 (audit A8): the list takes the card's place — the chosen model is marked in it, not shown twice
    if (on) { renderList(); setTimeout(() => L.querySelector('input').focus(), 20); }
  }
  /** Lo que se escribe en la caja: la idea, el texto que lee una voz, la letra de una canción o cómo suena (instrumental). */
  function paintStep3() {
    const m = cur(), inst = !!(m && settingsOf(m).instrumental), st = SV.promptStep(kind, inst), snd = sound(), pr = $('.st-prompt');
    pr.placeholder = snd ? st.placeholder : kind === 'video' ? (media.start.length ? '¿Qué se mueve?' : '¿Qué pasa en el video?') : '¿Qué quieres crear?';
    pr.setAttribute('aria-label', snd ? st.label : 'Qué quieres crear');
    $('.st-vcta').hidden = kind !== 'audio'; $('.st-partes').hidden = !(kind === 'music' && !inst); $('.st-mnote').hidden = kind !== 'music';
    $('.st-enh').hidden = kind === 'audio'; if (kind === 'audio') $('.st-sug').hidden = true; // una voz lee el texto tal cual: nada que mejorar
  }
  const limitNow = () => { const m = cur(); return SV.textLimit(m, kind, !!(m && settingsOf(m).instrumental)); };
  function renderModel() {
    if (aplicarAuto()) renderPick(); // IMG-36: the references just changed, so may the automatic model
    const m = cur();
    paintStep3();
    if (!m) { $('.st-slots').innerHTML = ''; $('.st-matstep').hidden = true; for (const c of ['.st-ratios', '.st-durs', '.st-sets', '.st-sets2']) $(c).innerHTML = ''; $('.st-more').hidden = true; $('.st-ops').hidden = true; $('.st-calw').hidden = true; estimate(); return; }
    for (const r of Object.keys(media)) media[r] = media[r].slice(0, m.roles[r] || 0); // what no longer fits this model is dropped
    const roles = Object.entries(m.roles).filter(([r, n]) => n > 0 && ROLE[r]);
    estilo = new Set([...estilo].filter(x => media.reference.includes(x)));
    $('.st-matstep').hidden = !roles.length; $('.st-ops').hidden = false;
    const foco = document.activeElement?.closest?.('.st-slots') ? document.activeElement.dataset.alterna : null;
    const falta = roles.find(([r]) => (m.needs || []).includes(r) && !media[r].length), libres = roles.filter(([r, n]) => media[r].length < n);
    const rolDe = (r, x, i) => (kind === 'image'
      ? `<button type="button" class="st-rol" data-alterna="${esc(x)}" title="${estilo.has(x) ? 'Solo se copia el estilo. Toca para que se conserve lo que sale en ella.' : 'Lo que sale en ella se conserva. Toca para copiar solo el estilo.'}">${estilo.has(x) ? 'Solo el estilo' : 'Se conserva'}${svg('cambia')}</button>`
      : roles.length > 1 && !isVid(x) ? `<span class="st-popw"><button type="button" class="st-rol" data-pop="rol-${r}-${i}" aria-haspopup="menu" aria-expanded="false">${roleName(r)}${svg('abajo')}</button><div class="st-pop" role="menu" aria-label="Qué es esta imagen" hidden>${roles.filter(([q]) => q !== 'video').map(([q, n]) => `<button type="button" class="st-m" role="menuitemradio" aria-checked="${q === r}" data-rolde="${esc(x)}" data-arol="${q}"${q !== r && media[q].length >= n && n > 1 ? ' disabled' : ''}><span>${roleName(q)}<small>${roleHelp(q, m)}</small></span>${svg('check', 'st-ck')}</button>`).join('')}</div></span>`
      : `<span class="st-rol">${roleName(r)}</span>`);
    const figs = roles.flatMap(([r]) => media[r].map((x, i) => `<figure class="st-fig st-chip" data-f="${esc(x)}">${isVid(x) ? `<video src="${src(x)}" muted preload="metadata"></video>` : `<img src="${src(x)}" alt="">`}<figcaption>${rolDe(r, x, i)}</figcaption><button type="button" class="st-fx" data-unslot="${esc(x)}" aria-label="Quitar" data-tip="Quitar">${svg('x')}</button></figure>`)).join('');
    const orden = falta ? [falta, ...libres.filter(x => x !== falta)] : libres, soloVideo = orden.length && orden.every(([r]) => r === 'video');
    const op2 = r => `<button type="button" class="st-m" role="menuitem" data-slot="${r}">${svg('up')}<span>Importar</span></button><button type="button" class="st-m" role="menuitem" data-gpick="${r}">${svg('grid')}<span>Del Estudio</span></button>`;
    $('.st-slots').innerHTML = figs + (orden.length ? `<span class="st-popw st-slot${falta ? ' need' : ''}" data-role="${orden[0][0]}"><button type="button" class="st-mas" data-pop="material" aria-haspopup="menu" aria-expanded="false">${svg('mas')}<span>${falta ? `Falta: ${roleName(falta[0]).toLowerCase()}` : soloVideo ? 'Video' : 'Imagen'}</span></button><div class="st-pop" role="menu" aria-label="Añadir" hidden>${orden.length > 1 ? orden.map(([r]) => `<div role="group" aria-label="${roleName(r)}"><h3>${roleName(r)}</h3>${op2(r)}</div>`).join('') : op2(orden[0][0])}</div></span>` : '');
    if (foco) $(`[data-alterna="${CSS.escape(foco)}"]`)?.focus();
    const s = settingsOf(m), ent = Object.entries(m.settings);
    const ratio = m.settings.aspectRatio;
    $('.st-fw').hidden = !ratio;
    const dib = (v, t) => { const [w, h] = /^\d+:\d+$/.test(v) ? v.split(':').map(Number) : [1, 1], k = t / Math.max(w, h); return `<i class="st-dib" style="width:${Math.round(w * k)}px;height:${Math.round(h * k)}px"></i>`; };
    if (ratio) {
      const a = String(s.aspectRatio), nom = v => (v === 'auto' ? 'Automático' : v), H = `<div class="st-ars" role="radiogroup" aria-label="Formato">${ratio.values.map(v => `<button type="button" role="radio" class="st-ar${a === v ? ' on' : ''}" data-ar="${esc(v)}" aria-checked="${a === v}" tabindex="${a === v ? 0 : -1}">${dib(v, 24)}<b>${esc(nom(v))}</b><small>${esc(RATIO_WORD[v] && v !== 'auto' ? RATIO_WORD[v] : '')}</small></button>`).join('')}</div>`;
      if ($('.st-ratios').innerHTML !== H) $('.st-ratios').innerHTML = H;
      $('.st-fb').innerHTML = `${dib(a, 18)}<span>${esc(nom(a))}<small>${esc(a === 'auto' ? 'El modelo decide' : RATIO_WORD[a] || 'Formato')}</small></span>${svg('abajo')}`; $('.st-fb').setAttribute('aria-label', `Formato: ${nom(a)}`);
    } else $('.st-ratios').innerHTML = '';
    const ctl = ([k, f]) => {
      // 6 Oct 2026 (the owner): the quality of a picture as buttons in sight, like the format — not a menu (Básico and Avanzado)
      if (f.type === 'enum' && ((kind === 'image' && CALIDAD.includes(k) && f.values.length <= 6) || k === 'duration')) { const on = String(s[k]); return `<div class="st-qgrp"><div class="st-lab" id="stQ${k}">${LBL[k] || k}</div><div class="st-qch" role="radiogroup" aria-labelledby="stQ${k}">${f.values.map(v => `<button type="button" role="radio" class="st-qc${on === v ? ' on' : ''}" data-qset="${k}" data-v="${esc(v)}" aria-checked="${on === v}" tabindex="${on === v ? 0 : -1}">${esc(VAL[v] || v)}${k === 'duration' && /^\d/.test(v) ? ' s' : ''}</button>`).join('')}</div></div>`; }
      if (f.type === 'enum') return `<label class="st-lab">${LBL[k] || k}<select data-set="${k}">${f.values.map(v => `<option value="${esc(v)}"${String(s[k]) === v ? ' selected' : ''}>${esc(VAL[v] || v)}</option>`).join('')}</select></label>`;
      if (f.type === 'text') return k === 'voiceId' ? voicePicker(f, s[k]) : `<label class="st-lab">${LBL[k] || k}<input type="text" data-set="${k}" value="${esc(s[k] ?? '')}" maxlength="${+f.max || 2000}" placeholder="${esc(f.placeholder || '')}"${k === 'seed' ? ' inputmode="numeric" pattern="[0-9]*"' : ''} autocomplete="off"></label>`; // V5.0
      if (f.type === 'range') return `<label class="st-lab st-range">${LBL[k] || k} <output>${s[k]}${k === 'duration' ? ' s' : ''}</output><input type="range" data-set="${k}" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${s[k]}"></label>`;
      return `<label class="st-tog"><input type="checkbox" data-set="${k}"${s[k] ? ' checked' : ''}><span>${LBL[k] || k}</span></label>`;
    };
    const SOUND_MORE = ['languageBoost', 'sampleRate', 'bitrate', 'channel']; // V5.0: a voice's picker, emotion, speed, volume, pitch and file in sight; the rest folded
    const isMain = k => (sound() ? k !== 'aspectRatio' && !SOUND_MORE.includes(k) : k === 'resolution' || (kind === 'image' && CALIDAD.includes(k)));
    const enOps = k => k === 'aspectRatio' || (k === 'duration' && !sound()); // van en su propio botón
    const main = ent.filter(([k]) => !enOps(k) && isMain(k)), rest = ent.filter(([k]) => !enOps(k) && !isMain(k));
    const dur = !sound() && m.settings.duration; $('.st-dw').hidden = !dur; $('.st-durs').innerHTML = dur ? ctl(['duration', dur]) : '';
    if (dur) { const d = String(s.duration), t = /^\d/.test(d) ? `${d} s` : VAL[d] || d; $('.st-db').innerHTML = `<span>${esc(t)}<small>Duración</small></span>${svg('abajo')}`; $('.st-db').setAttribute('aria-label', `Duración: ${t}`); }
    { const C = $('.st-calb'), abierto = sound() || !$('.st-calc').hidden, res = main.map(([k]) => VAL[String(s[k])] || String(s[k])).filter(x => x && x !== 'undefined').slice(0, 2).join(' · '); $('.st-calw').hidden = !main.length && !rest.length; C.hidden = sound(); if (sound()) $('.st-calc').hidden = false; C.setAttribute('aria-expanded', String(abierto)); C.innerHTML = `<span>Calidad y ajustes<small>${esc(res || 'Lo que trae el modelo')}</small></span>${svg('abajo')}`; }
    $('.st-sets').innerHTML = main.map(ctl).join('');
    $('.st-sets2').innerHTML = rest.map(ctl).join('');
    $('.st-more').hidden = !rest.length;
    $('.st-more summary').textContent = `Más ajustes · ${rest.map(([k]) => (LBL[k] || k).toLowerCase()).slice(0, 3).join(', ')}${rest.length > 3 ? '…' : ''}`;
    qty = Math.min(qty, SV.maxQty(kind, budget && budget.maxPerRequest));
    estimate();
    if (loadedKey !== null && !items.length && !jobs.length) renderGrid(); // IMG-05: «Empieza aquí» names the model now chosen
  }
  /** V5.0: the voice — one list (the owner's voices, then MiniMax's), the Voces panel beside it, and the id by hand folded under it
   *  (audit EST-13: the same choice was asked three times — a text field, a list and a hint repeating the list). */
  function voiceHint(id) {
    if (!id) return 'Elige una voz de la lista.';
    const v = voices.mine.find(x => x.voiceId === id); if (v) return '';
    const y = voices.system.find(x => x.voiceId === id); return y ? '' : `«${id}»: un id que la oficina no conoce; MiniMax dirá si existe.`;
  }
  function voicePicker(f, val) {
    const g = SV.voiceGroups(voices), known = g.some(gr => gr.voices.some(v => v.voiceId === val));
    const field = `<input id="stVid" class="st-vid" type="text" data-set="voiceId" value="${esc(val || '')}" maxlength="${+f.max || 256}" placeholder="${esc(f.placeholder || f.default || 'Spanish_Narrator')}" autocomplete="off" spellcheck="false" aria-describedby="stVidH"${g.length ? ' aria-label="Id de la voz"' : ''}>`;
    return `<div class="st-lab st-vpick">${g.length ? '<label for="stVsel">Voz</label>' : '<label for="stVid">Voz (id de MiniMax)</label>'}<div class="st-vrow2">
      ${g.length ? `<select id="stVsel" class="st-vsel" aria-describedby="stVidH">${val && !known ? `<option value="${esc(val)}" selected data-other>Otra: ${esc(val)}</option>` : !val ? '<option value="" data-other>Elegir una voz…</option>' : ''}${g.map(gr => `<optgroup label="${esc(gr.label)}">${gr.voices.map(v => `<option value="${esc(v.voiceId)}"${v.voiceId === val ? ' selected' : ''}>${esc(v.name)}${v.line ? ' · ' + esc(v.line) : ''}</option>`).join('')}</optgroup>`).join('')}</select>` : field}</div>
      ${g.length ? `<details class="st-vadv2"${val && !known ? ' open' : ''}><summary>Escribir el id a mano</summary>${field}</details>` : ''}
      <span class="st-vhint" id="stVidH">${esc(voiceHint(val))}</span></div>`;
  }
  function setVoice(id) { setSetting('voiceId', id); const i = $('.st-vid'); if (i) i.value = id; const h = $('#stVidH'); if (h) h.textContent = voiceHint(id); const sl = $('.st-vsel'); if (sl) paintVsel(sl, id); estimate(); }
  /** Revisión EST-13: an id typed by hand that the list does not know gets its own «Otra: <id>» option; the list is never blank. */
  function paintVsel(sl, id) {
    const o = SV.voiceSelect(SV.voiceGroups(voices).flatMap(g => g.voices.map(v => v.voiceId)), id);
    sl.querySelectorAll('option[data-other]').forEach(x => x.remove());
    if (o.add) { const op = new Option(o.add.label, o.add.value); op.dataset.other = ''; sl.prepend(op); }
    sl.value = o.value;
  }
  const total_ = () => { const m = cur(), s = m ? settingsOf(m) : {}; return qty * (Number(s.batchSize) || 1); };
  function estimate() {
    if (banco) banco.sync(kind); // F5/F6: the bank follows the kind, the material and the settings
    const m = cur(), s = m ? settingsOf(m) : {}, per = Number(s.batchSize) || 1, total = qty * per, len = $('.st-prompt').value.length, lim = limitNow(), pl = $('.st-plen');
    pl.textContent = sound() || len > lim * 0.875 ? `${SV.num(len)}/${SV.num(lim)}` : ''; pl.classList.toggle('near', len > lim * 0.875 && len <= lim); pl.classList.toggle('over', len > lim);
    pl.title = len > lim ? `Sobran ${len - lim} caracteres` : sound() ? `Caben ${SV.num(lim)} caracteres` : '';
    const maxQ = SV.maxQty(kind, budget && budget.maxPerRequest), ops = [...new Set([1, 2, 4, qty])].filter(n => n <= maxQ || n === qty).sort((a, b) => a - b), cuantas = n => SV.countOf(kind, n * per);
    { const qs = $('.st-qn'), h = ops.map(n => `<button type="button" role="radio" class="st-qc${n === qty ? ' on' : ''}" data-qty="${n}" aria-checked="${n === qty}" tabindex="${n === qty ? 0 : -1}">${cuantas(n)}</button>`).join(''); if (qs.innerHTML !== h) qs.innerHTML = h; }
    $('.st-cw').hidden = ops.length < 2; $('.st-cb').innerHTML = `<span>${cuantas(qty)}<small>Cantidad</small></span>${svg('abajo')}`; $('.st-cb').setAttribute('aria-label', `Cantidad: ${cuantas(qty)}`);
    if (bancoManda()) { banco.replan(); bancoState(); return 0; } // the bank's plan has the cost
    const go = $('.st-go'), E = $('.st-est'); go.classList.remove('st-go-falta'); go.removeAttribute('aria-describedby');
    if (!m) { E.textContent = ''; E.classList.remove('over'); go.innerHTML = '<span>Generar</span>'; return 0; }
    const cost = SV.unitCost(m, s, len) * total, room = moneyLeft(), pasa = !!(cost && room != null && cost > room + 1e-9 && m.engine !== 'prueba'); // V5.0: a voice may cost by the characters it reads
    go.innerHTML = `<span>Generar</span><span class="st-precio">${dinero(cost)}</span>`; // IMG-05: the price is in the button, where the decision is
    E.textContent = pasa ? `Pasa tu tope: te quedan ${room > 0 ? dinero(room) : 'US$0,00'}.` : ''; E.classList.toggle('over', pasa);
    return cost;
  }
  // V4.5 (27 Sep 2026): the caps come from Ajustes → Estudio — a count a day (0 = none; a video counts 5) and, new, a spend
  // limit a day and a month in US$ (0 = none). null left = no cap of that kind.
  function moneyLeft() { if (!budget) return null; const l = [budget.costLeftDay, budget.costLeftMonth].filter(x => x != null); return l.length ? Math.min(...l) : null; }
  function renderHead() {
    $('.st-engs').innerHTML = engines.map(e => `<div class="st-eng${e.on ? ' on' : ''}"><b>${e.on ? '●' : '○'} ${esc(e.name)}</b> <span>${e.on ? `listo · ${e.models} modelos` : e.id === 'prueba' ? 'siempre listo' : `${e.models} modelos · <code>${esc(e.how || '')}</code>${e.site ? ` · ${esc(e.site)}` : ''}`}</span></div>`).join('');
  }

  /* ---------- the gallery ---------- */
  function shown() {
    // INF-03: the search ran on the server, over the whole gallery; here only the tab and the folder are applied again,
    // because they change by hand (a star taken off in «Favoritas», a file moved out of the open folder)
    const ok = GF.matcher({ filter, folder: folderF }, new Set(folders.map(f => f.id)));
    return items.filter(ok);
  }
  const tileJobs = () => jobs.filter(j => j.state === 'queued' || j.state === 'running' || (j.state === 'failed' && Date.now() - (j.doneAt || j.at) < 3 * 864e5));
  // V4.2 (audit A39): how long this model usually takes — the median of its last finished jobs, else a sensible guess
  function typical(j) {
    const same = jobs.filter(x => x.model === j.model && x.state === 'done' && x.startedAt && x.doneAt).slice(0, 10).map(x => x.doneAt - x.startedAt).sort((a, b) => a - b);
    return same.length >= 2 ? same[Math.floor(same.length / 2)] : j.engine === 'prueba' ? 5000 : j.kind === 'video' ? 180000 : j.kind === 'music' ? 120000 : j.kind === 'audio' ? 15000 : 25000;
  }
  const approx = ms => ms < 60000 ? `~${Math.max(5, Math.round(ms / 5000) * 5)} s` : `~${Math.round(ms / 60000)} min`;
  const askCancel = new Set(); // V4.2 (audit A40): a job already sent to a paid engine asks once, in the tile, before it is cancelled
  /** IMG-05: the empty gallery names the model that will be used and what it costs (it used to promise «Prueba (gratis)» while a paid model was chosen). */
  function empiezaModelo() {
    const m = cur(), free = models.find(x => x.kind === kind && x.engine === 'prueba' && x.on);
    if (!m) return 'Con <b>Prueba (gratis)</b> ves todo el recorrido sin gastar: salen tarjetas de muestra con tu texto, no imágenes reales.';
    if (m.engine === 'prueba') return `Ahora usas <b>${esc(m.name)}</b>: tarjetas de muestra con tu texto, sin gastar. Para imágenes de verdad, elige otro modelo en «Modelo».`;
    return `Ahora usas <b>${esc(m.name)}</b> (${esc(price(m))}): cada archivo se cobra en tu cuenta del servicio.${free ? ` <button type="button" class="st-lk" data-free="${esc(free.id)}">Probar gratis primero</button>, con tarjetas de muestra.` : ''}`;
  }
  function jobTile(j) { // 29 dic 2026: lo que se crea ocupa ya su sitio en la galería, con el logo latiendo; lo que falló dice por qué ahí mismo
    const live = j.state !== 'failed', t = Date.now() - (j.startedAt || j.at);
    const typ = typical(j), slow = j.state === 'running' && t > typ * 1.6;
    const paid = j.state === 'running' && j.engine !== 'prueba';
    return `<figure class="st-card st-job ${j.state}" data-job="${j.id}" style="--r:${(1 / aspect(j)).toFixed(3)}" title="${esc(j.prompt)}">
      <div class="st-jbody">${live ? `${LOGO_SEDA}<b>${j.state === 'queued' ? 'En cola' : 'Creando…'}${j.n > 1 ? ` · ${j.items.length} de ${j.n}` : ''}</b><span class="st-jt">${slow ? 'tarda más de lo normal' : `suele tardar ${approx(typ)}`}</span>`
        : `<b>No se pudo</b><span class="st-jerr">${esc(j.error || '')}</span>${j.errorRaw ? `<details class="st-jraw"><summary>Detalles técnicos</summary><code>${esc(j.errorRaw)}</code></details>` : ''}`}</div>
      <div class="st-jacts">${live ? (askCancel.has(j.id) ? `<span class="st-jq">Ya se envió a ${esc(j.engineName || 'el motor')}: puede cobrarse igual.</span><button type="button" data-j="cancel-no">Seguir</button><button type="button" data-j="cancel-yes" class="warn">Cancelar igual</button>`
        : `<button type="button" data-j="cancel" title="${j.state === 'queued' ? 'Aún no empezó: no se cobra' : paid ? 'Ya se envió al motor: puede cobrarse igual' : 'Gratis: no se cobra'}">Cancelar</button>`) : `<button type="button" data-j="retry" class="pri">Reintentar</button>${j.errorClass && !/^(key|saldo|cancelado)$/.test(j.errorClass) && !j.lote && !j.versionOf ? '<button type="button" data-j="other" title="Lleva este pedido a Crear para elegir otro modelo">Otro modelo</button>' : ''}<button type="button" data-j="forget">Quitar</button>`}</div></figure>`;
  }
  /** IMG-09: what this office and this file allow, for AC.acciones() */
  function capDe(it) {
    const cap = SV.soundCaption(it, voices), pv = AC.tipoDe(it) === 'img' ? variarPedido(it) : null;
    return { calendario: !!ctx.toCalendar, dimitri: !!ctx.askDimitri, tarea: !!(it.task && ctx.openTask), preset: !!(it.receta || it.preset), voz: !!(cap && cap.badge === 'VOZ'), precioVariar: pv && pv.modelo ? price(pv.modelo) : '' };
  }
  const hid = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); }; // a stable id: the card's html stays the same between refreshes
  function menuHTML(it, ac) { // el mismo menú en la tarjeta y en la imagen abierta; la papelera, siempre la última
    const item = x => `<button type="button" role="menuitem" tabindex="-1" data-a="${x.id}"${x.id === 'del' ? ' class="warn"' : ''} title="${esc(x.title)}">${svg(x.icon, x.id === 'fav' && it.fav ? 'fill' : '')}<span>${esc(x.label)}</span>${x.precio ? `<em class="st-oro">${esc(x.precio)}</em>` : ''}</button>`;
    const k = hid(it.file);
    return `<div class="st-menu" role="menu" aria-label="Más" hidden>${ac.grupos.map(g => (g.titulo ? `<div role="group" aria-labelledby="m${k}${g.id}"><div class="st-mh" id="m${k}${g.id}">${esc(g.titulo)}</div>${g.items.map(item).join('')}</div><div class="st-msep" role="separator"></div>` : g.items.map(item).join(''))).join('')}${item(ac.borrar)}</div>`;
  }
  /** La tarjeta de un archivo (diseño aprobado el 29 dic 2026): la foto entera y limpia. Al pasar el mouse o llegar con el teclado asoman el
      círculo para elegirla, Descargar y «Más»; la idea, el modelo y la fecha se leen al abrirla. Un audio sí dice qué es: no hay foto que mirar. */
  function card(it) {
    const aud = it.kind === 'audio', vid = it.kind === 'video', on = sel.has(it.file), label = String(it.prompt).slice(0, 70);
    const cap = SV.soundCaption(it, voices) || {}, ac = AC.acciones(it, capDe(it)), mus = cap.badge === 'MÚSICA';
    const abre = `Ver en grande${nuevos.has(it.file) ? ' (nuevo)' : ''}: ${esc(label)}`;
    return `<figure class="st-card${on ? ' sel' : ''}${aud ? ' st-cad' : ''}${nuevos.has(it.file) ? ' st-nueva' : ''}" data-f="${esc(it.file)}" draggable="true" style="--r:${(1 / aspect(it)).toFixed(3)}">
      <button type="button" class="st-thumb" aria-label="${abre}">${aud ? `<span class="st-aud" aria-hidden="true">${svg(mus ? 'note' : 'mic')}</span><span class="st-audt"><b>${esc(cap.label || 'Audio')}</b>${cap.voice ? ` · ${esc(cap.voice)}` : cap.instrumental ? ' · instrumental' : ''}<i>${esc(it.prompt)}</i></span>` : vid ? `<video src="${src(it)}" preload="metadata" muted loop playsinline draggable="false"></video>` : `<img src="${src(it)}" alt="" loading="lazy" decoding="async" draggable="false">`}</button>
      ${aud ? `<audio class="st-cplay" src="${src(it)}" controls preload="metadata" aria-label="Escuchar: ${esc(label)}"></audio>` : ''}
      ${it.fav || vid ? `<span class="st-tipo" aria-hidden="true">${it.fav ? svg('corazon', 'fill st-coral') : ''}${vid ? svg('play', 'fill') : ''}</span>` : ''}
      <label class="st-ck" title="Elegir"><input type="checkbox"${on ? ' checked' : ''} aria-label="Elegir: ${esc(label)}">${svg('check')}</label>
      <div class="st-ov" role="group" aria-label="Acciones">
        ${pickFor ? `<button type="button" data-a="usar" class="st-use${pickFor.ids.includes(it.file) ? ' on' : ''}" aria-pressed="${pickFor.ids.includes(it.file)}" title="Usarla ${forW().en} «${esc(pickFor.target.titulo)}»">${pickFor.ids.includes(it.file) ? `✓ ${forW().En}` : `Usar ${forW().en}`}</button>` : ''}
        <a class="st-oi" href="${src(it)}" download="${esc(dlName(it))}" aria-label="Descargar: ${esc(label)}" title="Descargar">${svg('down')}</a>
        <button type="button" data-a="menu" class="st-oi st-more" aria-haspopup="menu" aria-expanded="false" aria-label="Más: ${esc(label)}" title="Más">${svg('dots')}</button>
      </div>
      ${menuHTML(it, ac)}
    </figure>`;
  }
  // V4.2 (audit A17 · A18): the gallery is updated in place. A card whose content did not change keeps its node — a playing
  // preview, the keyboard focus and the scroll survive the 20-second refresh and the 2.5-second job ticks. The cards go into
  // columns in order, each to the shortest column, so the newest read left to right (CSS columns filled top to bottom).
  const nodes = new Map(); let layoutSig = '', lastWant = [];
  const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  function dayName(ts) { const d = new Date(ts), n = new Date(), y = new Date(n); y.setDate(n.getDate() - 1); if (d.toDateString() === n.toDateString()) return 'Hoy'; if (d.toDateString() === y.toDateString()) return 'Ayer'; const s = d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) }); return s.charAt(0).toUpperCase() + s.slice(1); }
  const aspect = it => { if (it.kind === 'audio' || SV.SOUND(it.kind)) return 0.85; /* V5.0: a 16:9 tile, its player and the text */ if (it.w && it.h) return it.h / it.w; const r = String(it.ratio || (it.s && it.s.aspectRatio) || '').split(':').map(Number); return r.length === 2 && r[0] && r[1] ? r[1] / r[0] : 1; };
  function when(ts) { const d = new Date(ts), n = new Date(), y = new Date(n); y.setDate(n.getDate() - 1); const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return d.toDateString() === n.toDateString() ? `hoy ${t}` : d.toDateString() === y.toDateString() ? `ayer ${t}` : d.toLocaleDateString('es', { day: 'numeric', month: 'short', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) }); }
  function renderGrid() {
    const list = shown(), tj = tileJobs().filter(j => (folderF === 'all' || (folderF === 'none' ? !j.folder : j.folder === folderF)) && GF.passFilter(filter, comoFicha(j)));
    renderFolders();
    const active = tileJobs().filter(j => j.state !== 'failed').length;
    const cnt = counts || GF.counts(items, new Set(folders.map(f => f.id))), all = cnt.all; // INF-03: the server's counts, over the whole gallery
    $('.st-count').textContent = countLine(list.length, active); $('.st-count').classList.toggle('vh', !nextCur && !q.trim() && !active && !(counts && total !== counts.all)); // IMG-23: the line only when it says more than the day's heading
    pintarLinea(cnt);
    $('.st-ptn').textContent = active ? `· ${active} en curso` : all ? GF.miles(all) : '';
    renderSel();
    const G = $('.st-grid');
    const empty = loadErr && !items.length ? `<div class="st-empty">No pude cargar la galería (${esc(loadErr)}). <button type="button" class="st-retry">Reintentar</button></div>`
      : !tj.length && !list.length && loadedKey !== viewKey() ? '<div class="st-empty">Buscando…</div>' // INF-03: a new search or tab is on its way
      : !tj.length && !list.length && nextCur ? '<div class="st-empty">Cargando…</div>' // what was loaded left this view (a star taken off): the next page is coming
      : !tj.length && !list.length ? `<div class="st-empty">${all ? `Nada ${q.trim() ? `con «${esc(q.trim())}»` : 'con este filtro'}. <button type="button" class="st-all">Ver todo</button>` : `<div class="st-start"><h3>Empieza aquí</h3><ol><li>Escribe tu idea y pulsa <b>Generar</b>.</li><li>${empiezaModelo()}</li><li>Para imágenes y videos de verdad, activa un motor una sola vez: <button type="button" class="st-open-engs">Motores</button></li><li>También puedes importar tus fotos (Importar, arriba) o pedírsela a un agente de Marketing.</li></ol></div>`}</div>` : '';
    if (empty && !list.length && nextCur && loadedKey === viewKey()) loadMore();
    if (empty) { if (G.innerHTML !== empty) G.innerHTML = empty; nodes.clear(); layoutSig = ''; lastWant = []; return; }
    let root = G.querySelector(':scope > .st-days'); if (!root) { G.innerHTML = '<div class="st-days"></div>'; root = G.firstElementChild; nodes.clear(); layoutSig = ''; }
    const want = tj.map(j => ['j:' + j.id, jobTile(j), 0, dayKey(Date.now()), 0, Date.now(), j.state]); // IMG-13: a job's tile is not a file: the day counts it apart
    for (const it of list) want.push(['f:' + it.file + '@' + it.at, card(it), 0, dayKey(it.at), 1, it.at]);
    const keep = new Set(), active_ = document.activeElement;
    for (const [k, html] of want) {
      keep.add(k); const n = nodes.get(k); if (n && n.html === html) continue;
      const t = document.createElement('template'); t.innerHTML = html.trim(); const fresh = t.content.firstElementChild;
      const hadFocus = n && n.el.contains(active_), fsel = hadFocus && active_.dataset && (active_.dataset.a || active_.dataset.j) ? `[data-${active_.dataset.a ? 'a' : 'j'}="${active_.dataset.a || active_.dataset.j}"]` : hadFocus && active_.classList.contains('st-thumb') ? '.st-thumb' : null;
      if (n) n.el.replaceWith(fresh); nodes.set(k, { html, el: fresh });
      if (hadFocus) (fsel && fresh.querySelector(fsel) || fresh.querySelector('button'))?.focus({ preventScroll: true }); // a changed card (a star, a tick) keeps the keyboard where it was
    }
    for (const [k, n] of nodes) if (!keep.has(k)) { n.el.remove(); nodes.delete(k); }
    lastWant = want; layout(root); paintMore(G, list.length);
    if (!list.length && nextCur && loadedKey === viewKey()) loadMore(); // everything loaded left the view by hand: fetch on
  }
  /* INF-03: «Cargar más» at the end of the gallery — a real button (keyboard, screen reader), and the same page comes by itself
     when the end scrolls into sight. The line says how much is seen: «120 de 3.412». */
  function countLine(n, active) {
    const filtered = (counts ? total !== counts.all : false) || !!q.trim();
    const head = nextCur ? `${GF.miles(n)} de ${GF.miles(total)} ${total === 1 ? 'archivo' : 'archivos'}` : `${GF.miles(n)} ${n === 1 ? 'archivo' : 'archivos'}`;
    return `${head}${filtered && counts ? ` · ${GF.miles(counts.all)} en la galería` : ''}${active ? ` · ${active} generándose` : ''}`;
  }
  let moreIO = null;
  function paintMore(G, n) {
    let box = G.querySelector(':scope > .st-loadmore');
    if (!nextCur) { if (box) { const had = box.contains(document.activeElement); box.remove(); if (had) moreFocus(G); } return; }
    if (!box) { box = document.createElement('div'); box.className = 'st-loadmore'; /* IMG-19: «Más ajustes» is .st-more; they shared the class and its centred flex */ box.innerHTML = '<p class="st-morep"></p><button type="button" class="st-morebtn"></button>'; G.appendChild(box); if (window.IntersectionObserver) { moreIO ||= new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !el.hidden) loadMore(); }, { root: G, rootMargin: '0px 0px 600px 0px' }); moreIO.observe(box); } }
    else if (box !== G.lastElementChild) G.appendChild(box);
    const left = Math.max(0, total - n), next = Math.min(PAGE, left || PAGE);
    box.querySelector('.st-morep').textContent = `Ves ${GF.miles(n)} de ${GF.miles(total)}.`;
    const b = box.querySelector('.st-morebtn'); b.textContent = moreBusy ? 'Cargando…' : `Cargar ${GF.miles(next)} más`; b.setAttribute('aria-busy', String(moreBusy));
  }
  /** The last page came and «Cargar más» went with the keyboard on it: the focus goes to the first card it brought (or the last card), never to <body>. */
  let moreFrom = 0;
  function moreFocus(G) {
    const w = lastWant[Math.min(moreFrom, lastWant.length - 1)], to = w && nodes.get(w[0])?.el; // lastWant: the cards in the gallery's order (the columns shuffle the DOM's)
    (to?.querySelector('.st-thumb, button') || G.querySelector('.st-card .st-thumb'))?.focus();
  }
  function layout(root, force) {
    const sig = lastWant.map(w => w[3] + ':' + w[0] + (w[6] || '')).join(',');
    if (!force && sig === layoutSig) return; layoutSig = sig;
    const days = []; for (const w of lastWant) { let d = days.find(x => x.k === w[3]); if (!d) days.push(d = { k: w[3], at: w[5], n: 0, fallo: 0, curso: 0, list: [] }); d.list.push(w); d.n += w[4]; if (w[6] === 'failed') d.fallo++; else if (w[6]) d.curso++; }
    const out = [];
    for (const d of days) { // V4.2 (audit A23): a heading per day, the day's pictures in rows, in order
      const hd = document.createElement('h3'); hd.className = 'st-day'; hd.innerHTML = `${esc(dayName(d.at))} <span>${d.n ? `${GF.miles(d.n)} ${d.n === 1 ? 'archivo' : 'archivos'}` : ''}${d.curso ? `${d.n ? ' · ' : ''}${d.curso} en curso` : ''}${d.fallo ? `${d.n || d.curso ? ' · ' : ''}${d.fallo} ${d.fallo === 1 ? 'falló' : 'fallaron'}` : ''}</span>`;
      const box = document.createElement('div'); box.className = 'st-muro'; box.replaceChildren(...d.list.map(w => nodes.get(w[0]).el)); out.push(hd, box); // filas justificadas en CSS: cada foto entera, con --r (ancho entre alto)
    }
    root.replaceChildren(...out);
  }
  function relayout() { const root = $('.st-grid > .st-days'); if (root) layout(root); }
  function renderSel() {
    $('.st-selbar').hidden = !(selecting || sel.size); $('.st-seln').textContent = `Elegidas (${GF.miles(sel.size)})`;
    el.classList.toggle('st-selecting', selecting || sel.size > 0); $('.st-selpie').hidden = !tel || $('.st-selbar').hidden;
    { const b = el.querySelector('[data-b="cmp"]'); b.disabled = sel.size < CMP.MIN || sel.size > CMP.MAX; b.title = sel.size > CMP.MAX ? `Se comparan hasta ${CMP.MAX} a la vez` : 'Ver de 2 a 4 imágenes lado a lado; con dos, una cortina para el antes y el después'; } // IMG-14
    el.querySelectorAll(':is(.st-selbar, .st-selpie) :is([data-b="fav"], [data-b="zip"], [data-b="dl"], [data-b="del"], [data-b="lote"], .st-mv)').forEach(b => { b.disabled = !sel.size; });
    const mv = $('.st-mv'); if (mv && document.activeElement !== mv) mv.innerHTML = `<option value="">Mover</option>${folders.map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}<option value="none">Sin carpeta</option><option value="__new">+ Nueva carpeta…</option>`;
    $('.st-picking').hidden = !picking;
    if (picking) $('.st-picking').innerHTML = typeof picking === 'object' ? `${esc(picking.label)}: haz clic en una imagen. <button type="button" data-b="unpick">Cancelar</button>` : `Elige ${picking === 'video' ? 'un video' : 'una imagen'} para «${roleName(picking)}»: haz clic en ella. <button type="button" data-b="unpick">Cancelar</button>`; // banco de presets: { label, take(file) }
    el.classList.toggle('st-pickmode', !!picking);
  }
  /* INF-03: the view asked of the server — the tab, the folder and the search. A new one starts from the first page. */
  const viewKey = () => `${filter}|${folderF}|${q.trim()}`;
  const viewQS = () => `filter=${encodeURIComponent(filter)}&folder=${encodeURIComponent(folderF)}${q.trim() ? '&q=' + encodeURIComponent(q.trim()) : ''}`;
  let loading = null, pendingFull = false;
  async function load({ full = true, upto = null } = {}) { // full: the catalog too (the 20-second refresh only touches the gallery, so an open menu stays open)
    if (loading) { pendingFull ||= full; await loading.catch(() => {}); if (loading) return load({ full, upto }); if (loadedKey === viewKey() && !pendingFull && !upto) return; } // one load at a time: wait, and load again only if something new was asked
    full ||= pendingFull; pendingFull = false; const askedKey = viewKey();
    loading = (async () => {
      try { if (!location.protocol.startsWith('http')) throw new Error('el Estudio trabaja con la oficina real: ábrela con el iniciador (.bat)'); // the demo file has no server to ask (it logged a fetch error)
        const key = viewKey(), same = key === loadedKey;
        // the same view again (the 20-second refresh, a job that ended): as much as was loaded, up to 600, so nothing jumps; a new view: one page
        const n = same ? Math.min(600, Math.max(PAGE, items.length)) : PAGE;
        const j = await api('GET', `/api/media?catalog=1&n=${n}&${viewQS()}${upto ? '&upto=' + encodeURIComponent(upto) : ''}`);
        if (key !== viewKey()) { pendingFull ||= full; return; } // the owner typed or clicked meanwhile: this answer is for another view
        const top = remember(j.items || []), inTop = new Set(top.map(t => t.file)), last = top[top.length - 1];
        const tail = same && last && !upto ? items.filter(x => GF.cmp(x, last) > 0 && !inTop.has(x.file)) : [];
        if (tail.length) { items = [...top, ...tail]; if (!tail.some(x => !jumped.has(x.file))) nextCur = j.next || null; } // deeper than 600: the top is fresh, the rest stays as loaded (and so does its cursor)
        else { items = top; nextCur = j.next || null; if (!same) jumped.clear(); }
        if (j.hit && j.hit.file && !items.some(x => x.file === j.hit.file)) { items.push(remember([j.hit])[0]); jumped.set(j.hit.file, +j.hitAt || 0); } // revisión INF-03: a file further than a page, alone at the end — never the whole gallery down to it
        total = j.total ?? items.length; counts = j.counts || null; loadedKey = key;
        budget = j.budget || null; jobs = j.jobs || []; folders = j.folders || []; loadErr = '';
        depts = ctx.studioDepts && ctx.studioDepts.length ? ctx.studioDepts : listaDeptos().filter(([k]) => (j.departments || []).includes(k)).map(([key, name]) => ({ key, name })); // V4.9
        deptIni = (j.departments || [])[0] || ''; // el que sale elegido la primera vez: el primero de la configuración
        if (folderF !== 'all' && folderF !== 'none' && !folders.some(f => f.id === folderF)) { folderF = 'all'; store.set('folder', 'all'); } // a folder removed elsewhere
        const sig = JSON.stringify((j.models || []).map(m => m.id + (m.on ? 1 : 0)));
        if (full || sig !== catalogSig) { models = j.models || []; engines = j.engines || []; def = j.default || {}; catalogSig = sig; full = true; banco.setModels(models); banco.refrescar(); } // the bank: which presets a model that is on can serve
        if (j.voices) voices = SV.normVoices(j.voices); // V5.0: only when MiniMax is on
      } catch (e) { loadErr = e.message; }
      for (const f of [...sel]) if (!itemOf(f)) sel.delete(f);
      renderHead(); if (full) renderModels(); else if (cur()) estimate(); renderGrid(); watch(); // V4.5: the cost line follows the caps too
      if (full && location.protocol.startsWith('http')) api('GET', '/api/media?kind=audio&n=300').then(j => { audioPool = remember(j.items || []); }).catch(() => {}); // the audios to clone a voice from, wherever they are in the gallery
    })();
    try { await loading; } finally { loading = null; }
    if (askedKey !== viewKey()) return load({ full: false }); // the view changed while this one loaded
  }
  /** INF-03: the next page of this view, after the last one loaded. */
  async function loadMore() {
    if (!nextCur || moreBusy || loading || loadedKey !== viewKey()) return;
    moreBusy = true; const key = loadedKey, cur0 = nextCur; moreFrom = lastWant.length; renderGrid();
    try {
      const j = await api('GET', `/api/media?n=${PAGE}&before=${encodeURIComponent(cur0)}&${viewQS()}`);
      if (key !== viewKey() || cur0 !== nextCur) return;
      const have = new Set(items.map(x => x.file)); items = items.concat(remember(j.items || []).filter(x => !have.has(x.file)));
      if (jumped.size) items.sort(GF.cmp); // a file opened from afar sits at the end: the pages between come before it
      nextCur = j.next || null; total = j.total ?? total; if (j.counts) counts = j.counts; if (j.folders) folders = j.folders;
    } catch (e) { say('No pude cargar más: ' + e.message, true); }
    finally { moreBusy = false; }
    renderGrid();
  }
  /** INF-03: the view changed (a tab, a folder, the search): from its first page. What is loaded stays on screen, filtered here, until it comes. */
  let qT = 0;
  function requery(wait = 0) { clearTimeout(qT); renderGrid(); if (!location.protocol.startsWith('http')) return; qT = setTimeout(() => load({ full: false }), wait); }
  /** INF-03: after a change by hand (a move, the bin, a star), the tabs' and folders' numbers again — over the whole gallery, no page. */
  async function refreshCounts() { try { const j = await api('GET', '/api/media?n=0&' + viewQS()); counts = j.counts || counts; folders = j.folders || folders; total = j.total ?? total; renderGrid(); } catch {} }
  // while something generates, the tiles are refreshed every 2.5 s; when one finishes, the gallery reloads
  let jtimer = null;
  /* IMG-03 (6 Oct 2026): a job seen queued or running here is said ONCE when it ends, whichever refresh brought its end (the
     2.5 s ticks, the 20 s reload, a load after another job). Before, the tick compared with the list it had just read: when a
     reload got there first, the end was never said and the foot kept «En marcha» with the picture already in the gallery. */
  const vivos = new Set();
  function anunciar() {
    const ids = new Set(jobs.map(j => j.id)), fin = jobs.filter(j => vivos.has(j.id) && (j.state === 'done' || j.state === 'failed'));
    for (const id of [...vivos]) if (!ids.has(id)) vivos.delete(id);
    for (const j of jobs) if (j.state === 'queued' || j.state === 'running') vivos.add(j.id);
    if (!fin.length) return false;
    fin.forEach(j => vivos.delete(j.id));
    const ok = fin.filter(j => j.state === 'done'), bad = fin.filter(j => j.state === 'failed');
    const m = AV.terminados({ archivos: ok.reduce((n, j) => n + j.items.length, 0), fallidos: bad.length, error: bad[0]?.error, fallidasVisibles: tileJobs().filter(j => j.state === 'failed').length });
    if (m.texto) say(m.texto, m.malo); // a «Listo» never hides a failed tile still in sight
    marcarNuevos(ok.flatMap(j => j.items || []));
    return true;
  }
  /* IMG-07 (6 Oct 2026): what just came out is the protagonist — marked «Nuevo» for a few seconds and brought into sight in the
     gallery (it lands first, at the top of «Hoy»). The keyboard focus is never moved. */
  function marcarNuevos(files) {
    if (!files.length) return;
    nuevos.clear(); files.forEach(f => nuevos.add(f)); renderGrid();
    requestAnimationFrame(() => {
      const c = el.querySelector('.st-grid .st-card.st-nueva'), G = $('.st-grid');
      if (c && G.offsetParent) { const r = c.getBoundingClientRect(), g = G.getBoundingClientRect(); if (r.top < g.top || r.bottom > g.bottom) c.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    });
    clearTimeout(nuevosT); nuevosT = setTimeout(() => { nuevos.clear(); renderGrid(); }, 8000);
  }
  function watch() {
    anunciar();
    const active = jobs.some(j => j.state === 'queued' || j.state === 'running');
    if (!active || el.hidden) { clearTimeout(jtimer); jtimer = null; return; }
    if (jtimer) return;
    jtimer = setTimeout(async () => {
      jtimer = null;
      try {
        const r = await api('GET', '/api/media/jobs'); jobs = r.jobs; budget = r.budget;
        if (jobs.some(j => vivos.has(j.id) && (j.state === 'done' || j.state === 'failed'))) { await load({ full: false }); anunciar(); renderGrid(); } // the new files come with the reload
        else { renderHead(); if (cur()) estimate(); renderGrid(); }
      } catch {}
      watch();
    }, 2500);
  }

  /* ---------- actions ---------- */
  async function generate(prompts) {
    const m = cur(); if (!m) return say('Elige un modelo.', true);
    if (busy) return; busy = true; $('.st-go').disabled = true;
    const settings = settingsOf(m), mediaNow = Object.fromEntries(Object.entries(media).filter(([, v]) => v.length));
    let ok = 0;
    for (const p of prompts) {
      try { const r = await api('POST', '/api/media/jobs', { prompt: p, n: qty, kind, model: m.id, settings, media: mediaNow, ...(estilo.size && mediaNow.reference ? { estilo: mediaNow.reference.filter(x => estilo.has(x)) } : {}), by: 'you', ...(folders.some(f => f.id === folderF) ? { folder: folderF } : {}) }); jobs.unshift(r.job); budget = r.budget; ok++; }
      catch (e) { if (/key/i.test(e.message)) { keyHelp(m, e.message); break; } say(`No se pudo${prompts.length > 1 ? ` (${ok + 1} de ${prompts.length})` : ''}: ${e.message}`, true); if (/tope|presupuesto/.test(e.message)) break; }
    }
    if (ok) { say(`${ok === 1 ? 'En marcha' : `${ok} trabajos en marcha`}: ${kind === 'video' ? 'un video tarda unos minutos; ' : kind === 'music' ? 'una canción tarda uno o dos minutos; ' : ''}aparece en la galería al terminar. Puedes seguir.`); if (phone()) showPane('gal'); } // on a phone, the new tile is what to look at
    busy = false; $('.st-go').disabled = false;
    renderHead(); estimate(); renderGrid(); watch();
  }
  function keyHelp(m, message) { // V4.2 (audit A38): what to do, step by step, and a way to keep going now
    const eng = engines.find(x => x.id === m.engine) || {}, K = $('.st-keyhelp');
    const test = models.find(x => x.kind === kind && x.engine === 'prueba' && x.on);
    K.innerHTML = `<b>${esc(m.name)} necesita su key de ${esc(eng.name || m.engineName || 'su servicio')}.</b>
      <ol><li>Crea la key en ${eng.site ? `<code>${esc(eng.site)}</code>` : 'la web del servicio'} y ponle un límite de gasto.</li>
      ${NB() ? `<li>${esc(eng.how || 'Guárdala como secreto del repositorio en GitHub y vuelve a desplegar.')}</li></ol>` : `<li>Guárdala en Windows: abre una ventana de comandos y pega ${eng.how ? `<code>${esc(eng.how)}</code>` : 'el comando de «Motores»'}.</li>
      <li>Cierra la oficina y ábrela con el iniciador.</li></ol>`}
      <div class="st-kh-row">${test ? `<button type="button" data-kh="test" class="pri">Usar ${esc(test.name)} mientras tanto</button>` : ''}<button type="button" data-kh="engs">Ver los motores</button><button type="button" data-kh="x">Cerrar</button></div>`;
    K.hidden = false; K.dataset.test = test ? test.id : ''; say('');
    K.querySelector('button')?.focus({ preventScroll: true });
    if (!test && message) say(message, true);
  }
  // V4.2 (audit A42): every job of the last week — done, failed, cancelled — with its reason, not only the last three days' tiles
  let histFrom = null;
  function openHist() {
    const H = $('.st-hist'), ok = { done: 'Hecho', failed: 'No se pudo', queued: 'En cola', running: 'Generando' };
    const rows = jobs.slice().sort((a, b) => (b.doneAt || b.at) - (a.doneAt || a.at));
    H.innerHTML = `<div class="st-hbox"><div class="st-hhead"><h2 id="stHistT">Historial de trabajos</h2><span class="sp"></span><button type="button" class="st-hx" aria-label="Cerrar">${svg('x')}</button></div>
      <p class="st-hsub">La última semana: ${rows.length} ${rows.length === 1 ? 'trabajo' : 'trabajos'}. Los archivos siguen en la galería aunque el trabajo salga de aquí.</p>
      <ol class="st-hlist">${rows.map(j => { const cancel = j.state === 'failed' && /Cancelado por ti/.test(j.error || ''); return `<li class="${cancel ? 'cancel' : j.state}"><b>${cancel ? 'Cancelado' : ok[j.state] || j.state}</b><span class="st-hp">${esc(j.prompt || '(sin texto)')}</span><span class="st-hm">${esc(j.modelName || j.model)} · ${esc(who(j))} · ${esc(when(j.doneAt || j.at))}${j.items && j.items.length ? ` · ${SV.countOf(j.kind, j.items.length)}` : ''}${j.cost ? ` · US$${j.cost}` : ''}</span>${j.state === 'failed' && !cancel ? `<span class="st-hr">${esc(j.error || '')}</span>` : ''}</li>`; }).join('') || '<li>Todavía no hay trabajos.</li>'}</ol></div>`;
    histFrom = document.activeElement; H.hidden = false; modal.open(H); H.querySelector('.st-hx').focus();
    H.onclick = e => { if (e.target === H || e.target.closest('.st-hx')) closeHist(); };
  }
  // V4.4 (25 Sep 2026): the Estudio's bin, where «Mover a la papelera» sends a file — 30 days to bring it back, then it goes.
  // It used to be reachable only from the 8-second DESHACER after throwing something away.
  let binFrom = null, binItems = [];
  async function openBin() {
    const B = $('.st-binov');
    const draw = msg => {
      B.innerHTML = `<div class="st-hbox"><div class="st-hhead"><h2 id="stBinT">Papelera</h2><span class="sp"></span>${binItems.length ? '<button type="button" class="st-binall">Vaciar la papelera</button>' : ''}<button type="button" class="st-hx" aria-label="Cerrar">${svg('x')}</button></div>
        <p class="st-hsub">${binItems.length ? `${binItems.length} ${binItems.length === 1 ? 'archivo' : 'archivos'}. Cada uno se borra solo a los 30 días de tirarlo; hasta entonces vuelve a la galería con «Recuperar».` : 'Vacía. Lo que mandes a la papelera queda aquí 30 días.'}</p>
        <div class="st-bmsg" role="status" aria-live="polite">${msg ? esc(msg) : ''}</div>
        <ul class="st-blist">${binItems.map((b, i) => `<li><span class="st-bthumb">${b.kind === 'video' ? `<video src="/api/media/trash/file?n=${encodeURIComponent(b.name)}" muted preload="metadata" playsinline></video>` : `<img src="/api/media/trash/file?n=${encodeURIComponent(b.name)}" alt="" loading="lazy">`}</span>
          <span class="st-binfo"><span class="st-bp">${esc(b.prompt)}</span><span class="st-hm">${b.upload ? 'subida por ti' : esc(b.modelName || '')}${b.at ? ' · creada ' + esc(when(b.at)) : ''} · se borra en ${b.daysLeft} ${b.daysLeft === 1 ? 'día' : 'días'}</span>
          <span class="st-bacts"><button type="button" data-bin="back" data-i="${i}">Recuperar</button><button type="button" data-bin="gone" data-i="${i}" class="warn">Borrar para siempre</button></span></span></li>`).join('')}</ul></div>`;
    };
    binFrom = binFrom || document.activeElement; B.hidden = false; modal.open(B);
    try { const r = await api('GET', '/api/media/trash'); binItems = r.items || []; draw(); } catch (e) { binItems = []; draw('No pude abrir la papelera: ' + e.message); }
    B.querySelector('.st-hx').focus();
    B.onclick = async e => {
      if (e.target === B || e.target.closest('.st-hx')) return closeBin();
      if (e.target.closest('.st-binall')) {
        const btn = e.target.closest('.st-binall'); if (btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = `¿Borrar los ${binItems.length} para siempre? Pulsa otra vez`; return; }
        try { const van = binItems; btn.disabled = true; btn.textContent = 'Borrando…'; await vaciarTodo(() => api('POST', '/api/media/trash/purge', { all: true })); soltarCopia(van); binItems = []; draw('Papelera vacía.'); B.querySelector('.st-hx').focus(); } catch (err) { try { binItems = (await api('GET', '/api/media/trash')).items || []; } catch {} draw('No se pudo: ' + err.message); }
        return;
      }
      const b = e.target.closest('[data-bin]'); if (!b) return; const it = binItems[+b.dataset.i]; if (!it) return;
      if (b.dataset.bin === 'gone' && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '¿Seguro? Pulsa otra vez'; return; } // a second click: this one does not come back
      try {
        if (b.dataset.bin === 'back') { await api('POST', '/api/media/restore', { id: it.id, bin: it.bin }); await load({ full: false }); }
        else { await api('POST', '/api/media/trash/purge', { bin: it.bin }); soltarCopia([it]); }
        binItems = binItems.filter(x => x !== it); draw(b.dataset.bin === 'back' ? 'Recuperada: ya está en la galería.' : 'Borrada para siempre.');
        (B.querySelector('[data-bin]') || B.querySelector('.st-hx')).focus();
      } catch (err) { draw(b.dataset.bin === 'back' ? 'No se pudo recuperar: ' + err.message : 'No se pudo borrar: ' + err.message); }
    };
  }
  function closeBin() { const B = $('.st-binov'); if (B.hidden) return; B.hidden = true; B.innerHTML = ''; modal.close(B); if (binFrom && document.contains(binFrom)) binFrom.focus({ preventScroll: true }); binFrom = null; }
  let engFrom = null;
  function openEngs() { const E = $('.st-engov'); renderHead(); engFrom = document.activeElement; E.hidden = false; modal.open(E); E.querySelector('.st-hx').focus(); E.onclick = e => { if (e.target === E || e.target.closest('.st-hx')) closeEngs(); }; }
  function closeEngs() { const E = $('.st-engov'); if (E.hidden) return; E.hidden = true; modal.close(E); if (engFrom && document.contains(engFrom)) engFrom.focus({ preventScroll: true }); }
  /* IMG-14 (6 Oct 2026): Comparar. Two pictures: one over the other with a curtain (drag it, or ← → Inicio Fin on its handle); three or four: a grid. */
  let cmpFrom = null;
  function comparar(list, titulo) {
    const r = CMP.queComparar(list); if (r.error) return say(r.error, true);
    const C = $('.st-cmpov'), two = r.items.length === 2, [a, b] = r.items;
    const lab = it => esc(it.upload ? 'Subida por ti' : it.modelName || it.model || '');
    cmpFrom = document.activeElement;
    C.innerHTML = `<div class="st-hbox st-cmpbox"><div class="st-hhead"><h2 id="stCmpT">${esc(titulo || `Comparar ${r.items.length} imágenes`)}</h2><span class="sp"></span><button type="button" class="st-hx" aria-label="Cerrar" title="Cerrar (Esc)">${svg('x')}</button></div>
      ${two ? `<div class="st-cmpab" style="--p:50%"><img src="${src(a)}" alt="Antes: ${esc(short(a.prompt))}"><img class="st-cmpdes" src="${src(b)}" alt="Después: ${esc(short(b.prompt))}"><div class="st-cmpbar" role="slider" tabindex="0" aria-label="Cortina: a la izquierda la primera, a la derecha la segunda" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="la cortina en el medio"><span aria-hidden="true">‹ ›</span></div></div>
      <p class="st-cmpcap"><span><b>Antes</b> · ${lab(a)} · ${esc(short(a.prompt))}</span><span><b>Después</b> · ${lab(b)} · ${esc(short(b.prompt))}</span></p>`
      : `<div class="st-cmpgrid" data-n="${r.items.length}">${r.items.map(it => `<figure><img src="${src(it)}" alt="${esc(short(it.prompt))}"><figcaption><b>${lab(it)}</b> ${esc(short(it.prompt))}</figcaption></figure>`).join('')}</div>`}</div>`;
    C.hidden = false; modal.open(C); (C.querySelector('.st-cmpbar') || C.querySelector('.st-hx')).focus();
    const ab = C.querySelector('.st-cmpab'), bar = C.querySelector('.st-cmpbar');
    const poner = p => { ab.style.setProperty('--p', p + '%'); bar.setAttribute('aria-valuenow', Math.round(p)); bar.setAttribute('aria-valuetext', p <= 0 ? 'toda la segunda' : p >= 100 ? 'toda la primera' : `${Math.round(p)} % de la primera`); };
    if (ab) {
      const desde = e => { const r_ = ab.getBoundingClientRect(); poner(Math.max(0, Math.min(100, (e.clientX - r_.left) / r_.width * 100))); };
      ab.onpointerdown = e => { ab.setPointerCapture?.(e.pointerId); desde(e); ab.onpointermove = desde; };
      ab.onpointerup = ab.onpointercancel = () => { ab.onpointermove = null; };
      bar.onkeydown = e => { const p = CMP.cortina(parseFloat(ab.style.getPropertyValue('--p')), e.key); if (p === null) return; e.preventDefault(); e.stopPropagation(); poner(p); };
    }
    C.onclick = e => { if (e.target === C || e.target.closest('.st-hx')) closeCmp(); };
  }
  function closeCmp() { const C = $('.st-cmpov'); if (!C || C.hidden) return; C.hidden = true; C.innerHTML = ''; modal.close(C); if (cmpFrom && document.contains(cmpFrom)) cmpFrom.focus({ preventScroll: true }); cmpFrom = null; }
  /* La línea del título (28 dic 2026): los menús Filtrar, Carpetas y Más, y los chips de lo que está puesto. */
  const comoFicha = j => ({ by: j.by, wanted: j.kind, kind: j.kind === 'music' ? 'audio' : j.kind || 'image', modelName: (models.find(m => m.id === j.model) || {}).name || j.model });
  let cuentasL = null;
  function pintarLinea(cnt) {
    if (cnt) cuentasL = cnt;
    const l = LN.puestos({ filtro: filter, carpeta: folderF, q, carpetas: folders }), c = $('.st-chips'), h = l.map(x => `<button type="button" class="st-chipf" data-quita="${x.que}" data-v="${esc(x.valor)}" aria-label="Quitar: ${esc(x.texto)}"><span>${esc(x.texto)}</span>${svg('x')}</button>`).join('');
    if (c._h !== h) { c._h = h; c.innerHTML = h; }
    const p = $('.st-pfiltrar'); if (!p.hidden) { const en = p.contains(document.activeElement) ? document.activeElement.dataset.filtro : null, nh = LN.filtrarHTML(filter, cuentasL, { esc, check: svg('check') }); if (p._h !== nh) { p._h = nh; p.innerHTML = nh; if (en) (p.querySelector(`[data-filtro="${CSS.escape(en)}"]`) || p.querySelector('button'))?.focus(); } }
  }
  function abrirPop(cual, { foco = true } = {}) {
    const b = el.querySelector(`[data-pop="${CSS.escape(cual)}"]`), p = b && b.nextElementSibling; if (!p) return; const era = !p.hidden; cerrarMas(false); if (era) return;
    p.hidden = false; b.setAttribute('aria-expanded', 'true'); if (cual === 'filtrar') { p._h = null; pintarLinea(); } if (cual === 'plantillas') pintarPlantillas();
    colocar(b, p); if (foco) (p.querySelector('[aria-checked="true"]:not([disabled])') || p.querySelector('button:not([disabled])'))?.focus({ preventScroll: true });
  }
  /** Los menús de «Crear» salen fuera de su columna (que se desplaza y los cortaría): fijos junto a su botón, sin pasarse de la ventana. */
  function colocar(b, p) {
    if (!b.closest('.st-gen')) return; p.style.cssText = ''; if (phone() && !tel) return;
    const r = b.getBoundingClientRect(), H = innerHeight, W = innerWidth, abajo = H - r.bottom - 16, arriba = r.top - 16, h = p.scrollHeight, sube = abajo < Math.min(h, 260) && arriba > abajo;
    p.style.position = 'fixed'; p.style.maxHeight = Math.max(160, Math.min(560, sube ? arriba : abajo)) + 'px'; p.style.right = 'auto';
    p.style.left = Math.max(8, Math.min(r.left, W - p.offsetWidth - 8)) + 'px';
    if (sube) { p.style.top = 'auto'; p.style.bottom = (H - r.top + 6) + 'px'; } else { p.style.bottom = 'auto'; p.style.top = (r.bottom + 6) + 'px'; }
  }
  function cerrarMas(foco) { const p = el.querySelector('.st-popw > .st-pop:not([hidden])'); if (!p) return false; p.hidden = true; p.style.cssText = ''; const b = p.previousElementSibling; b.setAttribute('aria-expanded', 'false'); if (foco) b.focus(); return true; }
  function closeHist() { const H = $('.st-hist'); if (H.hidden) return; H.hidden = true; H.innerHTML = ''; modal.close(H); if (histFrom && document.contains(histFrom)) histFrom.focus({ preventScroll: true }); }
  /* ---------- V5.0 (30 Sep 2026, the owner: «toda la plataforma MiniMax»): the Voces panel. Rebuilt on 1 Oct 2026 (the owner: «el panel
     de la clonación de voz tiene que verse más intuitivo»; audit EST-01…EST-22) as three screens:
       home   — two big choices («Clonar mi voz», «Diseñar una voz con palabras») and «Tus voces» below;
       clone  — a guided flow: 1 Graba o sube (a script to read, a level meter that warns) · 2 Escúchalo (length, quality) ·
                3 Ponle nombre y clona (the price, the consent box; the id is made by the office, editable in «Más opciones») ·
                and the result: hear the original and the clone, try a sentence, «Usar en un audio»;
       design — describe it, hear its sample, «Quedármela» or «Borrarla».
     A recording never vanishes on a stray click: while it records, the backdrop does nothing and Esc or ✕ ask first. A take stays
     in memory (also when the panel closes) until it is cloned or saved: only what is cloned lands in the gallery («Grabaciones de voz»).
     The pure parts (prices, script, meter, id, what is missing, advice per error) live in src/studio-clonar.js, with tests.
     Routes: /api/voces (GET), /design, /clone, DELETE /<id>; «Probar esta voz» is an ordinary voice job (/api/media/jobs). ---------- */
  const freshVoc = () => ({ off: null, del: null, design: null, busy: false, screen: 'home', step: 1, take: null, rec: null, ask: false, name: 'Mi voz', id: '', idTouched: false, consent: false, result: null, script: 0, improv: false, err: '', trying: false, tried: null });
  let vocFrom = null, vocFromSel = '', vocState = freshVoc();
  const vocApi = async (method, url, body) => { const r = await fetch(url, body === undefined ? { method } : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, j }; };
  const ID_RULE = 'La oficina lo inventa. Si lo cambias: 8 a 256 caracteres, empieza por letra; solo letras sin tilde, números, - y _.';
  const TRY_TEXT = 'Hola, esta es mi voz clonada. ¿Suena como yo?';
  function vocOffHTML(off) {
    return `<div class="st-voff" role="note"><p><b>${esc(off.why || 'Las voces usan MiniMax, que aún no está activado en esta oficina.')}</b></p>
      <ol><li>Crea la key en <code>platform.minimax.io</code> (API Keys) y ponle un límite de gasto.</li>${NB() ? `<li>${esc(off.how || 'Guarda MINIMAX_API_KEY como secreto del repositorio en GitHub y vuelve a desplegar.')}</li>` : `<li>Abre una ventana de comandos y pega <code>${esc(off.how || 'setx MINIMAX_API_KEY "tu-key"')}</code>.</li><li>Cierra la oficina y ábrela con el iniciador.</li>`}</ol>
      <p>Con la key puesta, aquí clonas tu voz grabándola o subiendo un audio, diseñas una voz con palabras y eliges la voz de cada audio.</p></div>`;
  }
  function vocRowHTML(v) {
    const nm = esc(v.name || v.voiceId);
    return `<li data-vid="${esc(v.voiceId)}"><div class="st-vtop"><b class="st-vname">${nm}</b><span class="st-vk">${SV.voiceKind(v)}</span>${v.at ? `<span class="st-vwhen">${esc(when(v.at))}</span>` : ''}</div>
      ${v.pinned ? '' : `<p class="st-vexp">MiniMax la borra el ${esc(VC.expiresOn(v.at))} si nadie la usa. <button type="button" data-vo="try-row" aria-label="Probar ${nm} ahora: así MiniMax la conserva">Probarla ahora</button></p>`}
      ${/^https:\/\//.test(v.demoAudio || '') ? `<audio controls preload="none" src="${esc(v.demoAudio)}" aria-label="Muestra de ${nm}"></audio>` : ''}
      <div class="st-vrowres" role="status" aria-live="polite"></div>
      ${vocState.del === v.voiceId ? `<div class="st-vconf" role="group" aria-label="Confirmar el borrado"><span>¿Borrar «${nm}»? MiniMax la olvida y no vuelve.</span><button type="button" data-vo="del-yes" class="warn">Sí, borrar</button><button type="button" data-vo="del-no">No</button></div>`
        : `<div class="st-vacts"><button type="button" data-vo="use" aria-label="Usar la voz ${nm} en un audio">${svg('mic')} Usar en un audio</button>
          <details class="st-vmore"><summary aria-label="Más de ${nm}">${svg('dots')}</summary><div class="st-vmorebox"><span class="st-vidc">Id: <code>${esc(v.voiceId)}</code></span><button type="button" data-vo="copy" aria-label="Copiar el id de ${nm}">Copiar id</button><button type="button" data-vo="del" class="warn" aria-label="Borrar la voz ${nm}">${svg('trash')} Borrar</button></div></details></div>`}</li>`;
  }
  const vq = s => $('.st-vocov ' + s);
  function paintVList() {
    const L = vq('.st-vlist'); if (!L) return;
    L.innerHTML = voices.mine.length ? voices.mine.map(vocRowHTML).join('') : '<li class="st-vempty">Todavía no tienes voces propias. Clona la tuya o diseña una arriba.</li>';
    const n = vq('.st-vn'); if (n) n.textContent = voices.mine.length ? `(${voices.mine.length})` : '';
  }
  function vsay(where, text, bad) { const m = vq(where); if (m) { m.textContent = text; m.classList.toggle('bad', !!bad); } }
  /* The audio: recorded here or uploaded as it is. The browser records WebM, which MiniMax does not take: a recording, and a file MiniMax
     would refuse (another format, over 20 MB, over 5 minutes), becomes a 24 kHz mono WAV of at most 5:00 (src/studio-voz.js). */
  const vcaOptions = audios => audios.length ? `<option value="">Elegir un audio de la galería…</option>${audios.map(a => `<option value="${esc(a.file)}">${esc(short(a.prompt))} · ${esc(when(a.at))}</option>`).join('')}` : '';
  async function decodeAudio(buf) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('este navegador no lee audio'); const ac = new AC(); try { return await ac.decodeAudioData(buf); } finally { try { ac.close(); } catch {} } }
  function wavOf(ab) { const ch = Array.from({ length: ab.numberOfChannels }, (_, i) => ab.getChannelData(i)); return new Blob([SV.encodeWav(SV.resample(SV.toMono(ch, ab.sampleRate), ab.sampleRate, SV.CLONE.rate), SV.CLONE.rate)], { type: 'audio/wav' }); }
  const dataURL = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(new Error('no pude leer el audio')); fr.readAsDataURL(blob); });
  async function voiceFolder() {
    const have = folders.find(f => f.name === 'Grabaciones de voz'); if (have) return have.id;
    const r = await vocApi('POST', '/api/media/folders', { name: 'Grabaciones de voz' }).catch(() => null);
    if (r && r.ok && r.j.folder) { folders = r.j.folders || [...folders, r.j.folder]; return r.j.folder.id; }
    return null; // no folder is no reason to lose the recording
  }
  function dropTake() { const t = vocState.take; if (t && t.url && t.blob) { try { URL.revokeObjectURL(t.url); } catch {} } vocState.take = null; }
  function setTake(t) { dropTake(); vocState.take = t; vocState.err = ''; vocState.step = 2; drawVoices(); focusStep(); }
  /** The take into the gallery (only when it is cloned, or the owner asks): → its gallery file. */
  async function saveTake() {
    const t = vocState.take; if (!t) throw new Error('no hay audio');
    if (t.file) return t.file;
    const fid = await voiceFolder(), data = await dataURL(t.blob);
    const r = await vocApi('POST', '/api/media/upload', { name: t.name, data, ...(fid ? { folder: fid } : {}) }).catch(() => null);
    if (!r || !r.ok || !r.j.item) throw new Error(r ? r.j.error || r.status : 'sin conexión con la oficina');
    items.unshift(r.j.item); remember([r.j.item]); renderGrid(); t.file = r.j.item.file;
    return t.file;
  }
  function step1Err(text) { vocState.err = text; const e = vq('.st-verr'); if (e) { e.textContent = text; e.hidden = !text; } }
  async function pickCloneFile(f) {
    if (!f) return;
    if (f.size > 200 * 1024 * 1024) return step1Err(`«${f.name}» pasa de 200 MB: sube un fragmento más corto.`);
    step1Err(''); vsay('.st-vbusy', `Leyendo «${f.name}»…`);
    let ab = null; try { ab = await decodeAudio(await f.arrayBuffer()); } catch {}
    vsay('.st-vbusy', '');
    if (!ab) { const err = SV.checkCloneFile(f); if (err) return step1Err(`«${f.name}»: no pude leerlo aquí y ${err.charAt(0).toLowerCase() + err.slice(1)}`); return setTake({ blob: f, url: URL.createObjectURL(f), name: f.name, seconds: null, source: 'file' }); }
    if (ab.duration < SV.CLONE.minS) return step1Err(VC.lengthLine(ab.duration).text);
    if (SV.fitsAsIs(f, ab.duration)) return setTake({ blob: f, url: URL.createObjectURL(f), name: f.name, seconds: ab.duration, source: 'file' });
    const w = wavOf(ab); setTake({ blob: w, url: URL.createObjectURL(w), name: f.name.replace(/\.[^.]+$/, '') + '.wav', seconds: Math.min(ab.duration, SV.CLONE.maxS), cut: ab.duration > SV.CLONE.maxS, source: 'file' });
  }
  async function pickGalleryAudio(file) {
    const it = itemOf(file); if (!it) return;
    step1Err(''); vsay('.st-vbusy', 'Midiendo el audio…');
    let secs = null; try { secs = (await decodeAudio(await (await fetch(src(it))).arrayBuffer())).duration; } catch {}
    vsay('.st-vbusy', '');
    if (secs != null && secs < SV.CLONE.minS) return step1Err(VC.lengthLine(secs).text);
    if (secs != null && secs > SV.CLONE.maxS) return step1Err(`Ese audio dura ${SV.clock(secs)}: MiniMax toma hasta ${SV.clock(SV.CLONE.maxS)}. Súbelo con «Importar un audio» y la oficina lo recorta sola.`);
    setTake({ file, url: src(it), name: it.prompt || file, seconds: secs, source: 'gallery' });
  }
  /* ---- the recorder: the script to read, the level in dBFS (silence · low · ok · clip), the clock, an announcement every 30 s ---- */
  async function recStart() {
    if (!window.isSecureContext) return step1Err('El micrófono solo funciona con la oficina abierta en esta misma computadora (http://localhost:4520). Desde otro equipo, sube el audio.');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return step1Err('Este navegador no deja grabar aquí: usa Chrome o Edge, o sube un audio.');
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { return step1Err(e && e.name === 'NotAllowedError' ? 'No hay permiso para el micrófono: actívalo en el candado de la barra de direcciones y vuelve a pulsar Grabar.' : 'No encontré un micrófono' + (e && e.message ? ': ' + e.message : '.')); }
    if ($('.st-vocov').hidden) { stream.getTracks().forEach(t => t.stop()); return; }
    const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an);
    const mr = new MediaRecorder(stream), R = vocState.rec = { mr, stream, ac, chunks: [], t0: Date.now(), timer: 0, stats: VC.newStats(), said: 0 }, wave = new Uint8Array(an.fftSize);
    mr.ondataavailable = e => { if (e.data && e.data.size) R.chunks.push(e.data); };
    mr.onstop = () => recDone(R);
    mr.start(1000);
    step1Err(''); drawVoices(); vq('[data-vo="rec-stop"]')?.focus();
    const tick = () => {
      if (vocState.rec !== R) return;
      const s = (Date.now() - R.t0) / 1000; an.getByteTimeDomainData(wave);
      const lvl = VC.frameLevel(wave), z = VC.addFrame(R.stats, lvl), zone = VC.levelZone(lvl);
      const bar = vq('.st-vlvl'); if (bar) { bar.dataset.zone = z; bar.querySelector('i').style.width = VC.meterPct(lvl.db) + '%'; }
      const zl = vq('.st-vzone'); if (zl && zl.textContent !== zone.label) { zl.textContent = zone.label; zl.dataset.zone = z; }
      const t = vq('.st-vrect'); if (t) t.textContent = `${SV.clock(s)} de ${SV.clock(SV.CLONE.maxS)} · ${s < SV.CLONE.minS ? `mínimo ${SV.CLONE.minS} s` : `quedan ${SV.clock(SV.CLONE.maxS - s)}`}`;
      const a = VC.announce(s, R.said); if (a) { R.said = a.at; vsay('.st-vann', a.text); }
      if (s >= SV.CLONE.maxS) recStop();
    };
    R.timer = setInterval(tick, 200); tick();
  }
  function recStop(discard) {
    const R = vocState.rec; if (!R) return; vocState.rec = null; vocState.ask = false; R.discard = !!discard; clearInterval(R.timer);
    try { if (R.mr.state !== 'inactive') R.mr.stop(); } catch {} R.stream.getTracks().forEach(t => t.stop()); try { R.ac.close(); } catch {}
    R.seconds = (Date.now() - R.t0) / 1000;
    if (!$('.st-vocov').hidden) { drawVoices(); if (!discard) vsay('.st-vbusy', 'Preparando la grabación…'); const f = vq(discard ? '[data-vo="rec"]' : '.st-vstepbody'); if (f) f.focus(); }
  }
  async function recDone(R) {
    if (R.discard) return;
    try {
      const ab = await decodeAudio(await new Blob(R.chunks, { type: R.mr.mimeType || 'audio/webm' }).arrayBuffer());
      if (ab.duration < SV.CLONE.minS) { if (!$('.st-vocov').hidden) { vsay('.st-vbusy', ''); step1Err(`Grabaste ${SV.clock(ab.duration)}: hacen falta al menos ${SV.CLONE.minS} segundos. Graba otra vez, un poco más.`); vq('[data-vo="rec"]')?.focus(); } return; }
      const name = 'Grabación de voz ' + new Date().toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '.wav', w = wavOf(ab);
      const t = { blob: w, url: URL.createObjectURL(w), name, seconds: Math.min(ab.duration, SV.CLONE.maxS), source: 'rec', verdict: VC.takeVerdict(R.stats) };
      if ($('.st-vocov').hidden) { dropTake(); vocState.take = t; vocState.step = 2; return; } // closed meanwhile: kept for when it opens again
      setTake(t);
    } catch (e) { if (!$('.st-vocov').hidden) { vsay('.st-vbusy', ''); step1Err('No pude preparar la grabación: ' + e.message); } }
  }
  /* ---- the screens ---- */
  const budgetLine = () => { if (!budget) return ''; const room = moneyLeft(); return `Hoy llevas ${VC.usd(budget.cost)}${budget.dailyBudget ? ` de ${VC.usd(budget.dailyBudget)}` : ''}${room == null ? '' : ` · te quedan ${VC.usd(room)}`}.`; };
  function homeHTML() {
    return `<p class="st-hsub">Una voz propia lee tus anuncios, reels y audios con tu tono. Elige cómo crearla:</p>
      <div class="st-vchoose">
        <button type="button" class="st-vcard" data-vo="go-clone">${svg('mic')}<span><b>Clonar mi voz</b><small>Graba 1 a 2 minutos o sube un audio · ${VC.usd(VC.PRICE.clone)}</small>${VC.pendingLine(vocState) ? `<small class="st-vpend">${esc(VC.pendingLine(vocState))}</small>` : ''}</span></button>
        <button type="button" class="st-vcard" data-vo="go-design">${svg('spark')}<span><b>Diseñar una voz con palabras</b><small>Describe cómo suena y escucha una muestra · ~${VC.usd(VC.PRICE.design)}</small></span></button>
      </div>
      <h3 class="st-vh3">Tus voces <span class="st-vn"></span></h3>
      <ul class="st-vlist"></ul>`;
  }
  function progressHTML() {
    const s = vocState.step === 'done' ? 4 : vocState.step;
    return `<ol class="st-vsteps" aria-label="Pasos para clonar">${VC.STEPS.map((t, i) => `<li class="${i + 1 < s ? 'done' : i + 1 === s ? 'now' : ''}"${i + 1 === s ? ' aria-current="step"' : ''}><b>${i + 1 < s ? '✓' : i + 1}</b><span>${t}</span></li>`).join('')}</ol>`;
  }
  function step1HTML() {
    const R = vocState.rec, audios = SV.cloneable([...items, ...audioPool.filter(a => !items.some(x => x.file === a.file) && !gone.has(a.file))]); // INF-03: every audio of the gallery, not only the loaded pages
    if (R) return `<div class="st-vreading">
        ${vocState.improv ? '<p class="st-vimprov">Improvisa: cuenta qué hace tu negocio, cómo atiendes a un cliente, una anécdota. Con preguntas, cifras y algún «¡qué bueno!».</p>' : `<div class="st-vscript" role="region" tabindex="0" aria-label="Guion para leer en voz alta">${esc(VC.scriptAt(vocState.script)).split('\n').map(p => `<p>${p}</p>`).join('')}</div>`}
        <div class="st-vscrrow"><button type="button" data-vo="script-next">Otro texto</button><button type="button" data-vo="improv" aria-pressed="${vocState.improv}">${vocState.improv ? 'Mostrar un texto' : 'Prefiero improvisar'}</button></div>
        <div class="st-vmeter"><span class="st-vdot" aria-hidden="true"></span><span class="st-vrect"></span><span class="st-vlvl" aria-hidden="true" data-zone="silence"><i></i></span><span class="st-vzone" data-zone="silence">…</span></div>
        <p class="vh st-vann" role="status" aria-live="polite"></p>
        ${vocState.ask ? `<div class="st-vconf st-vask" role="alertdialog" aria-labelledby="stVaskT"><span id="stVaskT">¿Parar y guardar lo grabado (${SV.clock((Date.now() - R.t0) / 1000)}) o descartarlo?</span><button type="button" class="pri" data-vo="ask-keep">Guardar</button><button type="button" data-vo="ask-drop" class="warn">Descartar</button><button type="button" data-vo="ask-no">Seguir grabando</button></div>`
          : `<div class="st-edrow"><button type="button" class="pri st-vrecbtn on" data-vo="rec-stop">■ Parar</button></div>`}</div>`;
    return `<p class="st-vtip">${VC.TIP}</p>
      <div class="st-vsrcs">
        <button type="button" class="pri st-vrecbtn" data-vo="rec">● Grabar con el micrófono</button>
        <p class="st-vrechelp">Te damos un texto para leer en voz alta. Se para sola a los ${SV.clock(SV.CLONE.maxS)}.</p>
        <div class="st-valt"><span class="st-vor">o usa un audio que ya tengas:</span>
          <button type="button" data-vo="pick">${svg('up')} Importar un audio…</button>
          ${audios.length ? `<label class="vh" for="stVcA">De la galería</label><select id="stVcA" class="st-vca">${vcaOptions(audios)}</select>` : ''}</div>
        <input type="file" class="st-vcf" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.webm" hidden>
      </div>
      <p class="st-vbusy" role="status" aria-live="polite"></p>
      <p class="st-verr" role="alert"${vocState.err ? '' : ' hidden'}>${esc(vocState.err)}</p>`;
  }
  function step2HTML() {
    const t = vocState.take, L = t.seconds == null ? null : VC.lengthLine(t.seconds, t.cut);
    return `<p class="st-vtake">«${esc(t.name)}»${t.source === 'gallery' ? ' · de la galería' : ''}</p>
      <audio class="st-vprev" controls preload="metadata" src="${esc(t.url)}" aria-label="Escuchar el audio para clonar"></audio>
      <ul class="st-vchecks">
        ${L ? `<li class="${L.level}">${esc(L.text)}</li>` : '<li class="short">No pude medir su duración aquí; MiniMax la revisará al clonar (de 10 s a 5:00).</li>'}
        ${t.verdict ? `<li class="${t.verdict.level === 'good' ? 'good' : 'short'}">${esc(t.verdict.text)}</li>` : ''}
        <li>Escúchalo: ¿se oye solo tu voz, clara y sin música?</li></ul>
      <div class="st-edrow"><button type="button" data-vo="redo">${t.source === 'rec' ? '● Grabar otra vez' : 'Elegir otro audio'}</button>${t.file ? '' : '<button type="button" data-vo="keep-take">Guardar en la galería</button>'}<span class="sp"></span><button type="button" class="pri" data-vo="next" ${L && !L.ok ? 'disabled aria-disabled="true"' : ''}>Suena bien: seguir</button></div>
      <p class="st-vbusy" role="status" aria-live="polite"></p>`;
  }
  function step3HTML() {
    return `<label class="st-plab" for="stVcN">Nombre de la voz</label><input id="stVcN" class="st-vcn" maxlength="60" value="${esc(vocState.name)}" placeholder="Ej.: Mi voz" autocomplete="off">
      <label class="st-vconsent"><input type="checkbox" class="st-vok"${vocState.consent ? ' checked' : ''}><span>${VC.CONSENT}</span></label>
      <details class="st-vadv"><summary>Más opciones</summary>
        <label class="st-plab" for="stVcI">Id de la voz en MiniMax</label><input id="stVcI" class="st-vci" maxlength="256" autocomplete="off" spellcheck="false" aria-describedby="stVcH" value="${esc(vocState.id)}">
        <p class="st-vhint" id="stVcH">${ID_RULE}</p></details>
      <p class="st-vprice"><b>Clonar cuesta ${VC.usd(VC.PRICE.clone)}</b>, una sola vez (MiniMax lo cobra al crearla). ${esc(budgetLine())}</p>
      <p class="st-vverif">${VC.VERIFIED} <a href="${VC.VERIFY_URL}" target="_blank" rel="noopener">Cómo verificarla</a></p>
      <div class="st-edrow"><button type="button" data-vo="back">Atrás</button><span class="sp"></span><span class="st-vmiss" id="stVmiss" aria-live="polite"></span><button type="button" class="pri" data-vo="clone" aria-describedby="stVmiss">Clonar la voz · ${VC.usd(VC.PRICE.clone)}</button></div>
      <div class="st-vcres" role="status" aria-live="polite"></div>`;
  }
  function doneHTML() {
    const v = vocState.result || {}, t = vocState.take, nm = esc(v.name || v.voiceId || '');
    return `<h3 class="st-vh3 st-vdone" tabindex="-1">Lista: «${nm}»</h3>
      <p class="st-hsub">Ya está en tus voces. Compara: ¿suena como tú?</p>
      <div class="st-vcompare">
        ${t && t.url ? `<div><span class="st-plab">Tu grabación</span><audio controls preload="metadata" src="${esc(t.url)}" aria-label="Tu grabación original"></audio></div>` : ''}
        ${/^https:\/\//.test(v.demoAudio || '') ? `<div><span class="st-plab">Tu voz clonada (muestra de MiniMax)</span><audio controls preload="none" src="${esc(v.demoAudio)}" aria-label="Muestra de la voz clonada"></audio></div>` : ''}
      </div>
      <label class="st-plab" for="stVtry">Prueba una frase</label><div class="st-vtryrow"><input id="stVtry" class="st-vtry" maxlength="300" value="${esc(TRY_TEXT)}"><button type="button" data-vo="try">${svg('mic')} Probar esta voz</button></div>
      <p class="st-vhint">Sale un audio corto (unos centavos) que queda también en la galería.</p>
      <div class="st-vtryres" role="status" aria-live="polite"></div>
      <div class="st-edrow"><button type="button" data-vo="again">Clonar otra</button><button type="button" data-vo="home">Ver tus voces</button><span class="sp"></span><button type="button" class="pri" data-vo="use-new">Usar en un audio</button></div>`;
  }
  function cloneHTML() {
    const s = vocState.step, title = s === 'done' ? '' : `<h3 class="st-vh3 st-vstepbody" tabindex="-1">${s}. ${VC.STEPS[s - 1]}</h3>`;
    return `${progressHTML()}${title}<div class="st-vstep">${s === 1 ? step1HTML() : s === 2 && vocState.take ? step2HTML() : s === 3 ? step3HTML() : s === 'done' ? doneHTML() : step1HTML()}</div>`;
  }
  function designHTML() {
    return `<p class="st-hsub">Describe la voz y MiniMax la crea con una muestra para escucharla. <b>Crear cuesta ~${VC.usd(VC.PRICE.design)}</b>, aunque después la borres.</p>
      <div class="st-vform">
        <label class="st-plab" for="stVdN">Nombre</label><input id="stVdN" class="st-vdn" maxlength="60" placeholder="Ej.: Voz de la marca">
        <label class="st-plab" for="stVdP">Cómo suena</label><textarea id="stVdP" class="st-vdp" rows="3" maxlength="2000" placeholder="Ej.: mujer de unos 30 años, cálida y cercana, acento panameño suave, ritmo tranquilo"></textarea>
        <label class="st-plab" for="stVdT">Frase de la muestra</label><input id="stVdT" class="st-vdt" maxlength="500" value="Hola, esta es una prueba de mi nueva voz.">
        <p class="st-vprice">${esc(budgetLine())}</p>
        <div class="st-edrow"><button type="button" class="pri" data-vo="design">Crear y escuchar · ~${VC.usd(VC.PRICE.design)}</button></div>
        <div class="st-vdres" role="status" aria-live="polite"></div></div>`;
  }
  function drawVoices() {
    const V = $('.st-vocov'), S = vocState, sc = S.screen;
    const back = !S.off && sc !== 'home' && !S.rec ? `<button type="button" class="st-vback" data-vo="home" aria-label="Volver a tus voces">‹ Voces</button>` : '';
    V.innerHTML = `<div class="st-hbox st-vbox"><div class="st-hhead">${back}<h2 id="stVocT">${S.off || sc === 'home' ? 'Voces <span class="st-vn"></span>' : sc === 'clone' ? 'Clonar mi voz' : 'Diseñar una voz'}</h2><span class="sp"></span><button type="button" class="st-hx" aria-label="Cerrar las voces">${svg('x')}</button></div>
      ${S.off ? vocOffHTML(S.off) : `<div class="st-vmsg" role="status" aria-live="polite"></div>${sc === 'clone' ? cloneHTML() : sc === 'design' ? designHTML() : homeHTML()}`}</div>`;
    paintVList(); if (sc === 'clone' && S.step === 3) vcheck();
  }
  function focusStep() { (vq('.st-vdone') || vq('.st-vstepbody') || vq('.st-hx'))?.focus(); }
  function go(screen, step) {
    if (vocState.rec) return; // the recorder asks first (Esc · ✕)
    vocState.screen = screen; if (step != null) vocState.step = step;
    if (screen === 'clone' && vocState.step === 3 && !vocState.idTouched) vocState.id = VC.autoVoiceId(vocState.name, voices.mine.map(x => x.voiceId));
    drawVoices();
    if (screen === 'home') vq('.st-vcard')?.focus(); else if (screen === 'design') vq('.st-vdn')?.focus(); else focusStep();
  }
  function vcheck() { // step 3: the name, the consent, the id (only checked when the owner opens «Más opciones» and changes it); what is missing, beside the button
    const go = vq('[data-vo="clone"]'); if (!go) return false;
    const i = vq('.st-vci'), val = i ? i.value.trim() : vocState.id, c = SV.checkVoiceId(val), taken = voices.mine.some(v => v.voiceId === val), h = vq('#stVcH');
    const err = !c.ok ? c.error : taken ? 'Ya tienes una voz con ese id.' : '';
    if (h) { h.textContent = err || ID_RULE; h.classList.toggle('bad', !!err); }
    if (i) i.setAttribute('aria-invalid', String(!!err));
    if (err) { const d = vq('.st-vadv'); if (d) d.open = true; }
    const miss = VC.missing({ audio: !!vocState.take, name: vocState.name, consent: vocState.consent, idOk: !err });
    const m = vq('.st-vmiss'); if (m) m.textContent = vocState.busy ? '' : miss;
    go.setAttribute('aria-disabled', String(!!miss || vocState.busy)); go.classList.toggle('st-vwait', !!miss || vocState.busy);
    return !miss && !vocState.busy;
  }
  async function openVoices(screen) {
    const V = $('.st-vocov'); if (!V.hidden) return;
    vocFrom = document.activeElement; vocFromSel = !vocFrom || !vocFrom.closest ? '' : vocFrom.closest('.st-vopen') ? '.st-vopen' : vocFrom.closest('.st-vcta') ? '.st-vcta' : '';
    const keep = VC.keepTake(vocState) ? vocState : null; // a take not cloned yet is still here, whatever screen it was left on (revisión EST-02)
    if (!keep) dropTake(); // a cloned take's blob URL is let go, not leaked
    vocState = keep ? { ...keep, off: null, del: null, busy: false, rec: null, ask: false } : freshVoc();
    if (screen && !keep) vocState.screen = screen;
    if (!isLive() || !location.protocol.startsWith('http')) vocState.off = { why: 'Las voces necesitan la oficina real (ábrela con el iniciador) y MiniMax activado.' };
    else if (!mmxOn()) vocState.off = { how: (engines.find(e => e.id === 'minimax') || {}).how };
    V.hidden = false; modal.open(V); drawVoices();
    if (vocState.off) { V.querySelector('.st-hx').focus(); return; }
    if (keep && vocState.screen === 'clone') vsay('.st-vmsg', 'Tu audio sigue aquí: continúa donde lo dejaste.'); // on the start screen the «Clonar mi voz» card says it (and has the focus)
    focusStep(); if (vocState.screen === 'home') vq('.st-vcard')?.focus();
    const r = await vocApi('GET', '/api/voces').catch(() => null);
    if (V.hidden) return;
    if (!r) return vsay('.st-vmsg', 'Sin conexión con la oficina.', true);
    if (r.status === 409) { vocState.off = { how: r.j.how, why: r.j.error }; drawVoices(); V.querySelector('.st-hx').focus(); return; }
    if (!r.ok) return vsay('.st-vmsg', 'No pude leer tus voces: ' + (r.j.error || r.status), true);
    voices = SV.normVoices(r.j); paintVList(); if (kind === 'audio') renderModel();
  }
  /** Esc, ✕ or a click outside. While it records, nothing is lost: the backdrop does nothing and Esc / ✕ ask «¿Guardar o descartar?». */
  function closeVoices(keepFocus) {
    const V = $('.st-vocov'); if (V.hidden) return;
    if (vocState.rec) { if (!vocState.ask) { vocState.ask = true; drawVoices(); vq('[data-vo="ask-keep"]')?.focus(); } return; }
    V.querySelectorAll('audio').forEach(a => a.pause()); V.hidden = true; V.innerHTML = ''; modal.close(V);
    if (!keepFocus) { // renderModel() repaints the voice step while the panel is open, so the button that opened it may be a new node by now
      const back = vocFrom && document.contains(vocFrom) ? vocFrom : vocFromSel ? $(vocFromSel) : null;
      if (back) back.focus({ preventScroll: true });
    }
    vocFrom = null; vocFromSel = '';
  }
  function voicesEscape() {
    if (vocState.ask) { vocState.ask = false; drawVoices(); vq('[data-vo="rec-stop"]')?.focus(); return; }
    if (vocState.del) { const id = vocState.del; vocState.del = null; paintVList(); vq(`[data-vid="${CSS.escape(id)}"] .st-vmore summary`)?.focus(); return; }
    const open = vq('.st-vmore[open]'); if (open) { open.open = false; open.querySelector('summary').focus(); return; }
    closeVoices();
  }
  function addVoice(v) { voices.mine = [v, ...voices.mine.filter(x => x.voiceId !== v.voiceId)]; paintVList(); if (kind === 'audio') renderModel(); }
  const rowBtn = (id, a) => vq(`[data-vid="${CSS.escape(id)}"] [data-vo="${a}"]`);
  const voiceStep = () => '«Voz»';
  function useVoice(id) { // «Usar en un audio»: Voz, its model, this voice in «Voz y ajustes»
    closeVoices(true);
    if (kind !== 'audio') setKind('audio');
    showPane('gen'); el.classList.remove('st-folded');
    const m = cur();
    if (!m || !m.settings.voiceId) { say(m ? `${m.name} no elige voz.` : 'No hay un modelo de voz encendido.', true); $('.st-mpick').focus(); return; }
    setVoice(id);
    const p = $('.st-prompt'); (p.value.trim() ? $('.st-go') : p).focus();
    say(`Voz «${SV.voiceName(id, voices)}» puesta en ${voiceStep()}${p.value.trim() ? ': pulsa Generar.' : ': escribe el texto y pulsa Generar.'}`);
  }
  /** «Probar esta voz»: a short voice job with that voice (it also tells MiniMax the voice is in use). Its file plays here and stays in the gallery.
   *  Revisión EST: true when it played; false when it could not (the caller turns its button back on, so the owner can retry). */
  async function tryVoice(id, text, where) {
    const m = models.filter(x => x.kind === 'audio' && x.on !== false && x.settings && x.settings.voiceId).sort((a, b) => (/turbo/.test(b.id) ? 1 : 0) - (/turbo/.test(a.id) ? 1 : 0))[0];
    const out = vq(where); if (!out) return false;
    if (!m) { out.textContent = 'No hay un modelo de voz encendido para probarla.'; out.classList.add('bad'); return false; }
    out.classList.remove('bad'); out.textContent = 'Generando la prueba…';
    let job; try { const r = await api('POST', '/api/media/jobs', { prompt: String(text || TRY_TEXT).slice(0, 300), n: 1, kind: 'audio', model: m.id, settings: { ...settingsOf(m), voiceId: id }, by: 'you' }); job = r.job; jobs.unshift(job); if (r.budget) budget = r.budget; renderHead(); renderGrid(); watch(); }
    catch (e) { out.textContent = 'No se pudo probar: ' + e.message; out.classList.add('bad'); return false; }
    for (let i = 0; i < 60 && !$('.st-vocov').hidden; i++) {
      await new Promise(r => setTimeout(r, 1500));
      let j; try { j = ((await api('GET', '/api/media/jobs')).jobs || []).find(x => x.id === job.id); } catch { continue; }
      if (!j || j.state === 'queued' || j.state === 'running') continue;
      const o = vq(where); if (!o) return false;
      if (j.state !== 'done' || !j.items.length) { o.textContent = 'No salió: ' + (j.error || 'MiniMax no devolvió audio'); o.classList.add('bad'); return false; }
      await load({ full: false }); const it = itemOf(j.items[0]);
      o.innerHTML = `<audio controls autoplay src="${esc(src(it || j.items[0]))}" aria-label="Prueba de la voz"></audio>`; o.querySelector('audio').focus();
      const v = voices.mine.find(x => x.voiceId === id); if (v && !v.pinned) { v.pinned = true; vq(`[data-vid="${CSS.escape(id)}"] .st-vexp`)?.remove(); } // used now: MiniMax keeps it (no repaint: it would drop the player)
      return true;
    }
    const o = vq(where); if (o) { o.textContent = 'La prueba sigue generándose: cuando termine queda en la galería.'; o.classList.remove('bad'); }
    return false;
  }
  async function designVoice(b) {
    const name = vq('.st-vdn').value.trim(), prompt = vq('.st-vdp').value.trim(), previewText = vq('.st-vdt').value.trim();
    if (!prompt) { vsay('.st-vdres', 'Describe cómo suena: edad, tono, acento, ritmo.', true); vq('.st-vdp').focus(); return; }
    b.disabled = true; b.textContent = 'Creando la muestra…'; vsay('.st-vdres', 'Creando la voz en MiniMax: tarda unos segundos…');
    const r = await vocApi('POST', '/api/voces/design', { name: name || 'Voz diseñada', prompt, ...(previewText ? { previewText } : {}) }).catch(() => null);
    if ($('.st-vocov').hidden) return;
    b.disabled = false; b.textContent = `Crear y escuchar · ~${VC.usd(VC.PRICE.design)}`;
    if (!r) return vsay('.st-vdres', 'Sin conexión con la oficina.', true);
    if (r.status === 409) { vocState.off = { how: r.j.how, why: r.j.error }; drawVoices(); vq('.st-hx').focus(); return; }
    if (!r.ok || !r.j.voice) return vsay('.st-vdres', 'No se pudo crear: ' + (r.j.error || r.status), true);
    load({ full: false }); // EST-04: the header shows what was just spent
    const v = r.j.voice, nm = esc(v.name || v.voiceId), pv = typeof r.j.preview === 'string' && /^[A-Za-z0-9+/=\s]+$/.test(r.j.preview) ? r.j.preview.replace(/\s/g, '') : '';
    addVoice(v); vocState.design = v.voiceId;
    const R = vq('.st-vdres'); R.classList.remove('bad');
    R.innerHTML = `<p>Muestra de «${nm}» lista.${pv ? ' Escúchala.' : ' MiniMax no mandó muestra, pero la voz ya existe.'} Ya está en tus voces.</p>${pv ? `<audio controls src="data:audio/mpeg;base64,${pv}" aria-label="Muestra de ${nm}"></audio>` : ''}<div class="st-edrow"><button type="button" class="pri" data-vo="keep">Quedármela</button><button type="button" data-vo="discard" class="warn">Borrarla (el costo no se devuelve)</button></div>`;
    (R.querySelector('audio') || R.querySelector('[data-vo="keep"]')).focus();
  }
  async function cloneVoice(b) {
    if (vocState.busy) return;
    if (!vcheck()) { const miss = vq('.st-vmiss'); if (miss) { miss.classList.remove('st-vflash'); void miss.offsetWidth; miss.classList.add('st-vflash'); } (!vocState.name.trim() ? vq('.st-vcn') : !vocState.consent ? vq('.st-vok') : vq('.st-vci'))?.focus(); return; }
    const taken = voices.mine.map(x => x.voiceId), voiceId = vocState.idTouched || (vocState.id && !taken.includes(vocState.id)) ? vocState.id.trim() : (vocState.id = VC.autoVoiceId(vocState.name, taken)); // the id the owner saw in «Más opciones»
    vocState.busy = true; vcheck(); b.textContent = 'Clonando…'; vsay('.st-vcres', 'Guardando el audio y clonando la voz en MiniMax: puede tardar un minuto…');
    let file; try { file = await saveTake(); } catch (err) { vocState.busy = false; b.textContent = `Clonar la voz · ${VC.usd(VC.PRICE.clone)}`; vcheck(); return vsay('.st-vcres', 'No pude guardar el audio: ' + err.message, true); }
    const r = await vocApi('POST', '/api/voces/clone', { name: vocState.name.trim(), voiceId, audio: file, consent: { at: Date.now(), text: VC.CONSENT } }).catch(() => null);
    vocState.busy = false;
    if (r && r.ok && r.j.voice) { load({ full: false }); if ($('.st-vocov').hidden) { voices.mine = [r.j.voice, ...voices.mine]; if (kind === 'audio') renderModel(); dropTake(); vocState = freshVoc(); return; } } // EST-04: the header shows the US$1.50 at once
    if ($('.st-vocov').hidden) return;
    if (r && r.status === 409) { vocState.off = { how: r.j.how, why: r.j.error }; drawVoices(); vq('.st-hx').focus(); return; }
    if (!r || !r.ok || !r.j.voice) {
      b.textContent = `Clonar la voz · ${VC.usd(VC.PRICE.clone)}`; vcheck();
      const a = VC.cloneAdvice(r ? r.j.error || r.status : 'sin conexión con la oficina');
      if (a.code === 'dup' && !vocState.idTouched) vocState.id = VC.autoVoiceId(vocState.name + ' ' + Date.now(), taken);
      const R = vq('.st-vcres'); R.classList.add('bad'); R.innerHTML = `<p>${esc(a.text)}</p>${a.code === 'other' ? '' : `<p class="st-vhint">Detalle: ${esc(a.raw)}</p>`}${a.code === 'verify' ? `<p><a href="${VC.VERIFY_URL}" target="_blank" rel="noopener">Abrir la verificación en MiniMax</a></p>` : ''}`;
      return;
    }
    vocState.result = r.j.voice; vocState.step = 'done'; vocState.idTouched = false; vocState.id = '';
    addVoice(r.j.voice); drawVoices(); focusStep();
  }
  {
    const V = $('.st-vocov');
    V.addEventListener('click', async e => {
      e.stopPropagation(); // the Estudio's own click handler reads data-* that are not this panel's
      if (e.target === V) { if (!vocState.rec) closeVoices(); return; } // EST-02: a stray click outside never ends a recording
      if (e.target.closest('.st-hx')) return closeVoices();
      const b = e.target.closest('[data-vo]'); if (!b || b.disabled) return;
      const a = b.dataset.vo, id = b.closest('[data-vid]')?.dataset.vid;
      if (a === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(id) : Promise.reject()).then(() => { b.textContent = 'Copiado ✓'; }, () => { b.textContent = 'No se pudo copiar'; }).finally(() => setTimeout(() => { if (document.contains(b)) b.textContent = 'Copiar id'; }, 1600)); return; }
      if (a === 'use') return useVoice(id);
      if (a === 'use-new') return useVoice(vocState.result && vocState.result.voiceId);
      if (a === 'try' || a === 'try-row') { // revisión EST: one paid sample per click — the button rests while it is made, and wakes again to retry
        b.disabled = true; b.setAttribute('aria-busy', 'true');
        const ok = await (a === 'try' ? tryVoice(vocState.result && vocState.result.voiceId, vq('.st-vtry')?.value, '.st-vtryres') : tryVoice(id, TRY_TEXT, `[data-vid="${CSS.escape(id)}"] .st-vrowres`));
        if (document.contains(b)) { b.removeAttribute('aria-busy'); if (a === 'try' || !ok) { b.disabled = false; if (!ok && (document.activeElement === document.body || !document.activeElement)) b.focus(); } }
        return;
      }
      if (a === 'go-clone') return go('clone', vocState.take ? vocState.step : 1);
      if (a === 'go-design') return go('design');
      if (a === 'home') { if (vocState.screen === 'clone' && vocState.step === 'done') { dropTake(); Object.assign(vocState, { step: 1, result: null, consent: false, name: 'Mi voz' }); } return go('home'); }
      if (a === 'again') { dropTake(); Object.assign(vocState, { step: 1, result: null, consent: false, name: 'Mi voz', id: '', idTouched: false }); return go('clone', 1); }
      if (a === 'rec') return recStart();
      if (a === 'rec-stop' || a === 'ask-keep') return recStop();
      if (a === 'ask-drop') { recStop(true); vq('[data-vo="rec"]')?.focus(); return; }
      if (a === 'ask-no') { vocState.ask = false; drawVoices(); vq('[data-vo="rec-stop"]')?.focus(); return; }
      if (a === 'script-next') { vocState.script++; vocState.improv = false; const s = vq('.st-vscript'); if (s) { s.innerHTML = esc(VC.scriptAt(vocState.script)).split('\n').map(p => `<p>${p}</p>`).join(''); s.scrollTop = 0; } else drawVoices(); return; }
      if (a === 'improv') { vocState.improv = !vocState.improv; drawVoices(); vq('[data-vo="improv"]')?.focus(); return; }
      if (a === 'pick') { vq('.st-vcf').click(); return; }
      if (a === 'redo') { dropTake(); vocState.step = 1; drawVoices(); vq('[data-vo="rec"]')?.focus(); return; }
      if (a === 'keep-take') { b.disabled = true; try { await saveTake(); vsay('.st-vbusy', 'Guardado en la galería, carpeta «Grabaciones de voz».'); b.remove(); } catch (err) { b.disabled = false; vsay('.st-vbusy', 'No pude guardarlo: ' + err.message, true); } return; }
      if (a === 'next') return go('clone', 3);
      if (a === 'back') return go('clone', 2);
      if (a === 'clone') return cloneVoice(b);
      if (a === 'del') { vocState.del = id; paintVList(); rowBtn(id, 'del-no')?.focus(); return; }
      if (a === 'del-no') { vocState.del = null; paintVList(); vq(`[data-vid="${CSS.escape(id)}"] .st-vmore summary`)?.focus(); return; }
      if (a === 'del-yes' || a === 'discard') {
        const vid = a === 'discard' ? vocState.design : id, nm = (voices.mine.find(x => x.voiceId === vid) || {}).name || vid; if (!vid) return;
        b.disabled = true;
        const r = await vocApi('DELETE', '/api/voces/' + encodeURIComponent(vid)).catch(() => null);
        vocState.del = null;
        if (r && r.ok) {
          voices.mine = voices.mine.filter(x => x.voiceId !== vid); paintVList(); if (kind === 'audio') renderModel();
          if (a === 'discard') { vocState.design = null; vsay('.st-vdres', `Borrada: «${nm}».`); vq('.st-vdp')?.focus(); }
          else { vsay('.st-vmsg', `Borrada: «${nm}».`); (vq('[data-vo="use"]') || vq('.st-vcard')).focus(); }
        } else { b.disabled = false; if (a === 'del-yes') paintVList(); vsay(a === 'discard' ? '.st-vdres' : '.st-vmsg', 'No se pudo borrar: ' + (r ? r.j.error || r.status : 'sin conexión con la oficina'), true); }
        return;
      }
      if (a === 'keep') { const vid = vocState.design, nm = (voices.mine.find(x => x.voiceId === vid) || {}).name || vid; vocState.design = null; vq('.st-vdn').value = ''; vq('.st-vdp').value = ''; vsay('.st-vdres', `Guardada: «${nm}».`); go('home'); vsay('.st-vmsg', `«${nm}» está en tus voces.`); rowBtn(vid, 'use')?.focus(); return; }
      if (a === 'design') return designVoice(b);
    });
    V.addEventListener('input', e => {
      e.stopPropagation();
      if (e.target.classList.contains('st-vci')) { vocState.id = e.target.value; vocState.idTouched = !!e.target.value.trim(); if (!vocState.idTouched) vocState.id = VC.autoVoiceId(vocState.name, voices.mine.map(x => x.voiceId)); vcheck(); }
      if (e.target.classList.contains('st-vcn')) { vocState.name = e.target.value; if (!vocState.idTouched) { vocState.id = VC.autoVoiceId(vocState.name, voices.mine.map(x => x.voiceId)); const i = vq('.st-vci'); if (i) i.value = vocState.id; } vcheck(); } // the id follows the name until the owner writes one
    });
    V.addEventListener('change', e => {
      e.stopPropagation();
      if (e.target.classList.contains('st-vok')) { vocState.consent = e.target.checked; vcheck(); }
      if (e.target.classList.contains('st-vca') && e.target.value) pickGalleryAudio(e.target.value);
      if (e.target.classList.contains('st-vcf')) { const f = e.target.files[0]; e.target.value = ''; pickCloneFile(f); }
    });
  }
  /** V5.0: a song's lyrics are marked by parts — the tag goes on a line of its own where the caret is. */
  function insertTag(t) {
    const p = $('.st-prompt'), a = p.selectionStart ?? p.value.length, b = p.selectionEnd ?? a, before = p.value.slice(0, a);
    p.setRangeText(`${before && !before.endsWith('\n') ? '\n' : ''}${t}\n`, a, b, 'end'); p.focus(); clearFieldErr(); estimate();
  }
  function setKind(k) { if (k === kind || !SV.KINDS.includes(k)) return; clearFieldErr(); $('.st-keyhelp').hidden = true; kind = k; store.set('kind', kind); $('.st-sug').hidden = true; openList(false); renderModels(); } // V5.0: a voice or a song is one text, not one per line
  function useModelFor(role, want) { // a model of `want` kind that takes `role`: the current one if it does, else the best that is on
    const c = models.find(m => m.id === modelOf[want]);
    if (c && c.on && c.roles[role]) return c;
    const pref = { image: ['nano-banana', 'nano-banana-fal', 'seedream-4', 'gpt-image-1', 'flux-kontext', 'flux-2'], video: ['kling-3-std', 'seedance-2-fast', 'kling-2.5-fal', 'seedance-1-fal', 'hailuo-02-fal', 'dop'] }[want] || [];
    const on = models.filter(m => m.kind === want && m.on && m.roles[role]);
    return pref.map(id => on.find(m => m.id === id)).find(Boolean) || on.find(m => m.engine !== 'prueba') || on[0] || null;
  }
  function animateRaw(it) {
    const m = useModelFor('start', 'video'); if (!m) return say('Ningún modelo de video encendido acepta una imagen inicial.', true);
    kind = 'video'; store.set('kind', kind); modelOf.video = m.id; store.set('model.video', m.id);
    media = { start: [it.file], end: [], reference: [], video: [] }; learn(it.file, 'ref'); // its first frame: used, so liked
    renderModels(); showPane('gen'); $('.st-prompt').focus();
    say(m.engine === 'prueba' ? 'Animar: aún no tienes una key de video (Higgsfield o fal.ai); puedes probar el flujo gratis con «Prueba de video».' : `Animar con ${m.name}: describe el movimiento y pulsa Generar.`, m.engine === 'prueba');
  }
  function addMedia(role, f) {
    const m = cur(); if (!m || !m.roles[role]) return false;
    if (role === 'video' ? !isVid(f) : isVid(f)) { say(role === 'video' ? 'Ahí va un video.' : 'Ahí va una imagen, no un video.', true); return false; }
    if (m.engine !== 'prueba' && /\.svg$/i.test(f)) { say('Una tarjeta de prueba no sirve de referencia para un motor real: usa una imagen generada o subida.', true); return false; }
    if (media[role].includes(f)) return true;
    if (media[role].length >= m.roles[role]) { if (m.roles[role] === 1) media[role] = []; else { say(`${roleName(role)}: como mucho ${m.roles[role]}.`, true); return false; } }
    media[role].push(f); renderModel(); return true;
  }
  function useAsRefRaw(it) { // IMG-02: a model it has to change is said, with its price; what was composed can come back (DESHACER)
    if (auto && kind === 'image') { aplicarAuto(1); renderPick(); } // IMG-36: Automático takes a model that edits
    const prev = cur();
    let m = prev;
    if (!m || !m.roles.reference) { m = useModelFor('reference', kind); if (!m && kind !== 'image') { kind = 'image'; store.set('kind', kind); m = useModelFor('reference', 'image'); } if (!m) return say('Ningún modelo encendido acepta referencias.', true); modelOf[kind] = m.id; store.set('model.' + kind, m.id); renderModels(); }
    if (addMedia('reference', it.file)) { learn(it.file, 'ref'); say(prev && prev.id !== m.id ? `Referencia añadida. Cambié a ${m.name} (${price(m)}) porque ${prev.name} no acepta referencias. Describe qué hacer con ella.` : `Referencia añadida a ${m.name}. Describe qué hacer con ella.`); if (phone()) showPane('gen'); }
  }
  /* ---------- IMG-01 · IMG-02 (6 Oct 2026): the draft with DESHACER ----------
     Repetir, Animar, Usar de referencia and «Otro modelo…» load the composer; before, they wrote over what the owner was
     composing (the idea, the model, the references, the quantity) with no way back. Now what was there is kept and a toast
     offers DESHACER. Variar no longer touches the composer at all: it is a request of its own, through the same cost gate. */
  const borrador = BR.pila(10);
  function fotoBorrador() { return ({ auto, kind, estilo: [...estilo], prompt: $('.st-prompt').value, modelOf: { ...modelOf }, media: BR.copia(media), qty, sets: BR.copia(setsOf) }); }
  function volverBorrador(e) {
    if (!e) return;
    kind = e.kind; store.set('kind', kind); estilo = new Set(e.estilo || []); qty = e.qty; media = e.media; if (typeof e.auto === 'boolean') auto = e.auto;
    for (const k of Object.keys(e.modelOf)) { modelOf[k] = e.modelOf[k]; store.set('model.' + k, modelOf[k]); }
    for (const k of Object.keys(setsOf)) delete setsOf[k]; Object.assign(setsOf, e.sets); store.set('sets', setsOf);
    $('.st-prompt').value = e.prompt;
    clearFieldErr(); openList(false); renderModels(); showPane('gen'); $('.st-prompt').focus();
    say('«Crear» vuelve a estar como lo tenías.');
  }
  /** Runs `fn` (something that loads the composer); if the composer changed, the old one is kept and the toast offers DESHACER. */
  function cargar(fn) {
    const antes = fotoBorrador(), r = fn();
    if (!BR.igual(antes, fotoBorrador()) && !BR.vacio(antes)) { borrador.guardar(antes); toast('Puesto en «Crear». Lo que tenías se guardó.', () => volverBorrador(borrador.deshacer())); }
    return r;
  }
  function reuse(it, quiet) { return cargar(() => reuseRaw(it, quiet)); }
  function animate(it) { return cargar(() => animateRaw(it)); }
  function useAsRef(it) { return cargar(() => useAsRefRaw(it)); }
  function moverA(it) { sel.clear(); sel.add(it.file); selecting = true; showPane('gal'); renderGrid(); const mv = $('.st-mv'); mv.focus(); try { mv.showPicker(); } catch { say('Elige la carpeta en «Mover».'); } }
  function presetDe(it) { const k = isVid(it.file) ? 'video' : 'image'; if (kind !== k) setKind(k); setNivel('avanzado'); showPane('gen'); banco.guardarDesde(it); }
  /** La única puerta antes de gastar (Generar, Variar, Reintentar, los presets y los lotes): el aviso con el precio, siempre y cueste lo que cueste. */
  function okCosto(c, { titulo, nota, si, sinPrecio } = {}) { return avisoPrecio({ titulo: titulo || vasACrear(kind, total_()), costo: c, nota, si, sinPrecio, budget }); }
  function variarPedido(it) { return BR.pedidoVariar({ ...it, folder: inFolder(it) }, models, { respaldo: useModelFor('reference', 'image'), settingsDe: m => settingsOf(m) }); }
  async function vary(it, en = null) { // V4.2 (audit A35) · IMG-01: another take close to this one — its prompt, model and settings, the picture as the reference; the composer is not touched. en = { btn, decir }: from the viewer, which stays open (IMG-12)
    const decir = en ? (t, malo) => { en.decir(t, malo); say(t, malo); } : say;
    if (!isLive() || !location.protocol.startsWith('http')) return decir('Variar necesita la oficina real (ábrela con el iniciador).', true);
    const p = variarPedido(it); if (p.error) return decir(p.error, true);
    const m = p.modelo, cost = SV.unitCost(m, p.req.settings, p.req.prompt.length) * (Number(p.req.settings.batchSize) || 1);
    if (!(await okCosto(cost, { titulo: vasACrear('image', Number(p.req.settings.batchSize) || 1), nota: `Variación con ${m.name}` }))) return;
    try { const r = await api('POST', '/api/media/jobs', p.req); jobs.unshift(r.job); budget = r.budget; }
    catch (e) { if (/key/i.test(e.message)) { if (en) closeLight(); return keyHelp(m, e.message); } return decir('No se pudo variar: ' + e.message, true); }
    learn(it.file, 'ref'); renderHead(); estimate(); renderGrid(); watch(); if (phone() && !en) showPane('gal');
    decir(`Variando con ${m.name}${p.cambio ? ' (el modelo de esa imagen no acepta referencias)' : ''} · ${dinero(cost)}. Lo que tienes en «Crear» sigue igual; sale en la galería al terminar.`);
  }
  function reuseRaw(it, quiet) {
    const k = SV.kindOfItem(it); // V5.0: a voice goes back to Voz, a song to Música
    kind = k; store.set('kind', kind);
    const m = models.find(x => x.id === it.model && x.on); if (m) { modelOf[k] = m.id; if (k === 'image') auto = false; /* IMG-36: Repetir keeps its model, not Automático's */ if (it.settings) { setsOf[m.id] = { ...it.settings }; store.set('sets', setsOf); } }
    media = { start: [], end: [], reference: [], video: [], ...(it.media || {}) };
    for (const r of Object.keys(media)) media[r] = (media[r] || []).filter(f => !gone.has(f)); // INF-03: a reference may be an old file not loaded now; only one sent to the bin here goes
    estilo = new Set(it.estilo || []);
    $('.st-prompt').value = it.prompt; renderModels(); $('.st-prompt').focus();
    if (!quiet) say(m ? (SV.SOUND(k) ? 'Mismo texto, modelo y ajustes: cambia lo que quieras y pulsa Generar.' : 'Misma idea, modelo y ajustes: cambia lo que quieras y pulsa Generar.') : 'Ese modelo no está encendido; elige otro.', !m);
  }
  /** V5.0: «Repetir con otra voz» — the same text and settings, the voice field ready to change. */
  function otherVoice(it) {
    reuse(it, true); showPane('gen');
    const i = $('.st-vsel') || $('.st-vid'); if (!i) { $('.st-mpick').focus(); return say('Ese modelo de voz no está encendido: arriba dice cómo activarlo.', true); }
    i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus({ preventScroll: true }); if (i.select) i.select();
    say('Mismo texto: elige otra voz en la lista y pulsa Generar.');
  }
  /* IMG-46 (6 Oct 2026): templates — any composer setup (model, format and settings, quantity, the idea, the style pictures) as a Brain
     note (plantillas.mjs, /api/media/plantillas). In the demo they live in this browser. Choosing one loads it with DESHACER. */
  let plantillasL = [];
  const plLocal = { get: () => store.get('plantillas', []), set: l => store.set('plantillas', l) };
  async function cargarPlantillas() { try { plantillasL = isLive() ? (await api('GET', '/api/media/plantillas')).plantillas || [] : plLocal.get(); } catch { plantillasL = []; } pintarPlantillas(); }
  function pintarPlantillas() {
    const P = $('.st-pllist'); if (!P) return; const mias = plantillasL.filter(p => p.kind === kind); if (!mias.some(p => p.id === plSel)) plSel = '';
    P.innerHTML = mias.length ? mias.map(p => `<div class="st-plr"><button type="button" class="st-m" role="menuitem" data-pl="${esc(p.id)}"><span>${esc(p.nombre)}</span>${p.id === plSel ? svg('check', 'st-ck') : ''}</button><button type="button" class="st-b st-ic" role="menuitem" data-plx="${esc(p.id)}" aria-label="Borrar la plantilla ${esc(p.nombre)}" title="Borrar">${svg('trash')}</button></div>`).join('') : '<p class="st-vac">Aún no tienes plantillas. Guarda una en «Más», arriba.</p>';
  }
  function aplicarPlantilla(p) {
    return cargar(() => {
      if (p.kind !== kind) setKind(p.kind);
      const m = p.modelo && models.find(x => x.id === p.modelo && x.on);
      if (m) { modelOf[p.kind] = m.id; store.set('model.' + p.kind, m.id); if (p.kind === 'image') auto = false; setsOf[m.id] = { ...settingsOf(m), ...(p.ajustes || {}) }; store.set('sets', setsOf); }
      qty = Math.max(1, Math.min(8, p.n || 1));
      const est = (p.estilo || []).filter(f => !gone.has(f)); if (est.length) { media = { ...media, reference: [...new Set([...media.reference, ...est])] }; estilo = new Set([...estilo, ...est]); }
      plSel = p.id;
      if (p.prompt) $('.st-prompt').value = p.prompt;
      renderModels(); estimate();
      say(m || !p.modelo ? `Plantilla «${p.nombre}» cargada: cambia lo que quieras y pulsa Generar.` : `Plantilla «${p.nombre}» cargada, pero su modelo no está encendido aquí: elige otro.`, !!p.modelo && !m);
    });
  }
  async function guardarPlantilla(nombre) {
    const m = cur(); nombre = String(nombre || '').trim(); if (!nombre) { $('.st-plname').focus(); return say('Ponle un nombre a la plantilla.', true); }
    const b = { nombre, kind, modelo: m ? m.id : '', ajustes: m ? settingsOf(m) : {}, n: qty, prompt: $('.st-prompt').value.trim(), estilo: media.reference.slice() };
    try {
      let p;
      if (isLive()) p = (await api('POST', '/api/media/plantillas', b)).plantilla;
      else { p = { ...b, id: 'pl-' + (nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'plantilla') }; plLocal.set([...plLocal.get().filter(x => x.id !== p.id), p]); }
      $('.st-plform').hidden = true; $('.st-plname').value = ''; await cargarPlantillas(); plSel = p.id; $('[data-pop="plantillas"]').focus();
      say(isLive() ? `Plantilla «${p.nombre}» guardada en el Cerebro (Estudio/Plantillas).` : `Plantilla «${p.nombre}» guardada en este navegador (en la oficina va al Cerebro).`);
    } catch (err) { say('No se pudo guardar la plantilla: ' + err.message, true); }
  }
  async function borrarPlantilla(id) {
    const p = plantillasL.find(x => x.id === id); if (!p) return;
    try { if (isLive()) await api('DELETE', '/api/media/plantillas/' + encodeURIComponent(id)); else plLocal.set(plLocal.get().filter(x => x.id !== id)); await cargarPlantillas(); $('[data-pop="plantillas"]').focus(); say(`Plantilla «${p.nombre}» borrada${isLive() ? ' (queda en Estudio/Plantillas/.papelera del Cerebro)' : ''}.`); }
    catch (err) { say('No se pudo borrar: ' + err.message, true); }
  }
  /* IMG-12 (6 Oct 2026): what the viewer sends to the composer (Repetir, Animar, Usar de referencia) leaves a way back: «VOLVER A LA IMAGEN» in the toast. */
  let volverA = null;
  function pintarVolver() { const b = $('.st-tback'), f = volverA; b.hidden = !f; if (f) b.onclick = () => { $('.st-toast').hidden = true; lightFile(f); }; }
  function desdeVisor(it, fn) { closeLight(); volverA = it.file; try { fn(); if ($('.st-toast').hidden) toast('Listo en «Crear».', null); else pintarVolver(); } finally { volverA = null; } }
  let toastT = null;
  function toast(text, undo, label = 'DESHACER') {
    const T = $('.st-toast'); T.querySelector('span').textContent = text; T.hidden = false;
    T.querySelector('button').hidden = !undo; T.querySelector('button').textContent = label; T.querySelector('button').onclick = async () => { T.hidden = true; await undo(); };
    pintarVolver(); clearTimeout(toastT); toastT = setTimeout(() => { T.hidden = true; }, 9000);
  }
  async function trashMany(files) {
    const undo = [], fallos = []; let failed = 0, quitadas = 0;
    const intentar = async (l, q) => { for (const f of l) { try { const r = await api('DELETE', '/api/media/item/' + encodeURIComponent(f) + q); if (r.undo) undo.push(r.undo); quitadas += (r.quitadas || []).length; } catch (e) { e.file = f; fallos.push(e); } } };
    await intentar(files, '');
    const enPieza = fallos.filter(e => e.puedeQuitar); // 24 dic 2026: está en algo que aún no sale. Se pregunta una vez, con las publicaciones por su nombre
    if (sePuedeQuitar(enPieza) && confirm(textoQuitar(enPieza) + '\n\n¿Lo borro igual?')) { for (const e of enPieza) fallos.splice(fallos.indexOf(e), 1); await intentar(enPieza.map(e => e.file), '?quitar=1'); }
    failed = fallos.length;
    items = items.filter(x => !undo.some(u => u.id === x.file)); for (const u of undo) { sel.delete(u.id); known.delete(u.id); gone.add(u.id); } if (undo.length) { total = Math.max(0, total - undo.length); refreshCounts(); }
    for (const r of Object.keys(media)) media[r] = media[r].filter(f => !undo.some(u => u.id === f));
    renderGrid(); renderModel(); closeLight();
    if (!undo.length) return say(textoFalloPapelera(fallos, files.length), true);
    if (failed) say(textoFalloPapelera(fallos, files.length), true);
    toast(`${undo.length} ${undo.length === 1 ? 'archivo movido' : 'archivos movidos'} a la papelera${failed ? ` · ${failed} no se pudo` : ''}${quitadas ? ` y ${quitadas === 1 ? 'quitado de 1 publicación, que vuelve a esperar tu OK' : `quitados de ${quitadas} publicaciones, que vuelven a esperar tu OK`}` : ''}: está en «Papelera», 30 días.`, async () => {
      let back = 0; for (const u of undo) { try { await api('POST', '/api/media/restore', u); back++; gone.delete(u.id); } catch {} }
      await load({ full: false }); say(back === undo.length ? 'Recuperado.' : `Recuperé ${back} de ${undo.length}.`, back !== undo.length);
    });
  }
  /* ---------- V4.6: folders — the strip, dragging onto it, renaming, removing ---------- */
  const FD_ICON = svg('folder');
  function renderFolders() {
    const box = $('.st-folders'); if (!box || (fdEdit && box.contains(document.activeElement) && document.activeElement.classList.contains('st-fdin'))) return; // a name being typed is not redrawn under the caret
    const none = counts ? counts.none : items.filter(it => !inFolder(it)).length; // INF-03: over the whole gallery
    const chip = (id, label, n, extra = '') => `<button type="button" class="st-fd" data-fd="${esc(id)}"${extra}>${label} <b>${n}</b></button>`;
    const html = chip('all', 'Todas', GF.miles(counts ? counts.all : items.length)) + chip('none', 'Sin carpeta', GF.miles(none), ' title="Suelta aquí para sacarlas de su carpeta"') +
      folders.map(f => fdEdit === f.id
        ? `<input class="st-fdin" data-fdr="${esc(f.id)}" value="${esc(f.name)}" maxlength="60" aria-label="Nuevo nombre de la carpeta">`
        : `<span class="st-fdw">${chip(f.id, FD_ICON + esc(f.name), GF.miles(f.n ?? items.filter(it => it.folder === f.id).length), ` title="Carpeta «${esc(f.name)}»: clic para verla, suelta imágenes aquí para guardarlas, doble clic para renombrarla"`)}<button type="button" class="st-fdm" data-fdm="${esc(f.id)}" aria-label="Opciones de la carpeta ${esc(f.name)}" aria-haspopup="menu" title="Renombrar o eliminar">⋯</button></span>`).join('') +
      (fdEdit === 'new' ? `<input class="st-fdin" data-fdnew="1" placeholder="Nombre de la carpeta" maxlength="60" aria-label="Nombre de la carpeta nueva">` : `<button type="button" class="st-fdnew">+ Nueva carpeta</button>`);
    if (box._html !== html) { box._html = html; box.innerHTML = html; const inp = box.querySelector('.st-fdin'); if (inp) { inp.focus(); if (inp.dataset.fdr) inp.select(); } } // the same chips stay the same elements: a double click is not lost to a redraw
    box.querySelectorAll('.st-fd').forEach(b => { const on = b.dataset.fd === folderF; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function setFolder(id) { folderF = id; store.set('folder', id); closeFdMenu(); cerrarMas(false); requery(); }
  async function moveFiles(files, folder, quiet) { // folder: an id, or null (out of any folder)
    files = files.filter(f => itemOf(f)); if (!files.length) return;
    const prev = new Map(files.map(f => [f, itemOf(f).folder || null]));
    try { const r = await api('POST', '/api/media/move', { files, folder }); folders = r.folders || folders; }
    catch (err) { return say('No se pudo mover: ' + err.message, true); }
    for (const f of files) itemOf(f).folder = folder;
    sel.clear(); selecting = false; renderGrid(); refreshCounts();
    if (quiet) return;
    const where = folder ? `a «${folderName(folder)}»` : 'fuera de su carpeta';
    toast(`${files.length} ${files.length === 1 ? 'archivo movido' : 'archivos movidos'} ${where}.`, async () => { // DESHACER: each one back to where it was
      const back = new Map(); for (const [f, p] of prev) back.set(p, [...(back.get(p) || []), f]);
      for (const [p, fs] of back) { try { await api('POST', '/api/media/move', { files: fs, folder: p }); for (const f of fs) { const it = itemOf(f); if (it) it.folder = p; } } catch {} }
      await load({ full: false }); say('Deshecho.');
    });
  }
  async function saveFolderName(inp) {
    const name = inp.value.trim(), rid = inp.dataset.fdr, isNew = !!inp.dataset.fdnew;
    if (!name) { fdEdit = null; fdNewFor = null; renderFolders(); return; }
    try {
      if (isNew) {
        const files = fdNewFor || [];
        const r = await api('POST', '/api/media/folders', { name, files }); folders = r.folders || folders;
        for (const f of files) { const it = itemOf(f); if (it) it.folder = r.folder.id; }
        fdEdit = null; fdNewFor = null; if (files.length) { sel.clear(); selecting = false; }
        say(files.length ? `Carpeta «${r.folder.name}» creada con ${files.length} ${files.length === 1 ? 'archivo' : 'archivos'}.` : `Carpeta «${r.folder.name}» creada: arrastra imágenes a ella.`);
      } else {
        const r = await api('PATCH', '/api/media/folders/' + rid, { name }); folders = r.folders || folders; fdEdit = null; say(`Ahora se llama «${r.folder.name}».`);
      }
    } catch (err) { say(err.message.charAt(0).toUpperCase() + err.message.slice(1) + '.', true); inp.focus(); inp.select(); return; }
    renderGrid();
  }
  /** Carpetas en árbol: el servidor cuenta primero (409 «confirmar») y se borra con esa misma cuenta. Lo que use una publicación que aún no sale se queda en «Sin carpeta».
   *  Antes la página no mandaba nunca la confirmación y ninguna carpeta se podía borrar (24 dic 2026). */
  async function borrarArbol(f) {
    const url = '/api/media/folders/' + f.id; let r;
    try {
      const p = await api('DELETE', url).catch(e => { if (e.status === 409 && e.datos.confirmar) return e.datos; throw e; });
      if (!confirm(textoCarpeta(p))) return;
      r = await api('DELETE', url, { confirmar: p.confirmar, dejar: true });
    } catch (err) { return say('No se pudo eliminar: ' + (err.datos?.error === 'desfase' ? 'la carpeta cambió mientras tanto; inténtalo otra vez.' : err.message), true); }
    const fuera = async () => { if (!r.folders.some(x => x.id === folderF)) { folderF = 'all'; store.set('folder', 'all'); } await requery(); renderFolders(); };
    folders = r.folders; await fuera();
    toast(`Carpeta «${f.name}» borrada${r.archivos ? ` con ${r.archivos} ${r.archivos === 1 ? 'archivo' : 'archivos'}: 30 días en «Papelera»` : ''}.`, async () => {
      try { r = await api('POST', '/api/media/folders/deshacer', { token: r.deshacer.token }); folders = r.folders; await fuera(); say('Recuperada.'); } catch (err) { say('No se pudo deshacer: ' + err.message, true); }
    });
  }
  async function removeFolder(id) {
    const f = folders.find(x => x.id === id); if (!f) return;
    if (f.nTotal !== undefined) return borrarArbol(f); // con las carpetas en árbol, borrar una se lleva sus archivos a la papelera
    const n = f.n ?? items.filter(it => it.folder === id).length; // INF-03: the server's count, past what is loaded
    if (!confirm(`¿Eliminar la carpeta «${f.name}»?\n\n${n ? `Sus ${n} ${n === 1 ? 'archivo no se borra: queda' : 'archivos no se borran: quedan'} en «Sin carpeta».` : 'Está vacía.'}`)) return;
    try { const r = await api('DELETE', '/api/media/folders/' + id); folders = r.folders || folders.filter(x => x.id !== id); for (const it of known.values()) if (it.folder === id) it.folder = null; }
    catch (err) { return say('No se pudo eliminar: ' + err.message, true); }
    if (folderF === id) { folderF = 'all'; store.set('folder', 'all'); requery(); } else refreshCounts();
    say(`Carpeta «${f.name}» eliminada${n ? `; sus ${n} ${n === 1 ? 'archivo está' : 'archivos están'} en «Sin carpeta»` : ''}.`); renderGrid();
  }
  // the small menu of a folder: rename, remove
  let fdMenu = null;
  function closeFdMenu() { if (fdMenu) { fdMenu.remove(); fdMenu = null; } }
  function openFdMenu(btn) {
    const id = btn.dataset.fdm; if (fdMenu && fdMenu.dataset.for === id) return closeFdMenu(); closeFdMenu();
    fdMenu = document.createElement('div'); fdMenu.className = 'st-menu st-fdmenu'; fdMenu.setAttribute('role', 'menu'); fdMenu.dataset.for = id;
    fdMenu.innerHTML = `<button type="button" role="menuitem" data-fda="rename">${svg('lapiz')}<span>Renombrar</span></button><button type="button" role="menuitem" data-fda="remove" class="warn">${svg('trash')}<span>Eliminar la carpeta</span></button>`;
    el.appendChild(fdMenu);
    const r = btn.getBoundingClientRect(); fdMenu.style.left = Math.max(8, Math.min(innerWidth - fdMenu.offsetWidth - 8, r.left)) + 'px'; fdMenu.style.top = (r.bottom + 6) + 'px';
    fdMenu.querySelector('button').focus();
    fdMenu.addEventListener('click', e => { const a = e.target.closest('[data-fda]')?.dataset.fda; closeFdMenu(); if (a === 'rename') { fdEdit = id; renderFolders(); } if (a === 'remove') removeFolder(id); });
    fdMenu.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeFdMenu(); btn.focus(); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const b = [...fdMenu.querySelectorAll('button')], i = b.indexOf(document.activeElement); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); } });
  }
  {
    const box = $('.st-folders');
    box.addEventListener('click', e => {
      const fdm = e.target.closest('[data-fdm]'); if (fdm) return openFdMenu(fdm);
      if (e.target.closest('.st-fdnew')) { fdEdit = 'new'; fdNewFor = sel.size ? [...sel] : null; renderFolders(); return; }
      const fd = e.target.closest('[data-fd]'); if (fd) setFolder(fd.dataset.fd);
    });
    box.addEventListener('dblclick', e => { const fd = e.target.closest('[data-fd]'); if (fd && folders.some(f => f.id === fd.dataset.fd)) { fdEdit = fd.dataset.fd; renderFolders(); } });
    box.addEventListener('keydown', e => {
      const inp = e.target.closest('.st-fdin'); if (!inp) { if (e.key === 'F2') { const fd = e.target.closest('[data-fd]'); if (fd && folders.some(f => f.id === fd.dataset.fd)) { e.preventDefault(); fdEdit = fd.dataset.fd; renderFolders(); } } return; }
      e.stopPropagation(); // typing a name: no Estudio shortcut fires
      if (e.key === 'Enter') { e.preventDefault(); saveFolderName(inp); }
      if (e.key === 'Escape') { e.preventDefault(); fdEdit = null; fdNewFor = null; renderFolders(); box.querySelector('.st-fd.on')?.focus(); }
    });
    box.addEventListener('focusout', e => { const inp = e.target.closest?.('.st-fdin'); if (inp && !box.contains(e.relatedTarget)) setTimeout(() => { if (fdEdit && document.activeElement !== inp) saveFolderName(inp); }, 0); });
    // dropping pictures on a folder
    box.addEventListener('dragover', e => { const fd = e.target.closest('[data-fd]'); if (!dragFiles || !fd || fd.dataset.fd === 'all') return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; box.querySelectorAll('.drop').forEach(x => x !== fd && x.classList.remove('drop')); fd.classList.add('drop'); });
    box.addEventListener('dragleave', e => { const fd = e.target.closest('[data-fd]'); if (fd && !fd.contains(e.relatedTarget)) fd.classList.remove('drop'); });
    box.addEventListener('drop', e => { const fd = e.target.closest('[data-fd]'); if (!dragFiles || !fd || fd.dataset.fd === 'all') return; e.preventDefault(); e.stopPropagation(); fd.classList.remove('drop'); const files = dragFiles; dragFiles = null; el.classList.remove('st-dragging'); moveFiles(files, fd.dataset.fd === 'none' ? null : fd.dataset.fd); });
    // dragging a card (or all the selected ones, when it is one of them)
    const grid = $('.st-grid');
    grid.addEventListener('dragstart', e => {
      if (tel || e.target.tagName === 'AUDIO') { e.preventDefault(); return; } // V5.0: moving along a card's player is not dragging the card
      const c = e.target.closest?.('.st-card[data-f]');
      const files = c ? (sel.has(c.dataset.f) && sel.size > 1 ? [...sel] : [c.dataset.f]) : null;
      if (!files || !files.length) return;
      dragFiles = files; el.classList.add('st-dragging'); setTimeout(() => { if (dragFiles && $('.st-pop:has(.st-folders)')?.hidden) abrirPop('carpetas', { foco: false }); }, 0); // las carpetas se abren para soltar ahí
      e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-ao-media', JSON.stringify(files)); e.dataTransfer.setData('text/plain', files.length + ' archivo(s)');
      if (files.length > 1) { const b = document.createElement('div'); b.className = 'st-dragn'; b.textContent = `${files.length} archivos`; document.body.appendChild(b); e.dataTransfer.setDragImage(b, 20, 20); setTimeout(() => b.remove(), 0); }
    });
    grid.addEventListener('dragend', () => { if (dragFiles) cerrarMas(false); dragFiles = null; el.classList.remove('st-dragging'); $('.st-folders').querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); });
    // «Mover a…» in the selection bar (the keyboard's and the phone's way: a finger cannot drag here)
    el.addEventListener('change', e => {
      if (!e.target.classList.contains('st-mv')) return;
      const v = e.target.value; e.target.value = ''; if (!v || !sel.size) return;
      if (v === '__new') { fdEdit = 'new'; fdNewFor = [...sel]; renderFolders(); return; }
      moveFiles([...sel], v === 'none' ? null : v);
    });
    document.addEventListener('click', e => { if (fdMenu && !fdMenu.contains(e.target) && !e.target.closest('[data-fdm]')) closeFdMenu(); });
  }
  async function favMany(files) {
    const all = files.every(f => itemOf(f)?.fav);
    await Promise.all(files.map(async f => { const it = itemOf(f); if (!it) return; const was = it.fav; it.fav = !all; try { await api('PATCH', '/api/media/item/' + encodeURIComponent(f), { fav: it.fav }); } catch { it.fav = was; say('No se pudo guardar la favorita.', true); } }));
    renderGrid(); refreshCounts();
  }
  async function zip(files) {
    say(`Preparando ${files.length} archivo(s)…`);
    try {
      const r = await fetch('/api/media/zip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: files }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
      const url = URL.createObjectURL(await r.blob()), a = document.createElement('a');
      a.href = url; a.download = (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'estudio.zip'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
      say(`Descargado: ${files.length} archivo(s) en un ZIP.`);
    } catch (e) { say('No se pudo descargar: ' + e.message, true); }
  }
  async function uploadFiles(files, role) {
    let ok = 0, placed = 0; const done = [];
    for (const file0 of files) {
      let file = file0; if (necesitaJpeg(file0)) { try { file = await aJpegArchivo(file0); } catch (e) { say(e.message, true); continue; } } // el original no se toca: se sube su JPEG
      const vid = /^video\//.test(file.type), aud = /^audio\//.test(file.type) || /\.(mp3|wav|m4a)$/i.test(file.name); // V5.0: an audio too (to clone a voice, to transcribe), up to 20 MB
      if (!aud && !/^(image\/(png|jpeg|webp)|video\/(mp4|webm))$/.test(file.type)) { say(`«${file.name}»: solo PNG, JPG, WEBP, MP4, WEBM, MP3, WAV o M4A.`, true); continue; }
      if (aud && SV.checkCloneFile(file)) { say(`«${file.name}»: ${SV.checkCloneFile(file)}`, true); continue; }
      const cap = aud ? 20 : vid ? 25 : 12; if (file.size > cap * 1024 * 1024) { say(`«${file.name}» pasa de ${cap} MB.`, true); continue; }
      const slot = aud ? null : role; // an audio is never a frame or a reference — this file only: an image dropped with it still goes in
      say(`Subiendo «${file.name}»…`);
      try {
        const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('no pude leerlo')); fr.readAsDataURL(file); });
        const r = await new Promise((res, rej) => { // V4.2 (audit A16): with a percentage — a 25 MB video used to sit on «Subiendo…»
          const x = new XMLHttpRequest(); x.open('POST', '/api/media/upload'); x.setRequestHeader('content-type', 'application/json');
          x.upload.onprogress = ev => { if (ev.lengthComputable) say(`Subiendo «${file.name}»… ${Math.round(ev.loaded / ev.total * 100)} %`); };
          x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status < 300 ? res(j) : rej(new Error(j.error || x.statusText)); };
          x.onerror = () => rej(new Error('sin conexión con la oficina')); x.send(JSON.stringify({ name: file.name, data, ...(folders.some(f => f.id === folderF) ? { folder: folderF } : {}) }));
        });
        items.unshift(r.item); remember([r.item]); ok++; done.push(r.item);
        if (slot) { addMedia(slot, r.item.file); placed++; }
      } catch (e) { say(`«${file.name}»: ${e.message}`, true); }
    }
    if (ok) { say(`${ok === 1 ? 'Subida' : ok + ' subidas'}${placed ? ` y ${placed === ok ? (ok === 1 ? 'puesta' : 'puestas') : placed === 1 ? '1 puesta' : placed + ' puestas'} en «${roleName(role)}»` : ''}. Están en la pestaña Subidas.`); renderGrid(); refreshCounts(); }
    return done;
  }

  /* ---------- the lightbox ---------- */
  // 29 dic 2026 (diseño aprobado): el panel se ajusta al formato de la foto (--r), sin espacio vacío; X, Anterior y Siguiente sin recuadro; sin
  // botones de zoom, solo pantalla completa (F). «Más» es el mismo menú de la tarjeta.
  let lPanel = null, lPanelFrom = null;
  function fullScreen() {
    const m = $('.st-light .st-lmedia'); if (!m) return;
    if (document.fullscreenElement) { document.exitFullscreen?.().catch(() => {}); return; }
    if (!m.requestFullscreen) return toast('Este navegador no deja ver la imagen a pantalla completa.');
    m.requestFullscreen().catch(() => toast('Este navegador no dejó abrir la pantalla completa.'));
  }
  document.addEventListener('fullscreenchange', () => {
    const b = el.querySelector('.st-light [data-z="full"]'), on = !!document.fullscreenElement;
    if (b) { const t = on ? 'Salir de la pantalla completa (F)' : 'Pantalla completa (F)'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', t); b.title = t; }
  });
  // V4.9: Dimitri uploads a photo or sends creatives while the Estudio is open beside him: the gallery shows it now, not at the next 20-second refresh
  window.addEventListener('ao:media-changed', () => { if (isOn() && $('.st-light').hidden) load({ full: false }); });
  function closeLight() { const L = $('.st-light'); if (L.hidden) return; if (document.fullscreenElement && L.contains(document.fullscreenElement)) document.exitFullscreen?.().catch(() => {}); L.hidden = true; L.innerHTML = ''; lightIdx = -1; lightAt = null; lPanel = null; modal.close(L); if (lightFrom && document.contains(lightFrom)) lightFrom.focus({ preventScroll: true }); }
  /** Open the viewer on a file, wherever it is: a filter or a folder that hides it is cleared first. */
  async function lightFile(file, o = {}) {
    let i = shown().findIndex(x => x.file === file);
    if (i < 0) { // INF-03: a filter, a folder, a search or simply not loaded yet (an old file): everything, loaded down to it
      filter = 'all'; q = ''; folderF = 'all'; store.set('folder', 'all');
      renderGrid(); i = shown().findIndex(x => x.file === file);
      if (i < 0 && location.protocol.startsWith('http')) { await load({ full: false, upto: file }); i = shown().findIndex(x => x.file === file); }
    }
    if (i >= 0) light(i, o);
    return i >= 0;
  }
  /** INF-03: the next one in the viewer; at the end of what is loaded, the next page first. */
  async function lightNext(at) { if (at >= shown().length - 1 && nextCur) await loadMore(); const n = lightPos(); if (n >= 0 && n < shown().length - 1) light(n + 1); }
  const short = t => { const x = String(t || '').trim(); return x.length > 60 ? x.slice(0, 58) + '…' : x || 'sin texto'; };
  function panelHTML(it) {
    if (lPanel === 'dept') {
      const last = store.get('dept', '') || deptIni;
      return `<section class="st-lpanel" aria-labelledby="stDpT"><h3 id="stDpT">${svg('send')} Mandar a un departamento</h3>
        ${depts.length ? `<label class="st-plab">Departamento<select class="st-dpd">${depts.map(d => `<option value="${esc(d.key)}"${d.key === last ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
        <label class="st-plab" for="stDpQ">Qué hacer con ${it.kind === 'video' ? 'este video' : 'esta imagen'}</label><input id="stDpQ" class="st-dpq" maxlength="300" placeholder="Ej.: úsala en el post del lanzamiento del viernes">
        <p class="st-edn">Se crea una tarea para el departamento; su agente la recibe con este archivo de referencia.</p>
        <div class="st-edrow"><button type="button" class="st-dpgo pri">Crear la tarea</button><button type="button" data-lp="x">Cancelar</button></div>`
        : `<p class="st-edn">Ningún departamento usa el Estudio (Ajustes → Estudio).</p><div class="st-edrow"><button type="button" data-lp="x">Cerrar</button></div>`}
        <div class="st-edmsg" role="status" aria-live="polite"></div></section>`;
    }
    return '';
  }
  function paintPanel(it, focus = true) {
    const W = $('.st-light .st-lpwrap'); if (!W) return; W.innerHTML = panelHTML(it);
    if (focus && lPanel) { W.scrollIntoView({ block: 'nearest' }); (W.querySelector('textarea, input, select') || W.querySelector('button'))?.focus({ preventScroll: true }); }
  }
  function setPanel(it, p, from) { lPanel = lPanel === p ? null : p; lPanelFrom = from || null; paintPanel(it); if (!lPanel && lPanelFrom && document.contains(lPanelFrom)) lPanelFrom.focus({ preventScroll: true }); }
  function closePanel() { if (!lPanel) return false; lPanel = null; const W = $('.st-light .st-lpwrap'); if (W) W.innerHTML = ''; el.querySelectorAll('.st-light [aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')); (lPanelFrom && document.contains(lPanelFrom) ? lPanelFrom : $('.st-light .st-lx'))?.focus({ preventScroll: true }); return true; }
  async function sendToDept(it) {
    const P = $('.st-light .st-lpanel'); if (!P) return; const msg = P.querySelector('.st-edmsg'), inp = P.querySelector('.st-dpq'), go = P.querySelector('.st-dpgo'), dept = P.querySelector('.st-dpd')?.value;
    if (!go || go.disabled) return;
    const text = inp.value.trim(); if (!text) { msg.textContent = 'Escribe en una línea qué hacer con ella.'; inp.focus(); return; }
    if (!isLive() || !location.protocol.startsWith('http')) { msg.textContent = 'Esto necesita la oficina real (ábrela con el iniciador).'; return; }
    store.set('dept', dept); go.disabled = true; go.textContent = 'Creando…';
    try {
      const r = await api('POST', '/api/media/to-dept', { file: it.file, dept, text }), name = (depts.find(d => d.key === dept) || {}).name || dept;
      closePanel(); toast(`Tarea creada en ${name}: «${short((r.task && r.task.title) || text)}».`);
    } catch (err) { go.disabled = false; go.textContent = 'Crear la tarea'; msg.textContent = 'No se pudo: ' + err.message; }
  }
  /** Where the picture in the viewer sits in shown() now: load() (a job ending while it is open) can move it, so the file is the truth, not lightIdx. */
  function lightPos() { if (!lightAt) return -1; const k = shown().findIndex(x => x.file === lightAt); if (k >= 0) lightIdx = k; return k; }
  function light(i, o = {}) {
    const list = shown(); const it = list[i]; if (!it) return; if (lightIdx < 0) lightFrom = document.activeElement; lightIdx = i; lightAt = it.file;
    const L = $('.st-light'); L.hidden = false; modal.open(L);
    const aud = it.kind === 'audio', vid = it.kind === 'video', cap = SV.soundCaption(it, voices) || {};
    lPanel = o.panel || null; lPanelFrom = null;
    const setTxt = it.settings ? Object.entries(it.settings).map(([k, v]) => `${LBL[k] || k}: ${typeof v === 'boolean' ? (v ? 'sí' : 'no') : VAL[v] || v}`).join(' · ') : '';
    const used = it.media ? Object.entries(it.media).flatMap(([r, fs]) => fs.map(f => [r, f])) : [];
    const orig = it.versionOf ? itemOf(it.versionOf) : null, vers = (it.versions || []).map(itemOf).filter(Boolean), pareja = CMP.conSuPareja(it, itemOf); // IMG-14
    const ac = AC.acciones(it, capDe(it)), cal = ac.grupos.flatMap(g => g.items).find(x => x.id === 'cal');
    const enMas = { ...ac, grupos: ac.grupos.map(g => ({ ...g, items: g.items.filter(x => x.id !== 'fav' && x.id !== 'cal') })).filter(g => g.items.length) }; // lo que ya está a la vista no se repite en «Más»
    const pos = `${GF.miles((jumped.has(it.file) ? jumped.get(it.file) : i) + 1)} de ${GF.miles(nextCur ? total : list.length)}`;
    L.innerHTML = `<div class="st-lbox${aud ? ' st-lsolo' : ''}" style="--r:${aud ? 1 : (1 / aspect(it)).toFixed(4)}">
      <div class="st-lmedia">${aud ? `<div class="st-laud"><span class="st-laic" aria-hidden="true">${svg(cap.badge === 'MÚSICA' ? 'note' : 'mic')}</span>${cap.voice ? `<span class="st-lvoz">Voz: <b>${esc(cap.voice)}</b></span>` : cap.instrumental ? '<span class="st-lvoz">Instrumental</span>' : ''}<audio src="${src(it)}" controls preload="metadata" aria-label="Escuchar: ${esc(short(it.prompt))}"></audio></div>`
        : `${vid ? `<video src="${src(it)}" controls autoplay playsinline></video>` : `<img src="${src(it)}" alt="${esc(String(it.prompt).slice(0, 120))}" draggable="false">`}<button type="button" class="st-lfull" data-z="full" aria-pressed="false" aria-label="Pantalla completa (F)" title="Pantalla completa (F)">${svg('full')}</button>`}</div>
      <div class="st-linfo"><div class="st-lpos"><button type="button" class="st-lnav prev" aria-label="Anterior" title="Anterior (←)"${i > 0 ? '' : ' disabled'}>${svg('izq')}</button><span aria-live="polite">${pos}</span><button type="button" class="st-lnav next" aria-label="Siguiente" title="Siguiente (→)"${i < list.length - 1 || nextCur ? '' : ' disabled'}>${svg('der')}</button><button type="button" class="st-lx" aria-label="Cerrar" title="Cerrar (Esc)">${svg('x')}</button></div>
      <div class="st-ltxt">
      ${it.versionOf ? `<p class="st-lver">Versión de ${orig ? `<button type="button" class="st-lk" data-vf="${esc(orig.file)}" title="Abrir la original">«${esc(short(orig.prompt))}»</button>` : 'una imagen que ya no está en la galería'}</p>` : ''}
      ${cap.label ? `<h3 class="st-lslab">${cap.label}</h3>` : ''}<p class="st-lp">${esc(it.prompt)}</p>
      <p class="st-meta">${it.upload ? 'Subida por ti' : `${esc(it.modelName || it.model || it.provider)} · ${esc(who(it))}`} · ${esc(when(it.at))}${it.w ? ` · ${it.w}×${it.h}` : ''}${it.cost ? ` · ~US$${it.cost}` : ''}</p>
      ${setTxt ? `<p class="st-meta">${esc(setTxt)}</p>` : ''}${it.qa ? `<p class="st-meta">${banco.qaHTML(it)}</p>` : ''}
      ${used.length ? `<div class="st-lused">${used.map(([r, f]) => `<span title="${esc(ROLE[r] || r)}">${isVid(f) ? svg('vid') : `<img src="${src(f)}" alt="">`}<i>${esc(ROLE[r] || r)}</i></span>`).join('')}</div>` : ''}
      ${vers.length ? `<div class="st-lvers"><h3>Versiones (${vers.length})</h3><div>${vers.map((v, k) => `<button type="button" data-vf="${esc(v.file)}" aria-label="Abrir la versión ${k + 1}: ${esc(short(v.prompt))}" title="${esc(v.prompt)}"><img src="${src(v)}" alt=""></button>`).join('')}</div></div>` : ''}
      ${pareja ? `<button type="button" class="st-lk" data-l="cmp" title="${esc(pareja.titulo)}, con una cortina">${it.versionOf ? 'Comparar con la original' : 'Comparar con su versión'}</button>` : ''}
      <p class="st-lsay" role="status"></p><div class="st-lpwrap"></div></div>
      <div class="st-lacts"><a class="st-la" href="${src(it)}" download="${esc(dlName(it))}">${svg('down')}Descargar</a><button type="button" class="st-la" data-l="fav" aria-pressed="${!!it.fav}">${svg('corazon', it.fav ? 'fill st-coral' : '')}Favorita</button><button type="button" class="st-la st-more" data-l="menu" aria-haspopup="menu" aria-expanded="false">${svg('dots')}Más</button>${cal ? `<button type="button" class="st-la pri" data-l="cal" title="${esc(cal.title)}">${svg('send')}Publicar</button>` : ''}</div>
      </div>${menuHTML(it, enMas)}</div>`;
    if (lPanel) paintPanel(it); else L.querySelector('.st-lx').focus();
    L.onclick = e => {
      if (e.target === L || e.target.closest('.st-lx')) return closeLight();
      const at = lightPos() < 0 ? i : lightIdx;
      if (e.target.closest('.st-lnav.prev') && at > 0) { light(at - 1); L.querySelector('.st-lnav.prev')?.focus(); return; }
      if (e.target.closest('.st-lnav.next') && (at < shown().length - 1 || nextCur)) { lightNext(at).then(() => L.querySelector('.st-lnav.next')?.focus()); return; }
      if (e.target.closest('[data-z="full"]')) return fullScreen();
      const vf = e.target.closest('[data-vf]'); if (vf) { lightFile(vf.dataset.vf); return; }
      if (e.target.closest('[data-lp="x"]')) { closePanel(); return; }
      if (e.target.closest('.st-dpgo')) { sendToDept(it); return; }
      const b_ = e.target.closest('[data-l], [data-a]'), a = b_ && (b_.dataset.l || b_.dataset.a); if (!a) return;
      if (a === 'menu') { openMenu(L.querySelector('.st-lbox'), e.detail === 0); return; }
      if (a === 'copy') copiar(it);
      if (a === 'othervoice') { closeLight(); otherVoice(it); }
      if (a === 'dept') setPanel(it, a, L.querySelector('.st-more'));
      if (a === 'dimitri' && ctx.askDimitri) { closeLight(); ctx.askDimitri([it.file]); }
      if (a === 'vary') { vary(it, { btn: L.querySelector('.st-more'), decir: (t, malo) => { const o = L.querySelector('.st-lsay'); if (o) { o.textContent = t; o.classList.toggle('err', !!malo); } } }); } // IMG-12: Variar stays in the viewer
      if (a === 'again') desdeVisor(it, () => reuse(it));
      if (a === 'anim') desdeVisor(it, () => animate(it));
      if (a === 'ref') desdeVisor(it, () => useAsRef(it));
      if (a === 'cal' && ctx.toCalendar) { closeLight(); learn(it.file, 'calendario'); ctx.toCalendar(it.file, it.kind, it.prompt); }
      if (a === 'fav') favMany([it.file]).then(() => { const k = lightPos(); if (k >= 0) light(k); });
      if (a === 'del') trashMany([it.file]);
      if (a === 'task') { closeLight(); close(); ctx.openTask(it.task); }
      if (a === 'move') { closeLight(); moverA(it); }
      if (a === 'preset') { closeLight(); presetDe(it); }
      if (a === 'cmp') { const p = CMP.conSuPareja(it, itemOf); if (p) { closeLight(); comparar(p.items, p.titulo); } }
    };
  }
  /** The viewer's keys: Esc, ← → (la de al lado), F. Typing in its panel: Esc closes the panel, Ctrl+Enter sends. */
  function lightKey(e, typing) {
    if (typing) { if (e.key === 'Escape') { e.preventDefault(); closePanel(); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('.st-light .st-dpgo')?.click(); } return; }
    if (e.key === 'Escape') { if (!closePanel()) closeLight(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const at = lightPos();
    if (e.key === 'ArrowLeft' && at > 0) return light(at - 1);
    if (e.key === 'ArrowRight' && at >= 0 && (at < shown().length - 1 || nextCur)) return lightNext(at);
    if (e.key === 'f' || e.key === 'F') { if ($('.st-light [data-z="full"]')) { e.preventDefault(); fullScreen(); } return; }
  }

  /* ---------- events ---------- */
  const copiar = it => (navigator.clipboard ? navigator.clipboard.writeText(it.prompt) : Promise.reject()).then(() => toast('Copiada.'), () => toast('Este navegador no dejó copiar.'));
  function closeMenus(except) { el.querySelectorAll('.st-menu:not([hidden]):not(.st-fdmenu)').forEach(m => { /* a folder's menu closes on its own */ if (m === except) return; m.hidden = true; m.closest('.st-card')?.classList.remove('menu-on'); m.closest('.st-card, .st-lbox')?.querySelector('.st-more')?.setAttribute('aria-expanded', 'false'); }); }
  function openMenu(card, focusFirst) {
    const m = card.querySelector('.st-menu'), b = card.querySelector('.st-more'); if (!m || !b) return;
    if (!m.hidden) { closeMenus(); b.focus(); return; }
    closeMenus(); m.hidden = false; card.classList.add('menu-on'); b.setAttribute('aria-expanded', 'true');
    const r = b.getBoundingClientRect(), W = m.offsetWidth, H = m.offsetHeight; // fixed: a card is overflow-hidden and a short banner would cut the menu
    m.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.right - W)) + 'px';
    m.style.top = (r.bottom + 6 + H > innerHeight - 8 ? Math.max(8, r.top - H - 6) : r.bottom + 6) + 'px';
    if (focusFirst) [...m.querySelectorAll('[role="menuitem"]')].find(x => x.offsetParent)?.focus(); // the first one shown (the star and the main action hide in it on a mouse screen)
  }
  $('.st-grid').addEventListener('scroll', () => closeMenus(), { passive: true });
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-open="settings"]')) { if (ctx.openSettings) ctx.openSettings('estudio'); return; } // V4.5: the caps live in Ajustes → Estudio
    if (!e.target.closest('.st-more')) closeMenus();
    if (!e.target.closest('.st-mwrap')) openList(false);
    const kb = e.target.closest('[data-kind]'); if (kb) { cerrarMas(true); return setKind(kb.dataset.kind); }
    if (e.target.closest('.st-mpick')) return openList();
    const mo = e.target.closest('.st-mo'); if (mo && !mo.disabled) { $('.st-keyhelp').hidden = true; if (mo.dataset.id === 'auto') { auto = true; store.set('auto.image', true); aplicarAuto(); openList(false); renderPick(); renderModel(); $('.st-mpick').focus(); return; } if (kind === 'image') { auto = false; store.set('auto.image', false); } modelOf[kind] = mo.dataset.id; store.set('model.' + kind, mo.dataset.id); /* IMG-36: a model chosen by hand turns «Automático» off */ openList(false); renderPick(); renderModel(); $('.st-mpick').focus(); return; }
    const nvb = e.target.closest('[data-nivel]'); if (nvb) { cerrarMas(true); setNivel(nvb.dataset.nivel); if (!nvb.offsetParent) [...el.querySelectorAll('.st-nivel [data-nivel]')].find(b => b.offsetParent)?.focus(); return; } // Fase 6: the pressed one may hide (Básico shows only «Avanzado»): the focus is not lost
    const sg = e.target.closest('[data-sug]'); if (sg) { const S_ = $('.st-sug'); if (sg.dataset.sug === 'usar') { const mio = $('.st-prompt').value; $('.st-prompt').value = S_.dataset.p || ''; toast('Puse la propuesta.', () => { $('.st-prompt').value = mio; estimate(); $('.st-prompt').focus(); }); if (aplicarAuto()) { renderPick(); renderModel(); } estimate(); } S_.hidden = true; $('.st-prompt').focus(); return; } // IMG-35
    if (e.target.closest('.st-gen .st-pop :is(.st-m, .st-ar, .st-qc)')) cerrarMas(true); // en «Crear», elegir cierra el menú
    { const x = e.target.closest('[data-alterna]'); if (x) { const a = x.dataset.alterna; if (estilo.has(a)) estilo.delete(a); else estilo.add(a); renderModel(); bancoState(); return; } }
    { const x = e.target.closest('[data-rolde]'); if (x) { const a = x.dataset.rolde, r = x.dataset.arol, m = cur(); if (!media[r].includes(a)) { for (const q of Object.keys(media)) media[q] = media[q].filter(y => y !== a); if (m && m.roles[r] === 1) media[r] = []; media[r].push(a); } renderModel(); return; } }
    { const x = e.target.closest('[data-pl]'); if (x) { const p = plantillasL.find(y => y.id === x.dataset.pl); if (p) aplicarPlantilla(p); return; } }
    { const x = e.target.closest('[data-plx]'); if (x) { cerrarMas(false); borrarPlantilla(x.dataset.plx); return; } }
    if (e.target.closest('.st-dic')) { $('.st-prompt').focus(); document.getElementById('aoDictado')?.click(); return; }
    if (e.target.closest('.st-calb')) { const C = $('.st-calc'); C.hidden = !C.hidden; $('.st-calb').setAttribute('aria-expanded', String(!C.hidden)); return; }
    const arb = e.target.closest('[data-ar]'); if (arb) { setSetting('aspectRatio', arb.dataset.ar); renderModel(); return; }
    const qcb = e.target.closest('[data-qset]'); if (qcb) { setSetting(qcb.dataset.qset, qcb.dataset.v); renderModel(); el.querySelector(`[data-qset="${qcb.dataset.qset}"][data-v="${CSS.escape(qcb.dataset.v)}"]`)?.focus(); return; }
    const qnb = e.target.closest('[data-qty]'); if (qnb) { qty = +qnb.dataset.qty || 1; estimate(); el.querySelector(`[data-qty="${qty}"]`)?.focus(); return; }
    if (e.target.closest('.st-fold')) { el.classList.add('st-folded'); store.set('fold', true); relayout(); $('.st-unfold').focus(); return; }
    if (e.target.closest('.st-unfold')) { el.classList.remove('st-folded'); store.set('fold', false); relayout(); $('.st-prompt').focus(); return; }
    if (e.target.closest('.st-open-engs, .st-engbtn')) { cerrarMas(); openEngs(); return; } // IMG-50: the engines, in their own panel (they were at the bottom of the composer)
    { const pb = e.target.closest('[data-pop]'); if (pb && el.contains(pb)) { abrirPop(pb.dataset.pop, { foco: e.detail === 0 }); return; } }
    if (e.target.isConnected && !e.target.closest('.st-popw') || e.target.closest('.st-pop [data-pt]')) cerrarMas(false);
    { const f = e.target.closest('[data-filtro]'); if (f) { filter = f.dataset.filtro === 'all' ? 'all' : GF.ponFiltro(filter, f.dataset.filtro); pintarLinea(); requery(); return; } }
    { const x = e.target.closest('[data-quita]'); if (x) { if (x.dataset.quita === 'filtro') filter = GF.ponFiltro(filter, x.dataset.v); else if (x.dataset.quita === 'q') q = ''; else { setFolder('all'); return; } requery(); return; } }
    if (e.target.closest('.st-histbtn')) { cerrarMas(false); openHist(); return; }
    if (e.target.closest('.st-binbtn')) { cerrarMas(false); openBin(); return; }
    if (e.target.closest('.st-vopen, .st-vcta')) { openVoices(); return; } // V5.0 · EST-14: also from step 1 when Voz is chosen
    const lt = e.target.closest('[data-ltag]'); if (lt) { insertTag(lt.dataset.ltag); return; }
    if (e.target.closest('.st-new')) { const antes = fotoBorrador(); $('.st-prompt').value = ''; media = { start: [], end: [], reference: [], video: [] }; estilo = new Set(); $('.st-sug').hidden = true; clearFieldErr(); renderModel(); $('.st-prompt').focus(); if (BR.vacio(antes)) say('«Crear» ya estaba vacío.'); else { borrador.guardar(antes); say(''); toast('Vacío: empieza una idea nueva.', () => volverBorrador(borrador.deshacer())); } return; } // IMG-10: «Vaciar», with DESHACER
    if (e.target.closest('.st-upbtn')) { uploadRole = null; $('.st-file').click(); return; }
    if (e.target.closest('.st-retry')) { load(); return; }
    if (e.target.closest('.st-all')) { q = ''; folderF = 'all'; store.set('folder', 'all'); filter = 'all'; requery(); return; } // INF-03: everything, the search too
    if (e.target.closest('.st-morebtn')) { loadMore(); return; }
    const sl = e.target.closest('[data-slot]'); if (sl) { if (kind === 'image' && auto && sl.dataset.slot === 'reference') { aplicarAuto(1); renderPick(); renderModel(); } uploadRole = sl.dataset.slot; $('.st-file').accept = uploadRole === 'video' ? 'video/mp4,video/webm' : 'image/png,image/jpeg,image/webp'; $('.st-file').click(); return; }
    if (e.target.closest('.st-plsave')) { const f = $('.st-plform'); f.hidden = !f.hidden; if (!f.hidden) { const sel_ = plantillasL.find(x => x.id === plSel); $('.st-plname').value = sel_ ? sel_.nombre : ''; $('.st-plname').focus(); } return; } // IMG-46
    if (e.target.closest('.st-plok')) { guardarPlantilla($('.st-plname').value); return; }
    if (e.target.closest('.st-plno')) { $('.st-plform').hidden = true; $('[data-pop="crearmas"]').focus(); return; }
    const gp = e.target.closest('[data-gpick]'); if (gp) { picking = gp.dataset.gpick; renderSel(); return; }
    const us = e.target.closest('[data-unslot]'); if (us) { for (const r of Object.keys(media)) media[r] = media[r].filter(x => x !== us.dataset.unslot); renderModel(); return; }
    const bb = e.target.closest('[data-b]');
    if (bb) {
      const b = bb.dataset.b, files = [...sel];
      if (b === 'unpick') { picking = null; renderSel(); }
      if (b === 'none') { sel.clear(); selecting = false; renderGrid(); }
      if (b === 'all') { for (const it of shown()) sel.add(it.file); renderGrid(); }
      if (b === 'clear') { sel.clear(); renderGrid(); }
      if (b === 'fav') favMany(files);
      if (b === 'zip') zip(files);
      if (b === 'dl') files.forEach((f, i) => setTimeout(() => { const it = itemOf(f); if (!it) return; const a = document.createElement('a'); a.href = src(it); a.download = dlName(it); document.body.appendChild(a); a.click(); a.remove(); }, i * 350)); // una por una; juntas en un archivo, ZIP
      if (b === 'del') trashMany(files); // V4.2 (audit A27): like the card — straight to the bin, with DESHACER
      if (b === 'cmp') comparar(files.map(itemOf)); // IMG-14
      if (b === 'lote') editarEnLote(files); // banco de presets F2 (§6.1): «Editar en lote…»
      return;
    }
    if (e.target.closest('.st-enh')) {
      const p = $('.st-prompt').value.trim(); if (!p) { $('.st-prompt').focus(); return say('Escribe primero la idea, aunque sea corta.', true); }
      if (!isLive()) return say('Mejorar necesita la oficina real.', true);
      const b = $('.st-enh'); b.disabled = true; b.querySelector('span').textContent = 'Pensando…';
      try { const r = await api('POST', '/api/media/enhance', { prompt: p, kind, lang: 'es' }), S_ = $('.st-sug'); // es una propuesta: Abrinay la toma o la deja (28 dic 2026)
        S_.dataset.p = r.prompt; S_.querySelector('.st-sugt').textContent = r.prompt; S_.hidden = false; say(''); S_.querySelector('[data-sug="usar"]').focus(); }
      catch (err) { say(err.message, true); }
      b.disabled = false; b.querySelector('span').textContent = 'Mejorar'; return;
    }
    if (e.target.closest('.st-go')) {
      if (bancoManda()) { banco.generar(); return; } // with presets (Avanzado), GENERAR is the bank's (its plan and its cost); a plan that cannot run lights up what is missing (IMG-41)
      if (!isLive()) return say('El Estudio necesita la oficina real (ábrela con el iniciador).', true);
      const m = cur(); if (!m) { const o = offModel(); return o ? keyHelp(o) : say('Elige un modelo.', true); } // V5.0: Voz / Música without the key say how to switch it on
      const miss = (m.needs || []).find(r => !media[r].length); if (miss) return fieldErr('slot', `${m.name} necesita «${roleName(miss)}»: súbela o elígela de la galería.`);
      const ps = [$('.st-prompt').value.trim()].filter(Boolean);
      if (!ps.length && !(m.needs || []).includes('video')) return fieldErr('prompt', kind === 'audio' ? 'Escribe el texto que leerá la voz.' : kind === 'music' ? (settingsOf(m).instrumental ? 'Describe la música: género, ánimo, instrumentos.' : 'Escribe la letra (o marca «Instrumental» y descríbela).') : 'Escribe qué quieres crear: qué se ve, el estilo, la luz.');
      if (sound()) { const lim = limitNow(), len = $('.st-prompt').value.trim().length; if (len > lim) return fieldErr('prompt', `${m.name} lee como mucho ${SV.num(lim)} caracteres: sobran ${(len - SV.num(lim))}.`); }
      if (kind === 'audio' && m.settings.voiceId && !String(settingsOf(m).voiceId || '').trim()) { ($('.st-vsel') || $('.st-vid'))?.focus(); return say('Elige una voz.', true); }
      if (busy || !(await okCosto(estimate(), { nota: `Con ${m.name}` }))) return; // siempre avisa del precio, cueste lo que cueste
      return generate(ps.length ? ps : ['']);
    }
    const kh = e.target.closest('[data-kh]'); if (kh) {
      const K = $('.st-keyhelp'); K.hidden = true;
      if (kh.dataset.kh === 'test' && K.dataset.test) { modelOf[kind] = K.dataset.test; renderPick(); renderModel(); say('Con el motor de prueba: gratis, tarjetas de muestra para ver el flujo. Pulsa Generar.'); $('.st-go').focus(); }
      if (kh.dataset.kh === 'engs') openEngs();
      return;
    }
    const fr = e.target.closest('[data-free]'); if (fr) { modelOf[kind] = fr.dataset.free; store.set('model.' + kind, fr.dataset.free); renderPick(); renderModel(); renderGrid(); showPane('gen'); $('.st-prompt').focus(); say('Con el motor de prueba: gratis, tarjetas de muestra para ver el flujo. Escribe la idea y pulsa Generar.'); return; } // IMG-05
    const pt = e.target.closest('[data-pt]'); if (pt) { showPane(pt.dataset.pt); return; }
    const jt = e.target.closest('.st-job');
    if (jt) {
      const a = e.target.closest('[data-j]')?.dataset.j, id = jt.dataset.job; if (!a) return;
      try {
        const jj = jobs.find(x => x.id === id);
        if (a === 'cancel' && jj && jj.state === 'running' && jj.engine !== 'prueba') { askCancel.add(id); renderGrid(); el.querySelector(`[data-job="${id}"] [data-j="cancel-no"]`)?.focus(); return; }
        if (a === 'cancel-no') { askCancel.delete(id); renderGrid(); return; }
        if (a === 'cancel' || a === 'cancel-yes') { askCancel.delete(id); const r = await api('POST', `/api/media/jobs/${id}/cancel`); jobs = jobs.map(j => j.id === id ? r.job : j); say(jj && jj.state === 'queued' ? 'Cancelado antes de empezar: no se cobra.' : 'Cancelado.'); }
        if (a === 'retry') { const mj = jj && models.find(x => x.id === jj.model), sj = (jj && jj.s) || {}, nj = ((jj && jj.n) || 1) * (Number(sj.batchSize) || 1); if (!(await okCosto(mj ? SV.unitCost(mj, { ...settingsOf(mj), ...sj }, String(jj.prompt || '').length) * nj : 0, { titulo: vasACrear(jj ? SV.kindOfItem(jj) : kind, nj), nota: 'El mismo pedido, otra vez', sinPrecio: !mj }))) return; const r = await api('POST', `/api/media/jobs/${id}/retry`); await api('DELETE', `/api/media/jobs/${id}`).catch(() => {}); jobs = [r.job, ...jobs.filter(j => j.id !== id)]; say('Reintentando…'); }
        if (a === 'forget') { await api('DELETE', `/api/media/jobs/${id}`); jobs = jobs.filter(j => j.id !== id); }
        if (a === 'other' && jj) { reuse({ prompt: jj.prompt, model: jj.model, settings: jj.s, media: jj.media, kind: jj.kind, wanted: jj.wanted }, true); showPane('gen'); openList(true); say('El mismo pedido, en «Crear»: elige otro modelo y pulsa Generar.'); return; } // IMG-04: the fix the error points at
      } catch (err) { say(err.message, true); }
      renderGrid(); watch(); return;
    }
    const cd = e.target.closest('.st-card[data-f]'); if (!cd) return;
    const it = itemOf(cd.dataset.f); if (!it) return;
    if (picking) { // choosing a file for a slot
      e.preventDefault();
      if (typeof picking === 'object') { if (/\.(mp4|webm|mp3|wav|flac|m4a|ogg)$/i.test(it.file)) return say('Ahí va una imagen.', true); const p = picking; picking = null; renderSel(); learn(it.file, 'ref'); say(''); p.take(it.file); showPane('gen'); return; } // the bank's own slots (tu foto, una referencia)
      if (addMedia(picking, it.file)) { const r = picking; picking = null; renderSel(); learn(it.file, 'ref'); say(`Puesta en «${roleName(r)}».`); }
      return;
    }
    const ck = e.target.closest('.st-ck');
    if (ck || ((selecting || sel.size) && e.target.closest('.st-thumb'))) { // selecting: a click toggles, Shift extends from the last one
      e.preventDefault();
      const list = shown(), idx = list.indexOf(it);
      if (e.shiftKey && lastPick >= 0) { const [a, b] = [Math.min(lastPick, idx), Math.max(lastPick, idx)]; for (const x of list.slice(a, b + 1)) sel.add(x.file); }
      else if (sel.has(it.file)) sel.delete(it.file); else sel.add(it.file);
      lastPick = idx; renderGrid(); return;
    }
    if (e.target.closest('.st-thumb')) return light(shown().indexOf(it));
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'menu') { openMenu(cd, e.detail === 0); return; } // opened from the keyboard: the first item takes the focus
    if (a === 'fav') favMany([it.file]);
    if (a === 'del') trashMany([it.file]);
    if (a === 'again') reuse(it);
    if (a === 'anim') animate(it);
    if (a === 'ref') useAsRef(it);
    if (a === 'vary') vary(it);
    if (a === 'cal' && ctx.toCalendar) { learn(it.file, 'calendario'); ctx.toCalendar(it.file, it.kind, it.prompt); } // Contenido opens (and the Estudio steps aside) with a new piece that carries this file
    if (a === 'usar' && pickFor) { const k = pickFor.ids.indexOf(it.file); if (k >= 0) pickFor.ids.splice(k, 1); else { pickFor.ids.push(it.file); learn(it.file, 'pieza'); } paintFor(); }
    if (a === 'othervoice') otherVoice(it); // V5.0
    if (a === 'copy') copiar(it);
    if (a === 'dept') lightFile(it.file, { panel: 'dept' });
    if (a === 'dimitri' && ctx.askDimitri) ctx.askDimitri([it.file]);
    if (a === 'preset') presetDe(it); // banco de presets: «Guardar como preset» (§7.4)
    if (a === 'move') moverA(it);
    if (a === 'task' && it.task && ctx.openTask) { close(); ctx.openTask(it.task); } // V4.2 (audit A25)
  });
  el.addEventListener('change', e => {

    if (e.target.classList.contains('st-file')) { const fs = [...e.target.files]; e.target.value = ''; e.target.accept = 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/heic,image/heif,.heic,.heif,video/mp4,video/webm,audio/mpeg,audio/wav,audio/mp4,audio/x-m4a,.m4a'; uploadFiles(fs, uploadRole); uploadRole = null; return; }
    if (e.target.matches?.('[data-msort], [data-mmaker]')) { store.set(e.target.hasAttribute('data-msort') ? 'msort' : 'mmaker', e.target.value); const qv = $('.st-mq input')?.value || ''; renderList(qv); $(e.target.hasAttribute('data-msort') ? '[data-msort]' : '[data-mmaker]')?.focus(); return; }
    if (e.target.classList.contains('st-vsel')) { if (e.target.value) setVoice(e.target.value); return; } // V5.0: a voice from the list fills the field
    if (e.target.classList.contains('st-vid')) { setVoice(e.target.value.trim()); return; }
    const k = e.target.dataset?.set; if (k && cur()) { setSetting(k, e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value); if (k === 'instrumental') paintStep3(); if (k === 'aspectRatio') renderModel(); else estimate(); }
  });
  el.addEventListener('input', e => {
    if (e.target.classList.contains('st-prompt')) { clearFieldErr(); if (VB() && e.target.value === '/') { e.target.value = ''; setNivel('avanzado'); banco.abrir('banco'); return; } if (bancoManda()) banco.replan(); if (aplicarAuto()) { renderPick(); renderModel(); } } // «/» at the start opens the bank (§7.1); the idea goes into its plan
    if (e.target.closest('.st-mq')) { const v = e.target.value; renderList(v); const i = $('.st-mq input'); i.focus(); i.setSelectionRange(v.length, v.length); return; }
    if (e.target.type === 'range' && e.target.dataset.set && cur()) { const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = e.target.value + (e.target.dataset.set === 'duration' ? ' s' : ''); setSetting(e.target.dataset.set, +e.target.value); }
    if (e.target.classList.contains('st-vid')) { const v = e.target.value.trim(); setSetting('voiceId', v); $('#stVidH').textContent = voiceHint(v); } // V5.0: the hint says whose voice it is while typing
    if (e.target.closest('.st-vocov')) return; // the Voces panel's own fields
    estimate();
  });
  // drop files: on a slot they go into it, anywhere else they are uploaded to the gallery
  // IMG-38 (6 Oct 2026): dropped on the idea, a picture (from the computer or the gallery) is a reference; anywhere else it is uploaded
  const enIdea = e => e.target.closest && e.target.closest('.st-pwrap') && !$('.st-gen').hidden && kind === 'image';
  el.addEventListener('dragover', e => { const pw = $('.st-pwrap'), aqui = enIdea(e); pw.classList.toggle('st-dropref', !!aqui); if (aqui && dragFiles) e.preventDefault(); if (!dragFiles && [...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); el.classList.toggle('st-drop', !aqui); } });
  el.addEventListener('dragleave', e => { if (e.target === el || !el.contains(e.relatedTarget)) el.classList.remove('st-drop'); });
  el.addEventListener('drop', e => {
    const aqui = enIdea(e); $('.st-pwrap').classList.remove('st-dropref');
    if (aqui && (dragFiles || e.dataTransfer?.files?.length) && kind === 'image' && auto) { aplicarAuto(1); renderPick(); renderModel(); }
    if (aqui && dragFiles) { e.preventDefault(); const fs = dragFiles.filter(f => !isVid(f) && !/\.(mp3|wav|m4a)$/i.test(f)); let n = 0; for (const f of fs) if (addMedia('reference', f)) { n++; learn(f, 'ref'); } say(n ? `${n === 1 ? 'Imagen puesta' : `${n} imágenes puestas`} de referencia.` : 'Este modelo no acepta imágenes: elige «Automático» u otro.', !n); return; }
    if (dragFiles || !e.dataTransfer?.files?.length) return; e.preventDefault(); el.classList.remove('st-drop'); const slot = e.target.closest('.st-slot'); uploadFiles([...e.dataTransfer.files], slot ? slot.dataset.role : aqui && cur()?.roles.reference ? 'reference' : null);
  });
  el.addEventListener('paste', async e => { const fs = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type)); if (!fs.length) return; e.preventDefault(); const m = cur(); const role = m && m.roles.reference ? 'reference' : m && m.roles.start ? 'start' : null;
    const up = await uploadFiles(fs, role); if (!up.length) return;
    toast(`${up.length === 1 ? 'Imagen pegada' : up.length + ' imágenes pegadas'}${role ? ` como «${roleName(role)}»` : ' en Subidas'}.`, async () => { // V4.2 (audit A14): pasting no longer uploads silently
      for (const it of up) for (const r of Object.keys(media)) media[r] = media[r].filter(f => f !== it.file);
      await trashMany(up.map(it => it.file)); renderModel(); say('Deshecho: la imagen pegada se quitó.');
    }); });
  // a video card plays on hover
  el.addEventListener('mouseover', e => { const v = e.target.closest('.st-card .st-thumb')?.querySelector('video'); if (v && v.paused) v.play().catch(() => {}); });
  el.addEventListener('mouseout', e => { const t = e.target.closest('.st-card .st-thumb'); if (t && !t.contains(e.relatedTarget)) { const v = t.querySelector('video'); if (v) { v.pause(); } } });
  el.addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (!typing && ignorarTecla(e) && !e.target.closest('.st-menu, .st-mlist, .st-ars, .bk-lista, [role="listbox"], [role="menu"]')) return; // IMG-26: the owner turned single-key shortcuts off (a key inside a widget still moves in it)
    if (!typing && (e.key === '?' || (e.key === '/' && e.shiftKey))) return; // V4.2 (audit A48): the shortcuts sheet opens over the Estudio too
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && /^[epgonu,]$/i.test(e.key) && $('.st-light').hidden && $('.st-hist').hidden && $('.st-binov').hidden && $('.st-vocov').hidden && $('.st-engov').hidden && !el.querySelector('.st-menu:not([hidden])')) return; // V4.5: the dock's keys reach the office — P and G switch views, O N U , open a window on top
    e.stopPropagation();
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && $('.st-light').hidden && $('.st-hist').hidden && $('.st-binov').hidden && $('.st-vocov').hidden && $('.st-engov').hidden && !el.querySelector('.st-menu:not([hidden])')) { // V4.2 (audit A47)
      if (e.key === '/') { e.preventDefault(); showPane('gal'); abrirPop('filtrar'); return; }
      if (e.key === 'i' || e.key === 'I') { setKind('image'); return; }
      if (e.key === 'v' || e.key === 'V') { setKind('video'); return; }
      if ((e.key === 'l' || e.key === 'L') && !el.classList.contains('st-pickmode')) { showPane(el.dataset.pane === 'lotes' ? 'gen' : 'lotes'); return; } // banco de presets F2: the Lotes tab (and back)
      if (el.dataset.pane === 'lotes' && /^[ivb/]$/i.test(e.key)) return; // the composer's keys stay in the composer
      if ((e.key === 'b' || e.key === 'B') && !el.classList.contains('st-pickmode')) { if (!VB()) setKind('image'); const era = nivel; setNivel('avanzado'); showPane('gen'); banco.toggle(); if (era !== 'avanzado') toast('Pasaste a Avanzado: aquí vive el banco de presets.', () => setNivel('basico'), 'VOLVER A BÁSICO'); return; } // IMG-47 // banco de presets (§7.1): it lives in Avanzado
    }
    if (!$('.st-hist').hidden) { if (e.key === 'Escape') closeHist(); return; }
    if (!$('.st-binov').hidden) { if (e.key === 'Escape') closeBin(); return; }
    if (!$('.st-engov').hidden) { if (e.key === 'Escape') closeEngs(); return; }
    if (!$('.st-cmpov').hidden) { if (e.key === 'Escape') closeCmp(); return; }
    if (!$('.st-vocov').hidden) { if (e.key === 'Escape') { e.preventDefault(); voicesEscape(); } return; } // V5.0: a row asking «¿Borrar?» says no first; then the panel closes
    const om = el.querySelector('.st-menu:not([hidden])');
    if (om) { // the open «⋯» menu: arrows move, Esc and Tab close it, back on its button
      const its = [...om.querySelectorAll('[role="menuitem"]')].filter(x => x.offsetParent), i = its.indexOf(document.activeElement), btn = om.closest('.st-card, .st-lbox')?.querySelector('.st-more');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); its[(i + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length]?.focus(); return; }
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); its[e.key === 'Home' ? 0 : its.length - 1]?.focus(); return; }
      if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); closeMenus(); btn?.focus(); if (e.key === 'Escape') return; }
    }
    const pm = e.target.closest && e.target.closest('.st-popw > .st-pop:not([hidden])'); // los menús de la línea y de Crear: flechas, Inicio y Fin
    if (pm && !e.target.closest('.st-ars, .st-qch, .st-folders, select, input') && /^(ArrowDown|ArrowUp|Home|End)$/.test(e.key)) {
      const its = [...pm.querySelectorAll('button:not([disabled])')].filter(x => x.offsetParent), i = its.indexOf(document.activeElement); e.preventDefault();
      its[e.key === 'Home' ? 0 : e.key === 'End' ? its.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length]?.focus(); return;
    }
    if (pm && e.key === 'Tab') cerrarMas(true);
    const arg = e.target.closest && e.target.closest('.st-ars'); // IMG-28: the formats are one stop for Tab; the arrows move and choose
    const qg = e.target.closest && e.target.closest('.st-qch'); // 6 Oct 2026: quality and quantity buttons, one Tab stop, the arrows choose
    if (qg && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) { e.preventDefault(); const bs = [...qg.querySelectorAll('button')], i = bs.indexOf(e.target.closest('button')); const n = e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : (i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs[n].click(); return; }
    if (arg && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) { e.preventDefault(); const bs = [...arg.querySelectorAll('[data-ar]')].filter(b => b.offsetParent), i = bs.indexOf(e.target.closest('[data-ar]')); const n = e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : (i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; setSetting('aspectRatio', bs[n].dataset.ar); renderModel(); el.querySelector(`.st-ars [data-ar="${CSS.escape(bs[n].dataset.ar)}"]`)?.focus(); return; }
    const inList = e.target.closest && e.target.closest('.st-mlist');
    if (inList && e.target.tagName !== 'SELECT' && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) { // V4.2 (audit A7): the model list moves with the arrows, like a real list
      const opts = [...inList.querySelectorAll('.st-mo:not([disabled])')], i = opts.indexOf(document.activeElement); e.preventDefault();
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? opts.length - 1 : i < 0 ? (e.key === 'ArrowDown' ? 0 : opts.length - 1) : Math.max(0, Math.min(opts.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      if (e.key === 'ArrowUp' && i === 0) inList.querySelector('input').focus(); else opts[n]?.focus();
      return;
    }
    if (!$('.st-light').hidden && (typing || !el.querySelector('.st-light .st-menu:not([hidden])'))) { lightKey(e, typing); return; } // V4.9: + − 0 F, and the panel
    if (e.key === 'Escape') {
      if (cerrarMas(true)) return; // IMG-23: the gallery's «⋯» first
      if (!$('.st-mlist').hidden) { openList(false); $('.st-mpick').focus(); return; }
      if (banco.abierto() && !picking) { banco.cerrar(); return; } // the bank's sheet first, back on its button
      if (typing) { e.target.blur(); return; } // IMG-06: in a field, Esc only leaves the field; a second Esc closes the Estudio
      if (picking) { picking = null; renderSel(); } else if (sel.size || selecting) { sel.clear(); selecting = false; renderGrid(); } else close(); return;
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.classList.contains('st-prompt')) { e.preventDefault(); $('.st-go').click(); }
  });
  /* V4.2 (audit A41): with the Estudio closed, a job that ends still says so — a count on the clapperboard in the dock and a
     note at the bottom with VER. It «keeps generating when you close it»; now it also tells you when it is done. */
  let seenAt = Date.now(), unseen = 0, bgT = null, noteT = null;
  const dock = document.getElementById('topStudio'), dockLabel = dock ? dock.getAttribute('aria-label') : '';
  const note = document.createElement('div'); note.className = 'st-note'; note.hidden = true; note.setAttribute('role', 'status'); note.setAttribute('data-modal-keep', '');
  note.innerHTML = `<span></span><button type="button" class="st-note-go">VER</button><button type="button" class="st-note-x" aria-label="Cerrar el aviso">${svg('x')}</button>`;
  document.body.appendChild(note);
  const hideNote = () => { note.hidden = true; clearTimeout(noteT); };
  note.querySelector('.st-note-go').addEventListener('click', () => { hideNote(); open(); });
  note.querySelector('.st-note-x').addEventListener('click', hideNote);
  note.addEventListener('mouseenter', () => clearTimeout(noteT)); note.addEventListener('mouseleave', () => { noteT = setTimeout(hideNote, 6000); });
  function setDock() { if (!dock) return; dock.classList.toggle('st-news', unseen > 0); if (unseen) { dock.dataset.n = unseen > 9 ? '9+' : unseen; dock.setAttribute('aria-label', `${dockLabel} · ${unseen} ${unseen === 1 ? 'nuevo' : 'nuevos'}`); } else { delete dock.dataset.n; dock.setAttribute('aria-label', dockLabel); } }
  function tellFinished(fresh) {
    const ok = fresh.filter(j => j.state === 'done'), bad = fresh.filter(j => j.state === 'failed' && !/Cancelado por ti/.test(j.error || ''));
    const nOf = k => ok.filter(j => (k === 'image' ? !['video', 'audio', 'music'].includes(j.kind) : j.kind === k)).reduce((s, j) => s + (j.items ? j.items.length : 1), 0);
    const per = Object.fromEntries(SV.KINDS.map(k => [k, nOf(k)])), total = SV.KINDS.reduce((s, k) => s + per[k], 0); // V5.0: voices and songs too
    const parts = SV.KINDS.filter(k => per[k]).map(k => SV.countOf(k, per[k]));
    if (!parts.length && !bad.length) return;
    unseen += total + bad.length; setDock();
    const agent = ok.find(fromBots), fem = !per.video && !per.audio; // «2 imágenes listas», «1 video listo»
    note.querySelector('span').textContent = `Estudio: ${parts.length ? `${parts.join(' y ')} ${fem ? (total === 1 ? 'lista' : 'listas') : total === 1 ? 'listo' : 'listos'}${agent ? ` (de ${who(agent)})` : ''}` : ''}${parts.length && bad.length ? ' · ' : ''}${bad.length ? `${bad.length} no se ${bad.length === 1 ? 'pudo' : 'pudieron'}` : ''}.`;
    note.hidden = false; clearTimeout(noteT); noteT = setTimeout(hideNote, 12000);
  }
  function bgPoll() {
    clearTimeout(bgT);
    bgT = setTimeout(async () => {
      if (el.hidden && isLive() && location.protocol.startsWith('http') && !document.hidden) {
        try { const r = await api('GET', '/api/media/jobs'); jobs = r.jobs || []; budget = r.budget || budget;
          const fresh = jobs.filter(j => (j.state === 'done' || j.state === 'failed') && (j.doneAt || 0) > seenAt);
          if (fresh.length) { seenAt = Math.max(...fresh.map(j => j.doneAt)); tellFinished(fresh); fresh.forEach(j => vivos.delete(j.id)); } } catch {}
      }
      bgPoll();
    }, 15000);
  }
  bgPoll();
  const phone = () => tel || matchMedia('(max-width: 760px)').matches;
  function showPane(p) { // on a phone one pane at a time; on a wider screen both are always there. «Lotes» (F2) replaces both, on any screen
    const was = el.dataset.pane; el.dataset.pane = p;
    el.querySelectorAll('[data-pt]').forEach(b => b.setAttribute('aria-selected', b.dataset.pt === p || (b.dataset.pt === 'gen' && p === 'gal' && !phone()))); // on a wide screen «Crear y galería» is one tab
    $('.st-body').hidden = p === 'lotes'; $('.st-lotes').hidden = p !== 'lotes';
    if (p === 'lotes' && was !== 'lotes') lotesUI?.abrir();
    if (p === 'gal' || (p === 'gen' && was === 'lotes')) relayout();
  }
  showPane('gen');
  /* V4.7: «para la pieza» — the calendar opened the Estudio to make (or pick) the pictures of one piece */
  const forBar = $('.st-forpiece');
  function paintFor() {
    if (!pickFor) { forBar.hidden = true; forBar.innerHTML = ''; el.classList.remove('st-for'); if (typeof renderGrid === 'function') renderGrid(); return; }
    const n = pickFor.ids.length;
    forBar.hidden = false; el.classList.add('st-for');
    const w = forW(); forBar.innerHTML = `<span>${w.para} <b>«${esc(pickFor.target.titulo)}»</b> · ${n ? `${n} ${n === 1 ? 'elegida' : 'elegidas'}` : `crea algo o elige de la galería y pulsa «Usar ${w.en}»`}</span><span class="sp"></span><button type="button" data-f="back" class="pri">Volver ${w.a}${n ? ` (${n})` : ''}</button><button type="button" data-f="no">Cancelar</button>`;
    renderGrid();
  }
  forBar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !pickFor) return; const p = pickFor; pickFor = null; paintFor();
    if (b.dataset.f === 'back') p.onPick(p.ids); else say(p.target?.para === 'anuncio' ? 'Sin cambios en el anuncio.' : 'Sin cambios en la pieza.');
  });
  let timer = null;
  el.classList.toggle('st-folded', !!store.get('fold', false));
  const isOn = () => document.body.classList.contains('studioOpen'); // not el.hidden: that waits 220 ms for the fade after close
  let hideT = 0;
  function alAbrir() { // el foco, sin arrastrar el compositor hacia abajo
    if (!document.body.classList.contains('studioOpen') || tel) return; // en el teléfono el foco abriría el teclado
    $('.st-prompt').focus({ preventScroll: true });
    const sc = $('.st-scroll'); if (sc) sc.scrollTop = 0;
  }
  function open() { if (isOn()) return; clearTimeout(hideT); views.opening('studio'); unseen = 0; setDock(); hideNote(); seenAt = Date.now(); opener = document.activeElement; el.hidden = false; modal.open(el); document.body.classList.add('studioOpen'); pintarTema(); requestAnimationFrame(() => el.classList.add('on')); load(); cargarPlantillas(); if (avanzado()) banco.preparar(); /* Básico never brings the bank */ timer = setInterval(() => { if (!busy && $('.st-light').hidden && $('.st-mlist').hidden) load({ full: false }); }, 20000); setTimeout(alAbrir, 60); } // closed again before the timer: the focus must not land in a hidden window
  function close(o = {}) { if (!isOn()) return; if (pickFor) { pickFor = null; paintFor(); } seenAt = Date.now(); closeLight(); closeHist(); closeBin(); closeCmp(); closeVoices(true); if (el.contains(document.activeElement)) document.activeElement.blur(); modal.close(el); el.classList.remove('on'); document.body.classList.remove('studioOpen'); pintarTema(); clearInterval(timer); clearTimeout(jtimer); jtimer = null; picking = null; openList(false); hideT = setTimeout(() => { el.hidden = true; }, 220); if (!o.quiet && opener && document.contains(opener) && opener.focus) opener.focus({ preventScroll: true }); }
  views.add('studio', { isOpen: isOn, close });
  // INF-03: Ctrl+K opens a file of the gallery in the viewer, or the gallery with its search (src/search.js)
  window.addEventListener('ao:studio-show', e => {
    const d = e.detail || {}; e.preventDefault();
    if (d.file) { open(); showPane('gal'); lightFile(d.file).then(ok => { if (!ok) say('Ese archivo ya no está en la galería (¿en la papelera?).', true); }); return; }
    open(); showPane('gal'); if (typeof d.q === 'string') { q = d.q; requery(); }
  });
  /* EL TELÉFONO (29 dic 2026): el mismo Estudio, en dos pestañas (Galería · Crear). Los iconos Filtrar, Carpetas, Importar y Más están en la cabecera del
     teléfono (src/movil/vistas/estudio.js); elegir es dejar el dedo puesto, y lo elegido se maneja con una barra abajo. Los botones son los de siempre: se mudan. */
  const deEscritorio = { ...ctx };
  function telefono(on, puentes) { // `puentes`: a dónde llevan aquí «Enviar al calendario», «Pedírselo a Dimitri», la tarea y Ajustes
    Object.assign(ctx, on ? puentes : deEscritorio); if (on === tel) return; tel = on; el.classList.toggle('st-tel', on);
    const bar = $('.st-selbar'), pie = $('.st-selpie'), masB = pie.querySelector('.st-popw'), pop = masB.querySelector('.st-pop'), n = b => el.querySelector(`[data-b="${b}"]`), mv = $('.st-mvw');
    if (on) { masB.before(n('fav'), n('dl'), mv); masB.after(n('del')); pop.append(n('zip'), n('cmp'), n('lote')); } else bar.append(n('fav'), n('dl'), n('zip'), mv, n('cmp'), n('lote'), n('del'));
    pop.querySelectorAll('[data-b]').forEach(b => b.setAttribute('role', 'menuitem')); bar.querySelectorAll('[data-b]').forEach(b => b.removeAttribute('role'));
    const g = el.querySelector('.st-ptabs [data-pt="gal"]'), c = el.querySelector('.st-ptabs [data-pt="gen"]'); if (on) c.before(g); else g.before(c); // Galería primero
    showPane(on ? 'gal' : 'gen'); renderSel();
  }
  addEventListener('pointerdown', e => { if (tel && !el.contains(e.target) && !e.target.closest?.('.mv-acc')) cerrarMas(false); }); // tocar fuera (la cabecera, las pestañas) cierra el menú abierto
  /** Lo que está abierto encima, de abajo hacia arriba: el «atrás» del teléfono cierra lo último. */
  const capas = () => [[!$('.st-lotes').hidden, () => showPane('gal')], [sel.size > 0 || selecting, () => { sel.clear(); selecting = false; renderGrid(); }], [banco.abierto(), () => banco.cerrar()], [!$('.st-light').hidden, closeLight], [!$('.st-hist').hidden, closeHist], [!$('.st-binov').hidden, closeBin], [!$('.st-vocov').hidden, () => closeVoices()], [!$('.st-engov').hidden, closeEngs], [!$('.st-cmpov').hidden, closeCmp]].filter(x => x[0]).map(x => x[1]);
  { let t = 0, x = 0, y = 0, puesto = 0; const g = $('.st-grid'), suelta = () => { clearTimeout(t); t = 0; };
    g.addEventListener('pointerdown', e => { suelta(); puesto = 0; const c = tel && !picking && e.target.closest('.st-card[data-f]'); if (!c || e.target.closest('audio, .st-menu, .st-ov')) return; x = e.clientX; y = e.clientY; t = setTimeout(() => { t = 0; puesto = Date.now(); const f = c.dataset.f; if (sel.has(f)) sel.delete(f); else sel.add(f); navigator.vibrate?.(12); renderGrid(); }, 420); });
    g.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 10) suelta(); });
    for (const ev of ['pointerup', 'pointercancel', 'scroll']) g.addEventListener(ev, suelta, { passive: true });
    g.addEventListener('contextmenu', e => { if (tel && e.target.closest('.st-card')) e.preventDefault(); });
    g.addEventListener('click', e => { if (puesto && Date.now() - puesto < 900) { e.preventDefault(); e.stopPropagation(); } puesto = 0; }, true); } // soltar el dedo no abre la foto
  return { open, close, toggle: () => (isOn() ? close() : open()), isOpen: isOn, telefono, capas, menu: abrirPop, importar: () => { cerrarMas(false); uploadRole = null; $('.st-file').click(); }, pestana: p => showPane(p),
    /** V4.7: open the Estudio for one piece of content; `onPick(ids)` gets the gallery files chosen when the owner goes back to it. */
    forTarget(target, onPick) { pickFor = { target, onPick, ids: [] }; open(); showPane('gal'); paintFor(); },
    /** V4.9: what the owner is looking at, for Dimitri's «Viendo: …» — the picture in the viewer, the selected ones, the open folder, or nothing. */
    selection() {
      const it = !$('.st-light').hidden && lightAt ? itemOf(lightAt) : null; // the file the viewer shows, never shown()[lightIdx]: a job that ends while it is open reorders the gallery
      if (it) return { view: 'studio', label: `${it.kind === 'video' ? 'Video' : it.kind === 'audio' ? 'Audio' : 'Imagen'} «${short(it.prompt)}»`, kind: it.kind === 'video' ? 'video' : it.kind === 'audio' ? 'audio' : 'image', id: it.file }; // auditoría DIM-09: a video or an audio is not offered to Dimitri's vision as a picture
      const ids = [...sel].filter(f => itemOf(f));
      if (ids.length) return { view: 'studio', label: `${ids.length} ${ids.length === 1 ? 'archivo seleccionado' : 'archivos seleccionados'} en el Estudio`, kind: 'images', ids };
      if (folders.some(f => f.id === folderF)) return { view: 'studio', label: `Carpeta «${folderName(folderF)}» del Estudio`, kind: 'folder', folder: folderF, folderName: folderName(folderF) };
      return { view: 'studio', label: 'Estudio · galería', kind: null };
    },
    /** V4.9: open the Estudio and its viewer on one file (a thumbnail in Dimitri's chat, a deliverable…). */
    async openFile(file) { open(); showPane('gal'); if (!(await lightFile(file))) say('Ese archivo ya no está en la galería (¿en la papelera?).', true); } };
}
