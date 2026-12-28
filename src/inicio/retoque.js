// Retoques a los modelos al cargarlos (28 dic 2026), para que la escena se parezca a los diseños aprobados por Abrinay. No cambian la forma de nada:
//   limpia()  quita la tapa de abajo del canto plateado (asomaba por el piso en triángulos claros) y la mancha de sombra que dejaba al lado
//             y rehace la cara de arriba del aro, que traía retazos claros pegados al piso
//   radar()   el radar que flota sobre la tableta de RADAR: se perdió al exportar de Blender
const PISO=/^piso/,CANTO=/^(gempp\d|champf)$/;
/** g = lo que devuelve arma(); lo cambia en el sitio. u = la isla, m = los materiales. */
export function limpia(u,m,g){
 const n=g.P.length/4,base=u.huesos.findIndex(h=>h[0]=='base'),pos=(i,c)=>u.lo[c]+g.P[i*4+c]*u.s[c],esB=i=>g.N[i*4+3]==base,piso=[],canto=[],zs=[];
 for(let i=0;i<n;i++)if(esB(i)){const k=m[g.P[i*4+3]].n;if(PISO.test(k)){piso.push(i);const z=pos(i,2);if(!zs.some(q=>Math.abs(q-z)<.002))zs.push(z)}else if(CANTO.test(k))canto.push(i)}
 const abajo=new Uint8Array(n);for(const i of canto){const z=pos(i,2);if(zs.some(q=>q-z>.001&&q-z<.006))abajo[i]=1}
 const{sobra,nuevo}=aros(g,m,base,pos);let w=0;for(let t=0;t<g.I.length;t+=3){const a=g.I[t],b=g.I[t+1],c=g.I[t+2];if(sobra.has(t)||t<g.op&&abajo[a]&&abajo[b]&&abajo[c])continue;g.I[w++]=a;g.I[w++]=b;g.I[w++]=c}
 {const op=g.op-(g.I.length-w),I=new Uint32Array(w+nuevo.length);I.set(g.I.subarray(0,op));I.set(nuevo,op);I.set(g.I.subarray(op,w),op+nuevo.length);g.I=I;g.op=op+nuevo.length}
 // la sombra junto al canto se copia del punto limpio más cercano del mismo piso
 const red=(l,w)=>{const M=new Map;for(const p of l){const k=Math.floor(p[0]/w)+','+Math.floor(p[1]/w),e=M.get(k);e?e.push(p):M.set(k,[p])}return(p,f)=>{const a=Math.floor(p[0]/w),b=Math.floor(p[1]/w);for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const q of M.get((a+i)+','+(b+j))||[])if(f(q))return true;return false}};
 const xy=i=>[pos(i,0),pos(i,1),pos(i,2),i],cerca=red(canto.map(xy),.06),limpio=[],sucio=[];
 for(const v of piso.map(xy))(cerca(v,c=>Math.abs(c[2]-v[2])<.02&&(c[0]-v[0])**2+(c[1]-v[1])**2<.0036)?sucio:limpio).push(v);
 const busca=red(limpio,.3);for(const s of sucio){let d=.09,q=-1;busca(s,v=>{if(Math.abs(v[2]-s[2])<.002){const e=(v[0]-s[0])**2+(v[1]-s[1])**2;if(e<d){d=e;q=v[3]}}return false});if(q>=0)for(let c=0;c<4;c++)g.L[s[3]*4+c]=g.L[q*4+c]}
}
/** La cara de arriba de cada aro trae retazos pegados por dentro: se quita y se rehace con las orillas de su pared, que están limpias. */
function aros(g,m,base,pos){
 const id=new Map,de=new Map,pa=[],fi=a=>{while(pa[a]!=a)a=pa[a]=pa[pa[a]];return a},T=[],sobra=new Set,nuevo=[];
 const nudo=i=>{if(de.has(i))return de.get(i);const k=g.P[i*4]+','+g.P[i*4+1]+','+g.P[i*4+2];if(!id.has(k)){id.set(k,pa.length);pa.push(pa.length)}const n=id.get(k);de.set(i,n);return n};
 for(let t=0;t<g.op;t+=3){const a=g.I[t];if(g.N[a*4+3]!=base||!CANTO.test(m[g.P[a*4+3]].n))continue;const v=[a,g.I[t+1],g.I[t+2]],n=v.map(nudo);pa[fi(n[0])]=fi(n[1]);pa[fi(n[1])]=fi(n[2]);T.push([t,n[0],v.map(i=>[pos(i,0),pos(i,1),pos(i,2),i])])}
 const G=new Map;for(const x of T){const k=fi(x[1]);G.has(k)?G.get(k).push(x):G.set(k,[x])}
 const llano=P=>Math.max(P[0][2],P[1][2],P[2][2])-Math.min(P[0][2],P[1][2],P[2][2])<.0008;
 for(const A of G.values()){let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,z1=-1e9;for(const[,,P]of A)for(const p of P){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);z1=Math.max(z1,p[2])}
  const cx=(x0+x1)/2,cy=(y0+y1)/2,pared=A.filter(x=>!llano(x[2])).flatMap(x=>x[2]).filter(p=>z1-p[2]<.0008).map(p=>[Math.atan2(p[1]-cy,p[0]-cx),Math.hypot(p[0]-cx,p[1]-cy),p[3]]).sort((a,b)=>a[0]-b[0]);
  const R=[];let mx=0,mn=1e9;for(const[a,r,i]of pared){mx=Math.max(mx,r);mn=Math.min(mn,r);const u=R[R.length-1];if(u&&a-u.a<.02){if(r<u.r0){u.r0=r;u.i0=i}if(r>u.r1){u.r1=r;u.i1=i}}else R.push({a,r0:r,r1:r,i0:i,i1:i})}
  const par=R.filter(p=>p.r1-p.r0>.006);if(par.length<8||mn<mx*.75)continue;// una tapa de mesa, no un aro
  for(const[t,,P]of A)if(llano(P)&&z1-P[0][2]<.0008)sobra.add(t);
  par.forEach((p,j)=>{const q=par[(j+1)%par.length];let d=q.a-p.a;if(d<0)d+=6.28318;if(d<1)nuevo.push(p.i0,p.i1,q.i1,p.i0,q.i1,q.i0)})}
 return{sobra,nuevo};
}
/** Los materiales del radar, al final de la lista: → el índice del primero. */
export function materialRadar(m){const k=m.length;for(const e of[[.95,1.,1.08],[.30,.33,.37]])m.push({c:[.5,.55,.6],r:.4,m:0,e,k:0,s:'',n:'radar'});return k}
/** Añade a una malla de Dirección el círculo del radar, en el hueso de la tableta: sale y se guarda con ella. */
export function radar(u,g,mat){
 const hu=u.huesos.findIndex(h=>h.join('|')=='elem|4'),[x0,y0,z0]=u.piv['elem|4'],P=[],M=[],I=[],cz=z0+.135,R=.088;
 const v=(x,z,y,m)=>{P.push([x0+x,y0+y,cz+z]);M.push(mat+m);return P.length-1};
 const cinta=(p,q,a,m,y=0)=>{const dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz),nx=-dz/l*a,nz=dx/l*a,i=[v(p[0]+nx,p[1]+nz,y,m),v(p[0]-nx,p[1]-nz,y,m),v(q[0]-nx,q[1]-nz,y,m),v(q[0]+nx,q[1]+nz,y,m)];I.push(i[0],i[1],i[2],i[0],i[2],i[3])};
 const aro=(r,a,m)=>{const n=40,f=[];for(let k=0;k<n;k++){const t=k/n*6.28318,c=Math.cos(t),s=Math.sin(t);f.push([v(c*(r-a),s*(r-a),0,m),v(c*(r+a),s*(r+a),0,m)])}for(let k=0;k<n;k++){const[a0,b0]=f[k],[a1,b1]=f[(k+1)%n];I.push(a0,b0,b1,a0,b1,a1)}};
 aro(R,.0026,0);aro(R*.62,.0013,1);aro(R*.30,.0011,1);cinta([-R,0],[R,0],.0009,1,.001);cinta([0,-R],[0,R],.0009,1,.001);cinta([0,0],[R*.66,R*.70],.0024,0,-.001);
 for(const[x,z]of[[.40,.62],[-.48,.30],[.26,-.52]]){const d=.0072,i=[v(x*R+d,z*R,-.002,0),v(x*R,z*R+d,-.002,0),v(x*R-d,z*R,-.002,0),v(x*R,z*R-d,-.002,0)];I.push(i[0],i[1],i[2],i[0],i[2],i[3])}
 const n=g.P.length/4,k=P.length,mas=(T,A)=>{const r=new T(A.length+k*4);r.set(A);return r},NP=mas(Uint16Array,g.P),NN=mas(Int8Array,g.N),NL=mas(Uint8Array,g.L);
 P.forEach((p,i)=>{const o=(n+i)*4;for(let c=0;c<3;c++)NP[o+c]=Math.round(Math.min(65535,Math.max(0,(p[c]-u.lo[c])/u.s[c])));NP[o+3]=M[i];NN[o+3]=hu;NL.fill(255,o,o+4)});
 const NI=new Uint32Array(g.I.length+I.length);NI.set(g.I.subarray(0,g.op));NI.set(I.map(i=>i+n),g.op);NI.set(g.I.subarray(g.op),g.op+I.length);g.P=NP;g.N=NN;g.L=NL;g.I=NI;g.op+=I.length;
}
