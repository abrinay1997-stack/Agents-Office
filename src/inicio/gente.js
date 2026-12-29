import {I,mul,T,S,Rx,Ry,Rz,en,ap,ad,sub,add,dot,len,nor,cross,lerp,mix,cl,ss,tramo,ik} from './mat.js';
export const NOM={direccion:['ACTA','LEGAL','CONCILIADOR','IDEAS','RADAR','BRÚJULA'],clientes:['AUDITOR','JUANCITO ADS','TERMÓMETRO'],bukoflow:['EDITOR','AFINADOR','CM','AMPLIFICADOR','METRÓNOMO'],
 panaclaw:['EXPLORADOR','EBOT','PUBLICIDAD','CREADOR','NEGOCIADOR','DEMO','DETECTIVE'],atelier:['MATERIAL','PROMPTER','CALIDAD','ENTREGA','INTENDENTE'],patrimonio:['CAPITAL','CONSUMO','INVERSIÓN','COBROS']};
const JEFE={direccion:5,clientes:2,bukoflow:4,panaclaw:6,atelier:4,patrimonio:0}, FIJO={'direccion1':[1,0]};   // el maletin de LEGAL se queda en su mano
const rnd=(a,b)=>a+Math.random()*(b-a), sua=(x,y,dt,v)=>x+(y-x)*(1-Math.exp(-dt*v));
export class Gente{
 constructor(u,buf,W,fila,centros){this.u=u;this.buf=buf;this.W=W;this.f=fila;this.logo=u.piv.logo;this.t=Math.random()*20;
  this.A=u.ag.map((a,i)=>{const M=mul(T(...a.p),Rz(a.rz)),Mi=mul(Rz(-a.rz),T(-a.p[0],-a.p[1],-a.p[2])),L=p=>ap(Mi,p),g={i,n:NOM[u.id][i],jefe:JEFE[u.id]===i,M,Mi,k:a.k,rz:a.rz,pos:a.p,fase:Math.random()*6.28};
   g.br=[0,1].map(j=>{const r=a.r[j].map(L),x=(a.a[j]||a.r[j]).map(L);return{r,x,act:len(sub(r[2],x[2]))>.03,fijo:(FIJO[u.id+i]||[])[j]?1:0,l1:len(sub(r[1],r[0])),l2:len(sub(r[2],r[1]))}});
   const pv=n=>u.piv[n+'|'+i]&&L(u.piv[n+'|'+i]);g.ph=pv('head');g.el=pv('elem');g.gi=pv('giro');g.pe=pv('pend');g.ojo=centros['ojo|'+i]&&L(centros['ojo|'+i]);
   g.bat=u.huesos.some(h=>h[0]=='bat'&&h[1]==i);g.est='teclea';g.fin=rnd(1,9);g.yaw=g.pit=g.lean=g.rol=g.tec=g.mos=0;g.oy=g.op=0;g.par=rnd(1,5);g.ab=1;g.tw=0;g.pedido=0;
   g.llama=0;g.lla=0;const libre=j=>!g.br[j].fijo&&!(g.bat&&j==0);g.mano=[0,1].find(j=>libre(j)&&!g.br[j].act)??[1,0].find(libre)??1;return g});
  this.h={};u.huesos.forEach((h,i)=>this.h[h.join('|')]=i)}
 set(n,m){const b=this.h[n];if(b===undefined)return;const o=(this.f*this.W+b*3)*4;for(let i=0;i<12;i++)this.buf[o+i]=m[i]}
 mira(g,p,k=1){const q=ap(g.Mi,p),h=g.ph;g.oy=cl(Math.atan2(q[0]-h[0],-(q[1]-h[1])),-1.05,1.05)*k;g.op=cl(Math.atan2(h[2]-q[2],Math.hypot(q[0]-h[0],q[1]-h[1])),-.45,.5)*k}
 elige(g){const r=Math.random();if(g.jefe){if(r<.34){g.est='teclea';g.fin=rnd(5,10)}else if(r<.8){g.est='mira';let o;do o=this.A[Math.random()*this.A.length|0];while(o===g);g.con=o;g.fin=rnd(2.5,4.5)}else{g.est='piensa';g.fin=rnd(2.5,4)}}
  else if(r<.5){g.est='teclea';g.fin=rnd(5,11)}else if(r<.78){g.est='mira';let m=null,d=9;for(const o of this.A)if(o!==g){const e=len(sub(o.pos,g.pos))+Math.random()*.8+(o.jefe?.4:0);if(e<d){d=e;m=o}}g.con=m;g.fin=rnd(2.2,4.2);
    if(m&&!m.jefe&&!m.pedido&&Math.random()<.65){m.est='mira';m.con=g;m.fin=g.fin+.4}}
  else{g.est='piensa';g.fin=rnd(2.2,4)}}
 muestra(g,s=5){for(const o of this.A)if(o!==g)o.pedido=Math.min(o.pedido,.01);g.pedido=s;g.est='muestra';g.fin=s}
 paso(dt,viva,dim,ojo){ // viva: 0 lejos, 1 de cerca; dim: Dimitri en coordenadas de la isla, o null; ojo: la cámara, para quien te llama
  this.t+=dt;const t=this.t;
  this.set('base',I());const lb=Math.sin(t*.9+this.f)*.035;this.set('logo',mul(T(0,0,lb),en(this.logo,Rz(Math.sin(t*.42+this.f*1.3)*.30-(this.gira||0)))));
  for(const g of this.A){g.fin-=dt;if(g.pedido>0)g.pedido-=dt;if(g.hab){g.fin=1;g.pedido=0}else if(g.fin<=0)this.elige(g);
   // te necesita (g.llama, src/inicio/llama.js): saluda tres segundos, descansa cuatro y vuelve a llamar
   const llama=g.llama&&ojo&&!g.hab&&g.est!='muestra'&&(t+g.fase)%7.2<3.2;g.lla=sua(g.lla,llama?1:0,dt,5.5);
   const E=g.hab?'habla':llama?'llama':g.est;let lean=.03,tec=0,mos=0,rol=0;
   if(E=='teclea'){tec=1;lean=g.jefe?.20:.17;g.oy=Math.sin(t*.5+g.fase)*.10;g.op=.30+Math.sin(t*.31+g.fase)*.05}
   if(E=='piensa'){g.oy=Math.sin(g.fase*5)*.4;g.op=-.16;rol=.10*Math.sign(Math.sin(g.fase*3))}
   if(E=='mira'&&g.con){this.mira(g,add(g.con.pos,[0,0,1.2]));g.op+=Math.max(0,Math.sin(t*5+g.fase))*.05*(Math.sin(t*.9+g.fase)>.2?1:0);rol=.04}
   if(E=='muestra'){mos=1;lean=-.02;g.oy=Math.sin(t*.8)*.12;g.op=.02}
   if(E=='llama'){this.mira(g,ojo,.95);g.op-=.05;lean=-.02;rol=Math.sin(t*2.6)*.05}
   if(g.hab){tec=0;mos=0;lean=.02;this.mira(g,g.hab.p,g.jefe?.95:.9);if(g.hab.e=='piensa'){g.op-=.22;g.oy+=.30;rol=.09}else if(g.hab.e=='habla'){g.op+=Math.sin(t*4.2)*.045+Math.sin(t*2.3)*.03;g.oy+=Math.sin(t*1.3)*.06;rol=Math.sin(t*1.7)*.04;lean=.07}else rol=.05}
   else if(dim&&E!='muestra'&&E!='llama'&&dim.d<3.6&&(g.i*7+(t*.13|0))%3!=0){this.mira(g,dim.p);if(!g.jefe)tec*=.6}
   g.yaw=sua(g.yaw,g.oy,dt,4.2);g.pit=sua(g.pit,g.op,dt,4.5);g.rol=sua(g.rol,rol,dt,3);g.lean=sua(g.lean,lean,dt,3.2);g.tec=sua(g.tec,tec,dt,4);g.mos=cl(g.mos+(mos?dt/.95:-dt/.75));
   const res=Math.sin(t*1.55+g.fase),M=g.M,Mi=g.Mi,pon=(n,m)=>this.set(n,mul(mul(M,m),Mi)),hz=.42*g.k;
   const B=mul(T(0,0,res*.0045),en([0,0,hz],mul(mul(Rz(g.yaw*.16),Rx(g.lean+res*.006)),Ry(Math.sin(t*.47+g.fase)*.014))));
   pon('body|'+g.i,B);
   let hp=g.ph,hm;if(g.jefe){const bob=Math.sin(t*1.15+g.fase)*.016;hm=mul(B,mul(T(0,0,bob),en(hp,mul(mul(Rz(g.yaw*.62),Rx(g.pit*.42-g.lean*.6)),Ry(g.rol+Math.sin(t*.7)*.02)))))}
   else hm=mul(B,en([hp[0],hp[1]+.012,hp[2]-.085*g.k],mul(mul(Rz(g.yaw*.82),Rx(g.pit-g.lean*.75)),Ry(g.rol))));
   pon('head|'+g.i,hm);
   if(g.ojo){g.par-=dt;let c=1;if(g.par<.16)c=Math.abs(g.par-.08)/.08;if(g.par<=0)g.par=Math.random()<.18?.3:rnd(2.2,6);pon('ojo|'+g.i,mul(hm,en(g.ojo,S(1,1,Math.max(.08,cl(c))))))}
   if(g.gi)pon('giro|'+g.i,mul(hm,en(g.gi,Ry(Math.sin(t*.62)*.42+Math.sin(t*1.7)*.10*Math.exp(-((t*.62)%6.28)*.3)))));
   if(g.pe)pon('pend|'+g.i,mul(hm,en(g.pe,Ry(Math.sin(t*3.0)*.50-.297))));
   // brazos
   const m=ss(g.mos*1.15),ky=g.jefe?-.335:-.275,Z=.602;
   for(let j=0;j<2;j++){const b=g.br[j],s=j?-1:1,R=b.r;let E1=R[1],W1=R[2],D=sub(R[3],R[2]),N=sub(R[4],R[2]);
    if(!b.fijo){const w=ss(g.tec)*(b.act?1-m:1);
     if(g.bat&&j==0){const f=t*3.0,W2=add(R[2],[Math.sin(f)*.055,.02*Math.cos(f*.5),Math.abs(Math.cos(f))*.055-.02]);[E1,W1]=ik(R[0],W2,b.l1,b.l2,[.8,.7,-.5]);D=ad(Rx(Math.cos(f)*.16),D)}
     else if(w>.001){const q=Math.sin(t*(9.5+g.i)+j*2.4+g.fase)*Math.sin(t*1.9+g.fase+j)*.010,mano=[s*(.062+.018*Math.sin(t*1.3+j*2+g.fase)),ky,Z+Math.max(q,-.004)],Bi=en([0,0,hz],Rx(-g.lean)),W2=mix(R[2],ap(Bi,mano),w);W2[1]-=Math.sin(w*3.14)*.05;
      [E1,W1]=ik(R[0],W2,b.l1,b.l2,[s*.75,.55,-.35]);D=nor(mix(nor(D),nor([-s*.12,-1,-.16-g.lean]),w));N=nor(mix(nor(N),[0,-.12,-1],w))}
     if(b.act&&m>.001){const X=b.x,q=Math.sin(t*1.6+g.fase)*.006*m;const dir=(a,c)=>nor(mix(nor(a),nor(c),m));const u1=dir(sub(E1,R[0]),sub(X[1],R[0])),u2=dir(sub(W1,E1),sub(X[2],X[1]));E1=add(R[0],u1,lerp(b.l1,len(sub(X[1],X[0])),m));
       W1=add(E1,u2,lerp(b.l2,len(sub(X[2],X[1])),m));W1[2]+=q;D=dir(D,sub(X[3],X[2]));N=dir(N,sub(X[4],X[2]))}}
    if(j==g.mano&&g.lla>.002){const w=ss(g.lla),q=Math.sin(t*7.4),W3=add(R[0],[s*(.15+q*.085)*g.k,-.13*g.k,(b.l1+b.l2)*.80-Math.abs(q)*.015]),[E3,W4]=ik(R[0],W3,b.l1,b.l2,[s*.9,-.25,-.55]);
     E1=mix(E1,E3,w);W1=mix(W1,W4,w);W1[1]-=Math.sin(w*3.14)*.07;D=nor(mix(nor(D),nor([s*(.10+q*.34),-.06,1]),w));N=nor(mix(nor(N),[0,-1,-.05],w))}
    const lado=[s,.15,0],k='br|'+g.i+'|',D0=sub(R[3],R[2]),N0=sub(R[4],R[2]);
    pon(k+j*3,mul(B,tramo(R[0],R[1],lado,R[0],E1,lado)));pon(k+(j*3+1),mul(B,tramo(R[1],R[2],lado,E1,W1,lado)));
    const ma=mul(B,tramo(R[2],add(R[2],nor(D0)),N0,W1,add(W1,nor(D)),N));pon(k+(j*3+2),ma);if(j==0&&g.bat)pon('bat|'+g.i,ma);b.W=W1}
   if(g.el){const e=ss((g.mos-.42)/.55),b=g.br.find(x=>x.act)||g.br[1],X=b.x,palma=add(b.W,nor(sub(X[3],X[2])),.085),k=e*(1+Math.sin(e*3.14)*.10),c=mix(palma,add(g.el,[0,0,Math.sin(t*1.5+g.fase)*.012]),e);
    this.set('elem|'+g.i,k<.002?[0,0,0,0,0,0,0,0,0,0,0,-50]:mul(mul(M,mul(B,mul(T(...c),mul(mul(Rz((1-e)*2.4+Math.sin(t*.9)*.07),S(k,k,k)),T(-g.el[0],-g.el[1],-g.el[2]))))),Mi))}
  }}
}
