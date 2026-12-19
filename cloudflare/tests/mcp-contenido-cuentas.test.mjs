// La CUENTA de un borrador por el conector MCP (16 dic 2026). Pedido del dueño: «la herramienta que crea borradores siempre los guarda en la cuenta de siempre (PanaClaw) y no deja elegir otra».
// Lo que se vigila: `campos.cuentas` es opcional (sin ella, la de siempre, como antes); solo vale una cuenta CONECTADA en la oficina, de esa red y que pueda publicar (por id, @usuario o nombre);
// y la regla de aprobación no cambia: el borrador sigue esperando el OK del dueño.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SALTAR } from './d1-memoria.mjs';
import { mundo } from './mcp-ayudas.mjs';
import { guardarDoc } from '../worker/lib/almacen.js';
import { resolverCuentas, cuentasDichas } from '../worker/lib/mcp/contenido/comun.js';
import { crearMetaStand, TOKEN_STAND } from '../../tests/meta-stand.mjs';
import { PERMISOS_LECTURA, PERMISOS_PUBLICAR } from '../../contenido/meta.mjs';
import { usarFetchDePrueba } from '../worker/lib/anuncios-nube.js';

const IG_AVALON = 'instagram:17841403030023061';
const INFO = {
  cuentas: [
    { id: 'facebook:P1', red: 'facebook', nombre: 'PanaClaw', usuario: '', puedePublicar: true },
    { id: 'instagram:IG1', red: 'instagram', nombre: 'PanaClaw IG', usuario: 'panaclaw', puedePublicar: true },
    { id: 'facebook:P2', red: 'facebook', nombre: 'Avalon Davies', usuario: '', puedePublicar: true },
    { id: IG_AVALON, red: 'instagram', nombre: 'Avalon', usuario: 'avalon_davies', puedePublicar: true },
    { id: 'instagram:IG9', red: 'instagram', nombre: 'Suelta', usuario: 'suelta', puedePublicar: false, motivo: 'no tiene página de Facebook vinculada' },
  ],
  porDefecto: { facebook: 'facebook:P1', instagram: 'instagram:IG1' },
};

test('resolverCuentas: por id, @usuario o nombre (sin mayúsculas ni tildes); solo conectadas, de su red, que publiquen y en las redes de la pieza', () => {
  assert.deepEqual(resolverCuentas({ instagram: IG_AVALON, facebook: 'Avalon Davies' }, INFO, ['instagram', 'facebook']), { cuentas: { instagram: IG_AVALON, facebook: 'facebook:P2' } });
  assert.deepEqual(resolverCuentas({ instagram: '@Avalon_Davies' }, INFO), { cuentas: { instagram: IG_AVALON } });
  assert.deepEqual(resolverCuentas({ facebook: 'ávalon davies' }, INFO), { cuentas: { facebook: 'facebook:P2' } });
  assert.deepEqual(resolverCuentas({ instagram: '' }, INFO), { cuentas: { instagram: '' } }, 'vacío = la de siempre');
  assert.match(resolverCuentas({ instagram: 'instagram:999' }, INFO).error, /no es una cuenta de Instagram conectada.*avalon_davies/);
  assert.match(resolverCuentas({ instagram: '@otra' }, INFO).error, /no es una cuenta de Instagram conectada/);
  assert.match(resolverCuentas({ facebook: IG_AVALON }, INFO).error, /es de Instagram, no de Facebook/);
  assert.match(resolverCuentas({ instagram: '@suelta' }, INFO).error, /no se puede publicar en @suelta: no tiene página/);
  assert.match(resolverCuentas({ instagram: IG_AVALON }, INFO, ['facebook']).error, /no sale en Instagram/);
  assert.match(resolverCuentas({ tiktok: 'x' }, INFO).error, /solo se elige cuenta para Instagram y Facebook/);
  assert.match(resolverCuentas({ instagram: IG_AVALON }, { cuentas: [] }).error, /todavía no tiene cuentas de Meta conectadas/);
  assert.match(resolverCuentas('x', INFO).error, /va como/);
  assert.equal(cuentasDichas({ redes: ['instagram', 'facebook'], cuentas: { instagram: IG_AVALON } }, INFO), ' · sale en Instagram @avalon_davies, Facebook PanaClaw (la de siempre)');
  assert.equal(cuentasDichas({ redes: ['instagram'] }, null), '', 'sin cuentas pedidas no dice nada (la respuesta queda como antes)');
});

async function conDosCuentas() {
  const g = crearMetaStand({ permisos: [...PERMISOS_LECTURA, ...PERMISOS_PUBLICAR], paginas: [
    { id: 'P1', name: 'PanaClaw', access_token: 'tok-p1', instagram_business_account: { id: 'IG1', username: 'panaclaw', name: 'PanaClaw IG' } }, // secrets-ok: de mentira
    { id: 'P2', name: 'Avalon Davies', access_token: 'tok-p2', instagram_business_account: { id: '17841403030023061', username: 'avalon_davies', name: 'Avalon' } }, // secrets-ok: de mentira
  ] });
  const m = await mundo({ extraEnv: { META_ACCESS_TOKEN: TOKEN_STAND, META_GRAPH_HOST: 'https://graph.test', AO_FETCH: g.fetchFn } }); // secrets-ok: de mentira
  usarFetchDePrueba(g.fetchFn);
  await guardarDoc(m.d1, 'config-local', { contenido: { modo: 'simulacro', metaPagina: 'P1' } });
  assert.equal((await m.admin('PUT', '/api/contenido/config', { conductor: 'meta' })).status, 200);
  const c = await m.admin('POST', '/api/contenido/conductor/comprobar', {}); assert.equal(c.status, 200, JSON.stringify(c.j));
  const cuentas = (await m.admin('GET', '/api/contenido/cuentas')).j;
  assert.deepEqual(cuentas.cuentas.map((x) => x.id).sort(), ['facebook:P1', 'facebook:P2', 'instagram:17841403030023061', 'instagram:IG1'], JSON.stringify(cuentas));
  const token = (await m.conectar({ alcance: 'oficina' })).tokens.access_token;
  const cambiar = (a) => m.llamar(token, 'contenido_cambiar', a);
  return { m, cambiar };
}
const texto = (r) => r.j.result.content[0].text;
const pieza = (m, id) => JSON.parse(m.db.prepare('select json from contenido_piezas where id = ?').get(id).json);
const idDe = (r) => /(p-[a-z0-9-]+)/.exec(texto(r))[1];
const dia = (n) => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };

test('CREAR en otra cuenta: @avalon_davies y la página Avalon Davies quedan en la pieza; sin «cuentas», la de siempre; sigue siendo BORRADOR', { skip: SALTAR }, async () => {
  const { m, cambiar } = await conDosCuentas();
  const base = { titulo: 'Para Avalon', texto: 'Un texto para la cuenta de Avalon.', fecha: dia(20), hora: '10:00', formato: 'post', redes: ['instagram', 'facebook'] };
  const r = await cambiar({ accion: 'crear', campos: { ...base, cuentas: { instagram: IG_AVALON, facebook: 'Avalon Davies' } } });
  assert.equal(r.j.result.isError, false, texto(r)); assert.match(texto(r), /Quedó como borrador/); assert.match(texto(r), /sale en Instagram @avalon_davies, Facebook Avalon Davies/);
  const p = pieza(m, idDe(r)); assert.deepEqual(p.cuentas, { instagram: IG_AVALON, facebook: 'facebook:P2' }); assert.equal(p.estado, 'borrador', 'la regla de aprobación no cambia');
  // sin «cuentas»: como antes, la de siempre (la de Ajustes) y la respuesta no cambia
  const r2 = await cambiar({ accion: 'crear', campos: { ...base, titulo: 'De siempre' } });
  assert.equal(r2.j.result.isError, false, texto(r2)); assert.doesNotMatch(texto(r2), /sale en/);
  assert.deepEqual(pieza(m, idDe(r2)).cuentas, { instagram: 'instagram:IG1', facebook: 'facebook:P1' });
  // una sola red elegida: la otra se queda en la de siempre
  const r3 = await cambiar({ accion: 'crear', campos: { ...base, titulo: 'Mitad', cuentas: { instagram: '@avalon_davies' } } });
  assert.match(texto(r3), /Instagram @avalon_davies, Facebook PanaClaw \(la de siempre\)/);
});

test('CREAR con una cuenta que no está conectada (o de otra red, o en una red que la pieza no usa): no se crea nada y dice cuáles hay', { skip: SALTAR }, async () => {
  const { m, cambiar } = await conDosCuentas();
  const antes = m.db.prepare('select count(*) n from contenido_piezas').get().n;
  const base = { titulo: 'X', texto: 'Texto.', fecha: dia(21), formato: 'post', redes: ['instagram'] };
  for (const [cuentas, re] of [[{ instagram: 'instagram:123456' }, /no es una cuenta de Instagram conectada.*avalon_davies/], [{ instagram: '@quien' }, /no es una cuenta de Instagram conectada/],
    [{ facebook: IG_AVALON }, /es de Instagram, no de Facebook/], [{ facebook: 'facebook:P2' }, /no sale en Facebook/]]) {
    const r = await cambiar({ accion: 'crear', campos: { ...base, cuentas } }); assert.equal(r.j.result.isError, true, JSON.stringify(cuentas)); assert.match(texto(r), re);
  }
  // Sin «redes» (o vacías) la pieza nace en Instagram: una cuenta de Facebook no cabe (revisión de Codex en el PR #166)
  const { redes: _, ...sinRedes } = base;
  for (const campos of [{ ...sinRedes, cuentas: { facebook: 'facebook:P2' } }, { ...sinRedes, redes: [], cuentas: { facebook: 'facebook:P2' } }]) {
    const r = await cambiar({ accion: 'crear', campos }); assert.equal(r.j.result.isError, true, JSON.stringify(campos.redes)); assert.match(texto(r), /no sale en Facebook/);
  }
  const r = await cambiar({ accion: 'crear', campos: { ...base, cuentas: { tiktok: 'x' } } }); assert.equal(r.j.result.isError, true, 'el esquema solo deja instagram y facebook');
  assert.equal(m.db.prepare('select count(*) n from contenido_piezas').get().n, antes, 'no se creó ninguna pieza');
});

test('EDITAR la cuenta de un borrador: cambia solo la red pedida; una aprobada no la toca el conector', { skip: SALTAR }, async () => {
  const { m, cambiar } = await conDosCuentas();
  const r = await cambiar({ accion: 'crear', campos: { titulo: 'Editar', texto: 'Texto.', fecha: dia(22), hora: '11:00', formato: 'post', redes: ['instagram', 'facebook'], cuentas: { facebook: 'facebook:P2' } } });
  const id = idDe(r);
  const e = await cambiar({ accion: 'editar', id, campos: { cuentas: { instagram: '@avalon_davies' } } });
  assert.equal(e.j.result.isError, false, texto(e)); assert.match(texto(e), /guardada como borrador/);
  assert.deepEqual(pieza(m, id).cuentas, { facebook: 'facebook:P2', instagram: IG_AVALON }, 'la de Facebook elegida antes se conserva');
  const mal = await cambiar({ accion: 'editar', id, campos: { cuentas: { instagram: 'instagram:000' } } }); assert.equal(mal.j.result.isError, true); assert.equal(pieza(m, id).cuentas.instagram, IG_AVALON);
  // el DUEÑO aprueba (solo en la oficina); después el conector ya no le cambia la cuenta
  const fb = idDe(await cambiar({ accion: 'crear', campos: { titulo: 'Solo Facebook', texto: 'Texto.', fecha: dia(23), hora: '11:00', formato: 'post', redes: ['facebook'], cuentas: { facebook: 'Avalon Davies' } } }));
  const ok = await m.admin('POST', `/api/contenido/piezas/${fb}/aprobar`, {}); assert.equal(ok.status, 200, JSON.stringify(ok.j));
  const ap = await cambiar({ accion: 'editar', id: fb, campos: { cuentas: { facebook: 'facebook:P1' } } }); assert.equal(ap.j.result.isError, true); assert.match(texto(ap), /aprobad|dueño/i);
  assert.equal(pieza(m, fb).estado, 'aprobada'); assert.equal(pieza(m, fb).cuentas.facebook, 'facebook:P2', 'una aprobada no la toca el conector');
});
