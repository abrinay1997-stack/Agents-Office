// El binding IMAGES de mentira, hecho con sharp, para los tests de los retoques: info, input(...).transform({ width, height, fit, background }).output({ format, quality }).
// Prueba nuestro cableado, no el servicio de Cloudflare. Como el de verdad: aplica la orientación EXIF y `scale-down` nunca agranda.
let sharp = null; try { sharp = (await import('sharp')).default; } catch { /* sin sharp en esta máquina */ }
export { sharp };
const leerTodo = async (s) => Buffer.from(await new Response(s).arrayBuffer());

export function imagenes(visto = []) {
  return {
    async info(s) { const b = await leerTodo(s), m = await sharp(b).metadata(); visto.push('info'); return { format: 'image/' + m.format, width: m.width, height: m.height, fileSize: b.length }; },
    input(s) {
      let t = {};
      return { transform(x) { t = x || {}; return this; },
        async output(o) {
          const f = String(o.format).replace('image/', '');
          if (!['png', 'jpeg', 'webp'].includes(f)) throw new Error('formato no admitido: ' + o.format);
          let img = sharp(await leerTodo(s)).rotate();
          if (t.width) img = img.resize({ width: t.width, height: t.height, fit: t.fit === 'scale-down' ? 'inside' : 'fill', withoutEnlargement: t.fit === 'scale-down' });
          if (t.background) img = img.flatten({ background: t.background });
          visto.push('output:' + o.format);
          const data = await img[f](f === 'png' ? {} : { quality: o.quality || 90 }).toBuffer();
          return { response: () => new Response(data) };
        } };
    },
  };
}
