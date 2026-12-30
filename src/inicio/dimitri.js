import {I,mul,T,S,Rx,Ry,Rz,en,ap,ad,sub,add,dot,len,nor,cross,lerp,mix,cl,ss,tramo,ik} from './mat.js';
const sua=(x,y,dt,v)=>x+(y-x)*(1-Math.exp(-dt*v)),ang=a=>{while(a>Math.PI)a-=6.2832;while(a<-Math.PI)a+=6.2832;return a},rnd=(a,b)=>a+Math.random()*(b-a);
export const ESC=1.22;
// pasillos (con las islas en su sitio): nodos y uniones
const P={A:[1.45,-3.95],B:[0,-6.2],F:[0,-9.6],C1:[3.55,-9.75],C2:[-3.55,-9.75],R1:[3.55,-2.75],R2:[-3.55,-2.75],S1:[6.35,-1.15],S2:[-6.35,-1.15],Q1:[4.5,1.2],Q2:[-4.5,1.2],K:[1.1,5.7],K2:[-1.1,5.7],H1:[3.2,3.9],H2:[-3.2,3.9]};
const U=[['A','B'],['B','F'],['F','C1'],['F','C2'],['A','R1'],['A','R2'],['R1','S1'],['R2','S2'],['R1','Q1'],['R2','Q2'],['Q1','H1'],['Q2','H2'],['H1','K'],['H2','K2'],['K','K2']];
const V={};for(const[a,b]of U){(V[a]=V[a]||[]).push(b);(V[b]=V[b]||[]).push(a)}
// a donde va y que mira en cada parada
const PAR={A:[0,0],C1:[4.88,-6.47],C2:[-4.88,-6.47],S1:[7.9,2.47],S2:[-7.9,2.47],K:[0,9.4]},PESO={A:1.6,C1:2.2,C2:2.2,S1:1.3,S2:1.3,K:.5};
function ruta(a,b){const D={[a]:0},A={},Q=[a],ds=(x,y)=>Math.hypot(P[x][0]-P[y][0],P[x][1]-P[y][1]);while(Q.length){Q.sort((x,y)=>D[x]-D[y]);const n=Q.shift();if(n==b)break;for(const m of V[n]){const d=D[n]+ds(n,m);if(D[m]===undefined||d<D[m]){D[m]=d;A[m]=n;
  Q.push(m)}}}const r=[b];while(r[0]!=a&&A[r[0]])r.unshift(A[r[0]]);return r}
export class Dimitri{
 constructor(u,buf,W,fila){this.u=u;this.buf=buf;this.W=W;this.f=fila;this.h={};u.huesos.forEach((h,i)=>this.h[h.join('|')]=i);const r=u.ag[0].r;this.br=[r[0],r[1]];this.pi=[r[2],r[3]];
  this.p=[1.45,-3.95,0];this.v=[0,0,0];this.z=0;this.dir=0;this.modo='anda';this.nodo='A';this.cam=[];this.t=0;this.fas=0;this.vel=0;this.vu=0;this.quieto=3.0;this.parada='A';this.atras=1;this.lev=0;this.inc=0;this.ala=0;this.ult=['A'];this.mir=0;this.orb=0;this.saludo=0;this.g=0;this.levO=0}
 set(n,m){const b=this.h[n],o=(this.f*this.W+b*3)*4;for(let i=0;i<12;i++)this.buf[o+i]=m[i]}
 sigue(){let c=Object.keys(PAR).filter(x=>!this.ult.includes(x)),s=c.reduce((a,x)=>a+PESO[x],0)*Math.random(),d=c[0];for(const x of c){s-=PESO[x];if(s<=0){d=x;break}}this.ult=[...this.ult,d].slice(-2);this.cam=ruta(this.nodo,d).slice(1);this.dest=d;this.parada=null;
   this.flota_=Math.random()<.45&&this.cam.length>1;this.atras=Math.random()<.55?1:0}
 // e: {activo (la persona mueve algo), listo (carrusel en su sitio), w (velocidad de giro), sel, ojo (camara), z (acercamiento)}
 paso(dt,e){this.t+=dt;const t=this.t;
  const fondo=!!e.sel,H=e.habla,vuela=e.activo||fondo||!e.listo||!!H;
  if(vuela&&this.modo=='anda'){this.modo='vuela';this.cam=[];this.parada=null;const l=Math.hypot(this.p[0],this.p[1]);this.orb=Math.atan2(this.p[0],-this.p[1]);this.g=0}
  if(!vuela&&this.modo=='vuela'){this.modo='baja';let m='A',d=99;for(const k of['A','F','R1','R2','B','Q1','Q2','S1','S2']){const x=Math.hypot(P[k][0]-this.p[0],P[k][1]-this.p[1])+(k=='A'||k=='F'?-1.2:0);if(x<d){d=x;m=k}}this.nodo=m}
  if(vuela&&this.modo=='baja'){this.modo='vuela';this.orb=Math.atan2(this.p[0],-this.p[1])}
  let obj,mirar=null,vmax=1,ac=2.2;
  if(this.modo=='vuela'){
   if(H){obj=[H.pos[0],H.pos[1],H.pos[2]+Math.sin(t*.9)*.025];mirar=e.ojo;vmax=6;ac=2.3}
   else if(fondo){obj=e.fondo;mirar=e.foco;vmax=5.5;ac=2.0}
   else{this.g=sua(this.g,e.w,dt,3);this.orb=ang(this.orb+this.g*dt*.92);this.orb=sua(this.orb,0,dt,Math.abs(e.w)>.12?.05:.75);const r=5.0+cl(Math.abs(this.g),0,1.6)*.75;
     obj=[Math.sin(this.orb)*r,-Math.cos(this.orb)*r*1.02,2.15+cl(Math.abs(this.g)*.9,0,1.5)+(1-Math.cos(this.orb))*.75+Math.sin(t*1.25)*.09];vmax=5.2;ac=2.1}
  }else if(this.modo=='baja'){const n=P[this.nodo];const d=Math.hypot(n[0]-this.p[0],n[1]-this.p[1]);obj=[n[0],n[1],d>.7?Math.max(.55,Math.min(this.p[2],.4+d*.5)):0];vmax=2.3;ac=1.7;if(d<.12&&this.p[2]<.012){this.modo='anda';this.p[2]=0;this.v=[0,0,0];this.vel=0;
    this.parada=PAR[this.nodo]?this.nodo:null;this.quieto=this.parada?1.6:.5}}
  if(this.modo!='anda'){
   const d=sub(obj,this.p),l=len(d),vq=Math.min(vmax,l*ac);const q=l>1e-4?d.map(x=>x/l*vq):[0,0,0];for(let i=0;i<3;i++)this.v[i]=sua(this.v[i],q[i],dt,i==2?2.2:2.6);this.p=add(this.p,this.v,dt);if(this.p[2]<0)this.p[2]=0;
   const h=Math.hypot(this.v[0],this.v[1]);let a=mirar?Math.atan2(mirar[0]-this.p[0],-(mirar[1]-this.p[1])):h>.55?Math.atan2(this.v[0],-this.v[1]):Math.atan2(e.ojo[0]-this.p[0],-(e.ojo[1]-this.p[1]));
   const g=ang(a-this.dir);this.dir=ang(this.dir+cl(g*2.6,-2.6,2.6)*dt);this.ala=sua(this.ala,cl(-g*.35-0,-.30,.30)*cl(h/2),dt,3);this.inc=sua(this.inc,cl(h*.13,0,.62),dt,2.6);
     this.vu=sua(this.vu,(this.modo=='baja'&&this.p[2]<.5)||(H&&l<1.3)?(H?.16:0):1,dt,this.modo=='baja'?2.4:2.6);this.vel=sua(this.vel,0,dt,4);this.lev=sua(this.lev,0,dt,4);this.atrasV=sua(this.atrasV||0,H&&H.e!='oye'?0:1,dt,1.6);
     this.mir=sua(this.mir,H?(H.e=='piensa'?.42:H.e=='habla'?Math.sin(t*1.5)*.16:0):0,dt,2.4)
  }else{ // camina, se detiene, levita un poco
   this.inc=sua(this.inc,0,dt,3);this.ala=sua(this.ala,0,dt,3);let vq=0,a=this.dir,lv=0;
   if(this.cam.length){let n=P[this.cam[0]],d=Math.hypot(n[0]-this.p[0],n[1]-this.p[1]);const fin=this.cam.length==1;if(d<(fin?.07:.75)){this.nodo=this.cam.shift();if(!this.cam.length){this.parada=this.nodo;this.quieto=rnd(4.2,7);this.gesto=Math.random()}}
    if(this.cam.length){n=P[this.cam[0]];d=Math.hypot(n[0]-this.p[0],n[1]-this.p[1]);a=Math.atan2(n[0]-this.p[0],-(n[1]-this.p[1]));const g=Math.abs(ang(a-this.dir));vq=(this.flota_?1.25:.92)*cl(1.25-g*.9,.12,1)*(fin?cl(d*1.6,.22,1):1);if(this.flota_&&!(fin&&d<1.3))lv=.42}}
   else{this.quieto-=dt;if(this.parada){const c=PAR[this.parada];a=Math.atan2(c[0]-this.p[0],-(c[1]-this.p[1]));if(this.gesto>.62&&this.quieto>1.6)lv=.30}else a=Math.atan2(e.ojo[0]-this.p[0],-(e.ojo[1]-this.p[1]));if(this.quieto<=0)this.sigue()}
   const g=ang(a-this.dir);this.dir=ang(this.dir+cl(g*2.8,-1.9,1.9)*dt);this.vel=sua(this.vel,vq,dt,3.2);this.lev=sua(this.lev,lv,dt,1.7);
   this.p[0]+=Math.sin(this.dir)*this.vel*dt;this.p[1]-=Math.cos(this.dir)*this.vel*dt;this.p[2]=this.lev*(1+Math.sin(t*1.7)*.10);this.v=[Math.sin(this.dir)*this.vel,-Math.cos(this.dir)*this.vel,0];
   this.vu=sua(this.vu,cl(this.lev*2.6),dt,4);this.atrasV=sua(this.atrasV||0,(this.atras&&this.vel>.2)||(!this.cam.length&&this.gesto<.8)?1:0,dt,2.2);this.mir=sua(this.mir,this.cam.length?Math.sin(t*.55)*.35:Math.sin(t*.7)*.42,dt,2);
   if(this.lev>.06)this.inc=sua(this.inc,cl(this.vel*.11),dt,3)}
  this.postura(dt)}
 matriz(){const v=this.vu;return mul(mul(T(this.p[0],this.p[1],this.p[2]),Rz(this.dir)),mul(en([0,0,.75],mul(Ry(this.ala),Rx(this.inc))),S(ESC,ESC,ESC)))}
 postura(dt){const t=this.t,v=ss(this.vu),an=1-v,sp=this.vel/ESC;this.fas+=dt*sp/ .98*6.2832;const f=this.fas,q=cl(sp/.55)*an,res=Math.sin(t*1.5);
  const A=.235*q,baja=-.010*q+Math.cos(f*2)*.0085*q-.004*an,B=mul(T(0,0,baja+res*.003),en([0,0,.6],mul(mul(Rz(Math.sin(f)*.055*q),Rx(.025*q+.03*v)),Ry(Math.sin(f)*.018*q))));
  this.set('body|0',B);
  const bob=Math.sin(t*1.2)*.016+Math.cos(f*2+.6)*.008*q,hm=mul(B,mul(T(0,0,bob),en(this.u.piv['aro1|0'],mul(Rz(this.mir+Math.sin(t*.5)*.06),Rx(-this.inc*.55+Math.sin(t*.8)*.03)))));
  this.set('head|0',hm);const c=this.u.piv['aro1|0'];this.set('aro1|0',mul(hm,en(c,mul(Rz(t*.55),Rx(Math.sin(t*.43)*.35)))));this.set('aro2|0',mul(hm,en(c,mul(Rz(-t*.38+1),Ry(Math.sin(t*.36)*.45)))));
  for(let i=0;i<2;i++){const s=i?-1:1,R=this.pi[i],l1=len(sub(R[1],R[0])),l2=len(sub(R[2],R[1])),H=ap(B,R[0]);let ph=((f/6.2832+(i?.5:0))%1+1)%1,y,z,pt; // apoyo 0..0.6, paso .6..1
   if(ph<.6){const k=ph/.6;y=lerp(-A,A,k);z=ss((k-.72)/.28)*.030*q;pt=lerp(-.20,0,cl(k*6))*q+ss((k-.66)/.34)*.42*q}else{const k=(ph-.6)/.4;y=lerp(A,-A,ss(k));z=(Math.sin(k*3.1416)*.052+.030*(1-k)*(1-k))*q;pt=lerp(.42,-.20,ss(k))*q}
   const pie=[R[2][0]*.82,R[2][1]+y,R[2][2]+z],osc=Math.sin(t*1.1+i*1.7)*.012,al=i?[-.072,.115+osc+this.inc*.10,.175]:[.066,.012-osc,.112];
   const W0=mix(pie,ap(B,al),v),[K,W]=ik(H,W0,l1,l2,[s*.10,-1,.05]),pit=lerp(pt,i?1.12:.92,v),lx=[1,0,0];
   this.set('pie|0|'+i*3,tramo(R[0],R[1],lx,H,K,lx));this.set('pie|0|'+(i*3+1),tramo(R[1],R[2],lx,K,W,lx));this.set('pie|0|'+(i*3+2),mul(T(W[0],W[1],W[2]),mul(mul(Rz(-s*.05),Rx(pit)),T(-R[2][0],-R[2][1],-R[2][2]))));
   // brazos
   const Q=this.br[i],a1=len(sub(Q[1],Q[0])),a2=len(sub(Q[2],Q[1])),b=ss(this.atrasV||0),sw=Math.sin(f+(i?3.1416:0))*.13*q;
   const col=[s*(.250+.004*res),-.012+sw*1.05,.603+Math.abs(sw)*.16],vol=[s*(.268+.01*Math.sin(t*1.1+i)),.105,.622],esp=[s*.030,.172,.700+s*.012];
   let W1=mix(mix(col,vol,v),esp,b);W1[0]+=s*Math.sin(b*3.1416)*.11;
    const ab=ss(this.abre||0);if(ab){W1=mix(W1,[s*(.60+.012*Math.sin(t*1.3)),-.16,.985+.016*Math.sin(t*1.3+i)],ab);W1[0]+=s*Math.sin(ab*3.1416)*.08}const po=nor(mix(mix([s*.45,1,-.1],[s,.55,0],b),[s*.15,.55,-1],ab)),[E,Wf]=ik(Q[0],W1,a1,a2,po),la=[s,.15,0];
   let D=nor(sub(Wf,E)),N=[-s,-.15,0];D=nor(mix(D,nor([-s*.85,.12,-.40]),b));N=nor(mix(N,[0,1,.1],b));if(ab){D=nor(mix(D,nor([s*.86,-.34,.30]),ab));N=nor(mix(N,nor([-s*.12,-.72,.66]),ab))}const D0=sub(Q[3],Q[2]),N0=sub(Q[4],Q[2]),k='br|0|';
   this.set(k+i*3,mul(B,tramo(Q[0],Q[1],la,Q[0],E,la)));this.set(k+(i*3+1),mul(B,tramo(Q[1],Q[2],la,E,Wf,la)));this.set(k+(i*3+2),mul(B,tramo(Q[2],add(Q[2],nor(D0)),N0,Wf,add(Wf,D),N)))}}
}
