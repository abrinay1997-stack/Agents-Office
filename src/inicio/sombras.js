export const VS=`
precision highp float; precision highp int;
in vec4 aP; in vec4 aQ; in vec4 aL;
uniform sampler2D tB; uniform sampler2D tM; uniform int uU; uniform vec3 uLo,uS; uniform mat4 uW; uniform float uRef;
out vec3 vW; centroid out vec3 vP; centroid out vec3 vN; centroid out vec4 vL; out float vB; uniform int uBase; out vec4 vC; out vec4 vE; out vec2 vK;
void main(){
  vec4 p=vec4(uLo+aP.xyz*uS,1.); int b=int(aQ.w+.5)*3; vec3 aN=aQ.xyz/127.;
  vec4 r0=texelFetch(tB,ivec2(b,uU),0),r1=texelFetch(tB,ivec2(b+1,uU),0),r2=texelFetch(tB,ivec2(b+2,uU),0);
  vec4 w=uW*vec4(dot(r0,p),dot(r1,p),dot(r2,p),1.); vW=vP=w.xyz;
  vec3 n=vec3(dot(r0.xyz,aN),dot(r1.xyz,aN),dot(r2.xyz,aN)); vN=dot(aN,aN)>.1?mat3(uW)*n:vec3(0.);
  vL=aL; int m=int(aP.w+.5); vC=texelFetch(tM,ivec2(m,0),0); vE=texelFetch(tM,ivec2(m,1),0); vB=b==uBase*3?1.:0.; vK=texelFetch(tM,ivec2(m,2),0).xy;
  if(uRef>.5) w.z=-w.z;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
export const FS=`
precision highp float; precision highp int;
in vec3 vW; centroid in vec3 vP; centroid in vec3 vN; centroid in vec4 vL; in float vB; in vec4 vC; in vec4 vE; in vec2 vK;
uniform vec3 uEye,uL0,uL1,uL2,uI0,uI1,uI2,uAmb,uAc,uDP; uniform float uRef,uDin,uFoco,uDI,uRa,uRc; uniform vec4 uTin,uHab;
layout(location=0) out vec4 o;
vec3 env(vec3 r,float ro){   // estudio: caja grande arriba a la izquierda, contra fria, piso negro
  float s=mix(.05,.75,ro); vec3 c=mix(vec3(.030,.034,.041),vec3(.13,.15,.175),smoothstep(-.35-s*.5,.9,r.z));
  float a=smoothstep(.62-s*.7,.80+s*.25,dot(r,normalize(vec3(-.46,-.62,.62)))); c+=vec3(1.25,1.12,.95)*a*mix(1.,.34,ro);
  float b=smoothstep(.72-s*.7,.86+s*.2,dot(r,normalize(vec3(.75,-.52,.28)))); c+=vec3(.42,.50,.60)*b*mix(1.,.34,ro);
  float d=smoothstep(.55-s*.7,.85+s*.2,dot(r,normalize(vec3(.1,.80,.55)))); c+=vec3(.60,.72,.86)*d*mix(1.,.34,ro);
  return c;}
float pot5(float x){x=clamp(x,0.,1.);float y=x*x;return y*y*x;}
void luz(vec3 L,vec3 I,float vis,vec3 N,vec3 V,float a2,vec3 F0,inout vec3 D,inout vec3 S){
  vec3 l=L-vP; float d2=dot(l,l); l*=inversesqrt(d2); float nl=dot(N,l); float nw=clamp((nl+.12)/1.12,0.,1.); vec3 E=I*vis*(38./d2);
  D+=E*nw; if(nl>0.){vec3 h=normalize(l+V); float nh=max(dot(N,h),0.),vh=max(dot(V,h),0.); float q=nh*nh*(a2-1.)+1.; float G=a2/(3.1416*q*q); S+=E*nl*min(G,9.)*.25*(F0+(1.-F0)*pot5(1.-vh));}
}
void main(){
  if(uRef>.5&&vW.z<.004) discard;
  vec3 eye=uEye; if(uRef>.5) eye.z=-eye.z; vec3 V=normalize(eye-vP);
  // La cara tallada sale de las derivadas. Un triángulo de canto (o más chico que un píxel) no da una normal: sin este cuidado salía «no es un
  // número» y la tarjeta pintaba un punto negro o blanco. Ahí se usa la de frente.
  vec3 dx=dFdx(vW),dy=dFdy(vW),N=dot(vN,vN)>.01?vN:cross(dx/max(length(dx),1e-9),dy/max(length(dy),1e-9)); float ln=dot(N,N); N=ln>1e-7&&ln<4.?N*inversesqrt(ln):V; if(dot(N,V)<0.) N=-N;
  float nv=clamp(dot(N,V),.001,1.); vec4 lz=clamp(vL,0.,1.); vec3 c=vC.rgb; float ro=max(vC.a,.08),me=vE.a; vec3 em=vE.rgb; float coat=vK.x,vid=1.;
  if(vK.y>.5&&vK.y<1.5){ float f=1.-nv; vec3 r=mix(vec3(1.,.87,.72),vec3(1.,.70,.64),smoothstep(0.,.42,f)); r=mix(r,vec3(.70,.55,.89),smoothstep(.40,.70,f)); r=mix(r,vec3(.50,.58,.90),smoothstep(.68,1.,f)); c=r*.75; em=r*(.30+.10*f)*uDI; }
  if(vK.y>1.5&&vK.y<2.5){ float f=pow(1.-nv,2.2); if(uRef>.5) discard; c=mix(c,vec3(1.),.3); em=c*f*.5; me=0.; vid=smoothstep(.04,.34,f); }
  if(vK.y>2.5&&vK.y<3.5){ float f=length(vN.xy); em=mix(vec3(.002),vec3(1.,.10,.01)*.5,smoothstep(.05,.28,1.-nv)); c=vec3(.01); }
  if(vK.y>3.5&&vK.y<4.5){ c=mix(c,vec3(1.),.34); lz=mix(lz,vec4(1.),vec4(.55,.55,.55,.80)); } vec3 F0=mix(vec3(.04),c,me); vec3 D=vec3(0.),S=vec3(0.); float a=ro*ro,a2=max(a*a,.0016); float le=vK.y>2.5&&vK.y<3.5?.15:1.,ve=vB*smoothstep(.92,.55,abs(N.z)); float ao=lz.a; ao*=mix(.75,1.,ao);
  luz(uL0,uI0,lz.r,N,V,a2,F0,D,S); luz(uL1,uI1,lz.g,N,V,a2,F0,D,S); luz(uL2,uI2,lz.b,N,V,a2,F0,D,S);
  if(uDin>.001){ vec3 l=uDP-vP; float d2=dot(l,l)+.12; l*=inversesqrt(d2); D+=vec3(1.,.86,.74)*uDin*clamp((dot(N,l)+.25)/1.25,0.,1.)/d2; }
  float pi=vK.y>3.5?1.:0.; D+=vec3(1.,.95,.90)*(.10+.30*pi)*nv*ao*mix(.6,1.,lz.r); vec3 A=uAmb*mix(.55,1.15,N.z*.5+.5)*ao; A+=uAc*.10*ao*(1.-N.z*.5);
  vec3 R=reflect(-V,N); float fr=pot5(1.-nv); vec3 F=F0+(max(vec3(1.-ro),F0)-F0)*fr; vec3 e=env(R,ro)*mix(ao,1.,.25)*le*(1.+ve*1.6); S*=le;
  vec3 col=c*(1.-me)*(D+A)+min(S,vec3(8.))*mix(.6,1.,me)+e*F*mix(.42,1.35,me);
  if(coat>.02){ float Fc=(.04+.96*fr)*coat; col=col*(1.-Fc*.6)+env(R,.12)*Fc*(.42+ve*1.5)*le*ao; vec3 dd=vec3(0.),ss=vec3(0.); luz(uL0,uI0,lz.r,N,V,.010,vec3(.04),dd,ss); luz(uL1,uI1,lz.g,N,V,.010,vec3(.04),dd,ss); col+=min(ss,vec3(3.))*coat*.22*le; }
  col+=em*mix(.75,1.,uFoco); col*=uFoco; if(uHab.w>.001) col*=mix(1.,mix(1.,.014,max(smoothstep(.30,.70,length(vW.xy-uHab.xy)),smoothstep(uHab.z,uHab.z+.16,vW.z))),uHab.w); col=mix(col,uTin.rgb*dot(col,vec3(.33)),uTin.a);
  col=min(col,vec3(24.)); if(uRef>.5){ float al=exp(-vW.z*uRa); vec3 b=mix(c*(1.-me*.7),uAc*max(max(c.r,c.g),c.b)*1.1,uRc)*(.34+.5*max(N.z,0.)+.55*nv)*uFoco; o=vec4(min(b,vec3(1.2))*al,al); return; }
  if(!(col.r+col.g+col.b<100.)) col=vec3(0.); float br=clamp(max(em.r,max(em.g,em.b))*1.6,0.,1.); if(vK.y>.5&&vK.y<1.5) br=.40; col/=1.+max(col.r,max(col.g,col.b)); o=vid<1.||(vK.y>1.5&&vK.y<2.5)?vec4(col*vid,vid):vec4(col,br);
}`;
export const FLV=`out vec3 vW; void main(){vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;}`;
export const FLF=`
precision highp float; in vec3 vW; uniform sampler2D tR; uniform vec2 uRes; uniform vec3 uEye; uniform vec4 uIs[6]; uniform vec3 uCo[6]; uniform vec4 uDi; uniform float uHay,uLod; layout(location=0) out vec4 o;
// laca negra: el color de cada isla baja en un velo suave y se apaga; nunca una silueta
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; vec3 V=normalize(uEye-vW); float nv=max(V.z,.02);
  vec3 col=vec3(.0036,.0040,.0047); float r=length(vW.xy); vec3 luz=vec3(0.);
  for(int i=0;i<6;i++){ float d=length(vW.xy-uIs[i].xy)/uIs[i].z; luz+=uCo[i]*uIs[i].w*(.020*exp(-d*d*.95)+.0075*exp(-d*d*.28)); luz+=vec3(.0085,.0092,.0102)*uIs[i].w*exp(-d*d*.40); }
  col+=luz; float dd=length(vW.xy-uDi.xy); float al=uDi.z; col*=mix(1.,mix(.35,1.,smoothstep(.02,.40+al*.35,dd)),1./(1.+al*2.2)); col+=vec3(.017,.0145,.0130)*exp(-dd*dd*1.0/(1.+al))*uDi.w;
  if(uHay>.5){
    float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float px=uRes.y/max(length(uEye-vW),1.); // pixeles por unidad de mundo, aprox.
    vec3 s=vec3(0.); float wt=0.; float L=max(log2(px*.085*uLod),1.);
    for(int i=0;i<14;i++){ float t=(float(i)+a0)/14.*2.-1.; float x=fract(float(i)*.618+a0)*2.-1.; float w=exp(-t*t*2.2-x*x*1.2); vec2 q=vec2(x*.20,t*.62)*px*2./uRes; s+=textureLod(tR,uv+q,L).rgb*w; wt+=w; }
    s/=wt; float F=.16+.55*pow(1.-nv,2.2); col+=s*F*.62; }
  float f=exp(-max(r-9.,0.)*.13); col*=f; o=vec4(col/(1.+max(col.r,max(col.g,col.b))),0.);
}`;
export const QV=`out vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}`;
export const BR=`precision highp float; in vec2 v; uniform sampler2D t; uniform vec2 px; layout(location=0) out vec4 o; void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec4 q=texture(t,v+px*vec2(i%2==0?-1.:1.,i<2?-1.:1.));
  vec3 c=min(q.rgb/max(1.-max(q.r,max(q.g,q.b)),.05),vec3(4.)); s+=c*q.a;} o=vec4(s*.25,1.);}`;
export const BL=`precision highp float; in vec2 v; uniform sampler2D t; uniform vec2 d; layout(location=0) out vec4 o; void main(){ vec3 s=texture(t,v).rgb*.196; float w[5]=float[5](.175,.121,.065,.027,.014); for(int i=0;i<5;i++){vec2 q=d*(float(i)+1.)*1.35;
  s+=(texture(t,v+q).rgb+texture(t,v-q).rgb)*w[i];} o=vec4(s,1.);}`;
export const CO=`precision highp float; in vec2 v; uniform sampler2D t,b1,b2; uniform float uT,uAsp,uG; uniform vec2 uTam; uniform float uEsc; layout(location=0) out vec4 o;
#include <tonemapping_pars_fragment>
vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));}
// La escena se dibuja más grande que la pantalla (se promedia) o, en una tarjeta modesta, un poco más chica (se amplía con Catmull-Rom, que no emborrona).
vec3 toma(){ vec2 p=v*uTam; if(uEsc>1.01){ vec2 d=.25*uEsc/uTam; return .25*(texture(t,v+d).rgb+texture(t,v-d).rgb+texture(t,v+vec2(d.x,-d.y)).rgb+texture(t,v+vec2(-d.x,d.y)).rgb); }
 if(uEsc>.99) return texelFetch(t,ivec2(p),0).rgb;
 vec2 c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(c-1.)/uTam,b=(c+w2/w)/uTam,e=(c+2.)/uTam;
 vec4 s=vec4(texture(t,b).rgb,1.)*w.x*w.y+vec4(texture(t,vec2(b.x,a.y)).rgb,1.)*w.x*w0.y+vec4(texture(t,vec2(a.x,b.y)).rgb,1.)*w0.x*w.y+vec4(texture(t,vec2(e.x,b.y)).rgb,1.)*w3.x*w.y+vec4(texture(t,vec2(b.x,e.y)).rgb,1.)*w.x*w3.y;
 return clamp(s.rgb/s.a,0.,1.); }
void main(){ vec3 c=toma(); c/=max(1.-max(c.r,max(c.g,c.b)),.03); c+=texture(b1,v).rgb*.26+texture(b2,v).rgb*.34; 
 vec2 q=(v-vec2(.5,.55))*vec2(1.7,2.3); float g=exp(-dot(q,q)*1.15); c+=vec3(.0175,.0200,.0240)*g*uG;
 c=AgXToneMapping(c); c=clamp(c,0.,1.); c=pow(c,vec3(1.16)); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.22);
 c=srgb(c); vec2 z=v-.5; c*=1.-dot(z*vec2(.9,1.),z)*.62; float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+uT)*43758.5453); c+=(n-.5)/170.; o=vec4(c,1.);
}`;

// Suavizado en el tiempo: cada cuadro se dibuja corrido una fracción de píxel y se junta con los anteriores, buscados donde estaban antes de mover la
// cámara. Así un filo más fino que un píxel (el dorado de las islas, el canto de las mesas, una cara de lejos) deja de verse a rayas o de parpadear.
// Lo que se movió no arrastra sombra: lo viejo se recorta a los colores que hay ahora alrededor de ese píxel.
export const TA=`precision highp float; in vec2 v; uniform sampler2D t,h,z; uniform vec2 px,j; uniform mat4 uInv,uAnt; uniform float uK; layout(location=0) out vec4 o;
vec4 viejo(vec2 uv){ vec2 T=1./px,p=uv*T,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(c-1.)*px,b=(c+w2/w)*px,e=(c+2.)*px;
 vec4 s=texture(h,b)*w.x*w.y+texture(h,vec2(b.x,a.y))*w.x*w0.y+texture(h,vec2(a.x,b.y))*w0.x*w.y+texture(h,vec2(e.x,b.y))*w3.x*w.y+texture(h,vec2(b.x,e.y))*w.x*w3.y; return max(s/(w.x*w.y+w.x*w0.y+w0.x*w.y+w3.x*w.y+w.x*w3.y),0.); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy),L=textureSize(t,0)-1; vec4 c=texelFetch(t,q,0); if(uK>.99){o=c;return;}
 vec4 m=vec4(0.),m2=vec4(0.),mi=c,ma=c; float d=1.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ ivec2 r=clamp(q+ivec2(x,y),ivec2(0),L); vec4 k=texelFetch(t,r,0); m+=k; m2+=k*k; mi=min(mi,k); ma=max(ma,k); if(x==0||y==0) d=min(d,texelFetch(z,r,0).r); }
 m/=9.; vec4 g=sqrt(max(m2/9.-m*m,0.))*1.25; mi=max(mi,m-g); ma=min(ma,m+g);
 vec4 w=uInv*vec4(v*2.-1.-j,d*2.-1.,1.); w=uAnt*vec4(w.xyz/w.w,1.); vec2 u=w.xy/w.w*.5+.5; if(w.w<=0.||any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))){o=c;return;}
 o=mix(clamp(viejo(u),mi,ma),c,uK); }`;
