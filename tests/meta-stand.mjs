// Fase 0 de Anuncios (8 oct 2026): EL Meta de mentira de la oficina, uno solo para todos los tests de Meta y para `npm run check`.
// Antes había tres (tests/contenido-meta.test.mjs, tests/meta-publicar.test.mjs y check.mjs), cada uno con su trozo de Graph.
//
// Habla como Graph (y como rupload.facebook.com) en lo que la oficina usa o usará:
//   · las cuentas: /debug_token, /me/accounts, /<página>, /<instagram>;
//   · Analíticas: /<ig>/insights, /<ig>/media, /<medio>/insights, /<página>/insights, /<página>/posts;
//   · publicar (F3): fotos, feed, videos, historias, comentarios, contenedores de Instagram, media_publish, la subida reanudable;
//   · la Marketing API (Fases A1–A4): la cuenta act_…, campañas, conjuntos, anuncios, creativos, adimages, advideos, insights,
//     copies, generatepreviews, `execution_options: ["validate_only"]` y el lote (`POST /` con `batch`);
//   · la Bandeja (Fases B1–B2): comentarios de Instagram y Facebook, responder, ocultar, conversaciones y mensajes con la ventana de 24 h.
//   · la API de conversiones (Fase A6, 10 oct 2026): POST /<conjunto de datos>/events con sus reglas (lo verificado en la doc de Meta:
//     `data` hasta 1.000, el lote entero se rechaza si uno no vale, event_time en segundos y no más de 7 días atrás, action_source de la
//     lista, em/ph cifrados en SHA-256; lo no documentado —el futuro, la respuesta— va como lo trata la oficina, POR VERIFICAR).
//
// Tiene ESTADO (`st`): lo que se crea se puede leer después, y los tests miran dentro. Y modos de fallo (`fallar`), las
// cabeceras de uso (`uso`) y `torcer(llamada, st)` para contestar otra cosa en un caso concreto.
//
// Nunca habla con Meta ni conoce un token de verdad: los tokens son los que le pasa cada test.
import http from 'node:http';
import crypto from 'node:crypto';

export const TOKEN_STAND = 'EAAG-TOKEN-DEL-STAND-0123456789'; // secrets-ok: un token de mentira para el Graph de mentira
export const TOKEN_PAGINA_STAND = 'EAAG-TOKEN-DE-PAGINA-DEL-STAND-9876543210'; // secrets-ok: idem
export const CUENTA_STAND = 'act_1001';

export const json = (cuerpo, estado = 200, cabeceras = {}) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json', ...cabeceras } });
const errorGraph = (message, code, extra = {}, estado = 400) => json({ error: { message, type: 'OAuthException', code, fbtrace_id: 'stand', ...extra } }, estado);

/** Lo que se paga en Meta: con esto Graph decide si una creación es válida. Centavos de la moneda de la cuenta (USD). */
export const PRESUPUESTO_MINIMO_CENTAVOS = 100; // US$1 al día: el mínimo habitual para optimizar por clics o interacción
/** El tope de gasto (`spend_cap`) más bajo que Meta acepta en una campaña: US$100 (verificado el 9 oct 2026, plan §13.2). */
export const SPEND_CAP_MINIMO_CENTAVOS = 10000;
/** Lo que Meta copia de una vez (síncrono): hasta 3 anuncios hijos (plan §13.7). */
export const MAX_ANUNCIOS_COPIA_SINCRONA = 3;
const presupuestoBajo = () => errorGraph('(#100) Invalid parameter', 100, { error_subcode: 1885272, error_user_title: 'El presupuesto es demasiado bajo', error_user_msg: `El presupuesto diario debe ser de al menos ${PRESUPUESTO_MINIMO_CENTAVOS} centavos.` });
const topeBajo = v => (v !== undefined && v !== null && v !== '' && Number(v) > 0 && Number(v) < SPEND_CAP_MINIMO_CENTAVOS
  ? errorGraph('(#100) Invalid parameter', 100, { error_user_title: 'El límite de gasto es demasiado bajo', error_user_msg: `El límite de gasto de una campaña debe ser de al menos ${SPEND_CAP_MINIMO_CENTAVOS} centavos.` }) : null);

const OBJETIVOS = ['OUTCOME_AWARENESS', 'OUTCOME_TRAFFIC', 'OUTCOME_ENGAGEMENT', 'OUTCOME_LEADS', 'OUTCOME_APP_PROMOTION', 'OUTCOME_SALES'];
const ESTADOS = ['ACTIVE', 'PAUSED', 'ARCHIVED', 'DELETED'];

/**
 * @param {object} o
 * @param {string}   [o.token]        el token de usuario que acepta (el que no coincide da 190)
 * @param {string}   [o.tokenPagina]  el de la página P1
 * @param {string[]} [o.permisos]     lo que dice /debug_token
 * @param {Array}    [o.paginas]      lo que dice /me/accounts (por defecto P1 con su Instagram IG1)
 * @param {Array}    [o.media]        las publicaciones de IG1 ya existentes
 * @param {Array}    [o.postsFB]      las publicaciones de P1 ya existentes (Graph solo da reacciones si se piden en `fields`)
 * @param {number}   [o.procesar]     cuántas lecturas tarda un video de Instagram en quedar listo tras subirlo
 * @param {object}   [o.cuenta]       campos de la cuenta publicitaria (account_status, currency…)
 * @param {object}   [o.fallar]       { limite: n, parametro: n, pagoPendiente, rechazar: [idAnuncio], conProblemas: [idAnuncio],
 *                                     A3: trasConjunto (crea el conjunto y NO contesta nunca: la oficina «se cae» entre el conjunto y el anuncio),
 *                                     crearAnuncio: n (los n próximos anuncios dan error 100), sinFiltro (la lista no admite `filtering`),
 *                                     A4: noImpulsable: { <id del medio de IG>: 'motivo' } (boost_eligibility_info dice que no; crear su creativo da
 *                                     error), noIG: [<id del post de FB>] (is_instagram_eligible: false; con instagram_user_id, su creativo da error),
 *                                     B2: sinAccesoMensajes (las conversaciones dan el error de permiso que daría Meta sin el acceso avanzado:
 *                                     POR VERIFICAR el código exacto), adjuntos (un mensaje no admite `attachments`: error 100) }
 * @param {object}   [o.uso]          { app, negocio, cuenta, recuperarMin }: porcentajes que salen en las cabeceras de uso
 * @param {Function} [o.torcer]       (llamada, st) → Response | null
 * @param {string}   [o.rupload]      el origen que hace de rupload.facebook.com
 */
export function crearMetaStand(o = {}) {
  const token = o.token ?? TOKEN_STAND, tokenPagina = o.tokenPagina ?? TOKEN_PAGINA_STAND;
  const RUP = o.rupload ?? 'https://rupload.test';
  const llamadas = [];
  const st = {
    n: 0, reloj: Date.now(), procesar: o.procesar ?? 0,
    // publicar
    fotos: {}, posts: {}, cont: {}, media: [...(o.media ?? [])], borrados: [],
    // Marketing API
    cuenta: { id: CUENTA_STAND, account_id: CUENTA_STAND.slice(4), name: 'PanaClaw Ads', account_status: o.fallar?.pagoPendiente ? 3 : 1, disable_reason: 0, currency: 'USD', timezone_name: 'America/Panama', amount_spent: '0', spend_cap: '0', balance: '0', ...(o.cuenta ?? {}) },
    campanas: {}, conjuntos: {}, anuncios: {}, creativos: {}, imagenes: {}, videos: {}, cifras: [], validaciones: 0,
    validadas: [], cambios: [], copias: [], // A2: lo validado (validate_only) y lo cambiado o copiado de verdad, para que los tests miren dentro
    // la Bandeja
    comentarios: {}, ocultos: [], conversaciones: [], enviados: [],
    // la API de conversiones (A6, 10 oct 2026): lo recibido en /<conjunto>/events, tal cual llegó
    eventos: [],
    // fallos y uso
    fallar: { ...(o.fallar ?? {}) }, uso: o.uso ?? null,
  };
  const nuevo = p => `${p}${++st.n}`;
  const paginas = o.paginas ?? [{ id: 'P1', name: 'PanaClaw', access_token: tokenPagina, instagram_business_account: { id: 'IG1', username: 'panaclaw', name: 'PanaClaw IG' } }];
  const postsFB = o.postsFB ?? [];

  const cabecerasUso = () => {
    if (!st.uso) return {};
    const { app = 0, negocio = 0, cuenta = 0, recuperarMin = 0 } = st.uso;
    return {
      'x-app-usage': JSON.stringify({ call_count: app, total_time: app, total_cputime: app }),
      'x-business-use-case-usage': JSON.stringify({ 9001: [{ type: 'ads_management', call_count: negocio, total_cputime: negocio, total_time: negocio, estimated_time_to_regain_access: recuperarMin, ads_api_access_tier: 'standard_access' }] }),
      'x-ad-account-usage': JSON.stringify({ acc_id_util_pct: cuenta, reset_time_duration: recuperarMin * 60, ads_api_access_tier: 'standard_access' }),
    };
  };
  const conUso = res => { const c = cabecerasUso(); if (!Object.keys(c).length) return res; const h = new Headers(res.headers); for (const [k, v] of Object.entries(c)) h.set(k, v); return new Response(res.body, { status: res.status, headers: h }); };

  // ---------------------------------------------------------------- la Marketing API

  const esValidar = campos => String(campos.execution_options || '').includes('validate_only');
  const lista = (v, def = []) => { if (Array.isArray(v)) return v; try { const x = JSON.parse(v); return Array.isArray(x) ? x : def; } catch { return def; } };
  const objeto = v => { if (v && typeof v === 'object') return v; try { return JSON.parse(v); } catch { return null; } };
  const efectivo = x => {
    if (x.status === 'ARCHIVED') return 'ARCHIVED';
    if (x.status === 'PAUSED') return 'PAUSED';
    if (x.revision === 'DISAPPROVED') return 'DISAPPROVED';
    if (x.revision === 'WITH_ISSUES') return 'WITH_ISSUES';
    if (x.revision === 'PENDING_REVIEW') return 'PENDING_REVIEW';
    const padre = x.adset_id ? st.conjuntos[x.adset_id] : x.campaign_id ? st.campanas[x.campaign_id] : null;
    if (padre) { const p = efectivo(padre); if (p === 'CAMPAIGN_PAUSED') return p; if (p !== 'ACTIVE') return x.adset_id ? 'ADSET_PAUSED' : 'CAMPAIGN_PAUSED'; }
    return 'ACTIVE';
  };
  const vista = x => {
    const salida = { ...x, configured_status: x.status, effective_status: efectivo(x) };
    delete salida.revision;
    if (x.revision === 'DISAPPROVED') salida.ad_review_feedback = { global: { 'Texto engañoso': 'El anuncio promete un resultado que no se puede garantizar.' } };
    if (x.revision === 'WITH_ISSUES') salida.issues_info = [x.adset_id
      ? { error_code: 1487, error_summary: 'Problema con la página', error_message: 'La página del anuncio no está publicada.', level: 'AD' }
      : x.campaign_id
        ? { error_code: 1815, error_summary: 'Problema con el público', error_message: 'El público del conjunto es demasiado pequeño.', level: 'ADSET' }
        : { error_code: 2446, error_summary: 'Problema con la campaña', error_message: 'La campaña tiene un problema de facturación.', level: 'CAMPAIGN' }];
    return salida;
  };

  function crearCampana(campos) {
    if (!campos.name) return errorGraph('(#100) The parameter name is required', 100);
    if (!OBJETIVOS.includes(campos.objective)) return errorGraph('(#100) Param objective must be one of {OUTCOME_…}', 100, { error_user_title: 'Objetivo no válido' });
    if (campos.special_ad_categories === undefined) return errorGraph('(#100) The parameter special_ad_categories is required', 100);
    if (!ESTADOS.includes(campos.status)) return errorGraph('(#100) Param status must be one of {ACTIVE, PAUSED, ARCHIVED, DELETED}', 100);
    const diario = Number(campos.daily_budget || 0);
    if (diario && diario < PRESUPUESTO_MINIMO_CENTAVOS) return presupuestoBajo();
    const tope = topeBajo(campos.spend_cap); if (tope) return tope;
    if (esValidar(campos)) { st.validaciones++; return json({ success: true }); }
    const id = nuevo('CMP');
    st.campanas[id] = { id, account_id: st.cuenta.account_id, name: campos.name, objective: campos.objective, status: campos.status, special_ad_categories: lista(campos.special_ad_categories), daily_budget: campos.daily_budget, lifetime_budget: campos.lifetime_budget, spend_cap: campos.spend_cap, bid_strategy: campos.bid_strategy, start_time: campos.start_time, stop_time: campos.stop_time, adlabels: lista(campos.adlabels), created_time: new Date(st.reloj).toISOString() };
    return json({ id });
  }
  function crearConjunto(campos) {
    const camp = st.campanas[campos.campaign_id];
    if (!camp) return errorGraph('(#100) Param campaign_id must be a valid campaign', 100);
    for (const k of ['name', 'optimization_goal', 'billing_event', 'targeting', 'status']) if (!campos[k]) return errorGraph(`(#100) The parameter ${k} is required`, 100);
    const segmentacion = objeto(campos.targeting);
    if (!segmentacion) return errorGraph('(#100) Param targeting must be a JSON object', 100);
    if ((segmentacion.instagram_positions ?? []).includes('explore')) return errorGraph('(#100) Instagram Explore placement is no longer supported', 100, { error_user_title: 'Ubicación no disponible' }); // v26
    const especiales = camp.special_ad_categories.filter(c => c && c !== 'NONE');
    if (especiales.length && segmentacion.targeting_automation?.advantage_audience === undefined) return errorGraph('(#100) advantage_audience must be set for special ad categories', 100); // v26
    const diario = Number(campos.daily_budget || 0);
    if (diario && diario < PRESUPUESTO_MINIMO_CENTAVOS) return errorGraph('(#100) Invalid parameter', 100, { error_subcode: 1885272, error_user_title: 'El presupuesto es demasiado bajo' });
    if (esValidar(campos)) { st.validaciones++; return json({ success: true }); }
    const id = nuevo('ADS');
    st.conjuntos[id] = { id, campaign_id: camp.id, name: campos.name, optimization_goal: campos.optimization_goal, billing_event: campos.billing_event, destination_type: campos.destination_type, targeting: segmentacion, status: campos.status, daily_budget: campos.daily_budget, lifetime_budget: campos.lifetime_budget, start_time: campos.start_time, end_time: campos.end_time, promoted_object: objeto(campos.promoted_object), adlabels: lista(campos.adlabels), learning_stage_info: { status: 'LEARNING', attribution_windows: ['7d_click'], conversions: 0 } };
    // A3: «la oficina se cae entre el conjunto y el anuncio» — Meta lo creó, pero la respuesta no llega nunca (una vez)
    if (st.fallar.trasConjunto) { st.fallar.trasConjunto = false; st.colgadas = (st.colgadas || 0) + 1; return new Promise(() => {}); }
    return json({ id });
  }
  function crearCreativo(campos) {
    const historia = objeto(campos.object_story_spec);
    if (!historia && !campos.object_story_id && !campos.source_instagram_media_id) return errorGraph('(#100) Creative spec must include object_story_spec, object_story_id or source_instagram_media_id', 100);
    if (historia && !historia.page_id) return errorGraph('(#100) object_story_spec requires page_id', 100);
    // A4 (verificado el 9 oct 2026, «Use posts as ads»): IG → object_id + instagram_user_id + source_instagram_media_id; FB → object_story_id
    if (campos.source_instagram_media_id) {
      if (!campos.object_id || !campos.instagram_user_id) return errorGraph('(#100) source_instagram_media_id requires object_id and instagram_user_id', 100);
      if (st.fallar.noImpulsable?.[campos.source_instagram_media_id]) return errorGraph('(#100) This Instagram media is not eligible to be boosted', 100, { error_user_msg: st.fallar.noImpulsable[campos.source_instagram_media_id] });
    }
    if (campos.object_story_id && campos.instagram_user_id && (st.fallar.noIG ?? []).includes(campos.object_story_id)) return errorGraph('(#100) This post is not eligible for Instagram', 100);
    if (esValidar(campos)) { st.validaciones++; return json({ success: true }); }
    const id = nuevo('CRE');
    st.creativos[id] = { id, name: campos.name, object_story_spec: historia, object_story_id: campos.object_story_id, source_instagram_media_id: campos.source_instagram_media_id, instagram_user_id: campos.instagram_user_id, degrees_of_freedom_spec: objeto(campos.degrees_of_freedom_spec), effective_object_story_id: campos.object_story_id || `P1_${nuevo('post')}`, thumbnail_url: 'https://scontent.fbcdn.test/creativo.jpg' };
    return json({ id });
  }
  function crearAnuncio(campos) {
    const conj = st.conjuntos[campos.adset_id];
    if (!conj) return errorGraph('(#100) Param adset_id must be a valid ad set', 100);
    const cre = objeto(campos.creative);
    if (!cre?.creative_id || !st.creativos[cre.creative_id]) return errorGraph('(#100) Param creative must reference an existing creative', 100);
    if (!campos.name || !ESTADOS.includes(campos.status)) return errorGraph('(#100) The parameters name and status are required', 100);
    if (esValidar(campos)) { st.validaciones++; return json({ success: true }); }
    if (st.fallar.crearAnuncio > 0) { st.fallar.crearAnuncio--; return errorGraph('(#100) Invalid parameter', 100, { error_user_title: 'El creativo no es válido para esta ubicación', error_user_msg: 'La imagen no cumple los requisitos de la ubicación.' }); }
    const id = nuevo('AD');
    st.anuncios[id] = { id, adset_id: conj.id, campaign_id: conj.campaign_id, name: campos.name, status: campos.status, creative: { id: cre.creative_id }, adlabels: lista(campos.adlabels), revision: 'PENDING_REVIEW' };
    return json({ id });
  }
  /** Un cambio de estado o de presupuesto en un objeto. Graph lo permite con POST /<id>. */
  function editar(id, campos) {
    const x = st.campanas[id] ?? st.conjuntos[id] ?? st.anuncios[id];
    if (!x) return null;
    if (campos.status && !ESTADOS.includes(campos.status)) return errorGraph('(#100) Param status must be one of {ACTIVE, PAUSED, ARCHIVED, DELETED}', 100);
    for (const k of ['daily_budget', 'lifetime_budget']) if (campos[k] !== undefined && Number(campos[k]) < PRESUPUESTO_MINIMO_CENTAVOS) return presupuestoBajo();
    if (st.campanas[id]) { const tope = topeBajo(campos.spend_cap); if (tope) return tope; }
    if (x.status === 'ARCHIVED' && campos.status && campos.status !== 'ARCHIVED' && campos.status !== 'DELETED') return errorGraph('(#100) An archived object can only be deleted', 100, { error_user_title: 'Está archivado' }); // POR VERIFICAR en v26
    if (esValidar(campos)) { st.validaciones++; st.validadas.push({ id, campos: { ...campos } }); return json({ success: true }); }
    for (const k of ['status', 'name', 'daily_budget', 'lifetime_budget', 'spend_cap', 'end_time', 'stop_time', 'start_time', 'bid_strategy']) if (campos[k] !== undefined) x[k] = campos[k];
    st.cambios.push({ id, campos: { ...campos } });
    if (x.status === 'ACTIVE' && x.revision === 'PENDING_REVIEW') x.revision = (st.fallar.rechazar ?? []).includes(x.id) ? 'DISAPPROVED' : (st.fallar.conProblemas ?? []).includes(x.id) ? 'WITH_ISSUES' : null;
    return json({ success: true });
  }
  /**
   * POST /<id>/copies: una campaña (deep_copy: con sus conjuntos y anuncios), un conjunto (a la campaña `campaign_id`) o un anuncio (al
   * conjunto `adset_id`). Como Meta (plan §13.7): síncrona, con hasta 3 anuncios hijos; con más, error (la oficina copia por partes).
   * `validate_only` no copia nada. `start_time`/`end_time` van a los conjuntos copiados. El nombre: «<original> - Copia».
   */
  function copiar(id, campos) {
    const estadoDe = x => (campos.status_option === 'ACTIVE' ? 'ACTIVE' : campos.status_option === 'INHERITED_FROM_SOURCE' ? x.status : 'PAUSED');
    const hondo = String(campos.deep_copy) === 'true';
    const fechas = c => ({ ...c, ...(campos.start_time ? { start_time: campos.start_time } : {}), ...(campos.end_time !== undefined ? { end_time: String(campos.end_time) === '0' ? undefined : campos.end_time } : {}) });
    const anunciosDe = conjId => Object.values(st.anuncios).filter(a => a.adset_id === conjId);
    const camp = st.campanas[id], conj = st.conjuntos[id], ad = st.anuncios[id];
    if (!camp && !conj && !ad) return errorGraph('(#100) Unsupported copy', 100);
    const hijos = !hondo ? 0 : camp ? Object.values(st.conjuntos).filter(c => c.campaign_id === camp.id).reduce((t, c) => t + anunciosDe(c.id).length, 0) : conj ? anunciosDe(conj.id).length : 0;
    if (hijos > MAX_ANUNCIOS_COPIA_SINCRONA) return errorGraph(`(#100) Cannot copy more than ${MAX_ANUNCIOS_COPIA_SINCRONA} child ads synchronously: use an asynchronous batch request`, 100, { error_user_title: 'Demasiados anuncios para copiar de una vez', error_user_msg: `Una copia síncrona admite hasta ${MAX_ANUNCIOS_COPIA_SINCRONA} anuncios.` });
    if (esValidar(campos)) { st.validaciones++; st.validadas.push({ id, copia: true, campos: { ...campos } }); return json({ success: true }); }
    const copiarAnuncio = (a, conjId, campId) => { const aid = nuevo('AD'); st.anuncios[aid] = { ...structuredClone(a), id: aid, adset_id: conjId, campaign_id: campId, status: estadoDe(a), revision: 'PENDING_REVIEW' }; return aid; };
    const copiarConjunto = (c, campId) => {
      const cid = nuevo('ADS'); st.conjuntos[cid] = fechas({ ...structuredClone(c), id: cid, campaign_id: campId, name: `${c.name} - Copia`, status: estadoDe(c), learning_stage_info: { status: 'LEARNING', conversions: 0 } });
      const ids = [cid]; if (hondo) for (const a of anunciosDe(c.id)) ids.push(copiarAnuncio(a, cid, campId)); return ids;
    };
    if (camp) {
      const nuevaId = nuevo('CMP'), ids = [];
      st.campanas[nuevaId] = { ...structuredClone(camp), id: nuevaId, name: `${camp.name} - Copia`, status: estadoDe(camp), copia_de: camp.id };
      if (hondo) for (const c of Object.values(st.conjuntos).filter(x => x.campaign_id === camp.id)) ids.push(...copiarConjunto(c, nuevaId));
      st.copias.push({ de: id, a: nuevaId, campos: { ...campos } });
      return json({ copied_campaign_id: nuevaId, ad_object_ids: [{ ad_object_type: 'campaign', source_id: camp.id, copied_id: nuevaId }, ...ids.map(c => ({ copied_id: c }))] });
    }
    if (conj) {
      const destino = st.campanas[campos.campaign_id] ? campos.campaign_id : conj.campaign_id, ids = copiarConjunto(conj, destino);
      st.copias.push({ de: id, a: ids[0], campos: { ...campos } });
      return json({ copied_adset_id: ids[0], ad_object_ids: ids.map(c => ({ copied_id: c })) });
    }
    const destino = st.conjuntos[campos.adset_id] ?? st.conjuntos[ad.adset_id], aid = copiarAnuncio(ad, destino.id, destino.campaign_id);
    st.copias.push({ de: id, a: aid, campos: { ...campos } });
    return json({ copied_ad_id: aid, ad_object_ids: [{ ad_object_type: 'ad', source_id: id, copied_id: aid }] });
  }
  /** GET /act_…/insights: una fila por objeto y día de `st.cifras` (cada test pone las suyas), filtrada por nivel y fechas. */
  function cifras(q) {
    const nivel = q.get('level') || 'account', rango = objeto(q.get('time_range'));
    // Como Meta (9 oct 2026, primera prueba con el token real): un time_range que no es JSON con since y until se rechaza; antes se ignoraba
    if (q.has('time_range') && !(rango?.since && rango?.until)) return errorGraph("(#100) For field 'insights': param time_range must be non-empty.", 100);
    const filas = st.cifras.filter(f => (!rango || (f.date_start >= rango.since && f.date_start <= rango.until)) && (nivel === 'account' || f[`${nivel}_id`]));
    // Como Meta (1 nov 2026, auditoría de anuncios): con clics al enlace, también el CTR de enlace (%) y el costo por clic al enlace, como texto
    const conEnlace = f => { const c = Number(f.inline_link_clicks), i = Number(f.impressions), g = Number(f.spend); return Number.isFinite(c) && c > 0 ? { ...f, inline_link_click_ctr: i > 0 ? String((c / i) * 100) : '0', cost_per_inline_link_click: String(g / c) } : f; };
    // El método de campañas (11 nov 2026): Meta rechaza la petición ENTERA si no conoce un campo (#100). `fallar.sinCamposNuevos` y `fallar.sinRankings`
    // lo simulan para los campos de la revisión 3Q: la oficina tiene que bajar un escalón y seguir.
    const pedidos = String(q.get('fields') || '');
    if (st.fallar.sinCamposNuevos && /unique_inline_link_clicks|video_avg_time_watched_actions/.test(pedidos)) return errorGraph('(#100) Tried accessing nonexisting field (unique_inline_link_clicks)', 100);
    if (st.fallar.sinRankings && /quality_ranking/.test(pedidos)) return errorGraph('(#100) Tried accessing nonexisting field (quality_ranking)', 100);
    if (q.get('time_increment')) return json({ data: filas.map(conEnlace), paging: { cursors: { before: 'a', after: 'b' } } });
    // Fase A1: sin `time_increment`, Meta da UNA fila por objeto del nivel para todo el rango. El alcance son personas únicas: no es la
    // suma de los días. Aquí, el mayor de los días (o `reach_rango` si el test lo puso en alguna fila), para que se note si alguien suma.
    const grupos = new Map();
    for (const f of filas) {
      const k = nivel === 'account' ? 'cuenta' : f[`${nivel}_id`];
      const g = grupos.get(k) ?? { ...(nivel === 'account' ? {} : { campaign_id: f.campaign_id, ...(nivel !== 'campaign' ? { adset_id: f.adset_id } : {}), ...(nivel === 'ad' ? { ad_id: f.ad_id } : {}) }), date_start: rango?.since ?? f.date_start, date_stop: rango?.until ?? f.date_start, spend: 0, impressions: 0, clicks: 0, inline_link_clicks: 0, reach: 0 };
      for (const c of ['spend', 'impressions', 'clicks', 'inline_link_clicks']) g[c] = Math.round((g[c] + Number(f[c] || 0)) * 100) / 100;
      g.reach = Math.max(g.reach, Number(f.reach_rango ?? f.reach ?? 0));
      // las acciones (conversaciones, compras…) sí se suman entre días; los clics únicos de un rango no son la suma de los días: `unicos_rango` si el test lo puso
      for (const k of ['actions', 'action_values']) for (const a of f[k] || []) {
        const l = (g[k] ||= []), x = l.find(y => y.action_type === a.action_type);
        if (x) x.value = String(Number(x.value) + Number(a.value)); else l.push({ ...a, value: String(a.value) });
      }
      const unicos = f.unicos_rango ?? f.unique_inline_link_clicks;
      if (pedidos.includes('unique_inline_link_clicks') && unicos != null) g.unique_inline_link_clicks = String(Math.max(Number(g.unique_inline_link_clicks || 0), Number(unicos)));
      if (pedidos.includes('video_avg_time_watched_actions') && f.video_avg_time_watched_actions) g.video_avg_time_watched_actions = f.video_avg_time_watched_actions;
      if (nivel === 'ad' && pedidos.includes('quality_ranking') && f.quality_ranking) Object.assign(g, { quality_ranking: f.quality_ranking, engagement_rate_ranking: f.engagement_rate_ranking, conversion_rate_ranking: f.conversion_rate_ranking });
      grupos.set(k, g);
    }
    const data = [...grupos.values()].map(g => conEnlace({ ...g, spend: String(g.spend), impressions: String(g.impressions), reach: String(g.reach), frequency: g.reach ? String(g.impressions / g.reach) : '0' }));
    return json({ data, paging: { cursors: { before: 'a', after: 'b' } } });
  }

  // ---------------------------------------------------------------- el lote

  async function lote(campos) {
    const peticiones = lista(campos.batch, null);
    if (!peticiones) return errorGraph('(#100) The parameter batch is required', 100);
    if (peticiones.length > 50) return errorGraph('(#100) Too many requests in batch message. Maximum batch size is 50', 100);
    const salida = [];
    for (const p of peticiones) {
      const u = new URL(`https://graph.test/v26.0/${String(p.relative_url || '').replace(/^\//, '')}`);
      const init = { method: p.method || 'GET', headers: {} };
      if (p.body) init.body = new URLSearchParams(p.body);
      const r = await responder(u, init, { enLote: true });
      salida.push({ code: r.status, headers: [], body: await r.text() });
    }
    return json(salida);
  }

  // ---------------------------------------------------------------- el reparto

  async function leerCuerpo(init) {
    const campos = {}; let archivo = false, cuerpo = 0;
    const b = init.body;
    if (b instanceof URLSearchParams) Object.assign(campos, Object.fromEntries(b));
    else if (b instanceof FormData) for (const [k, v] of b.entries()) { if (k === 'source' || k === 'filename' || typeof v !== 'string') archivo = v.size ?? true; else campos[k] = v; }
    else if (Buffer.isBuffer(b) || b instanceof Uint8Array) cuerpo = b.length;
    else if (typeof b === 'string') { try { Object.assign(campos, JSON.parse(b)); } catch { Object.assign(campos, Object.fromEntries(new URLSearchParams(b))); } }
    return { campos, archivo, cuerpo };
  }

  async function responder(u, init = {}, { enLote = false } = {}) {
    const metodo = (init.method || 'GET').toUpperCase();
    const ruta = u.pathname.replace(/^\/(ig-api-upload\/)?v[\d.]+/, '/$1').replace('//', '/');
    const h = Object.fromEntries((init.headers instanceof Headers ? [...init.headers.entries()] : Object.entries(init.headers || {})).map(([k, v]) => [k.toLowerCase(), v]));
    const { campos, archivo, cuerpo } = await leerCuerpo(init);
    const q = u.searchParams;
    const ll = { metodo, host: u.origin, ruta, campos, archivo, h, q: Object.fromEntries(q), cuerpo, url: u, searchParams: q, pathname: u.pathname, enLote };
    llamadas.push(ll);
    const t = await o.torcer?.(ll, st); if (t) return t;

    // los fallos que se piden
    if (st.fallar.limite > 0) { st.fallar.limite--; return errorGraph('(#17) User request limit reached', 17, { is_transient: true, error_subcode: 2446079 }); }
    if (st.fallar.parametro > 0) { st.fallar.parametro--; return errorGraph('(#100) Invalid parameter', 100); }

    // rupload: los bytes de un video de Instagram
    if (u.origin === RUP) {
      const id = ruta.split('/').pop();
      if (h.authorization !== `OAuth ${tokenPagina}` || h.offset !== '0' || Number(h.file_size) !== cuerpo) return json({ debug_info: { message: 'cabeceras mal' } }, 400);
      st.cont[id].subido = true; st.cont[id].listoEn = st.procesar; return json({ success: true });
    }
    // Las miniaturas de Meta, y un sitio ajeno que TAMBIÉN da una imagen: así un test prueba que la oficina no lo pide, no que falla.
    if (u.hostname.endsWith('cdninstagram.com') || u.hostname.endsWith('fbcdn.net') || u.hostname === 'evil.example') return new Response(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 1)]), { status: 200 });

    // el token: en la dirección (GET) o en la cabecera (POST, DELETE)
    const dado = q.get('access_token') || String(h.authorization || '').replace(/^(Bearer|OAuth)\s+/i, '');
    if (dado === 'CADUCADO' || (dado && ![token, tokenPagina, ...paginas.map(p => p.access_token)].includes(dado))) return errorGraph('Error validating access token: Session has expired', 190, {}, 400);

    const paginaDelToken = paginas.find(p => p.access_token === dado)?.id ?? null; // 2 nov 2026: el token de una página (o de su Instagram) solo sirve en lo suyo
    const noEsDeEsaPagina = pg => (paginaDelToken && pg && paginaDelToken !== pg ? errorGraph('(#200) The token does not belong to this page or Instagram account', 200) : null);

    if (metodo === 'POST' && ruta === '/') return lote(campos);

    // ---- las cuentas
    if (ruta === '/debug_token') return json({ data: { is_valid: true, type: 'SYSTEM_USER', expires_at: 0, scopes: o.permisos ?? [] } });
    if (ruta === '/me/permissions') return json({ data: (o.permisos ?? []).map(p => ({ permission: p, status: 'granted' })) });
    if (ruta === '/me/accounts') return json({ data: paginas });
    if (ruta === '/me/adaccounts') return json({ data: [{ id: st.cuenta.id, name: st.cuenta.name, account_status: st.cuenta.account_status, currency: st.cuenta.currency }] });

    // ---- Analíticas (lectura orgánica)
    if (metodo === 'GET' && ruta === '/P1') return json({ access_token: tokenPagina, followers_count: 800, fan_count: 790, name: 'PanaClaw' });
    if (metodo === 'GET' && ruta === '/IG1') return json({ followers_count: 1200, media_count: 40, username: 'panaclaw' });
    if (metodo === 'GET' && /^\/IG\d+\/insights$/.test(ruta)) {
      if (q.get('breakdown')) return json({ data: [{ name: 'follower_demographics', total_value: { breakdowns: [{ results: [{ dimension_values: ['25-34'], value: 500 }, { dimension_values: ['18-24'], value: 300 }] }] } }] });
      return json({ data: String(q.get('metric')).split(',').map((m, i) => ({ name: m, total_value: { value: 100 * (i + 1) } })) });
    }
    if (metodo === 'GET' && ruta === '/IG1/media') return json({ data: st.media });
    // 2 nov 2026: más de una marca — el Instagram y la página de las demás cuentas (IG2, P2…) no tienen publicaciones propias salvo que el test las ponga
    if (metodo === 'GET' && /^\/IG\d+\/media$/.test(ruta)) return json({ data: st.mediaOtras?.[ruta.split('/')[1]] ?? [] });
    if (metodo === 'GET' && /^\/P\d+\/posts$/.test(ruta) && ruta !== '/P1/posts') return json({ data: st.postsOtras?.[ruta.split('/')[1]] ?? [] });
    if (metodo === 'GET' && /^\/M\d+\/insights$/.test(ruta)) return json({ data: [{ name: 'reach', values: [{ value: 900 }] }, { name: 'saved', values: [{ value: 5 }] }, { name: 'shares', values: [{ value: 3 }] }, { name: 'views', values: [{ value: 1500 }] }, { name: 'total_interactions', values: [{ value: 42 }] }] });
    if (metodo === 'GET' && ruta === '/P1/insights') {
      if (q.get('metric') === 'page_impressions_unique') return errorGraph('(#100) The value must be a valid insights metric', 100); // retirada desde v25
      return json({ data: [{ name: q.get('metric'), values: [{ value: 77 }] }] });
    }
    if (metodo === 'GET' && (ruta === '/P1/posts' || ruta === '/P1/published_posts')) {
      const conReacciones = String(q.get('fields')).includes('reactions');
      const conComentarios = String(q.get('fields')).includes('comments.summary'); // B1: la Bandeja pide solo el recuento de comentarios
      return json({ data: postsFB.map(p => { const x = { ...p }; if (!conReacciones) delete x.reactions; if (!conReacciones && !conComentarios) delete x.comments; return x; }) });
    }

    // ---- publicar (F3)
    if (metodo === 'DELETE') { st.borrados.push(ruta.slice(1)); return json({ success: true }); }
    // 9 oct 2026: cualquier página (P1, P2…) y cualquier Instagram (IG1, IG2…): la pieza elige en qué cuenta sale
    const pgPub = metodo === 'POST' ? ruta.match(/^\/(P\d+)\/(photos|feed|videos|photo_stories)$/) : null, igPub = ruta.match(/^\/(IG\d+)\/(media|media_publish|content_publishing_limit)$/);
    if (pgPub?.[2] === 'photos') {
      const id = nuevo('F'), post = `${pgPub[1]}_${id}`; st.fotos[id] = { ...campos, archivo, pagina: pgPub[1] };
      if (campos.published !== 'false' || campos.scheduled_publish_time) st.posts[post] = { programada: Number(campos.scheduled_publish_time || 0), texto: campos.caption };
      return json({ id, ...(campos.published === 'false' && !campos.scheduled_publish_time ? {} : { post_id: post }) });
    }
    if (pgPub?.[2] === 'feed') { const id = `${pgPub[1]}_${nuevo('feed')}`; st.posts[id] = { programada: Number(campos.scheduled_publish_time || 0), texto: campos.message }; return json({ id }); }
    if (pgPub?.[2] === 'videos') { const id = nuevo('V'); st.posts[id] = { programada: Number(campos.scheduled_publish_time || 0), video: true }; return json({ id }); }
    if (pgPub?.[2] === 'photo_stories') return json({ success: true, post_id: `${pgPub[1]}_historia` });
    // 29 dic 2026: buscar canciones y lugares, y las reglas de los detalles de Instagram
    if (metodo === 'GET' && ruta === '/ig_audio') {
      if (!q.get('audio_type') || !q.get('user_id')) return errorGraph('(#100) The parameter audio_type is required', 100);
      return json({ audio: [{ audio_id: '901', title: 'Amanecer', display_artist: 'La Vía', duration_in_ms: 31000, audio_type: 'music', download_url: null, on_platform_audio_preview_link: 'https://www.instagram.com/reels/audio/901/' }, {
        audio_id: '902', title: 'Costa', display_artist: 'Avalon', duration_in_ms: 182000, audio_type: 'music' }].filter(a => !q.get('search_query') || a.title.toLowerCase().includes(q.get('search_query').toLowerCase())) });
    }
    if (metodo === 'GET' && ruta === '/pages/search') return json({ data: [{ id: '7001', name: 'Casco Antiguo', location: { city: 'Panamá', country: 'Panama', latitude: 8.95, longitude: -79.53 } }, { id: '7002', name: 'Página sin dirección' }] });
    if (metodo === 'POST' && igPub?.[2] === 'media') {
      const reel = campos.media_type === 'REELS', deCarrusel = String(campos.is_carousel_item) === 'true';
      if ((campos.audio_configuration || campos.thumb_offset || campos.cover_url) && !reel) return errorGraph('(#100) solo en REELS', 100);
      if (campos.location_id && deCarrusel) return errorGraph('(#100) location_id no va en los hijos de un carrusel', 100);
      if (campos.user_tags && !reel && JSON.parse(campos.user_tags).some(e => !(e.x >= 0 && e.x <= 1 && e.y >= 0 && e.y <= 1))) return errorGraph('(#100) user_tags necesita x, y', 100);
      const id = nuevo('C'); st.cont[id] = { ...campos, estado: campos.upload_type === 'resumable' ? 'IN_PROGRESS' : 'FINISHED' };
      return json(campos.upload_type === 'resumable' ? { id, uri: `${RUP}/ig-api-upload/v26.0/${id}` } : { id });
    }
    if (metodo === 'POST' && igPub?.[2] === 'media_publish') {
      const c = st.cont[campos.creation_id]; if (!c || c.estado !== 'FINISHED') return errorGraph('no está listo', 9007, { error_subcode: 2207027 });
      c.estado = 'PUBLISHED'; const id = nuevo('M'); st.media.unshift({ id, caption: c.caption || '', permalink: `https://www.instagram.com/p/${id}/`, timestamp: new Date(st.reloj).toISOString() }); c.media = id; return json({ id });
    }
    if (igPub?.[2] === 'content_publishing_limit') return json({ data: [{ quota_usage: 3, config: { quota_total: 100, quota_duration: 86400 } }] });

    // ---- la Marketing API
    const act = ruta.match(/^\/(act_\d+)(\/[a-z_]+)?$/);
    if (act) {
      if (act[1] !== st.cuenta.id) return errorGraph(`(#100) Ad account ${act[1]} does not exist or you lack permission`, 100);
      const sub = act[2] || '';
      if (!sub && metodo === 'GET') return json(st.cuenta);
      if (metodo === 'POST' && st.cuenta.account_status === 3 && ['/campaigns', '/adsets', '/ads'].includes(sub) && !esValidar(campos)) return errorGraph('(#2635) The ad account has an unsettled payment', 2635, { error_user_title: 'Pago pendiente' });
      // A3: las listas admiten `filtering` por nombre (CONTAIN · EQUAL), como Graph; con `fallar.sinFiltro`, error 100 (la oficina lee la lista entera)
      const filtrar = l => { const f = q.get('filtering'); if (!f) return l; if (st.fallar.sinFiltro) return null; const reglas = lista(f); return l.filter(x => reglas.every(r => r.field !== 'name' || (r.operator === 'EQUAL' ? x.name === r.value : String(x.name || '').includes(r.value)))); };
      const listar = l => { const x = filtrar(l); return x === null ? errorGraph('(#100) Filtering field name is not supported', 100) : json({ data: x }); };
      if (sub === '/campaigns') return metodo === 'POST' ? crearCampana(campos) : listar(Object.values(st.campanas).map(vista));
      if (sub === '/adsets') return metodo === 'POST' ? crearConjunto(campos) : listar(Object.values(st.conjuntos).map(vista));
      // 2 nov 2026: con `fields=…creative{…}` Graph expande el creativo del anuncio (object_story_spec, effective_object_story_id, instagram_user_id): de ahí sale la cuenta de cada anuncio
      const expandir = a => (String(q.get('fields') || '').includes('creative{') && a.creative?.id && st.creativos[a.creative.id] ? { ...a, creative: { ...st.creativos[a.creative.id], id: a.creative.id } } : a);
      // con `fallar.sinCampoInstagram` Meta no conoce el campo `instagram_user_id` del creativo (error 100 de campo): la lectura debe reintentar sin él
      const campoMalo = metodo === 'GET' && st.fallar.sinCampoInstagram && String(q.get('fields') || '').includes('instagram_user_id');
      if (campoMalo && (sub === '/ads' || sub === '/adcreatives')) return errorGraph('(#100) Tried accessing nonexisting field (instagram_user_id) on node type (AdCreative)', 100);
      if (sub === '/ads') return metodo === 'POST' ? crearAnuncio(campos) : listar(Object.values(st.anuncios).map(vista).map(expandir));
      if (sub === '/adcreatives') return metodo === 'POST' ? crearCreativo(campos) : listar(Object.values(st.creativos).map(c => ({ ...c, status: c.status || 'ACTIVE' })));
      if (sub === '/adimages' && metodo === 'POST') {
        // A3: los bytes llegan en `bytes` (base64) o como archivo (multipart `source`); el hash es del CONTENIDO, como en Meta (subirla otra vez da el mismo)
        const datos = campos.bytes ? Buffer.from(String(campos.bytes), 'base64') : null, tam = datos?.length || archivo || cuerpo || 0;
        if (!tam) return errorGraph('(#100) No image bytes', 100);
        const hash = datos ? crypto.createHash('md5').update(datos).digest('hex') : `hash${++st.n}`, clave = campos.bytes ? 'bytes' : (campos.name || 'imagen.jpg');
        st.imagenes[hash] = { nombre: campos.name || clave, bytes: tam, subidas: (st.imagenes[hash]?.subidas || 0) + 1 };
        return json({ images: { [clave]: { hash, url: `https://scontent.fbcdn.test/${hash}.jpg` } } });
      }
      if (sub === '/advideos' && metodo === 'POST') { if (!archivo && !cuerpo && !campos.file_url) return errorGraph('(#100) No video file', 100); const id = nuevo('VID'); st.videos[id] = { estado: st.procesar > 0 ? 'processing' : 'ready', listoEn: st.procesar, nombre: campos.name, bytes: archivo || cuerpo }; return json({ id }); }
      if (sub === '/insights') return cifras(q);
      if (sub === '/generatepreviews') return json({ data: [{ body: `<iframe src="https://www.facebook.com/ads/api/preview_iframe.php?format=${q.get('ad_format') || 'MOBILE_FEED_STANDARD'}"></iframe>` }] });
      if (sub === '/delivery_estimate') return json({ data: [{ estimate_mau_lower_bound: 120000, estimate_mau_upper_bound: 340000, estimate_ready: true }] });
      return errorGraph(`ruta no simulada: ${metodo} ${ruta}`, 100);
    }
    const copia = ruta.match(/^\/([A-Z]+\d+)\/copies$/);
    if (copia && metodo === 'POST') return copiar(copia[1], campos);

    // ---- la Bandeja: comentarios y mensajes
    const com = ruta.match(/^\/([\w]+)\/(comments|replies)$/);
    // B1 (9 oct 2026): las respuestas van anidadas como las pide la oficina (`replies{…}` en Instagram, `comments{…}` en Facebook), lo
    // propio lleva el `from` de la cuenta, y Instagram rechaza responder a un oculto o a una respuesta (§13.11 del plan: lo verificado).
    const comentario = id => Object.values(st.comentarios).flat().find(c => c.id === id);
    if (com && metodo === 'GET') {
      if (st.fallar.comentarios > 0) { st.fallar.comentarios--; return errorGraph('(#100) Unsupported get request', 100); }
      const f = String(q.get('fields') || ''), anidar = f.includes('replies{') ? 'replies' : f.includes('comments{') ? 'comments' : null;
      if (st.fallar.isHidden && f.includes('is_hidden')) return errorGraph('(#100) Tried accessing nonexisting field (is_hidden)', 100);
      return json({ data: (st.comentarios[com[1]] ?? []).map(c => (anidar ? { ...c, [anidar]: { data: st.comentarios[c.id] ?? [] } } : { ...c })) });
    }
    // 2 nov 2026: de qué cuenta es cada publicación (`st.duenoDe`: id de la publicación o del medio → 'P2'…): el token de otra página no responde ni oculta
    const duenoDeComentario = cid => { const k = Object.keys(st.comentarios).find(k => st.comentarios[k].some?.(c => c.id === cid)); return k ? st.duenoDe?.[k] ?? null : null; };
    if (com && metodo === 'POST') {
      const mal = noEsDeEsaPagina(st.duenoDe?.[com[1]] ?? duenoDeComentario(com[1])); if (mal) return mal;
      st.respuestasConToken = [...(st.respuestasConToken || []), { a: com[1], token: dado }];
      const arriba = comentario(com[1]);
      if (com[2] === 'replies' && arriba?.hidden) return errorGraph('(#100) Cannot reply to a hidden comment', 100);
      if (com[2] === 'replies' && arriba && comentario(arriba.parent_id || '')) return errorGraph('(#100) Cannot reply to a reply', 100);
      const id = nuevo('com'), propio = com[2] === 'replies' ? { from: { id: 'IG1', username: 'panaclaw' }, username: 'panaclaw', parent_id: com[1] } : { from: { id: 'P1', name: 'PanaClaw' }, parent: { id: com[1] } };
      (st.comentarios[com[1]] ??= []).push({ id, text: campos.message, message: campos.message, mio: true, timestamp: new Date(st.reloj).toISOString(), created_time: new Date(st.reloj).toISOString(), ...propio });
      return json({ id });
    }
    // B2 (verificado el 9 oct 2026, §13.10): la lista da id y updated_time; los mensajes, en /<conversación>?fields=messages{…} (los 20 últimos)
    // 2 nov 2026: con más de una marca, cada página tiene sus conversaciones (`conv.pagina`, por defecto P1) y el token de una página NO sirve en la de otra
    // (Graph: error 200): así un test prueba con qué token se respondió, no solo que respondió.
    const convPg = metodo === 'GET' ? ruta.match(/^\/(P\d+)\/conversations$/) : null, msgPg = metodo === 'POST' ? ruta.match(/^\/(P\d+)\/messages$/) : null;
    if (convPg || msgPg) { const mal = noEsDeEsaPagina((convPg || msgPg)[1]); if (mal) return mal; }
    if (convPg) {
      if (st.fallar.sinAccesoMensajes) return errorGraph('(#10) Application does not have permission for this action', 10); // POR VERIFICAR: el código exacto
      const plataforma = q.get('platform') || 'messenger';
      const ultima = c => c.updated_time ?? new Date(Math.max(0, ...(c.messages?.data ?? []).map(m => Date.parse(m.created_time) || 0))).toISOString();
      return json({ data: st.conversaciones.filter(c => (c.pagina ?? 'P1') === convPg[1] && (c.platform ?? 'messenger') === plataforma).map(c => ({ id: c.id, updated_time: ultima(c) })) });
    }
    if (msgPg) {
      const pgM = msgPg[1], participa = (c, id) => c.participants?.data?.some(p => p.id === id) || (c.messages?.data ?? []).some(m => m.from?.id === id || m.to?.data?.some(t => t.id === id));
      const para = objeto(campos.recipient)?.id, conv = st.conversaciones.find(c => (c.pagina ?? 'P1') === pgM && participa(c, para));
      if (!conv) return errorGraph('(#100) No matching user found', 100, { error_subcode: 2018001 });
      const texto = objeto(campos.message)?.text;
      if (typeof texto === 'string' && (texto.length >= 1000 || Buffer.byteLength(texto, 'utf8') > 1000)) return errorGraph('(#100) Length of param message[text] must be less than or equal to 1000', 100);
      const delCliente = (conv.messages?.data ?? []).filter(m => m.from?.id === para).map(m => Date.parse(m.created_time)).sort((a, b) => b - a)[0] ?? 0;
      if (st.reloj - delCliente > 24 * 3600e3 && objeto(campos.message) && campos.tag !== 'HUMAN_AGENT') return errorGraph('(#10) This message is sent outside of allowed window.', 10, { error_subcode: 2018278 });
      const mid = nuevo('mid'); st.enviados.push({ mid, para, texto, tipo: campos.messaging_type, tag: campos.tag }); (st.mensajesConToken ??= []).push({ mid, para, pagina: pgM, token: dado });
      const pgd = paginas.find(p => p.id === pgM), cuando = new Date(st.reloj).toISOString(), propio = (conv.platform ?? 'messenger') === 'instagram' ? { id: pgd?.instagram_business_account?.id ?? 'IG1', username: pgd?.instagram_business_account?.username ?? 'panaclaw' } : { id: pgM, name: pgd?.name ?? 'PanaClaw' };
      (conv.messages ??= { data: [] }).data.push({ id: mid, message: texto, from: propio, to: { data: [{ id: para }] }, created_time: cuando }); // vuelve en la siguiente lectura (y cambia el updated_time de la lista)
      return json({ recipient_id: para, message_id: mid });
    }

    // ---- la API de conversiones (A6): /<conjunto de datos>/events
    const evs = metodo === 'POST' ? ruta.match(/^\/(\d{5,25})\/events$/) : null;
    if (evs) {
      if (st.fallar.conversiones > 0) { st.fallar.conversiones--; return errorGraph('(#2) Service temporarily unavailable', 2, { is_transient: true }, 500); }
      const datos = lista(campos.data, null);
      if (!Array.isArray(datos) || !datos.length) return errorGraph('(#100) The parameter data is required', 100);
      if (datos.length > 1000) return errorGraph('(#100) Too many events (max 1000)', 100);
      const ahoraS = Math.floor(st.reloj / 1000), FUENTES = ['email', 'website', 'app', 'phone_call', 'chat', 'physical_store', 'system_generated', 'business_messaging', 'other'];
      const hex = v => (Array.isArray(v) ? v : [v]).every(x => /^[0-9a-f]{64}$/.test(String(x)));
      for (const [i, e] of datos.entries()) { // uno que no vale y el lote entero se rechaza, como en Meta
        const mal = m => errorGraph(`(#100) Invalid parameter: event ${i}: ${m}`, 100, { error_subcode: 2804003, error_user_title: 'Evento no válido', error_user_msg: m });
        if (!e?.event_name) return mal('event_name is required');
        if (!Number.isInteger(e.event_time)) return mal('event_time must be a Unix timestamp in seconds');
        if (e.event_time > ahoraS + 300) return mal('event_time cannot be in the future');
        if (e.event_time < ahoraS - 7 * 86400) return mal('event_time is more than 7 days ago');
        if (!FUENTES.includes(e.action_source)) return mal('action_source is not valid');
        if (!e.user_data || typeof e.user_data !== 'object') return mal('user_data is required');
        for (const k of ['em', 'ph', 'external_id', 'fn', 'ln']) if (e.user_data[k] !== undefined && !hex(e.user_data[k])) return mal(`user_data.${k} must be SHA-256 hashed`);
        if (e.action_source === 'website' && !e.event_source_url) return mal('event_source_url is required for website events');
        if (e.action_source === 'business_messaging' && !['messenger', 'instagram', 'whatsapp'].includes(e.messaging_channel)) return mal('messaging_channel is required for business_messaging');
        if (e.event_name === 'Purchase' && !(Number(e.custom_data?.value) > 0 && /^[A-Z]{3}$/.test(String(e.custom_data?.currency || '')))) return mal('Purchase needs custom_data.value and custom_data.currency');
      }
      for (const e of datos) st.eventos.push({ conjunto: evs[1], prueba: campos.test_event_code || null, ...e });
      return json({ events_received: datos.length, messages: [], fbtrace_id: 'stand' });
    }

    // ---- un objeto por su id
    const id = ruta.slice(1);
    if (metodo === 'POST') {
      const e = editar(id, campos); if (e) return e;
      const coment = Object.values(st.comentarios).flat().find(c => c.id === id);
      if (coment && (campos.hide !== undefined || campos.is_hidden !== undefined)) { const mal = noEsDeEsaPagina(duenoDeComentario(id)); if (mal) return mal; (st.ocultarConToken ??= []).push({ id, token: dado }); const ocultar = String(campos.hide ?? campos.is_hidden) === 'true'; if (campos.hide !== undefined) coment.hidden = ocultar; else coment.is_hidden = ocultar; if (ocultar) st.ocultos.push(id); else st.mostrados = [...(st.mostrados || []), id]; return json({ success: true }); }
    }
    if (metodo === 'GET') {
      const conv = st.conversaciones.find(c => c.id === id);
      if (conv) { // B2: los mensajes de una conversación, los más recientes primero, como mucho 20
        const f = String(q.get('fields') || '');
        if (f.includes('attachments') && st.fallar.adjuntos) return errorGraph('(#100) Tried accessing nonexisting field (attachments)', 100);
        const datos = [...(conv.messages?.data ?? [])].sort((a, b) => Date.parse(b.created_time) - Date.parse(a.created_time)).slice(0, 20).map(m => { const x = { ...m }; if (!f.includes('attachments')) delete x.attachments; return x; });
        return json({ id, messages: { data: datos } });
      }
      if (String(q.get('fields') || '').includes('is_instagram_eligible') && /^\w+_\w+$/.test(id)) return json({ id, is_instagram_eligible: !(st.fallar.noIG ?? []).includes(id) }); // A4: un post de la página
      if (st.campanas[id]) return json(vista(st.campanas[id]));
      if (st.conjuntos[id]) return json(vista(st.conjuntos[id]));
      if (st.anuncios[id]) return json(vista(st.anuncios[id]));
      if (st.creativos[id]) { // B1: effective_instagram_media_id es POR VERIFICAR; con fallar.campoIG, Meta no lo conoce (error 100)
        if (String(q.get('fields') || '').includes('effective_instagram_media_id') && st.fallar.campoIG) return errorGraph('(#100) Tried accessing nonexisting field (effective_instagram_media_id)', 100);
        return json(st.creativos[id]);
      }
      if (st.videos[id]) { const v = st.videos[id]; if (v.estado === 'processing' && !(v.listoEn-- > 0)) v.estado = 'ready'; return json({ id, status: { video_status: v.estado }, picture: `https://scontent.fbcdn.test/${id}-miniatura.jpg` }); }
      if (st.fotos[id] && q.get('fields') === 'images') return json({ images: [{ width: 320, source: `https://scontent.fbcdn.test/${id}-p.jpg` }, { width: 1080, source: `https://scontent.fbcdn.test/${id}.jpg` }] });
      if (st.cont[id]) { const c = st.cont[id]; if (c.estado === 'IN_PROGRESS' && c.subido && !(c.listoEn-- > 0)) c.estado = 'FINISHED'; return json({ status_code: c.estado, status: c.estado }); }
      if (st.posts[id]) { const p = st.posts[id], pub = !p.programada || p.programada * 1000 <= st.reloj; return json(p.video ? { published: pub, permalink_url: `/PanaClaw/videos/${id}` } : { is_published: pub, permalink_url: `https://www.facebook.com/${id}` }); }
      if (st.media.some(m => m.id === id) || (String(q.get('fields') || '').includes('boost_eligibility_info') && /^[A-Za-z0-9]+$/.test(id))) {
        if (String(q.get('fields') || '').includes('boost_eligibility_info')) { const no = st.fallar.noImpulsable?.[id]; return json({ id, boost_eligibility_info: no ? { eligible_to_boost: false, boost_ineligible_reason: no } : { eligible_to_boost: true } }); } // A4
        return json({ permalink: `https://www.instagram.com/p/${id}/` });
      }
    }
    return errorGraph(`ruta no simulada: ${metodo} ${ruta}`, 100);
  }

  /** Como `fetch`: lo que se le pasa a crearMeta({ fetchFn }). */
  const fetchFn = async (url, init = {}) => conUso(await responder(new URL(String(url)), init));

  /**
   * El mismo Meta como servidor HTTP en esta máquina (para `npm run check` y los tests que levantan serve.mjs): la oficina lo
   * recibe en META_GRAPH_HOST. `cerrar()` lo apaga.
   */
  async function escuchar() {
    const servidor = http.createServer(async (rq, rs) => {
      try {
        const trozos = []; for await (const t of rq) trozos.push(t);
        const datos = Buffer.concat(trozos), tipo = String(rq.headers['content-type'] || '');
        const init = { method: rq.method, headers: rq.headers };
        if (datos.length) {
          if (tipo.includes('application/x-www-form-urlencoded')) init.body = new URLSearchParams(datos.toString('utf8'));
          else if (tipo.includes('multipart/form-data')) init.body = await new Request('http://x/', { method: 'POST', headers: { 'content-type': tipo }, body: datos }).formData();
          else if (tipo.includes('json')) init.body = datos.toString('utf8');
          else init.body = datos;
        }
        const r = await fetchFn(new URL(rq.url, `http://${rq.headers.host}`), init);
        rs.writeHead(r.status, Object.fromEntries(r.headers)); rs.end(Buffer.from(await r.arrayBuffer()));
      } catch (e) { rs.writeHead(500, { 'content-type': 'application/json' }); rs.end(JSON.stringify({ error: { message: String(e?.message || e), code: 1 } })); }
    });
    await new Promise(r => servidor.listen(0, '127.0.0.1', r));
    return { servidor, url: `http://127.0.0.1:${servidor.address().port}`, cerrar: () => new Promise(r => servidor.close(r)) };
  }

  return { fetchFn, llamadas, st, escuchar, de: (metodo, ruta) => llamadas.filter(l => l.metodo === metodo && l.ruta === ruta) };
}
