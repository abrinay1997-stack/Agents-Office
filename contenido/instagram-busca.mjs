// Agents Office (29 dic 2026) — buscar en Meta la canción y el lugar de una publicación de Instagram. Solo LEE. Sin disco ni servidor: la oficina
// de la computadora y el Worker lo usan igual, con su cliente de contenido/meta-nucleo.mjs.
//   · canciones: GET /ig_audio (audio_type, user_id, search_query) → { audio: [...] }. Sin búsqueda da las que están en tendencia.
//   · lugares: GET /pages/search (q, fields) → las páginas; solo valen las que traen dirección. Meta pide para eso un permiso revisado de la app
//     (Page Public Metadata Access). Sin él, o sin escribir nada, quedan las páginas propias con dirección.
import { mensajeMeta } from './meta-nucleo.mjs';
const corto = (v, n) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
const https = u => (/^https:\/\//.test(String(u || '')) ? String(u) : '');

export function crearBuscaInstagram({ meta = null, porDefecto = () => '' } = {}) {
  /** El Instagram elegido en la pieza (`instagram:<id>`), o el de siempre, o el primero que ve el token. */
  function cuentaIG(cuenta) {
    const l = (meta.estado().cuentas || []).filter(c => c.red === 'instagram');
    return l.find(c => c.id === cuenta) || l.find(c => c.id === porDefecto()) || l[0] || null;
  }
  const falta = () => (!meta?.configurado?.() ? 'Conecta Meta en Ajustes para buscar en Instagram.' : '');
  const fallo = e => ({ items: [], motivo: corto(meta.sinToken ? meta.sinToken(mensajeMeta(e)) : mensajeMeta(e), 300) });
  return {
    async musica({ q = '', cuenta = '' } = {}) {
      const m = falta(); if (m) return { items: [], motivo: m };
      const ig = cuentaIG(cuenta); if (!ig) return { items: [], motivo: 'No encuentro tu Instagram de empresa en Meta.' };
      try {
        const r = await meta.graph(await meta.tokenDe({}), '/ig_audio', { params: { audio_type: 'music', user_id: ig.externoId, search_query: corto(q, 80) } });
        const l = Array.isArray(r?.audio) ? r.audio : Array.isArray(r?.data) ? r.data : [];
        return { items: l.filter(a => /^\d+$/.test(String(a?.audio_id ?? ''))).slice(0, 25).map(a => ({ id: String(a.audio_id), titulo: corto(a.title, 120), artista: corto(a.display_artist || a.ig_username, 120), segundos: Math.round(Number(a.duration_in_ms || 0) / 1000),
          escuchar: https(a.on_platform_audio_preview_link) })), motivo: '' };
      } catch (e) { return fallo(e); }
    },
    async lugares({ q = '' } = {}) {
      const m = falta(); if (m) return { items: [], motivo: m };
      const b = corto(q, 80), llano = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const forma = l => (l || []).filter(x => /^\d+$/.test(String(x?.id ?? '')) && x.location && (x.location.latitude || x.location.city || x.location.street)).slice(0, 20).map(x => ({
        id: String(x.id), nombre: corto(x.name, 120), donde: [x.location.street, x.location.city, x.location.country].map(y => corto(y, 60)).filter(Boolean).join(', ') }));
      const propias = async () => { try { const r = await meta.graph(await meta.tokenDe({}), '/me/accounts', { params: { fields: 'id,name,location', limit: 50 } }); return forma(r?.data).filter(x => llano(`${x.nombre} ${x.donde}`).includes(llano(b))); } catch { return []; } };
      if (b.length < 2) return { items: await propias(), motivo: '' };
      try {
        const r = await meta.graph(await meta.tokenDe({}), '/pages/search', { params: { q: b, fields: 'id,name,location' } });
        return { items: forma(r?.data), motivo: '' };
      } catch (e) {
        const permiso = [3, 10, 200].includes(Number(e?.codigo ?? e?.code)) || /permis|authori|Page Public/i.test(`${e?.message} ${mensajeMeta(e)}`);
        return { items: await propias(), motivo: permiso ? 'Meta todavía no le da a la oficina permiso para buscar lugares. Mientras tanto salen los de tus páginas y los que ya usaste.' : fallo(e).motivo };
      }
    },
  };
}
