// matrices 3x4 por filas y utilidades
export const I=()=>[1,0,0,0, 0,1,0,0, 0,0,1,0];
export function mul(a,b){const r=new Array(12);for(let i=0;i<3;i++){const o=i*4,x=a[o],y=a[o+1],z=a[o+2];for(let j=0;j<4;j++)r[o+j]=x*b[j]+y*b[4+j]+z*b[8+j]+(j==3?a[o+3]:0)}return r}
export const T=(x,y,z)=>[1,0,0,x,0,1,0,y,0,0,1,z];
export const S=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0];
export const Rx=a=>{const c=Math.cos(a),s=Math.sin(a);return[1,0,0,0,0,c,-s,0,0,s,c,0]};
export const Ry=a=>{const c=Math.cos(a),s=Math.sin(a);return[c,0,s,0,0,1,0,0,-s,0,c,0]};
export const Rz=a=>{const c=Math.cos(a),s=Math.sin(a);return[c,-s,0,0,s,c,0,0,0,0,1,0]};
export const en=(p,m)=>mul(mul(T(p[0],p[1],p[2]),m),T(-p[0],-p[1],-p[2]));   // m alrededor de p
export const ap=(m,p)=>[m[0]*p[0]+m[1]*p[1]+m[2]*p[2]+m[3],m[4]*p[0]+m[5]*p[1]+m[6]*p[2]+m[7],m[8]*p[0]+m[9]*p[1]+m[10]*p[2]+m[11]];
export const ad=(m,p)=>[m[0]*p[0]+m[1]*p[1]+m[2]*p[2],m[4]*p[0]+m[5]*p[1]+m[6]*p[2],m[8]*p[0]+m[9]*p[1]+m[10]*p[2]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]);
export const nor=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const lerp=(a,b,t)=>a+(b-a)*t,mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
export const cl=(x,a=0,b=1)=>x<a?a:x>b?b:x,ss=t=>{t=cl(t);return t*t*(3-2*t)};
// base ortonormal (columnas d,u,w) con pista h
function base(d,h){d=nor(d);let u=nor(sub(h,[d[0]*dot(h,d),d[1]*dot(h,d),d[2]*dot(h,d)]));const w=cross(d,u);return[d,u,w]}
// lleva un tramo (A->B, pista h) a otro (A2->B2, pista h2), estirando solo a lo largo
export function tramo(A,B,h,A2,B2,h2){const l=len(sub(B,A))||1,l2=len(sub(B2,A2)),k=l2/l,[d,u,w]=base(sub(B,A),h),[e,v,x]=base(sub(B2,A2),h2),m=new Array(12);
 for(let i=0;i<3;i++){for(let j=0;j<3;j++)m[i*4+j]=e[i]*d[j]*k+v[i]*u[j]+x[i]*w[j];m[i*4+3]=A2[i]-(m[i*4]*A[0]+m[i*4+1]*A[1]+m[i*4+2]*A[2])}return m}
// codo o rodilla: de S a W con largos a,b; el codo sale hacia 'polo'
export function ik(S,W,a,b,polo){let d=sub(W,S),l=len(d);const mx=(a+b)*.998;if(l>mx){d=d.map(x=>x*mx/l);l=mx;W=add(S,d)}const mn=Math.abs(a-b)*1.02+1e-4;if(l<mn){l=mn}const n=nor(d),x=(a*a-b*b+l*l)/(2*l),y=Math.sqrt(Math.max(a*a-x*x,0));let p=sub(polo,n.map(q=>q*dot(polo,n)));
  p=nor(p);return[add(add(S,n,x),p,y),W]}
