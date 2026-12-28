// LA PÁGINA DE INICIO (27 dic 2026, aprobada por Abrinay): Dirección al centro, las cinco islas que giran alrededor y Dimitri, que se
// pasea entre ellas. Un toque en un personaje saca su elemento; otro abre su chat. Viaja en dist/inicio.js y usa el three.js de la
// página (src/three-compartido.js). Los modelos salen de Blender ya horneados: aquí solo se mueven huesos (gente.js, dimitri.js) y se
// iluminan (sombras.js). Las animaciones y las islas están APROBADAS: no se retocan sin pedírselo.
import * as THREE from 'three';
import {VS,FS,FLV,FLF,QV,BR,BL,CO,TA} from './sombras.js';
import {Gente,NOM} from './gente.js';
import {Dimitri} from './dimitri.js';
import {Chat} from './chat.js';
import {pagina,horaDePintar,navega} from './pagina.js';
import {DEPTO,ID,bonito} from './nombres.js';
import {cl,ss,lerp} from './mat.js';
import {limpia,peina,radar,materialRadar} from './retoque.js';
/* global __AO_INICIO_DATOS__ */
const QUIETO=new URLSearchParams(location.search).has('inicio-quieto'); // las pruebas mueven el reloj a mano y toman una foto
// Los acentos de la escena, como se modelaron. El nombre y la frase se leen de la oficina al entrar (el dueño los puede cambiar).
const INFO={direccion:'#E2C48D',clientes:'#6FD6D0',bukoflow:'#FDB74A',panaclaw:'#FF6A24',atelier:'#FF9BE8',patrimonio:'#5FE3A8'};
const ORD=['patrimonio','bukoflow','panaclaw','atelier','clientes'],G72=Math.PI*2/5,RAD=Math.PI/180,BASE=i=>(108-72*i)*RAD;
const sitio=a=>[8.3*Math.sin(a),-8*Math.cos(a)*(1+.18*Math.min(1,Math.max(0,-Math.cos(a))/.6))];
const sua=(x,y,dt,v)=>x+(y-x)*(1-Math.exp(-dt*v)),wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
/** Los modelos: un archivo aparte (dist/inicio-datos.bin), comprimido: [largo del json][json][geometría]. */
async function trae(pct){const r=await fetch('inicio-datos.bin?v='+__AO_INICIO_DATOS__);if(!r.ok)throw new Error('modelos '+r.status);
 const total=+r.headers.get('content-length')||2.8e6;let ya=0;const cuenta=new TransformStream({transform(c,x){ya+=c.byteLength;pct(Math.min(1,ya/total));x.enqueue(c)}});
 const b=new Uint8Array(await new Response(r.body.pipeThrough(cuenta).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),n=new DataView(b.buffer).getUint32(0,true);
 return{J:JSON.parse(new TextDecoder().decode(b.subarray(4,4+n))),D:b.subarray(4+n)}}
const esp=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0)});
function arma(D,u,v,esVidrio){const n=v.nv,m=v.nt*3;let o=v.off;const t=k=>{const r=D.subarray(o,o+k);o+=k;return r};
 const pl=t(n*3),ph=t(n*3),hu=t(n),ml=t(n),mh=t(n),no=t(n*3),lu=t(n*4),i0=t(m),i1=t(m),i2=t(m),P=new Uint16Array(n*4),N=new Int8Array(n*4),L=new Uint8Array(n*4),I=new Uint32Array(m);
 for(let c=0;c<3;c++){let a=0;for(let i=0;i<n;i++){a=(a+pl[c*n+i]+(ph[c*n+i]<<8))&65535;P[i*4+c]=a;N[i*4+c]=no[c*n+i]<<24>>24}}
 for(let i=0;i<n;i++){P[i*4+3]=ml[i]|mh[i]<<8;N[i*4+3]=hu[i]}for(let c=0;c<4;c++)for(let i=0;i<n;i++)L[i*4+c]=lu[c*n+i];
 let a=0;for(let i=0;i<m;i++){const z=i0[i]|i1[i]<<8|i2[i]<<16;a+=(z>>>1)^-(z&1);I[i]=a}
 const cen={},ac={};u.huesos.forEach((h,j)=>{if(h[0]=='ojo')ac[j]=[h.join('|'),0,0,0,0]});for(let i=0;i<n;i++){const e=ac[hu[i]];if(e){e[1]++;for(let c=0;c<3;c++)e[2+c]+=u.lo[c]+P[i*4+c]*u.s[c]}}
 for(const j in ac){const e=ac[j];if(e[1])cen[e[0]]=[e[2]/e[1],e[3]/e[1],e[4]/e[1]]}
 // el vidrio va al final: se pinta después, transparente
 const nor=[],vid=[];if(esVidrio)for(let i=0;i<m;i+=3)(esVidrio(P[I[i]*4+3])?vid:nor).push(I[i],I[i+1],I[i+2]);if(vid.length){I.set(nor);I.set(vid,nor.length)}
 return{P,N,L,I,cen,op:vid.length?nor.length:m}}
/** Arma la escena y devuelve lo que la oficina le pide (src/inicio-carga.js). Lanza si no hay WebGL2 o no llegan los modelos. */
export async function arranca(api){
 const raiz=pagina(api),$=s=>raiz.querySelector(s),clase=(c,v)=>raiz.classList.toggle(c,v);
 const pct=v=>{$('.ini-carga i').style.transform=`scaleX(${v})`},{J,D}=await trae(v=>pct(.08+v*.3));pct(.4);
 const R=new THREE.WebGLRenderer({canvas:$('canvas'),antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:QUIETO});
 R.toneMapping=THREE.NoToneMapping;R.outputColorSpace=THREE.LinearSRGBColorSpace;R.autoClear=false;R.setClearColor(0,0);R.info.autoReset=false;
 const W=80*3,buf=new Float32Array(W*8*4),tB=new THREE.DataTexture(buf,W,8,THREE.RGBAFormat,THREE.FloatType);tB.needsUpdate=true;
 const mRad=materialRadar(J.m),nm=J.m.length,mb=new Float32Array(nm*3*4),cod={perla:1,vidrio:2,lente:3};J.m.forEach((m,i)=>{mb.set([...m.c,m.r],i*4);mb.set([...m.e,m.m],(nm+i)*4);mb.set([m.k,cod[m.s]||(/^(pib|ebpi)[0-3]$/.test(m.n)?4:0),0,0],(2*nm+i)*4)});
 const tM=new THREE.DataTexture(mb,nm,3,THREE.RGBAFormat,THREE.FloatType);tM.needsUpdate=true;
 const cam=new THREE.PerspectiveCamera(26,1.6,.3,140);cam.up.set(0,0,1);const v3=(a=0,b=0,c=0)=>new THREE.Vector3(a,b,c),eye=v3(),uRef={value:0},uDP={value:v3()},uDin={value:.55},uHab={value:new THREE.Vector4(0,0,0,0)};
 const esc=new THREE.Scene(),U={},hex=h=>new THREE.Color(h);
 for(let k=0;k<J.u.length;k++){const u=J.u[k],hayV=J.m.map(m=>m.s=='vidrio'),mallas=[u,...u.l].map(v=>arma(D,u,v,i=>hayV[i])),g=mallas[0];if(u.id!='dimitri'){const t0=performance.now();mallas.forEach((x,j)=>{limpia(u,J.m,x);if(j<2)peina(u,J.m,x)});if(QUIETO)(window.__r=window.__r||[]).push(u.id+' '+(performance.now()-t0|0))}if(u.id=='direccion')for(const x of mallas)radar(u,x,mRad);
  // tres mallas: la de cerca, la de lejos y la del reflejo (scripts/inicio-lod.mjs)
  const ges=mallas.map(g=>{const ge=new THREE.BufferGeometry(),A=(a,s,n)=>new THREE.BufferAttribute(a,s,!!n);ge.setAttribute('aP',A(g.P,4));ge.setAttribute('aQ',A(g.N,4));ge.setAttribute('aL',A(g.L,4,true));ge.setIndex(A(g.I,1));
   ge.addGroup(0,g.op,0);if(g.op<g.I.length)ge.addGroup(g.op,g.I.length-g.op,1);return ge});
  const ac=u.id=='dimitri'?hex('#C5CAD0'):hex(INFO[u.id]).convertSRGBToLinear();
  const mt=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:VS,fragmentShader:FS,side:THREE.DoubleSide,uniforms:{tB:{value:tB},tM:{value:tM},uU:{value:k},uLo:{value:v3(...u.lo)},uS:{value:v3(...u.s)},uW:{value:new THREE.Matrix4()},uRef,uEye:{value:eye},uL0:{
    value:v3()},uL1:{value:v3()},uL2:{value:v3()},uI0:{value:v3()},uI1:{value:v3()},uI2:{value:v3()},uAmb:{value:v3(.060,.066,.076)},uAc:{value:ac},uDP,uDin:u.id=='dimitri'?{value:0}:uDin,uDI:{value:1},uRa:{value:u.id=='dimitri'?1.15:1.9},uRc:{value:u.id=='dimitri'?0:.45},uBase:{value:u.huesos.findIndex(h=>h[0]=='base')},uFoco:{
    value:1},uHab,uTin:{value:new THREE.Vector4(0,0,0,0)}}});
  const mv=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:VS,fragmentShader:FS,side:THREE.DoubleSide,uniforms:mt.uniforms,transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,
   blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
  const me=new THREE.Mesh(ges[0],[mt,mv]);me.frustumCulled=false;esc.add(me);const o=U[u.id]={u,me,mt,ges,lej:0,k,x:0,y:0,rot:0,e:u.id=='direccion'?1.14:1,foco:1,ver:true};
  if(u.id=='dimitri')o.d=new Dimitri(u,buf,W,k);else o.g=new Gente(u,buf,W,k,g.cen);pct(.35+.6*(k+1)/J.u.length);await esp()}
 const dim=U.dimitri.d,islas=[...ORD,'direccion'];
 // piso y pases
 const rt=(s,ty=THREE.HalfFloatType,mip)=>new THREE.WebGLRenderTarget(4,4,{type:ty,samples:s,depthBuffer:!0,generateMipmaps:!!mip,minFilter:mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter});
 let rP=rt(4);rP.depthTexture=new THREE.DepthTexture(4,4);const hs=[rt(0),rt(0)];hs.forEach(x=>x.depthBuffer=false);const rR=rt(0,THREE.HalfFloatType,1),b=[0,1,2,3].map(()=>rt(0));b.forEach(x=>x.depthBuffer=false);
 const fl=new THREE.Mesh(new THREE.PlaneGeometry(240,240),new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:FLV,fragmentShader:FLF,uniforms:{tR:{value:rR.texture},uRes:{value:new THREE.Vector2()},uEye:{value:eye},uIs:{
   value:[0,1,2,3,4,5].map(()=>new THREE.Vector4())},uCo:{value:islas.map(k=>U[k].mt.uniforms.uAc.value.clone())},uDi:{value:new THREE.Vector4()},uHay:{value:1},uLod:{value:1}}}));fl.renderOrder=9;fl.frustumCulled=false;esc.add(fl);
 const qs=new THREE.Scene(),qc=new THREE.Camera(),qm=new THREE.Mesh(new THREE.PlaneGeometry(2,2));qm.frustumCulled=false;qs.add(qm);
 const pase=(f,u)=>new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:QV,fragmentShader:f,depthTest:false,depthWrite:false,uniforms:u});
 const mBr=pase(BR,{t:{value:null},px:{value:new THREE.Vector2()}}),mBl=pase(BL,{t:{value:null},d:{value:new THREE.Vector2()}}),
  mTa=pase(TA,{t:{value:rP.texture},h:{value:null},z:{value:rP.depthTexture},px:{value:new THREE.Vector2()},j:{value:new THREE.Vector2()},uInv:{value:new THREE.Matrix4()},uAnt:{value:new THREE.Matrix4()},uK:{value:1}}),
  mCo=pase(CO,{t:{value:null},b1:{value:b[0].texture},b2:{value:b[2].texture},uT:{value:0},uAsp:{value:1},uG:{value:1},uTam:{value:new THREE.Vector2()},uEsc:{value:1},toneMappingExposure:{value:1.0}});
 const tira=(m,t)=>{qm.material=m;R.setRenderTarget(t);R.render(qs,qc)};
 // Calidad: cuántos píxeles se dibujan por cada píxel de la pantalla, y el reflejo. En una pantalla normal nunca baja de uno a uno salvo en el último
 // nivel. Empieza en el que quedó la última vez y sube solo si la tarjeta de video tiene con qué (ver ritmo()).
 const NORMAL=[[1.5,.4],[1.25,.4],[1,.4],[1,.28],[.85,.28]],FINA=[[1,.4],[.8,.4],[.65,.4],[.55,.3],[.5,.3]],PEOR=NORMAL.length-1;
 let cu=0,cal=2,VW=1,VH=1,PR=1;try{const g=localStorage.getItem('ao.inicio.nivel');if(g!==null&&!QUIETO)cal=cl(Math.round(+g)||0,0,PEOR)}catch{}
 const escala=c=>{const D=Math.min(devicePixelRatio||1,2),n=(D>1.6?FINA:NORMAL)[c];return[D,n[0],n[1]]};
 function mide(){VW=innerWidth;VH=innerHeight;const[D,e,rf]=escala(cal);R.setPixelRatio(D);R.setSize(VW,VH,false);const w=Math.round(VW*D*e),h=Math.round(VH*D*e);PR=D*e;rP.setSize(w,h);hs.forEach(x=>x.setSize(w,h));mTa.uniforms.px.value.set(1/w,1/h);cu=0;rR.setSize(Math.round(w*rf),Math.round(h*rf));b[0].setSize(w>>2,h>>2);
   b[1].setSize(w>>2,h>>2);b[2].setSize(w>>4,h>>4);b[3].setSize(w>>4,h>>4);mCo.uniforms.uTam.value.set(w,h);mCo.uniforms.uEsc.value=e;
  cam.aspect=VW/VH;fl.material.uniforms.uRes.value.set(w,h);fl.material.uniforms.uLod.value=rR.height/h;mCo.uniforms.uAsp.value=VW/VH}
 addEventListener('resize',mide);mide();
 // ---- control
 const S={phi:0,phiO:0,w:0,vel:0,az:0,azO:0,el:37,elO:36.2,dis:47,disO:34.6,tx:0,ty:.2,tz:1,txO:0,tyO:.2,sel:null,m:0,ult:-9,t:0,arr:null,saz:0,sel_el:0,zs:1,zsO:1,intro:0,prox:4,luz:null,hab:null,h:0,haz:0,hazO:0,giO:0,toc:null,tocT:-9};
 const toca=()=>{S.ult=S.t;if(!S.pista){S.pista=1;$('.ini-pista').classList.add('no');try{localStorage.setItem('ao.inicio.pista','1')}catch{}}};
 const casa=()=>Math.round(S.phiO/G72)*G72;
 const eti=[];for(const k of islas)NOM[k].forEach((n,i)=>{const e=document.createElement('div');e.className='et';e.textContent=api.agente(ID[n]).name;U[k].g.A[i].id=ID[n];e.style.setProperty('--ac',INFO[k]);if(U[k].g.A[i].jefe)e.classList.add('jefe');$('.ini-ets').append(e);
   eti.push({e,k,i,a:ID[n],p:v3(),on:0})});
 const eD=document.createElement('div');eD.className='et jefe';eD.textContent=api.dimitri.nombre();$('.ini-ets').append(eD);
 const nav=()=>navega(raiz,api,{sel:S.sel,agentes:S.sel?U[S.sel].g.A:[],elige,habla:g=>habla(g)});
 /** Vuelve la isla de frente por el camino más corto. */
 const frente=()=>{S.giO=Math.round(S.giO/(2*Math.PI))*2*Math.PI};
 function elige(k){if(k===S.sel)return;S.giO=0;for(const j of islas)U[j].gi=wrap(U[j].gi||0);S.toc=null;S.sel=k;S.fg=null;S.ff=null;toca();S.azO=0;S.zsO=1;S.sel_elO=0;S.luz=null;S.prox=2.6;if(k){if(k!='direccion')S.phiO=S.phi+wrap(-BASE(ORD.indexOf(k))-S.phi);else S.phiO=casa();const I=api.depto(DEPTO[k]);
   $('.card h1').textContent=bonito(I.name);$('.card p').textContent=I.frase;for(const q of eti)if(q.k==k)q.e.textContent=api.agente(q.a).name}else S.phiO=Math.round((S.phi)/G72)*G72;
  clase('cerca',!!k);nav();if(!k){S.disO=34.6;S.txO=0;S.tyO=.2}}
 const rc=new THREE.Raycaster(),q2=new THREE.Vector2();
 const suelo=(x,y)=>{q2.set(x/VW*2-1,1-y/VH*2);rc.setFromCamera(q2,cam);const o=rc.ray.origin,d=rc.ray.direction,t=-(o.z-1)/d.z;return t>0?[o.x+d.x*t,o.y+d.y*t]:[0,0]};
 function isla(x,y){q2.set(x/VW*2-1,1-y/VH*2);rc.setFromCamera(q2,cam);let m=null,dm=1e9;for(const k of islas){const o=U[k],h=o.e;
   for(const[r,z,dy]of[[2.05*h,.7*h,-.1],[1.0*h,2.1*h,.7]]){const s=new THREE.Sphere(v3(o.x-Math.sin(o.rot)*dy,o.y+Math.cos(o.rot)*dy,z),r),t=rc.ray.intersectSphere(s,v3());if(t){const d=t.distanceTo(cam.position);if(d<dm){dm=d;m=k}}}}return m}
 function agente(x,y){if(!S.sel)return null;const o=U[S.sel];let m=null,dm=1e9;for(const g of o.g.A){const a=punto(o,g,.55),c=punto(o,g,1.62),l=Math.hypot(c.x-a.x,c.y-a.y),f=cl(((x-a.x)*(c.x-a.x)+(y-a.y)*(c.y-a.y))/(l*l)),d=Math.hypot(x-lerp(a.x,c.x,f),y-lerp(a.y,c.y,f));
   if(d<l*.34&&a.z<dm){dm=a.z;m=g}}return m}
 const cerca=(x,y)=>{const o=U[S.sel];let m=null,d=1e9;for(const g of o.g.A){const p=punto(o,g,1.1),q=Math.hypot(p.x-x,p.y-y);if(q<d){d=q;m=g}}return m};
 const vt=v3();function punto(o,g,h){vt.set(g.pos[0],g.pos[1],g.pos[2]+h*g.k).applyMatrix4(o.mt.uniforms.uW.value);const z=vt.distanceTo(eye);vt.project(cam);return{x:(vt.x*.5+.5)*VW,y:(.5-vt.y*.5)*VH,z,v:vt.z<1}}
 const enDim=(x,y)=>{const q=dim.p;const pr=h=>{vt.set(q[0],q[1],q[2]+h);const z=vt.distanceTo(eye);vt.project(cam);return[(vt.x*.5+.5)*VW,(.5-vt.y*.5)*VH,z]},a=pr(.1),c=pr(2.0),l=Math.hypot(c[0]-a[0],c[1]-a[1]),f=cl(((x-a[0])*(c[0]-a[0])+(y-a[1])*(c[1]-a[1]))/(l*l));
   return Math.hypot(x-lerp(a[0],c[0],f),y-lerp(a[1],c[1],f))<Math.max(15,l*.22)?a[2]:0};
 // ---- hablar: el personaje a la izquierda, la conversacion a su derecha, lo demas se apaga
 const chat=new Chat($('.ini-ch'),{api,cerrar:()=>calla()});chat.cierra();
 const pon=e=>{if(!S.hab||S.hab.e==e)return;S.hab.e=e;if(S.hab.g&&S.hab.g.hab)S.hab.g.hab.e=e};
 /** g = un personaje de la isla elegida; null = Dimitri, que habla en su chat de siempre (#subOv), colocado a su derecha. */
 function habla(g,pestana){toca();if(g)frente();if(S.hab&&S.hab.g)S.hab.g.hab=null;if(g&&api.dimitri.abierto()){S.hab=null;api.dimitri.cierra()}S.hab={g,k:g?S.sel:null,e:'oye'};S.hazO=0;if(g){g.hab={p:[0,0,2],e:'oye'};S.luz=null;S.fg=g;S.toc=g;api.panel(false);chat.abre(g.id,INFO[S.sel],pestana)}
  else{const s=S.sel;chat.cierra();S.hab.pos=!s?[0,-8.35,.16]:s=='direccion'?[4.1,.9,.5]:[3.55,-4.9,.42]}clase('habla',true)}
 const hablaD=t=>{habla(null);api.dimitri.abre(t)};
 function calla(){if(!S.hab)return;const d=!S.hab.g;if(!d)S.hab.g.hab=null;S.hab=null;S.ult=S.t;S.prox=6;clase('habla',false);chat.cierra();if(d&&api.dimitri.abierto())api.dimitri.cierra()}
 // Esc desde el campo de escribir: #mIn se queda con sus teclas, así que se oye antes que él
 raiz.addEventListener('keydown',e=>{if(e.key!='Escape'||e.defaultPrevented)return;if(S.hab&&e.target.id=='mIn'){e.stopPropagation();calla()}else if(e.target.closest('.q')){e.stopPropagation();e.target.blur()}},true);
 const c=$('canvas');let dr=null;
 c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);dr={x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,mov:0,t:performance.now()};S.vel=0;c.classList.add('ag')});
 c.addEventListener('pointermove',e=>{if(dr){const dx=e.clientX-dr.x,dy=e.clientY-dr.y;dr.x=e.clientX;dr.y=e.clientY;dr.mov+=Math.abs(dx)+Math.abs(dy);if(dr.mov<5)return;toca();const n=performance.now(),dt=Math.max(8,n-dr.t)/1000;dr.t=n;
    if(S.hab)S.hazO=cl(S.hazO-dx*.003,-.5,.5);else if(S.sel){S.giO+=dx*.006;S.sel_elO=cl((S.sel_elO||0)+dy*.09,-11,20)}else{const k=dx*.0036*(S.disO/34);S.phiO+=k;S.vel=lerp(S.vel,k/dt,.35);S.elO=cl(S.elO+dy*.075,17,64)}}
   else if(e.pointerType!='touch'){if(S.hab){S.sob=S.sobI=null;S.sobD=0;c.classList.remove('mano');return}S.sob=S.sel?agente(e.clientX,e.clientY):null;S.sobD=!S.sob&&!!enDim(e.clientX,e.clientY);const i=S.sob||S.sobD?1:isla(e.clientX,e.clientY);S.sobI=S.sob||S.sobD?null:i;
     c.classList.toggle('mano',!!i&&i!==S.sel)}});
 const sue=e=>{if(!dr)return;c.classList.remove('ag');const cl1=dr.mov<6;dr=null;if(cl1){if(S.hab){calla();return}toca();const dob=S.toc&&S.t-S.tocT<.6&&Math.hypot(e.clientX-S.tx0,e.clientY-S.ty0)<14,g=dob?S.toc:agente(e.clientX,e.clientY);if(g){if(S.toc===g)habla(g);
   else{S.toc=g;S.tocT=S.t;S.tx0=e.clientX;S.ty0=e.clientY;muestra(U[S.sel],g)}return}if(enDim(e.clientX,e.clientY)){hablaD();return}const k=isla(e.clientX,e.clientY);if(k)elige(k)}else if(!S.sel&&!S.hab){S.phiO+=cl(S.vel,-5,5)*.34;S.phiO=casa()}S.vel=0};
 c.addEventListener('pointerup',sue);c.addEventListener('pointercancel',sue);c.addEventListener('pointerleave',()=>{S.sob=null;S.sobI=null;S.sobD=0});
 function muestra(o,g){o.g.muestra(g,5.5);S.luz=g;S.luzT=5.5;S.prox=8;S.fg=g;S.zsO=Math.min(S.zsO,.66);S.azO*=.5}
 raiz.addEventListener('wheel',e=>{if(e.target.closest('.ini-ch'))return;if(S.hab){e.preventDefault();return}e.preventDefault();toca();const k=Math.exp(cl(e.deltaY*(e.deltaMode?30:1),-160,160)*.0011);if(S.sel){if(k>1&&S.zsO>1.12){elige(null);S.disO=24;
   return}if(k<1&&S.zs>.85){const g=cerca(e.clientX,e.clientY);if(g)S.fg=g}S.zsO=cl(S.zsO*k,.42,1.18)}
   else{const g=suelo(e.clientX,e.clientY),a=S.disO;S.disO=cl(S.disO*k,14.5,42);const f=1-S.disO/a;if(k<1){S.txO=cl(lerp(S.txO,g[0],f*1.15),-9,9);S.tyO=cl(lerp(S.tyO,g[1],f*1.15),-9,9)}else{const z=cl((S.disO-20)/14);S.txO*=1-z*.35;S.tyO=lerp(S.tyO,.2,z*.35)}
    if(k<1&&S.disO<15.5){let m='direccion',d=1e9;for(const i of islas){const o=U[i],x=Math.hypot(o.x-g[0],o.y-g[1]);if(x<d){d=x;m=i}}elige(m)}}},{passive:false});
 // Las flechas giran la oficina. Las demás teclas (Esc, 1–6, S, T…) son las de siempre y llegan por src/main.js.
 addEventListener('keydown',e=>{if((e.key!='ArrowLeft'&&e.key!='ArrowRight')||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||!visible||S.hab||(e.target!==document.body&&!raiz.contains(e.target))||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  toca();const s=e.key=='ArrowLeft'?-1:1;if(S.sel&&S.sel!='direccion')elige(ORD[(ORD.indexOf(S.sel)+s+5)%5]);else if(!S.sel)S.phiO=casa()-s*G72});
 $('.back').onclick=()=>elige(null);$('.gira').onclick=()=>{toca();if(Math.cos(S.giO)>0)S.giO=Math.round(S.giO/(2*Math.PI))*2*Math.PI+Math.PI;else frente()};$('.q').onsubmit=e=>{e.preventDefault();const i=$('.q input'),t=i.value.trim();i.value='';i.blur();hablaD(t)};$('.dv').onclick=()=>hablaD();
 // ---- un paso
 const PL=[[-2.6,-4.4,5.2],[2.6,-4.6,3.2],[.6,3.4,5.4]],CL=[[1,.94,.84],[.90,.93,.99],[.90,.95,1]],WL=[1.30,.50,.95],m4=new THREE.Matrix4(),fr=new THREE.Frustum(),pm=new THREE.Matrix4(),bo=new THREE.Sphere(),tg=v3();let par=0;
 function paso(dt){S.t+=dt;const t=S.t;par++;S.intro=Math.min(1,S.intro+dt/2.6);
  const p0=S.phi;S.phi=sua(S.phi,S.phiO,dt,dr&&!S.sel?16:3.1);S.w=(S.phi-p0)/Math.max(dt,1e-4);S.m=sua(S.m,S.sel?1:0,dt,2.7);if(S.m>.9995)S.m=1;if(S.m<.0005)S.m=0;
  S.az=sua(S.az,S.azO,dt,7);S.saz=sua(S.saz,S.sel_elO||0,dt,7);S.el=sua(S.el,S.elO,dt,6);S.dis=sua(S.dis,S.disO,dt,S.intro<1?1.5:4.6);S.tx=sua(S.tx,S.txO,dt,4.6);S.ty=sua(S.ty,S.tyO,dt,4.6);S.zs=sua(S.zs,S.zsO,dt,5);
  {const d=Math.cos(S.giO)<=0;if(d!==S.det){S.det=d;$('.gira span').textContent=d?'Ver de frente':'Ver por detrás'}}
  if(S.sel)S.cz=S.sel; // vista de cerca a la que vamos
  const vai=Math.sin(t*.16)*.018,as=Math.max(1,1.52/(VW/VH));
  const E=S.el*RAD,d=S.dis*as,A=[S.tx+Math.sin(vai)*d*Math.cos(E),S.ty-Math.cos(vai)*d*Math.cos(E),1+d*Math.sin(E)],Ta=[S.tx,S.ty,1];let P=A,T=Ta;
  if(S.cz&&S.m>0){const dc=S.cz=='direccion',o=[0,dc?0:-8],z=S.zs*as,D0=(dc?14.8:S.cz=='panaclaw'?12.6:9.6)*z,e=((dc?19:17.5)+S.saz+Math.sin(t*.21)*.5)*RAD,a=S.az+Math.sin(t*.17)*.030,ez=dc?1.25:S.cz=='panaclaw'?1.0:1.74,kk=ss((1-S.zs)/.40);let F=[o[0]-.42,o[1]+.1,ez];
    if(S.fg&&U[S.cz]){const u=U[S.cz],g=S.fg,cg=Math.cos(u.gi||0),sg=Math.sin(u.gi||0),q=[(g.pos[0]*cg-g.pos[1]*sg)*u.e,(g.pos[0]*sg+g.pos[1]*cg)*u.e];S.ff=S.ff||[...q,0];const h=(g.pos[2]+(g.jefe?1.22:1.0)*g.k)*u.e;S.ff=[sua(S.ff[0],q[0],dt,4),sua(S.ff[1],q[1],dt,4),S.ff[2]?sua(S.ff[2],h,dt,4):h];
    F=F.map((v,i)=>lerp(v,[o[0]+S.ff[0],o[1]+S.ff[1],S.ff[2]][i],kk))}const[FX,FY,FZ]=F,B=[FX+Math.sin(a)*Math.cos(e)*D0,FY-Math.cos(a)*Math.cos(e)*D0,FZ+Math.sin(e)*D0],Tb=[FX,FY,FZ];const m=S.m*S.m*(3-2*S.m);P=A.map((v,i)=>lerp(v,B[i],m));T=Ta.map((v,i)=>lerp(v,Tb[i],m));
    P[2]+=Math.sin(m*Math.PI)*1.2}
  S.h=sua(S.h,S.hab?1:0,dt,S.hab?2.5:3.1);if(S.h>.9995)S.h=1;if(S.h<.0005){S.h=0;S.hT=null}S.haz=sua(S.haz,S.hazO,dt,6);
  if(S.hab){const H=S.hab,g=H.g;if(g){const u=U[H.k],w=vt.set(g.pos[0],g.pos[1],g.pos[2]+(g.jefe?1.13:1.02)*g.k).applyMatrix4(u.mt.uniforms.uW.value);H.t=[w.x,w.y,w.z];H.a=(g.rz+u.rot)*.8;H.d=(g.jefe?5.0:4.3)*u.e;H.el=.17}else{H.t=[H.pos[0],H.pos[1],H.pos[2]+1.22];
    H.a=S.sel?.22:0;H.d=6.3;H.el=.07}S.hT=S.hT||{t:H.t,a:H.a,d:H.d,el:H.el};const T_=S.hT;T_.t=T_.t.map((v,i)=>sua(v,H.t[i],dt,4));for(const k of['a','d','el'])T_[k]=sua(T_[k],H[k],dt,4)}
  if(S.hT){const Z=S.hT,m=ss(S.h),a=Z.a+S.haz+Math.sin(t*.19)*.018,e=Z.el+Math.sin(t*.23)*.008,d=Z.d*Math.max(1,1.2/(VW/VH)),B=[Z.t[0]+Math.sin(a)*Math.cos(e)*d,Z.t[1]-Math.cos(a)*Math.cos(e)*d,Z.t[2]+Math.sin(e)*d];P=P.map((v,i)=>lerp(v,B[i],m));T=T.map((v,i)=>lerp(v,Z.t[i],m));
    cam.setViewOffset(VW,VH,VW*.21*m,0,VW,VH);
   const X=S.hab?S.hab.g?Z.t:dim.p:S.hX||Z.t;S.hX=[X[0],X[1],X[2]];uHab.value.set(X[0],X[1],Z.t[2]+Z.d*.148,m)}else{uHab.value.w=0;if(cam.view&&cam.view.enabled)cam.clearViewOffset()}
  if(S.dbg){const g=S.dbg,q=dim.p,a=g.az+(g.gira?dim.dir:0),h=.95;T=[q[0],q[1],q[2]+h];P=[q[0]+Math.sin(a)*g.d*Math.cos(g.el),q[1]-Math.cos(a)*g.d*Math.cos(g.el),q[2]+h+Math.sin(g.el)*g.d]}
  cam.fov=26.3;cam.position.set(...P);tg.set(...T);cam.lookAt(tg);cam.updateProjectionMatrix();cam.updateMatrixWorld();eye.copy(cam.position);pm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);fr.setFromProjectionMatrix(pm);
  // islas
  islas.forEach((k,i)=>{const o=U[k];o.gi=sua(o.gi||0,S.sel==k?S.giO:0,dt,dr?14:4.2);if(o.g)o.g.gira=o.gi;if(k=='direccion')o.rot=o.gi;else{const a=BASE(i)+S.phi,[x,y]=sitio(a);o.x=x;o.y=y;let r=-Math.atan2(x,y+29)*.85;const c=S.sel==k||S.cz==k?S.m:0;o.rot=lerp(r,0,c)+o.gi}
   const M=o.mt.uniforms.uW.value;M.makeRotationZ(o.rot);M.scale(vt.set(o.e,o.e,o.e));M.setPosition(o.x,o.y,0);
   const fa=S.hab?S.hab.k==k?1.12:S.hab.g?.07:.15:S.sel==k?1.12:S.sel?.50:S.sobI==k?1.16:1;o.foco=sua(o.foco,fa,dt,3.4);o.mt.uniforms.uFoco.value=o.foco;const at=cl((o.y+4)/14),in_=(k=='direccion'?1.5:lerp(1.12,.95,at));
   for(let j=0;j<3;j++){o.mt.uniforms['uL'+j].value.set(...PL[j]).applyMatrix4(M);const w=WL[j]*in_;o.mt.uniforms['uI'+j].value.set(CL[j][0]*w,CL[j][1]*w,CL[j][2]*w)}
   bo.center.set(o.x,o.y,1.7);bo.radius=3.3*o.e;o.ver=fr.intersectsSphere(bo);o.me.visible=o.ver;fl.material.uniforms.uIs.value[i].set(o.x,o.y,2.45*o.e,o.foco)});
  // Dimitri
  const quieto=t-S.ult<4.6||!!dr,D1=S.sel=='direccion';
  dim.paso(dt,{activo:quieto,listo:Math.abs(S.phi-S.phiO)<.03&&S.m<.2,w:S.w,sel:S.sel,ojo:[P[0],P[1],P[2]],fondo:D1?[4.1,2.2,.8+Math.sin(t*.9)*.10]:[3.45,-4.3,.62+Math.sin(t*.9)*.09],foco:D1?[0,0]:[0,-8],habla:S.hab&&!S.hab.g?S.hab:null});
  if(S.hab&&S.hab.g){const g=S.hab.g,u=U[S.hab.k],q=m4.copy(u.mt.uniforms.uW.value).invert();vt.set(P[0],P[1],P[2]).applyMatrix4(q);g.hab.p=[vt.x,vt.y,vt.z]}
  const M=dim.matriz(),ud=U.dimitri.mt.uniforms;ud.uW.value.set(...M,0,0,0,1);const X=dim.p,fd=S.hab?S.hab.g?.10:1.04:S.sel?.62:1;U.dimitri.foco=sua(U.dimitri.foco,fd,dt,2.6);ud.uFoco.value=U.dimitri.foco;
  [[-2.2,-3.4,4.6],[2.4,-3.2,2.6],[.7,3.0,4.2]].forEach((l,j)=>{ud['uL'+j].value.set(X[0]+l[0],X[1]+l[1],X[2]+l[2]);const w=[.62,.26,.62][j];ud['uI'+j].value.set(CL[j][0]*w,CL[j][1]*w,CL[j][2]*w)});
  uDP.value.set(X[0],X[1],X[2]+1.75);fl.material.uniforms.uDi.value.set(X[0],X[1],X[2],U.dimitri.foco);
  // gente: de cerca todo; de lejos, por turnos
  let n=0;for(const k of islas){const o=U[k],cer=S.sel==k;o.dt=(o.dt||0)+dt;if(!o.ver&&par>3)continue;if(!cer&&S.m>.5&&(par+o.k)%2&&par>3)continue;const x=X[0]-o.x,y=X[1]-o.y,c=Math.cos(-o.rot),s=Math.sin(-o.rot);
    o.g.paso(Math.min(o.dt,.1),cer?1:0,{p:[(x*c-y*s)/o.e,(x*s+y*c)/o.e,(X[2]+1.75)/o.e],d:Math.hypot(x,y)});o.dt=0;n++}
  if(S.sel&&S.m>.8&&!S.hab){S.prox-=dt;if(S.prox<=0){const o=U[S.sel],L=o.g.A.filter(g=>g.el&&g!==S.ulg);const g=L[Math.random()*L.length|0];S.ulg=g;if(g){o.g.muestra(g,4.6);S.luz=g;S.luzT=4.6}S.prox=8.5+Math.random()*3}}
  if(S.luzT>0){S.luzT-=dt;if(S.luzT<=0)S.luz=null}
  tB.needsUpdate=true;
  for(const q of eti){const on=S.sel==q.k&&S.m>.72&&!S.hab;if(on!=q.on){q.on=on;q.e.classList.toggle('on',on)}if(on){const o=U[q.k],g=o.g.A[q.i],p=punto(o,g,g.jefe?1.76:1.50);q.e.style.transform=`translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
    q.e.classList.toggle('luz',S.luz===g||S.sob===g);const inv=S.toc===g&&t-S.tocT<6;if(inv!=q.inv){q.inv=inv;q.e.classList.toggle('inv',inv)}}}
  {const on=S.sobD&&!S.hab;if(on!=S.eOn){S.eOn=on;eD.classList.toggle('on',!!on)}if(on){vt.set(dim.p[0],dim.p[1],dim.p[2]+2.25).project(cam);eD.style.transform=`translate(${((vt.x*.5+.5)*VW).toFixed(1)}px,${((.5-vt.y*.5)*VH).toFixed(1)}px) translate(-50%,-100%)`}}
 }
 let tri=0,lla=0;
 // Qué malla toca: la entera de cerca; de lejos la ligera, mientras lo que cambia mida menos de un píxel. Dimitri va siempre entero: es liviano y sus aros son finísimos. Lo de delante se pinta primero.
 function detalle(){const px=VH*PR/(2*Math.tan(cam.fov*RAD/2)),L=[];for(const k in U){const o=U[k],q=k=='dimitri'?dim.p:[o.x,o.y,0],d=Math.max(1,Math.hypot(q[0]-eye.x,q[1]-eye.y,q[2]+1-eye.z)-(k=='dimitri'?0:1.6*o.e));
   const lim=S.hab?S.hab.k==k?0:200:S.sel?S.sel==k?0:95:80,v=px/d;o.lej=k!='dimitri'&&v<lim*(o.lej?1.08:1)?1:0;L.push([d,o])}L.sort((a,b)=>a[0]-b[0]).forEach((x,i)=>{x[1].me.renderOrder=i})}
 const malla=f=>{for(const k in U)U[k].me.geometry=U[k].ges[f(U[k])]};
 const HA=[[.5,.333],[.25,.667],[.75,.111],[.125,.444],[.625,.778],[.375,.222],[.875,.556],[.0625,.889]],vp=new THREE.Matrix4();
 function dibuja(){R.info.reset();detalle();malla(()=>2);mCo.uniforms.uT.value=S.t%7;
  uRef.value=1;fl.visible=false;R.setRenderTarget(rR);R.setClearColor(0,0);R.clear();R.render(esc,cam);
  uRef.value=0;fl.visible=true;malla(o=>o.lej);
  // un paso de menos de un píxel, distinto en cada cuadro (mTa lo junta con los anteriores)
  const H=HA[cu%8],E=cam.projectionMatrix.elements,e8=E[8],e9=E[9],jx=(H[0]-.5)*2/rP.width,jy=(H[1]-.5)*2/rP.height;vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);E[8]-=jx;E[9]-=jy;
  R.setRenderTarget(rP);R.setClearColor(0,1);R.clear();R.render(esc,cam);E[8]=e8;E[9]=e9;tri=R.info.render.triangles;lla=R.info.render.calls;
  const u=mTa.uniforms,ya=hs[cu&1],an=hs[1-(cu&1)];u.h.value=an.texture;u.j.value.set(jx,jy);u.uInv.value.copy(vp).invert();u.uK.value=cu?.1+.4*cl(Math.abs(S.w)*1.5):1;tira(mTa,ya);u.uAnt.value.copy(vp);cu++;
  mBr.uniforms.t.value=ya.texture;mBr.uniforms.px.value.set(1/rP.width,1/rP.height);tira(mBr,b[0]);
  const bl=(a,x,k)=>{mBl.uniforms.t.value=a.texture;mBl.uniforms.d.value.set(1/a.width*k,0);tira(mBl,x);mBl.uniforms.t.value=x.texture;mBl.uniforms.d.value.set(0,1/a.height*k);tira(mBl,a)};bl(b[0],b[1],1);
  mBl.uniforms.t.value=b[0].texture;mBl.uniforms.d.value.set(0,0);tira(mBl,b[2]);bl(b[2],b[3],1);mCo.uniforms.t.value=ya.texture;tira(mCo,null)}
 // ---- con la oficina: se dibuja solo cuando se ve; con una vista encima (o la versión móvil) no gasta nada
 let visible=false,reloj=0;
 function mira(){if(S.hab&&S.hab.g&&!document.body.classList.contains('tpMin'))calla();const v=api.visible();if(v!==visible){visible=v;document.body.classList.toggle('ini-ve',v);api.tema();if(v)horaDePintar(raiz,api)}
  if(!v)return false;const d=api.dimitri.abierto();if(d&&(!S.hab||S.hab.g))habla(null);else if(!d&&S.hab&&!S.hab.g)calla();return true}
 function estado(){if(!S.hab)return;const p=S.hab.g?api.pensando(S.hab.g.id):api.dimitri.pensando();if(p){S.pensaba=1;pon('piensa')}else if(S.pensaba){S.pensaba=0;S.hablaT=S.t+3.2;pon('habla')}else if(S.hab.e=='habla'&&S.t>S.hablaT)pon('oye')}
 const busca=id=>{for(const k of islas){const g=U[k].g.A.find(g=>g.id===id);if(g)return[k,g]}return null};
 const cara={ // lo que src/main.js le pide a la página de inicio
  entra(dep,id){if(id)return cara.habla(id);calla();const k=Object.keys(DEPTO).find(x=>DEPTO[x]===dep);elige(k||null)},
  casa(){if(S.hab)calla();else elige(null)},
  habla(id,pestana){const q=busca(id);if(!q)return;if(S.sel!==q[0]){if(S.hab)calla();elige(q[0])}habla(q[1],pestana)},
  refresca(){for(const q of eti)q.e.textContent=api.agente(q.a).name;eD.textContent=api.dimitri.nombre();nav();horaDePintar(raiz,api)},
 };
 if(QUIETO)window.__inicio={S,U,dim,paso,dibuja,elige,muestra,habla,hablaD,calla,punto,mira,estado,R,rP,rR,cam,busca,cara,nivel(n){cal=n;mide()},get tri(){return tri},get lla(){return lla}};
 nav();mira();setInterval(()=>{if(visible&&!document.hidden)horaDePintar(raiz,api)},180000);
 paso(1/60);if(QUIETO){dibuja();clase('lista',true);return cara}
 try{if(R.compileAsync)await R.compileAsync(esc,cam)}catch(e){}
 dibuja();clase('lista',true);
 // El ritmo: cada 45 cuadros mira cuánto tardó de verdad la tarjeta de video. Baja un escalón si no llega; sube si le sobra. Un tirón suelto (la oficina
 // cargando, otra pestaña) no cuenta: antes bajaba la calidad por eso y ya no volvía a subir. Un nivel que no aguantó no se vuelve a intentar.
 const gl=R.getContext(),tq=gl.getExtension('EXT_disjoint_timer_query_webgl2'),med=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];let que=null,techo=0,mal=0,bien=0,fr0=[],gp=[],cero=30;
 const cambia=c=>{cal=c;mide();fr0=[];gp=[];mal=bien=0;cero=12;try{localStorage.setItem('ao.inicio.nivel',String(c))}catch{}};
 function mira1(){if(!tq||!que)return;if(gl.getQueryParameter(que,gl.QUERY_RESULT_AVAILABLE)){if(!gl.getParameter(tq.GPU_DISJOINT_EXT))gp.push(gl.getQueryParameter(que,gl.QUERY_RESULT)/1e6);gl.deleteQuery(que);que=null}}
 function pinta(){mira1();if(tq&&!que){que=gl.createQuery();gl.beginQuery(tq.TIME_ELAPSED_EXT,que);dibuja();gl.endQuery(tq.TIME_ELAPSED_EXT)}else dibuja()}
 function ritmo(r){if(cero>0){cero--;return}fr0.push(r);if(fr0.length<45)return;const m=med(fr0),g=gp.length>7?med(gp):0;cara.fluidez={cuadros:Math.round(1000/m),grafica:+g.toFixed(1),calidad:cal};fr0=[];gp=[];
  const no=m>21.5&&(!g||g>11);mal=no?mal+1:0;if(mal>1&&cal<PEOR){techo=cal+1;cambia(cal+1);return}
  const s=cal>techo?escala(cal-1)[1]/escala(cal)[1]:0,cabe=s&&m<18.5&&(g?g*s*s<9.5:true);bien=cabe?bien+1:0;if(bien>(g?1:4))cambia(cal-1)}
 let ant=performance.now(),lento=0;
 function bucle(n){requestAnimationFrame(bucle);const r=n-ant;ant=n;if(document.hidden||!mira())return;if(n>reloj){reloj=n+250;estado()}if(r>400){if(++lento>3&&cal<PEOR){lento=0;cal++;mide()}if(r>3000)return}else lento=0;paso(Math.min(r/1000,.05));pinta();ritmo(r)}
 requestAnimationFrame(bucle);
 return cara;
}
