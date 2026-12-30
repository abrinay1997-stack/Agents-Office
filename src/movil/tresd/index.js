// Versión móvil (29 dic 2026) — DIMITRI EN 3D en el inicio del teléfono (paquete aparte dist/movil-dimitri.js, lo trae src/movil/dimitri-portada.js).
// Es el mismo Dimitri de la oficina de la computadora: su malla sale de assets/inicio/oficina.bin (build-movil.mjs la recorta: unos 80 KB, el 2 % del total),
// sus huesos y poses de src/inicio/dimitri.js y su luz de src/inicio/sombras.js. Aquí solo está lo propio del teléfono: camina de lado a lado
// dentro de su sitio y, al tocarlo, su cabeza se acerca hasta cubrir la pantalla con el color del chat (zk: 0 en su sitio, 1 todo cubierto).
import * as THREE from 'three';
import B64 from 'ao:dimitri-malla';
import { VS, FS, QV, BR, BL } from '../../inicio/sombras.js';
import { Dimitri } from '../../inicio/dimitri.js';
import { cl, ss, lerp } from '../../inicio/mat.js';

const sua = (x, y, dt, v) => x + (y - x) * (1 - Math.exp(-dt * v)), rnd = (a, b) => a + Math.random() * (b - a);
const ang = a => { while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; return a; };
const FOV = 26.3, F = Math.tan(FOV * Math.PI / 360), RO = .229; // la lente y el radio de su cabeza
const ABRE = 1.45, CIERRA = 1.15; // segundos
const LISTO = .30, SALUDA = 1.1, SUBE = .95; // la bienvenida (30 dic 2026): brazos con los que ya te espera, cuándo empiezan a subir las barras y cuánto tardan
/** Un resorte sin rebote: x va hacia `m` sin saltos aunque `m` cambie a mitad de camino (así el saludo es un solo movimiento). */
const muelle = (o, m, w, dt) => { const d = o.x - m, j = o.v + w * d, e = Math.exp(-w * dt); o.x = m + (d + j * dt) * e; o.v = (o.v - w * j * dt) * e; return o.x; };

/** La malla: columnas con diferencias (la forma de assets/inicio/oficina.bin) → atributos de three.js. */
function arma(D, u) {
  const n = u.nv, m = u.nt * 3; let o = 0; const t = k => { const r = D.subarray(o, o + k); o += k; return r; };
  const pl = t(n * 3), ph = t(n * 3), hu = t(n), ml = t(n), mh = t(n), no = t(n * 3), lu = t(n * 4), i0 = t(m), i1 = t(m), i2 = t(m);
  const P = new Uint16Array(n * 4), N = new Int8Array(n * 4), L = new Uint8Array(n * 4), I = new Uint32Array(m);
  for (let c = 0; c < 3; c++) { let a = 0; for (let i = 0; i < n; i++) { a = (a + pl[c * n + i] + (ph[c * n + i] << 8)) & 65535; P[i * 4 + c] = a; N[i * 4 + c] = no[c * n + i] << 24 >> 24; } }
  for (let i = 0; i < n; i++) { P[i * 4 + 3] = ml[i] | mh[i] << 8; N[i * 4 + 3] = hu[i]; }
  for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) L[i * 4 + c] = lu[c * n + i];
  let a = 0; for (let i = 0; i < m; i++) { const z = i0[i] | i1[i] << 8 | i2[i] << 16; a += (z >>> 1) ^ -(z & 1); I[i] = a; }
  return { P, N, L, I };
}

// la mezcla final, con fondo transparente: el lienzo flota sobre la pantalla
const CF = `precision highp float; in vec2 v; uniform sampler2D t,z,b; uniform vec2 px; layout(location=0) out vec4 o;
#include <tonemapping_pars_fragment>
vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));}
void main(){ vec3 s=vec3(0.); float a=0.; for(int i=0;i<4;i++){ vec2 q=v+px*vec2(i%2==0?-.5:.5,i<2?-.5:.5); float k=texture(z,q).r<.99999?1.:0.; s+=texture(t,q).rgb*k; a+=k; }
 vec3 c=a>0.?s/a:vec3(0.); a*=.25; c/=max(1.-max(c.r,max(c.g,c.b)),.03); vec3 g=texture(b,v).rgb*.42; c+=g; c=AgXToneMapping(c); c=clamp(c,0.,1.); c=pow(c,vec3(1.16)); float l=dot(c,vec3(.2126,.7152,.0722)); c=srgb(clamp(mix(vec3(l),c,1.22),0.,1.));
 vec3 h=srgb(clamp(g*.55,0.,1.)); h*=smoothstep(0.,.05,max(h.r,max(h.g,h.b))); vec2 e=min(v,1.-v); h*=smoothstep(0.,.10,min(e.x,e.y)); float ha=max(h.r,max(h.g,h.b)); o=vec4(mix(h,c,a),a+ha*(1.-a)); }`;

/**
 * Lo enciende dentro de `capa` (un elemento fijo que cubre la pantalla y no recibe toques). `sitio()` → { x, y, l }: el cuadro donde vive, en px de la capa.
 * → { abrir() → Promise (ya cubrió la pantalla), cerrar() (vuelve a su sitio), ver(si), mide(), quitar() }
 */
async function crear({ capa, sitio, listo }) {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  capa.innerHTML = '<i class="md-aura"></i><i class="md-halo"></i><canvas class="md-lienzo"></canvas><i class="md-cubre"></i>';
  const [aura, lz, lienzo, bl] = capa.children;
  const zip = Uint8Array.from(atob(B64), c => c.charCodeAt(0)), b = new Uint8Array(await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = new DataView(b.buffer).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), u = J.u, g = arma(b.subarray(4 + n), u);
  const R = new THREE.WebGLRenderer({ canvas: lienzo, antialias: false, alpha: true, premultipliedAlpha: true });
  R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = false; R.setClearColor(0, 0);
  const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), W = 240, buf = new Float32Array(W * 8 * 4), tB = new THREE.DataTexture(buf, W, 8, THREE.RGBAFormat, THREE.FloatType);
  const nm = J.m.length, mb = new Float32Array(nm * 12), cod = { perla: 1, vidrio: 2, lente: 3 };
  J.m.forEach((m, i) => { mb.set([...m.c, m.r], i * 4); mb.set([...m.e, m.m], (nm + i) * 4); mb.set([m.k, cod[m.s] || 0, 0, 0], (2 * nm + i) * 4); });
  const tM = new THREE.DataTexture(mb, nm, 3, THREE.RGBAFormat, THREE.FloatType); tM.needsUpdate = true;
  const cam = new THREE.PerspectiveCamera(FOV, 1, .04, 40), eye = v3(); cam.up.set(0, 0, 1);
  const ge = new THREE.BufferGeometry(), at = (a, s, k) => new THREE.BufferAttribute(a, s, !!k);
  ge.setAttribute('aP', at(g.P, 4)); ge.setAttribute('aQ', at(g.N, 4)); ge.setAttribute('aL', at(g.L, 4, true)); ge.setIndex(at(g.I, 1));
  const mt = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, uniforms: {
    tB: { value: tB }, tM: { value: tM }, uU: { value: 0 }, uLo: { value: v3(...u.lo) }, uS: { value: v3(...u.s) }, uW: { value: new THREE.Matrix4() }, uRef: { value: 0 }, uEye: { value: eye },
    uL0: { value: v3() }, uL1: { value: v3() }, uL2: { value: v3() }, uI0: { value: v3() }, uI1: { value: v3() }, uI2: { value: v3() }, uAmb: { value: v3(.060, .066, .076) }, uAc: { value: new THREE.Color('#C5CAD0') },
    uDP: { value: v3() }, uDin: { value: 0 }, uDI: { value: 1 }, uRa: { value: 1.15 }, uRc: { value: 0 }, uBase: { value: u.huesos.findIndex(h => h[0] === 'base') }, uFoco: { value: 1.04 },
    uHab: { value: new THREE.Vector4(0, 0, 0, 0) }, uTin: { value: new THREE.Vector4(0, 0, 0, 0) } } });
  const me = new THREE.Mesh(ge, mt); me.frustumCulled = false; const escena = new THREE.Scene(); escena.add(me);
  const rt = d => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: d }), rP = rt(true), b0 = rt(false), b1 = rt(false);
  rP.depthTexture = new THREE.DepthTexture(4, 4); rP.depthTexture.type = THREE.UnsignedIntType;
  const qs = new THREE.Scene(), qc = new THREE.Camera(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); qm.frustumCulled = false; qs.add(qm);
  const pase = (f, un) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QV, fragmentShader: f, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: un });
  const mBr = pase(BR, { t: { value: rP.texture }, px: { value: new THREE.Vector2() } }), mBl = pase(BL, { t: { value: null }, d: { value: new THREE.Vector2() } });
  const mC = pase(CF, { t: { value: rP.texture }, z: { value: rP.depthTexture }, b: { value: b0.texture }, px: { value: new THREE.Vector2() }, toneMappingExposure: { value: 1 } });
  const tira = (m, t) => { qm.material = m; R.setRenderTarget(t); R.render(qs, qc); };

  let tam = '', fino = 1;
  const mide = (w, h, lleno) => {
    const k = [w, h, lleno, fino].join('|'); if (k === tam) return; tam = k; R.setPixelRatio(1); R.setSize(w, h, false);
    const q = lleno ? 1.4 : fino ? 2 : 1.4, W2 = Math.round(w * q), H2 = Math.round(h * q), k2 = lleno ? Math.max(W2, H2) / 110 : 8;
    rP.setSize(W2, H2); b0.setSize(W2 / k2 | 0, H2 / k2 | 0); b1.setSize(W2 / k2 | 0, H2 / k2 | 0);
  };
  const d = new Dimitri(u, buf, W, 0); d.p = [0, 0, 0]; d.atrasV = 0; d.abre = LISTO;
  const cy = 1.16, D = 5.75, caja = { x: 0, y: 0, l: 300 }, cab = () => [d.p[0], d.p[1], d.p[2] + 1.4128 * 1.22];
  let t = 0, meta = 0, espera = 2.5, flota = 0, zk = 0, va = false, alCubrir = null, vivo = true, visible = true;

  // --- (29 dic 2026) se deja llevar con el dedo y da la bienvenida ---
  // `lleva`: cuánto se aparta su cuadro del sitio, en px; un resorte lo trae de vuelta. `saluda`: segundos desde que empezó la bienvenida (−1 = no).
  const lleva = { x: 0, y: 0, vx: 0, vy: 0, mx: 0, my: 0, on: false }; let saluda = -1;
  // `espera0`: ya está en su sitio, con los brazos a medio abrir, y aún no se ve. `calma`: segundos con los brazos a los lados después de saludar.
  // `sube`: el viaje de su cuadro mientras las barras lo levantan. `luz`: su aura, que no depende de los brazos.
  let espera0 = true, calma = 0, sube = null, alAbrir = null, espera1 = false, baja = false; const brazos = { x: LISTO, v: 0 }, piso = { x: 0, v: 0 }, luz = { x: .25, v: 0 };
  const lejos = () => lleva.on || Math.hypot(lleva.x, lleva.y) > 3;
  function llevar(dt) {
    const o = lleva, K = o.on ? 150 : 34, C = o.on ? 21 : 8.6; if (!o.on) o.mx = o.my = 0; // con el dedo lo sigue pegado; al soltarlo vuelve planeando
    for (let n = 0; n < 3; n++) { const h = dt / 3; o.vx += ((o.mx - o.x) * K - o.vx * C) * h; o.vy += ((o.my - o.y) * K - o.vy * C) * h; o.x += o.vx * h; o.y += o.vy * h; }
  }
  function volar(dt) {
    const o = lleva, l = caja.l || 1, alto = cl(-o.y / (l * .30)), vx = o.vx / l, vy = o.vy / l;
    d.dir = ang(d.dir + ang(cl(vx * .22, -.32, .32) - d.dir) * (1 - Math.exp(-dt * 4))); d.vel = sua(d.vel, 0, dt, 8);
    d.vu = sua(d.vu, Math.max(alto, cl(Math.hypot(vx, vy) * .7)), dt, 7); d.ala = sua(d.ala, cl(-vx * .10, -.16, .16), dt, 4); d.inc = sua(d.inc, cl(Math.max(0, -vy) * .10, 0, .20), dt, 4);
    d.abre = muelle(brazos, 0, 7, dt); d.atrasV = sua(d.atrasV, 1, dt, 3); d.mir = sua(d.mir, cl(vx * .16, -.2, .2), dt, 4); espera = 2.6; flota = 0; saluda = -1; calma = 0; // lo lleves como lo lleves, no pierde la compostura
  }
  /** Un solo movimiento: abre los brazos, te mira un segundo y, cuando las barras de abajo suben y lo levantan, los baja. */
  function bienvenida(dt) {
    saluda += dt; if (alAbrir && saluda >= SALUDA) { const f = alAbrir; alAbrir = null; f(); } // aquí la pantalla manda subir las barras (`levanta`)
    if (saluda > (espera1 ? 3.4 : SALUDA + .25)) baja = true;
    const abierto = !baja; d.abre = muelle(brazos, abierto ? 1 : 0, abierto ? 6 : 4.4, dt);
    muelle(piso, abierto ? .07 : 0, 4.5, dt); d.p[2] = piso.x + (sube ? Math.sin(sube.k * 3.1416) * .07 : 0); d.p[0] = sua(d.p[0], 0, dt, 3);
    d.dir = sua(d.dir, 0, dt, 5); d.vel = sua(d.vel, 0, dt, 6); d.vu = sua(d.vu, cl(d.p[2] * 4), dt, 5); d.atrasV = sua(d.atrasV, 0, dt, 7);
    d.mir = sua(d.mir, 0, dt, 4); d.ala = sua(d.ala, 0, dt, 4); d.inc = sua(d.inc, 0, dt, 4); espera = 3.2; flota = 0;
    if (!abierto && !sube && brazos.x < .01) { saluda = -1; calma = 2.4; }
  }

  /** Las barras suben y él con ellas: su cuadro va del sitio grande al de siempre, y `alPaso(k)` mueve las barras en el mismo dibujo. */
  function viaja(dt) {
    sube.t += dt / SUBE; const k = sube.k = ss(cl(Math.pow(cl(sube.t), .85))), a = sube.de, b = sube.a;
    for (const c of ['x', 'y', 'l']) caja[c] = lerp(a[c], b[c], k);
    sube.alPaso(k); if (sube.t >= 1) { Object.assign(caja, b); sube = null; }
  }

  function paso(dt) {
    t += dt; d.t += dt; if (espera0) { d.abre = brazos.x = LISTO; d.atrasV = 0; d.postura(dt); return; } if (sube) viaja(dt);
    muelle(luz, lejos() ? .9 : saluda >= 0 && !baja ? 1 : 0, 4, dt); if (lejos() || lleva.vx || lleva.vy) llevar(dt);
    if (!va && zk <= 0) { if (lejos()) { volar(dt); d.p[0] = sua(d.p[0], 0, dt, 5); d.p[2] = sua(d.p[2], 0, dt, 4); d.postura(dt); return; } if (saluda >= 0) { bienvenida(dt); d.postura(dt); return; } }
    else { saluda = -1; lleva.on = false; }
    d.abre = muelle(brazos, 0, 4.4, dt); calma -= dt; d.ala = sua(d.ala, 0, dt, 5); d.inc = sua(d.inc, 0, dt, 5);
     zk = quieto ? +va : cl(zk + (va ? dt / ABRE : -dt / CIERRA));
    let vq = 0, mira = Math.sin(t * .42) * .2; const q = va || zk > 0; // lo tocaron: se detiene y te mira
    if (q) { mira = 0; espera = 2.2; }
    else if (espera > 0) { espera -= dt; if (espera <= 0) { meta = d.p[0] > .15 ? rnd(-.8, -.4) : d.p[0] < -.15 ? rnd(.4, .8) : Math.random() < .5 ? -.7 : .7; flota = Math.random() < .4 ? 1 : 0; } }
    else { const f = meta - d.p[0]; if (Math.abs(f) < .03) espera = rnd(4.5, 7.5); else { mira = f > 0 ? 1.2 : -1.2; vq = .58 * cl(Math.abs(f) * 2, .25, 1) * cl(1.25 - Math.abs(ang(mira - d.dir)) * .9, .1, 1); } }
    d.dir = ang(d.dir + cl(ang(mira - d.dir) * (q ? 6 : 3), q ? -5 : -2.4, q ? 5 : 2.4) * dt); d.vel = sua(d.vel, vq, dt, q ? 8 : 3.2); d.p[0] = cl(d.p[0] + Math.sin(d.dir) * d.vel * dt, -.9, .9);
    d.p[2] = sua(d.p[2], !q && espera > 1 && flota ? .20 + Math.sin(t * 1.3) * .03 : 0, dt, 2); d.vu = sua(d.vu, cl(d.p[2] * 5), dt, 3); d.atrasV = sua(d.atrasV, calma > 0 ? 0 : 1, dt, 1.6);
    d.mir = sua(d.mir, q ? 0 : Math.sin(t * .7) * .35, dt, q ? 6 : 2.2); d.postura(dt);
  }

  const CL = [[1, .94, .84], [.90, .93, .99], [.90, .95, 1]], PL = [[-2.2, -3.4, 4.6], [2.4, -3.2, 2.6], [.7, 3.0, 4.2]], WL = [.62, .26, .62];
  function dibuja() {
    const w = capa.clientWidth, h = capa.clientHeight, z = zk > 0, l = caja.l, p = Math.min(devicePixelRatio || 1, z ? 1.25 : fino ? 2 : 1.5), e = ss(zk), c = cab(), S = lienzo.style;
    if (!w || !l) return; capa.classList.toggle('md-cerca', z);
    const x0 = caja.x + lleva.x, y0 = caja.y + lleva.y, cx = lerp(x0 + l / 2, w / 2, e), cyp = lerp(y0 + l / 2, h / 2, e), a = .05 * Math.sin(t * .2) * (1 - e), e0 = [Math.sin(a) * D, -Math.cos(a) * D, cy + .42];
    const v = [0, 1, 2].map(i => e0[i] - c[i]), L = Math.hypot(...v), dd = L * Math.pow(.30 / L, e), nn = v.map((x, i) => lerp(x / L, i === 1 ? -1 : 0, e)), nl = Math.hypot(...nn);
    eye.set(...c.map((x, i) => x + nn[i] / nl * dd)); cam.position.copy(eye); const ob = ss(cl(zk * 1.5)); cam.lookAt(lerp(0, c[0], ob), lerp(0, c[1], ob), lerp(cy, c[2], ob));
    if (z) { mide(Math.round(w * p), Math.round(h * p), 1); S.width = w + 'px'; S.height = h + 'px'; S.transform = 'none'; cam.setViewOffset(l, l, l / 2 - cx, l / 2 - cyp, w, h); }
    else { const lr = Math.ceil((sube ? Math.max(sube.de.l, sube.a.l) : l) / 80) * 80; mide(Math.round(lr * p), Math.round(lr * p), 0); S.width = S.height = l + 'px'; S.transform = `translate3d(${x0.toFixed(1)}px,${y0.toFixed(1)}px,0)`; cam.clearViewOffset(); }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // el color del chat nace dentro de su cabeza y crece con ella
    const q = new THREE.Vector3(...c).project(cam), r = dd > RO * 1.02 ? l / 2 / F * RO / Math.sqrt(dd * dd - RO * RO) : 1e4, rr = Math.max(r, zk > .9 ? (zk - .9) * 10 * Math.hypot(w, h) : 0);
    bl.style.opacity = ss(cl((zk - .38) / .34)); bl.style.clipPath = `circle(${rr.toFixed(1)}px at ${((q.x + 1) / 2 * w).toFixed(1)}px ${((1 - q.y) / 2 * h).toFixed(1)}px)`;
    if (zk >= 1) return;
    const U = mt.uniforms, X = d.p; U.uW.value.set(...d.matriz(), 0, 0, 0, 1);
    PL.forEach((o, j) => { U['uL' + j].value.set(X[0] + o[0], X[1] + o[1], X[2] + o[2]); U['uI' + j].value.set(CL[j][0] * WL[j], CL[j][1] * WL[j], CL[j][2] * WL[j]); });
    U.uDP.value.set(X[0], X[1], X[2] + 1.75); tB.needsUpdate = true;
    R.setRenderTarget(rP); R.setClearColor(0, 0); R.clear(); R.render(escena, cam); mBr.uniforms.px.value.set(1 / rP.width, 1 / rP.height); tira(mBr, b0);
    for (let i = 0; i < 2; i++) { mBl.uniforms.t.value = b0.texture; mBl.uniforms.d.value.set(1 / b0.width, 0); tira(mBl, b1); mBl.uniforms.t.value = b1.texture; mBl.uniforms.d.value.set(0, 1 / b0.height); tira(mBl, b0); }
    mC.uniforms.px.value.set(1 / rP.width, 1 / rP.height); R.setRenderTarget(null); R.clear(); qm.material = mC; R.render(qs, qc);
    lz.style.transform = `translate3d(${(x0 + l * (.5 + X[0] / 2.72)).toFixed(1)}px,${(caja.y + l * .915).toFixed(1)}px,0) scale(${(l / 360 * (1 - X[2] * .6) * (1 - cl(-lleva.y / l) * .45)).toFixed(3)})`; lz.style.opacity = (1 - cl(zk * 4)) * (1 - cl(-lleva.y / l) * .7);
    // su aura: crece con los brazos abiertos y cuando vuela
    const au = ss(cl(luz.x)) * (1 - cl(zk * 4)); aura.style.opacity = au.toFixed(3);
    if (au > .004) aura.style.transform = `translate3d(${(x0 + l * (.5 + X[0] / 2.72)).toFixed(1)}px,${(y0 + l * (.42 - X[2] / 2.72)).toFixed(1)}px,0) scale(${(l / 360 * (.72 + .28 * au + .015 * Math.sin(t * 1.6))).toFixed(3)})`; mC.uniforms.toneMappingExposure.value = 1 + au * .16;
  }
  const cubrio = () => { if (va && zk >= 1 && alCubrir) { const f = alCubrir; alCubrir = null; f(); } };
  const uno = dt => { paso(dt); dibuja(); cubrio(); };

  let ant = 0, cuadros = [], lentos = 0, pedido = 0;
  const bucle = h => {
    pedido = 0; if (!vivo || !visible || document.hidden) { ant = 0; return; }
    const r = ant ? h - ant : 16; ant = h; if (!(va && zk >= 1)) uno(Math.min(r / 1000, .05));
    cuadros.push(r); if (cuadros.length >= 60) { const m = cuadros.sort((x, y) => x - y)[30]; cuadros = []; lentos = m > 24 ? lentos + 1 : 0; if (lentos > 1) fino = 0; } // un teléfono modesto: menos puntos, nunca a saltos
    pide();
  };
  const pide = () => { if (!pedido && vivo && visible && !quieto && !document.hidden) pedido = requestAnimationFrame(bucle); };
  document.addEventListener('visibilitychange', pide);
  lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); vivo = false; capa.classList.add('md-perdido'); const f = alCubrir; alCubrir = null; f?.(); }); // sin contexto queda la imagen quieta de debajo
  const api = {
    abrir() { va = true; return new Promise(ok => { if (!vivo) return ok(); alCubrir = ok; if (quieto) uno(1 / 60); else pide(); }); },
    /** Empieza cubierto (se acaba de quitar el chat) y vuelve a su sitio. */
    cerrar() { if (!vivo) return; va = false; zk = quieto ? 0 : 1; if (quieto) uno(1 / 60); else { dibuja(); visible = true; pide(); } },
    ver(si) { visible = si; if (si) { if (!va) { espera0 = false; api.mide(); if (quieto) uno(1 / 60); } pide(); } },
    reposo() { va = false; zk = 0; if (vivo) dibuja(); },
    mide() { const s = sitio(); if (sube) { sube.a = s; return; } if (s.l === caja.l && s.x === caja.x && s.y === caja.y) return; Object.assign(caja, s); if (vivo) dibuja(); },
    /** El dedo lo lleva: (dx, dy) desde donde lo agarró, sin salirse de la pantalla. */
    arrastra(dx, dy) { if (va || zk > 0 || quieto) return; const w = capa.clientWidth, l = caja.l; lleva.on = true; lleva.mx = cl(dx, -w / 2, w / 2); lleva.my = cl(dy, -(caja.y + l * .12), l * .16); pide(); },
    suelta() { lleva.on = false; pide(); },
    /** Te recibe. `alAbrir` se llama con los brazos ya abiertos: ahí la pantalla llama a `levanta`. */
    saluda(alAbre) { espera0 = false; if (quieto || va || zk > 0 || lejos()) return alAbre?.(); saluda = 0; baja = false; alAbrir = alAbre || null; espera1 = !!alAbre; capa.classList.remove('md-hola'); void capa.offsetWidth; capa.classList.add('md-hola'); pide(); },
    levanta(alPaso) { if (!vivo || quieto) { alPaso(1); return; } baja = true; sube = { t: 0, k: 0, de: { ...caja }, a: sitio(), alPaso }; alPaso(0); pide(); },
    paso: uno, // un cuadro a mano: solo para los recorridos
    quitar() { vivo = false; if (sube) { sube.alPaso(1); sube = null; } alAbrir?.(); alAbrir = null;
      cancelAnimationFrame(pedido); document.removeEventListener('visibilitychange', pide); ge.dispose(); mt.dispose(); rP.dispose(); b0.dispose(); b1.dispose(); tB.dispose(); tM.dispose(); R.dispose(); R.forceContextLoss?.(); capa.innerHTML = ''; },
    get vivo() { return vivo; }, get zk() { return zk; },
  };
  Object.assign(caja, sitio()); uno(1 / 60); lienzo.classList.add('on'); listo?.();
  return api;
}
window.AO_MOVIL_DIMITRI = { crear };
