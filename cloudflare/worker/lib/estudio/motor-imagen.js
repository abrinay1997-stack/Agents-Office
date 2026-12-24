// El motor de imagen de la nube: lo poquito de `sharp` que usa imagen-local.mjs, en JavaScript puro, para que un Worker corra LOS MISMOS pasos que la
// oficina local (encuadrar, exportar por canal, nitidez, ruido, enderezar). `imagen-local.usarSharp(crearMotor(env))` lo enchufa y el código de los pasos
// no se duplica. JPEG y WebP los escribe el binding IMAGES (el mismo que ya convierte a JPEG para Instagram); lo demás no sale de aquí.
//
// Un Worker tiene 128 MB: nada guarda una imagen entera en coma flotante. Escalar trabaja fila a fila con un anillo de filas, y leer o escribir un PNG
// va en flujo, sin tener a la vez los píxeles crudos y su copia con filtros.

/* ---------- PNG: leer y escribir, en flujo ---------- */
const FIRMA = [137, 80, 78, 71, 13, 10, 26, 10];
const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (partes) => { let c = -1; for (const b of partes) for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const u32 = (n) => Uint8Array.of(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };

/** raw RGBA → bytes PNG. Una imagen opaca va en RGB (pesa menos: IMAGES admite 20 MB de entrada). Sin ICC ni metadatos. */
export async function codificarPng({ data, width: W, height: H }) {
  let opaca = true; for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { opaca = false; break; }
  const bpp = opaca ? 3 : 4, largo = W * bpp, FILAS = 64;
  let y = 0, previa = new Uint8Array(largo), actual = new Uint8Array(largo);
  const filas = new ReadableStream({
    pull(ctl) {
      if (y >= H) { ctl.close(); return; }
      const n = Math.min(FILAS, H - y), out = new Uint8Array(n * (largo + 1));
      for (let k = 0; k < n; k++, y++) {
        const o = k * (largo + 1); let p = y * W * 4;
        if (opaca) for (let x = 0; x < largo; x += 3, p += 4) { actual[x] = data[p]; actual[x + 1] = data[p + 1]; actual[x + 2] = data[p + 2]; }
        else actual.set(data.subarray(p, p + largo));
        out[o] = 4; // Paeth: el que mejor comprime una foto
        for (let x = 0; x < largo; x++) { const a = x >= bpp ? actual[x - bpp] : 0, c = x >= bpp ? previa[x - bpp] : 0; out[o + 1 + x] = actual[x] - paeth(a, previa[x], c); }
        const t = previa; previa = actual; actual = t;
      }
      ctl.enqueue(out);
    },
  });
  const comprimido = []; const lector = filas.pipeThrough(new CompressionStream('deflate')).getReader();
  for (;;) { const { done, value } = await lector.read(); if (done) break; comprimido.push(value); }
  const trozo = (tipo, partes) => { const t = Uint8Array.from(tipo, (c) => c.charCodeAt(0)); return [u32(partes.reduce((a, b) => a + b.length, 0)), t, ...partes, u32(crc32([t, ...partes]))]; };
  const todo = [Uint8Array.from(FIRMA), ...trozo('IHDR', [u32(W), u32(H), Uint8Array.of(8, opaca ? 2 : 6, 0, 0, 0)]), ...trozo('IDAT', comprimido), ...trozo('IEND', [])];
  const out = new Uint8Array(todo.reduce((a, b) => a + b.length, 0)); let i = 0; for (const b of todo) { out.set(b, i); i += b.length; }
  return out;
}

/** bytes PNG → raw RGBA de 8 bits (gris, RGB, paleta y alfa; 8 o 16 bits). El tamaño sale del propio PNG, nunca de lo que diga otro. */
export async function decodificarPng(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 33 || FIRMA.some((v, i) => b[i] !== v)) throw new Error('no es un PNG');
  const v = new DataView(b.buffer, b.byteOffset, b.length), idat = [];
  let W = 0, H = 0, bits = 8, tipo = 6, paleta = null, trns = null;
  for (let o = 8; o + 12 <= b.length;) {
    const n = v.getUint32(o), t = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]), d = b.subarray(o + 8, o + 8 + n);
    if (d.length < n) throw new Error('el PNG llegó cortado');
    if (t === 'IHDR') { W = v.getUint32(o + 8); H = v.getUint32(o + 12); bits = d[8]; tipo = d[9]; if (d[12]) throw new Error('PNG entrelazado'); }
    else if (t === 'PLTE') paleta = d; else if (t === 'tRNS') trns = d; else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break;
    o += 12 + n;
  }
  const canales = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[tipo];
  if (!W || !H || !canales || !(bits === 8 || bits === 16 || ((tipo === 0 || tipo === 3) && [1, 2, 4].includes(bits)))) throw new Error('un PNG que no sé leer');
  const bpp = Math.max(1, (canales * bits) >> 3), largo = Math.ceil(W * canales * bits / 8), data = Buffer.alloc(W * H * 4);
  let previa = new Uint8Array(largo), actual = new Uint8Array(largo), filtro = -1, x = 0, y = 0;
  const paso = bits === 16 ? 2 : 1, escala = bits < 8 && tipo === 0 ? 255 / ((1 << bits) - 1) : 1;
  const muestra = (i) => (bits < 8 ? (actual[(i * bits) >> 3] >> (8 - bits - ((i * bits) & 7))) & ((1 << bits) - 1) : actual[i * paso]);
  const fila = () => {
    for (let i = 0; i < largo; i++) {
      const a = i >= bpp ? actual[i - bpp] : 0, u = previa[i], c = i >= bpp ? previa[i - bpp] : 0;
      if (filtro === 1) actual[i] += a; else if (filtro === 2) actual[i] += u; else if (filtro === 3) actual[i] += (a + u) >> 1; else if (filtro === 4) actual[i] += paeth(a, u, c);
    }
    let p = y * W * 4;
    for (let i = 0; i < W; i++, p += 4) {
      if (tipo === 3) { const k = muestra(i); data[p] = paleta[k * 3]; data[p + 1] = paleta[k * 3 + 1]; data[p + 2] = paleta[k * 3 + 2]; data[p + 3] = trns && k < trns.length ? trns[k] : 255; continue; }
      if (canales <= 2) { const g = muestra(i * canales) * escala; data[p] = data[p + 1] = data[p + 2] = g; data[p + 3] = canales === 2 ? muestra(i * 2 + 1) : 255; continue; }
      data[p] = muestra(i * canales); data[p + 1] = muestra(i * canales + 1); data[p + 2] = muestra(i * canales + 2); data[p + 3] = canales === 4 ? muestra(i * 4 + 3) : 255;
    }
    const t = previa; previa = actual; actual = t; filtro = -1; x = 0; y++;
  };
  let k = 0; const flujo = new ReadableStream({ pull(ctl) { if (k >= idat.length) ctl.close(); else ctl.enqueue(idat[k++]); } });
  const lector = flujo.pipeThrough(new DecompressionStream('deflate')).getReader();
  for (;;) {
    const { done, value } = await lector.read(); if (done) break;
    for (let i = 0; i < value.length && y < H;) {
      if (filtro < 0) { filtro = value[i++]; continue; }
      const n = Math.min(largo - x, value.length - i); actual.set(value.subarray(i, i + n), x); x += n; i += n;
      if (x === largo) fila();
    }
  }
  if (y !== H) throw new Error('el PNG llegó cortado');
  return { data, width: W, height: H };
}

/* ---------- píxeles ---------- */
const c8 = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0);
const sinc = (x) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const lanczos = (x) => (Math.abs(x) < 3 ? sinc(x) * sinc(x / 3) : 0);
/** Los pesos de cada píxel de salida [desde, desde+n) al escalar `de` px a `a` px (Lanczos 3; al reducir, el filtro se ensancha). */
function pesos(de, a, desde, n) {
  const k = de / a, f = Math.max(1, k), radio = 3 * f, out = [];
  for (let i = 0; i < n; i++) {
    const c = (i + desde + 0.5) * k - 0.5, i0 = Math.ceil(c - radio), i1 = Math.floor(c + radio), w = new Float32Array(i1 - i0 + 1); let s = 0;
    for (let j = i0; j <= i1; j++) s += w[j - i0] = lanczos((j - c) / f);
    for (let j = 0; j < w.length; j++) w[j] /= s;
    out.push({ i0, w });
  }
  return out;
}
/** `sobre` { data, width, x, y }: escribe ahí en vez de pedir otra imagen (memoria).
 *  La ventana (sx, sy, w, h) de la imagen `r` escalada a rw × rh: solo se calcula lo que se va a ver. El color va premultiplicado por el alfa. */
export function escalar(r, rw, rh, { sx = 0, sy = 0, w = rw, h = rh } = {}, sobre = null) {
  const { data: d, width: W, height: H } = r;
  if (!sobre && rw === W && rh === H && !sx && !sy && w === W && h === H) return { data: Buffer.from(d), width: W, height: H };
  const px = pesos(W, rw, sx, w), py = pesos(H, rh, sy, h), anillo = new Map(), ancho = sobre ? sobre.width : w, ini = sobre ? (sobre.y * ancho + sobre.x) * 4 : 0, out = sobre ? sobre.data : Buffer.alloc(w * h * 4), libres = [];
  const horizontal = (y) => {
    const o = libres.pop() || new Float32Array(w * 4), base = y * W * 4;
    for (let x = 0; x < w; x++) {
      const { i0, w: q } = px[x]; let R = 0, G = 0, B = 0, A = 0;
      for (let j = 0; j < q.length; j++) { const i = i0 + j, p = base + (i < 0 ? 0 : i >= W ? W - 1 : i) * 4, a = d[p + 3], k = q[j] * a; R += k * d[p]; G += k * d[p + 1]; B += k * d[p + 2]; A += k; }
      o[x * 4] = R; o[x * 4 + 1] = G; o[x * 4 + 2] = B; o[x * 4 + 3] = A;
    }
    return o;
  };
  const suma = new Float32Array(w * 4);
  for (let y = 0; y < h; y++) {
    const { i0, w: q } = py[y]; suma.fill(0);
    for (const k of anillo.keys()) if (k < Math.min(Math.max(i0, 0), H - 1)) { libres.push(anillo.get(k)); anillo.delete(k); }
    for (let j = 0; j < q.length; j++) {
      const i = Math.min(H - 1, Math.max(0, i0 + j)); let f = anillo.get(i); if (!f) anillo.set(i, f = horizontal(i));
      const k = q[j]; for (let x = 0; x < suma.length; x++) suma[x] += k * f[x];
    }
    for (let x = 0, p = ini + y * ancho * 4; x < suma.length; x += 4, p += 4) { const A = suma[x + 3]; if (A <= 0) { out[p] = out[p + 1] = out[p + 2] = out[p + 3] = 0; continue; } out[p] = c8(suma[x] / A); out[p + 1] = c8(suma[x + 1] / A); out[p + 2] = c8(suma[x + 2] / A); out[p + 3] = c8(A); }
  }
  return { data: out, width: w, height: h };
}
function recortar(r, { left, top, width: w, height: h }) {
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) data.set(r.data.subarray(((y + top) * r.width + left) * 4, ((y + top) * r.width + left + w) * 4), y * w * 4);
  return { data, width: w, height: h };
}
const color = (c) => { if (c && typeof c === 'object') return [c.r, c.g, c.b]; const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : [255, 255, 255]; };
function lienzo(w, h, fondo) { const [R, G, B] = color(fondo), data = Buffer.alloc(w * h * 4); for (let p = 0; p < data.length; p += 4) { data[p] = R; data[p + 1] = G; data[p + 2] = B; data[p + 3] = 255; } return { data, width: w, height: h }; }
function contener(r, w, h, fondo) { // entero dentro del cuadro, con el fondo alrededor
  const k = Math.min(w / r.width, h / r.height), rw = Math.max(1, Math.round(r.width * k)), rh = Math.max(1, Math.round(r.height * k)), e = escalar(r, rw, rh), out = lienzo(w, h, fondo), x0 = (w - rw) >> 1, y0 = (h - rh) >> 1;
  for (let y = 0; y < rh; y++) out.data.set(e.data.subarray(y * rw * 4, (y + 1) * rw * 4), ((y + y0) * w + x0) * 4);
  return out;
}
/** Giro en grados (positivo = sentido horario) alrededor del centro, con cúbica; el lienzo crece para que quepa. */
function girar(r, grados, fondo) {
  const { data: d, width: W, height: H } = r, t = grados * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  const w = Math.round(W * Math.abs(c) + H * Math.abs(s)), h = Math.round(W * Math.abs(s) + H * Math.abs(c)), out = lienzo(w, h, fondo), wx = [0, 0, 0, 0], wy = [0, 0, 0, 0];
  const cubica = (f, q) => { q[0] = ((-0.5 * f + 1) * f - 0.5) * f; q[1] = (1.5 * f - 2.5) * f * f + 1; q[2] = ((-1.5 * f + 2) * f + 0.5) * f; q[3] = (0.5 * f - 0.5) * f * f; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x + 0.5 - w / 2, Y = y + 0.5 - h / 2, u = X * c + Y * s + W / 2 - 0.5, v = -X * s + Y * c + H / 2 - 0.5;
    if (u < -0.5 || v < -0.5 || u > W - 0.5 || v > H - 0.5) continue;
    const iu = Math.floor(u), iv = Math.floor(v), p = (y * w + x) * 4; cubica(u - iu, wx); cubica(v - iv, wy);
    for (let k = 0; k < 4; k++) { let a = 0; for (let j = 0; j < 4; j++) { const yy = Math.min(H - 1, Math.max(0, iv + j - 1)) * W; for (let i = 0; i < 4; i++) a += wy[j] * wx[i] * d[(yy + Math.min(W - 1, Math.max(0, iu + i - 1))) * 4 + k]; } out.data[p + k] = c8(a); }
  }
  return out;
}
/** Nitidez sobre la luminancia con la curva de sharp/libvips (m1 1 en lo plano, m2 2 en los bordes, topes +10 y −20 de L): no cambia el color. */
function afilar(r, sigma) {
  const { data: d, width: W, height: H } = r, R = Math.max(1, Math.ceil(sigma * 2.6)), g = [], L = new Uint8Array(W * H), hor = new Float32Array(W * H), out = Buffer.from(d); let s = 0;
  for (let i = -R; i <= R; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); g.push(v); s += v; } for (let i = 0; i < g.length; i++) g[i] /= s;
  for (let i = 0, p = 0; i < L.length; i++, p += 4) L[i] = 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2] + 0.5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -R; k <= R; k++) a += g[k + R] * L[y * W + Math.min(W - 1, Math.max(0, x + k))]; hor[y * W + x] = a; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let a = 0; for (let k = -R; k <= R; k++) a += g[k + R] * hor[Math.min(H - 1, Math.max(0, y + k)) * W + x];
    const dif = (L[y * W + x] - a) / 2.55, m = Math.abs(dif); let e = m <= 2 ? m : 2 + 2 * (m - 2); e = 2.55 * (dif >= 0 ? Math.min(10, e) : -Math.min(20, e));
    const p = (y * W + x) * 4; out[p] = c8(d[p] + e); out[p + 1] = c8(d[p + 1] + e); out[p + 2] = c8(d[p + 2] + e);
  }
  return { data: out, width: W, height: H };
}
/** Mediana de n × n por canal, con un histograma que se desliza por la fila. */
function mediana(r, n) {
  const { data: d, width: W, height: H } = r, R = n >> 1, mitad = (n * n) >> 1, out = Buffer.from(d), h = new Uint16Array(256);
  for (let c = 0; c < 3; c++) for (let y = 0; y < H; y++) {
    h.fill(0); let med = 0, menos = 0; // `menos`: cuántos valores son menores que `med`
    const col = (x, s) => { const xx = Math.min(W - 1, Math.max(0, x)); for (let k = -R; k <= R; k++) { const v = d[(Math.min(H - 1, Math.max(0, y + k)) * W + xx) * 4 + c]; h[v] += s; if (v < med) menos += s; } };
    for (let x = -R; x < R; x++) col(x, 1);
    for (let x = 0; x < W; x++) {
      col(x + R, 1);
      while (menos > mitad) menos -= h[--med];
      while (menos + h[med] <= mitad) menos += h[med++];
      out[(y * W + x) * 4 + c] = med; col(x - R, -1);
    }
  }
  return { data: out, width: W, height: H };
}

/* ---------- la cara de sharp ---------- */
/** sharp(data, { raw }) con SOLO lo que imagen-local.mjs usa. Las órdenes se encolan y corren al pedir el resultado, como en sharp. */
export function crearMotor(env) {
  const pngDe = new WeakMap(); // exportar prueba varias calidades de la misma imagen: su PNG se hace una vez
  const motor = (data, { raw } = {}) => {
    if (!raw || raw.channels !== 4) throw new Error('el motor de la nube solo trabaja con píxeles RGBA');
    const pasos = []; let salida = 'raw', calidad = 92, fondo = null;
    const img = {
      resize(w, h, o = {}) { pasos.push((r) => (o.fit === 'contain' ? contener(r, w, h, o.background) : escalar(r, w, h))); return img; },
      extract(v) { pasos.push((r) => recortar(r, v)); return img; },
      rotate(g, o = {}) { pasos.push((r) => girar(r, g, o.background)); return img; },
      sharpen({ sigma }) { pasos.push((r) => afilar(r, sigma)); return img; },
      median(n) { pasos.push((r) => mediana(r, n)); return img; },
      flatten({ background }) { fondo = background; return img; },
      jpeg(o = {}) { salida = 'image/jpeg'; calidad = o.quality ?? 92; return img; },
      webp(o = {}) { salida = 'image/webp'; calidad = o.quality ?? 92; return img; },
      png() { salida = 'image/png'; return img; },
      raw() { salida = 'raw'; return img; },
      ensureAlpha: () => img, withIccProfile: () => img, // ya es RGBA; IMAGES escribe en sRGB
      async toBuffer({ resolveWithObject = false } = {}) {
        let r = { data, width: raw.width, height: raw.height }; for (const p of pasos) r = p(r);
        let buf = r.data;
        if (salida === 'raw') buf = buf === data ? Buffer.from(data) : buf;
        else {
          let png = pngDe.get(r.data); if (!png) pngDe.set(r.data, png = await codificarPng(r));
          buf = Buffer.from(png);
          if (salida !== 'image/png') buf = await codificarConImages(env, png, { formato: salida, calidad, fondo });
        }
        return resolveWithObject ? { data: buf, info: { width: r.width, height: r.height, channels: 4 } } : buf;
      },
    };
    return img;
  };
  /** encuadrar(): solo la parte de la foto escalada que cae en el lienzo (escalarla entera podía pasar de la memoria de un Worker). */
  motor.ventana = (r, rw, rh, v, lienzo) => { escalar(r, rw, rh, v, lienzo); };
  return motor;
}
async function codificarConImages(env, png, { formato, calidad, fondo }) {
  const res = await env['IMAGES'].input(new Blob([png]).stream()).transform(fondo ? { background: fondo } : {}).output({ format: formato, quality: calidad });
  const b = Buffer.from(await res.response().arrayBuffer());
  if (!b.length) throw new Error('el servicio de imágenes no devolvió nada');
  return b;
}

/** Reduce promediando (sin los halos claros que Lanczos deja junto a un borde duro, que la máscara tomaría por producto). Solo para analizar, no para guardar. */
export function promediar(r, w, h) {
  const data = Buffer.alloc(w * h * 4), kx = r.width / w, ky = r.height / h, d = r.data;
  for (let y = 0, q = 0; y < h; y++) {
    const y0 = Math.floor(y * ky), y1 = Math.max(y0 + 1, Math.min(r.height, Math.round((y + 1) * ky)));
    for (let x = 0; x < w; x++, q += 4) {
      const x0 = Math.floor(x * kx), x1 = Math.max(x0 + 1, Math.min(r.width, Math.round((x + 1) * kx)));
      let a = 0, b = 0, c = 0, e = 0;
      for (let j = y0; j < y1; j++) for (let i = x0, p = (j * r.width + x0) * 4; i < x1; i++, p += 4) { a += d[p]; b += d[p + 1]; c += d[p + 2]; e += d[p + 3]; }
      const n = (y1 - y0) * (x1 - x0); data[q] = a / n + 0.5; data[q + 1] = b / n + 0.5; data[q + 2] = c / n + 0.5; data[q + 3] = e / n + 0.5;
    }
  }
  return { data, width: w, height: h };
}
