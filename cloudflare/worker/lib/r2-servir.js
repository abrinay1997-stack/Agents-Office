// Servir un archivo de R2 con rangos (un video en un iPhone los exige). Lo usan el Estudio y los entregables.
export async function servirDeR2(env, req, clave, cabeceras) {
  const no = () => new Response(JSON.stringify({ error: 'Ese archivo ya no está.' }), { status: 404, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  const head = await env.MEDIA.head(clave); if (!head) return no();
  const size = head.size, h = { 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes', ...cabeceras }, rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (rg && size && (rg[1] !== '' || rg[2] !== '')) {
    const start = rg[1] === '' ? Math.max(0, size - (+rg[2] || 0)) : +rg[1], end = rg[1] !== '' && rg[2] !== '' ? Math.min(+rg[2], size - 1) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    const o = await env.MEDIA.get(clave, { range: { offset: start, length: end - start + 1 } }); if (!o) return no();
    return new Response(req.method === 'HEAD' ? null : o.body, { status: 206, headers: { ...h, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
  }
  const o = await env.MEDIA.get(clave); if (!o) return no();
  return new Response(req.method === 'HEAD' ? null : o.body, { status: 200, headers: { ...h, 'content-length': String(size) } });
}
