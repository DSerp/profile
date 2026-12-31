// The film: one continuous shot, drawn with WebGL2 and no library.
//
//   the page -> its pixels -> a chip -> radio across a room -> the street -> light in an undersea cable
//   -> the whole Earth, down to where the visitor is, and along to the data center -> a server hall
//   -> cable, street and room again -> the screen lights up
//
// Every scene is one full-screen shader that finds its surfaces with plain
// geometry (planes, boxes, cylinders, a sphere), so there are no textures to download.
// The map comes as data: the land's outlines, the streets of the data center's city and the undersea cables. `u` is the position in the film.

import { ROOM, STREET, CABLE, LENS } from "./scenes.js";

// When each scene begins. The captions and clock are timed from these too.
export const AT = { chip: 1.8, room: 3.5, street: 4.75, glass: 6, tip: 7.25, globe: 7.7, hall: 10.36, back: 11.76, streetBack: 12.56, roomBack: 13.12, screen: 13.7 };
export const LANDS = 1.98; // how long after AT.globe the request reaches the data center
export const LENGTH = AT.screen + 1.45;

/* ---------- small maths, shared with the page ---------- */
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const seg = (u, a, b) => clamp((u - a) / (b - a));
export const smooth = (x) => x * x * (3 - 2 * x);
const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const bump = (u, a, b, c, d) => smooth(seg(u, a, b)) * (1 - smooth(seg(u, c, d)));

// The same integer hash as in the shaders, so the camera can follow the trace the shader draws.
function hash(x, y) {
  const a = Math.imul(Math.floor(x), 1597334673) >>> 0, b = Math.imul(Math.floor(y), 3812015801) >>> 0;
  let n = Math.imul(a ^ b, 1597334673) >>> 0;
  n = (n ^ (n >>> 15)) >>> 0; n = Math.imul(n, 2246822519) >>> 0; n = (n ^ (n >>> 13)) >>> 0;
  return n / 4294967295;
}
const lane = (y) => {
  const i = Math.floor(y / 3), f = y / 3 - i;
  return lerp((hash(i, 3) - 0.5) * 1.6, (hash(i + 1, 3) - 0.5) * 1.6, clamp((f - 0.5) / 0.35));
};

/* ---------- shaders ---------- */
const VERT = `#version 300 es
out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in vec2 vUv;out vec4 O;
uniform vec2 R;uniform float T,A;
#define TAU 6.2831853
#define sat(x) clamp(x,0.,1.)
// Always 0, but the compiler can't know that. Added to a loop's count it stops Direct3D from writing the loop out in full,
// which can add seconds to how long a scene takes to get ready.
#define HOLD int(min(0.,R.x))
float hash(vec2 p){uvec2 q=uvec2(ivec2(floor(p)))*uvec2(1597334673u,3812015801u);uint n=(q.x^q.y)*1597334673u;n^=n>>15;n*=2246822519u;n^=n>>13;return float(n)*(1./4294967295.);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5+HOLD;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 rainbow(float x){return .5+.5*cos(TAU*(x+vec3(0.,.33,.67)));}
`;

/* The page itself, seen from any distance. Far away it is white with black
   letters; up close each pixel resolves into its red, green and blue lights. */
const PAGE = HEAD + `
uniform sampler2D tx;  // the name (or the total), as white on black
uniform sampler2D lx;  // the whole screen in colour, with the words and buttons the browser draws; only the loupe looks at this one
uniform vec2 P;    // page size in device pixels
uniform vec4 K;    // look-at x,y (pixels), height (1 = natural size), pitch
uniform float Y;   // roll
uniform vec4 L;    // loupe x,y,radius,strength
uniform vec3 N;    // how far red, green and blue have lit up; 1 = everywhere
uniform float X;   // exposure
vec3 lit(vec2 c,float j){float d=log(1.+length(c-K.xy));return smoothstep(vec3(0.),vec3(.5),N*11.-d-j);}
vec3 inked(vec2 p,bool z){if(z){vec3 c=texture(lx,p/P).rgb;return c*c;}return vec3(1.-texture(tx,p/P).r);}
vec3 panel(vec2 p,float fp,bool z){
  float near=smoothstep(.40,.13,fp);
  vec3 col=inked(p,z)*lit(p,.4);
  if(near<=0.)return col;
  // subpixels bend like a chevron, as on a real IPS panel
  float fy=fract(p.y);
  float x3=(p.x+(abs(fy-.5)-.25)*.2)*3.;
  float i3=floor(x3),fx=x3-i3,cx=floor(i3/3.),ch=i3-cx*3.;
  vec2 c=vec2(cx,floor(p.y));
  float on=dot(inked(c+vec2(.5+(z?0.:(ch-1.)/3.),.5),z),vec3(ch<.5,ch>.5&&ch<1.5,ch>1.5));
  vec3 l=lit(c,hash(c)*.9);
  on*=ch<.5?l.r:ch<1.5?l.g:l.b;
  vec2 b=abs(vec2((fx-.5)/3.,fy-.5))-vec2(.100,.415);
  float d=length(max(b,0.))+min(max(b.x,b.y),0.)-.022;
  // the transistor in the corner of every subpixel
  vec2 tb=abs(vec2((fx-.26)/3.,fy-.885))-vec2(.05,.045);d=max(d,-(length(max(tb,0.))+min(max(tb.x,tb.y),0.)-.008));
  float aa=max(fp*.75,.002),m=smoothstep(aa,-aa,d);
  float prof=.72+.42*exp(-pow((fx-.5)*2.2,2.))*(.75+.25*sin(fy*3.1416));
  float lines=mix(1.,.80+.2*cos(fx*TAU*5.),smoothstep(.02,.006,fp));
  prof*=lines*(.93+.14*hash(vec2(i3,c.y)));
  vec3 pr=ch<.5?vec3(1.,.045,.015):ch<1.5?vec3(.04,1.,.09):vec3(.02,.09,1.);
  float spill=exp(-max(d,0.)*26.);
  vec3 px=pr*on*(m*prof*4.7+spill*.10);
  px+=vec3(.0035,.004,.0055)*(1.+m*2.5);           // glass is never quite black
  return mix(col,px*mix(1.,X,near),near);
}
// The page through a glass loupe, v from its middle: strong there, bending hard at its rim. The view speeds up toward the rim, so a
// screen pixel there covers far more of the page than the magnification alone says; g is how much. One of four looks per pixel, so half.
vec3 through(vec2 v,float fp){
  const float A0=1./15.,A1=1./6.5;
  float r=min(length(v)/L.z,1.),b=pow(r,5.),m=mix(1.,mix(A0,A1,b),L.w),g=mix(1.,mix(A0,A1,b)+5.*b*(A1-A0),L.w)*fp*.5;
  vec3 c=panel(L.xy+v*m,g,true);
  float rim=smoothstep(.80,1.,r);
  if(rim>0.)c=mix(c,vec3(panel(L.xy+v*m*1.10,g,true).r,c.g,panel(L.xy+v*m*.90,g,true).b),rim);
  return c;
}
const vec2 LOOKS[4]=vec2[4](vec2(-.125,-.375),vec2(.375,-.125),vec2(.125,.375),vec2(-.375,.125));
void main(){
  vec2 q=vec2(vUv.x,1.-vUv.y)*P;
  float F=P.y*1.3;
  vec3 d=vec3((q-.5*P)/F,1.);d.xy=rot(Y)*d.xy;
  float cp=cos(K.w),sp=sin(K.w);
  d=vec3(d.x,d.y*cp-d.z*sp,d.y*sp+d.z*cp);
  vec3 C=vec3(K.xy,0.)-vec3(0.,-sp,cp)*K.z*F;
  vec2 p=C.xy+d.xy*(-C.z/d.z);
  float fp=max(length(dFdx(p)),length(dFdy(p)));
  vec3 col=vec3(0.);
  vec2 v=q-L.xy,n=v/L.z;
  float r=length(n),px1=P.y/R.y,glass=L.w>0.?sat((1.-r)*L.z/px1+.5):0.; // px1: one pixel of the picture. The glass's edge fades over it.
  if(glass<1.){
    col=panel(p,fp,false);
    if(L.w>0.)col*=1.-.42*L.w*smoothstep(1.32,.62,length(n-vec2(.10,.17))); // its shadow
  }
  if(glass>0.){
    vec3 c=vec3(0.);for(int i=0;i<4+HOLD;i++)c+=.25*through(v+LOOKS[i]*px1,fp);
    float hi=smoothstep(.10,.0,abs(length(n-vec2(-.05,-.06))-.90))*smoothstep(.2,1.,dot(normalize(n+1e-4),normalize(vec2(-.6,-.8))));
    c=c*(1.-.62*smoothstep(.72,1.,r))+hi*.9;
    c=mix(vec3(.02),c,smoothstep(1.,1.-2.5/L.z,r));
    col=mix(col,c,glass);
  }
  O=vec4(col,1.)*A;
}`;

/* A processor die from just above it. From the bottom up: the silicon and its circuits, the bus the request runs on,
   two layers of wide metal straps that cross over it, and solder bumps. The metal has thickness: a ray meets the top of a bar or its side. */
const CHIP = HEAD + `
uniform vec3 C;uniform vec3 V;uniform float Q,E;
const vec3 KEY=vec3(-.338,.725,.600),RED=vec3(1.,.13,.04);
const float P=.62;                                   // from one group of straps to the next
float lane(float y){float i=floor(y/3.),f=y/3.-i;return mix((hash(vec2(i,3.))-.5)*1.6,(hash(vec2(i+1.,3.))-.5)*1.6,sat((f-.5)/.35));}
float fade(float w){return sat(1.6-w*2.4);}
void kd(vec2 p,out vec4 b,out float id){
  const float S=2.4;vec2 c=floor(p/S);b=vec4(c*S,c*S+S);id=hash(c+11.);
  for(int i=0;i<6;i++){
    vec2 z=b.zw-b.xy;float r=.28+.44*fract(id*37.7);float n;
    if(z.x*(.7+.6*fract(id*17.3))>z.y){float m=b.x+z.x*r;if(p.x<m){b.z=m;n=1.;}else{b.x=m;n=2.;}}
    else{float m=b.y+z.y*r;if(p.y<m){b.w=m;n=3.;}else{b.y=m;n=4.;}}
    id=hash(vec2(id*65535.,n+float(i)*7.));
    if(i>2&&id<.22)break;
  }
}
// The lamps over it: a long soft one ahead, a cool one behind, and the dim room. soft: how rough the metal is
vec3 lamps(vec3 d,float soft){
  float w=.10+soft,k=dot(d,KEY);vec3 c=vec3(1.,.95,.88)*smoothstep(.965-w*.5,1.,k)*1.6;
  c+=vec3(1.,.86,.72)*smoothstep(w+.05,0.,abs(d.z-.30-.10*d.x))*smoothstep(-.1,.7,d.y)*(.10+.42*pow(sat(.5+.5*sin(d.x*4.2+1.)),3.));             // a strip along the horizon ahead
  c+=vec3(.42,.60,1.)*smoothstep(w+.10,0.,abs(d.z-.45))*smoothstep(.1,.9,-d.y)*.8;
  return c+vec3(.040,.044,.060)*(.5+.8*sat(d.z));
}
// thin wires on tracks w apart, each cut into lengths. x: across them, y: along them. Returns how bright, 0 to 1
float tracks(vec2 q,float w,float len,float k,float fp){
  float i=floor(q.x/w),s=q.y/len+hash(vec2(i,k))*9.,j=floor(s),on=step(.42,hash(vec2(i+k*31.,j))),f=abs(fract(q.x/w)-.5);
  return mix(.20,on*smoothstep(.34,.24,f)*step(.04,fract(s)),fade(fp/w*1.3));
}
// one patch of silicon: returns light reflected, before the pulses' own light. body: how much metal is there to catch it
vec3 die(vec2 p,float fp,vec3 rd,out float body){
  vec4 b;float id;kd(p,b,id);
  vec2 l=p-b.xy,z=b.zw-b.xy,e=min(l,z-l);float ed=min(e.x,e.y),ty=fract(id*91.7),m,g=1.,wire=0.;vec2 gd;float pitch;
  if(ty<.40){                                     // memory: banks of identical cells, with a bright strip of amplifiers under each row of banks
    vec2 bz=vec2(.13,.085),bk=l/bz,bi=floor(bk),bf=fract(bk)-.5;
    g=mix(1.,smoothstep(.5,.47,abs(bf.x))*smoothstep(.5,.455,abs(bf.y)),.80*fade(fp*6.));
    vec2 q=p*vec2(210.,130.);
    m=mix(.5,.5+.5*cos(q.x*TAU)*cos(q.y*TAU),fade(fp*210.));
    m*=.70+.45*hash(bi+id*99.);m*=1.-.30*fade(fp*60.)*smoothstep(.30,.42,abs(fract(l.x*62.)-.5));
    float amp=smoothstep(-.345,-.355,bf.y);m=mix(m,.55+.9*step(.4,hash(floor(vec2(p.x*150.,bi.y*3.+bf.y*24.)))),amp*fade(fp*60.));
    wire=amp*.35+smoothstep(.030,.015,abs(bf.x))*.3*fade(fp*30.);
    gd=vec2(1.,.15);pitch=2.0;
  }else if(ty<.86){                               // logic: rows of cells, all different, and the wires that join them
    float fr=120.,row=floor(p.y*fr),rh=hash(vec2(row,5.)),x=p.x*(60.+90.*rh)+rh*31.;
    float s=hash(vec2(floor(x),row)),s2=hash(vec2(floor(x*3.7),row+.5)),ln=.45+.55*smoothstep(.5,.25,abs(fract(p.y*fr)-.5));
    float fine=hash(vec2(floor(p.x*520.),floor(p.y*fr*3.)));
    m=mix(.42,ln*(.12+1.05*s*s+.35*s2*step(.6,s2)),fade(fp*fr*.8))*mix(1.,.6+.8*fine,fade(fp*400.));
    // placed cells crowd together and thin out, like towns seen from the air
    float crowd=smoothstep(.28,.72,fbm(p*6.+id*40.));m*=.25+1.5*crowd;
    wire=max(tracks(p.xy,.0105,.16,id*9.,fp),tracks(p.yx+3.,.0135,.21,id*7.+2.,fp)*.8)*(.18+.65*crowd);
    gd=vec2(.2,1.);pitch=1.5;
  }else{                                          // wide analog devices: combs of fingers between two rails
    vec2 q=p*18.;float c2=fract(id*7.)>.5?q.x:q.y,along1=fract(id*7.)>.5?q.y:q.x,f=abs(fract(c2)-.5);
    m=mix(.5,smoothstep(.40,.34,f),fade(fp*18.))*(.8+.3*vn(p*40.));wire=smoothstep(.12,.09,f)*fade(fp*36.)*(.5+.5*step(.3,fract(along1*1.5)));
    gd=vec2(.7,.7);pitch=1.0;
  }
  float road=smoothstep(.004,.010+fp,ed),ring=smoothstep(.0035+fp,.0015,abs(ed-.017))*fade(fp*50.);   // every block has a guard ring
  vec3 h=KEY-rd;                                  // gratings this fine split light into colours, which drift across the die
  float ph=dot(h.xy,gd)*pitch+id*.75+p.y*.05;
  vec3 ir=rainbow(ph);ir=mix(vec3(dot(ir,vec3(.33))),ir,.62);
  float lobe=pow(sat(1.-abs(dot(normalize(h),vec3(0,0,1.))-.92)*2.2),2.);
  body=(m*g+wire)*road;
  vec3 metal=mix(vec3(.52,.58,.70),vec3(.85,.62,.42),step(.62,fract(id*3.3)));
  vec3 c=(metal*.12+ir*(.20+.75*lobe))*m*g*(.45+.75*fract(id*53.));
  c=mix(c,vec3(.98,.70,.46)*(.10+.60*lobe),sat(wire)*.75);
  return (c+vec3(.95,.72,.50)*ring*(.07+.30*lobe))*road+vec3(.010,.012,.018);
}
// Bars in groups of three, the middle one wider. x0 is where the ray meets the layer's top and x1 its underside; a: a pixel.
// Returns how much of the pixel is top and how much is side, how far down that side, and the place across the bar's top (-1 to 1).
vec4 bars(float x0,float x1,float a){
  float x=(fract(x0/P)-.5)*P,k=abs(x),d=k<.028?x/.0124:(k-.0465)*sign(x)/.0062,w=k<.028?.0124:.0062;
  float top=mix(sat((1.-abs(d))*w/a+.5)*min(1.,2.*w/a),.08,smoothstep(.03,.12,a));
  float go=abs(x1-x0),s=sign(x1-x0)*x,n=s<-.0527?-.0527-s:s<-.0124?-.0124-s:s<.0403?.0403-s:P-.0527-s;
  return vec4(top,sat((go-n)/a+.5)*(1.-smoothstep(.03,.12,a)),sat(n/max(go,1e-5)),clamp(d,-1.,1.));
}
float shade1(float x,float a){x=(fract(x/P)-.5)*P;return smoothstep(.060+a,.050-a,abs(x))*(.55+.45*smoothstep(.020-a,.030+a,abs(abs(x)-.026)));}  // the shadow of a group
// light from the request: its head, and the glowing trace behind it
vec3 pulse(vec3 p,vec3 n,vec3 pl){
  vec3 l=pl-p;float d=dot(l,l),be=Q-p.y;vec3 c=RED*.085*(sat(dot(n,l)/sqrt(d))+.10)/(.018+d);
  vec2 w=vec2(lane(p.y)-p.x,.03-p.z);float e=dot(w,w);return c+RED*(be>0.?exp(-be*.55):exp(be*26.))*.0085*(sat(dot(n.xz,w)/sqrt(e+1e-5))+.12)/(.006+e);
}
vec3 metal(vec3 p,vec3 n,vec3 rd,vec3 tint,float soft,vec3 pl){
  vec3 r=reflect(rd,n);float fr=pow(1.-sat(-dot(rd,n)),5.);return mix(tint,vec3(1.),fr*.6)*lamps(r,soft)*E*step(-.2,r.z)*.62+(tint*.8+.1)*pulse(p,n,pl);
}
void main(){
  vec2 uv=(vUv-.5)*R/R.y;uv=rot(V.z)*uv;
  vec3 rd=normalize(vec3(uv.x,1.35,uv.y));
  float cp=cos(V.y),sp=sin(V.y);rd.yz=vec2(rd.y*cp+rd.z*sp,rd.z*cp-rd.y*sp);
  float cy=cos(V.x),sy=sin(V.x);rd.xy=vec2(rd.x*cy+rd.y*sy,rd.y*cy-rd.x*sy);
  vec3 col=vec3(0.);float far=0.;
  if(rd.z<-.012){
    float iz=-1./rd.z,t0=C.z*iz;vec2 p=C.xy+rd.xy*t0,so=KEY.xy/KEY.z;
    vec2 px=vec2(length(vec2(dFdx(p.x),dFdy(p.x))),length(vec2(dFdx(p.y),dFdy(p.y))));float fp=max(px.x,px.y),body;px=max(px,vec2(1e-4));
    vec3 pl=vec3(lane(Q),Q,.05);float pd=length(vec3(p,0.)-pl);
    #define AT(h) (C.xy+rd.xy*max(0.,(C.z-(h))*iz))
    // the silicon, under the shadows of everything above it
    vec2 s1=p+so*.052,s2=p+so*.095;float sh=(1.-.62*shade1(s1.y,fp+.006))*(1.-.50*shade1(s2.x+.31,fp+.014));
    float ay=AT(.030).y,slope=(lane(ay+.02)-lane(ay-.02))/.04,nrm=inversesqrt(1.+slope*slope);
    vec2 bs=p+so*.020;float under=abs(bs.x-lane(bs.y))*nrm,bw=under/.040;sh*=1.-smoothstep(.310+fp,.285-fp,under)*mix(.35,.60*smoothstep(.40,.24,abs(fract(bw+.5)-.5)),fade(fp*25.));
    col=die(p,fp,rd,body)*sh*E;
    col=col*(.75+.25*vn(p*1.3+4.))+RED*.10/(.03+pd*pd)*(body*.55+.02)+RED*body*pulse(vec3(p,0.),vec3(0.,0.,1.),pl).r*.8;
    // the bus: fifteen copper bars, the request runs in the middle one
    {vec2 a=AT(.030),b=AT(.010);float x0=(a.x-lane(a.y))*nrm,x1=(b.x-lane(b.y))*nrm,g=length(px*vec2(1.,slope))*nrm*1.4,s=sign(x1-x0),go=abs(x1-x0);
      float bi=clamp(floor(x0/.04+.5),-7.,7.),d=(x0-bi*.04)/.0100,top=mix(sat((1.-abs(d))*.0100/g+.5),.5*step(abs(x0),.30),smoothstep(.02,.05,g));
      float q=s*x0,f=q-floor(q/.04+.5)*.04,n=q<-.29?-.29-q:f<-.010?-.010-f:.030-f,bj=floor((q+n+.01)/.04+.5)*s,side=sat((go-n)/g+.5)*step(abs(bj),7.5)*step(q+n,.275)*(1.-smoothstep(.02,.05,g)),v=sat(n/max(go,1e-5));
      vec3 run=normalize(vec3(slope,1.,0.)),out1=vec3(run.y,-run.x,0.),cu=vec3(.96,.43,.21);
      float br=(vn(vec2(x0*900.,a.y*7.))-.5)*fade(g*700.),ed=d*d*d*d;
      vec3 nt=normalize(vec3(0.,0.,1.)+out1*(ed*sign(d)*.8*fade(g*60.)+br*.10)+run*((vn(vec2(a.y*7.,bi*3.))-.5)*.16+(vn(vec2(a.y*60.,x0*300.))-.5)*.08*fade(fp*60.))),ns=normalize(-out1*s+vec3(0.,0.,.25*(1.-v)));
      vec3 ct=metal(vec3(a,.030),nt,rd,cu,.10,pl),cs=metal(vec3(mix(a,b,v),.03-.02*v),ns,rd,cu*.55,.25,pl)*(1.-.65*v);
      vec2 u1=a+so*.025,u2=a+so*.068;ct*=(1.-.60*shade1(u1.y,g+.003))*(1.-.45*shade1(u2.x+.31,g+.010));
      // what runs in each: the request, and other traffic with a soft head and a long tail
      #define FLOW(k,y,r) {float hd=(k),be=Q-(y),h2=hash(vec2(hd,9.)),ph=fract((y)*.22-T*(.35+.5*h2)-h2*7.);r=abs(hd)<.5?(be>0.?exp(-be*.55):exp(be*26.))*6.5:step(.35,h2)*pow(ph,18.)*smoothstep(1.,.985,ph)*1.7;}
      float r0,r1;FLOW(bi,a.y,r0)FLOW(bj,b.y,r1)
      ct=ct*(1.-.8*sat(r0*.3))+(RED+vec3(.0,.10,.03)*sat(r0*.25)*(1.-ed))*r0*(1.-.45*ed);cs+=RED*r1*.55;
      col=mix(col,cs,side*(1.-top));col=mix(col,ct,top);
      col+=RED*(Q-p.y>0.?exp(-(Q-p.y)*.55):exp((Q-p.y)*26.))*.045/(.010+x0*x0*60.)*.16;}
    // two layers of straps, higher up, so they slide against the die
    for(int i=0;i<2+HOLD;i++){
      float hi=i==0?.062:.106,lo=i==0?.046:.088;if(C.z<hi+.01)continue;
      vec2 a=AT(hi),b=AT(lo);bool ns1=i==1;vec4 k=ns1?bars(a.x+.31,b.x+.31,px.x*1.5):bars(a.y,b.y,px.y*1.5);
      float al=ns1?a.y:a.x,ac=ns1?a.x:a.y,aw=ns1?px.x:px.y,br=(vn(vec2(ac*700.,al*5.))-.5)*fade(aw*550.)+.5*(vn(vec2(ac*240.,al*2.))-.5)*fade(aw*200.),e4=pow(abs(k.w),6.)*sign(k.w)*.9*fade(aw*100.);
      vec3 ax=ns1?vec3(1.,0.,0.):vec3(0.,1.,0.),nt=normalize(vec3(0.,0.,1.)+ax*(e4+br*.10)+(vec3(1.,1.,0.)-ax)*((vn(vec2(al*9.,ac*4.))-.5)*.16+(vn(vec2(al*70.,ac*160.))-.5)*.10*fade(fp*60.))),ns=normalize(-ax*sign(ns1?rd.x:rd.y)+vec3(0.,0.,.2));
      vec3 tint=ns1?vec3(.80,.76,.72):vec3(.86,.70,.56);
      vec3 ct=metal(vec3(a,hi),nt,rd,tint,.12,pl)*(.80+.35*vn(a*9.)),cs=metal(vec3(mix(a,b,k.z),mix(hi,lo,k.z)),ns,rd,tint*.6,.25,pl)*(1.-.6*k.z);
      if(!ns1)ct*=1.-.55*shade1(a.x+so.x*.036+.31,px.x+.004);
      vec2 cr=(fract(a/P+vec2(.5,0.))-.5)*P;cr=abs(cr);cr=mix(cr,abs(cr-.0465),step(.028,cr));float via=length(cr);   // where the two layers join, a round plug
      ct=mix(ct,metal(vec3(a,hi),normalize(vec3(cr*60.*step(.003,via),1.)),rd,vec3(.9,.86,.80),.08,pl)*1.2,smoothstep(.0046+fp,.0040,via)*.7*fade(fp*160.));
      col=mix(col,cs,k.y*(1.-k.x));col=mix(col,ct,k.x);
    }
    // solder bumps, each on its pad
    {float tA=max(0.,(C.z-.262)*iz),tB=(C.z-.100)*iz;vec2 st=sign(rd.xy),c=floor((C.xy+rd.xy*tA)/1.24);
      for(int i=0;i<4+HOLD;i++){vec2 m=(c+.5)*1.24;
        if(hash(c+70.)>.35&&abs(m.x-lane(m.y))>.55&&abs(m.x-lane(m.y+.3))>.5&&abs(m.x-lane(m.y-.3))>.5){
          vec3 o=C-vec3(m,.160);float bb=dot(o,rd),cc=dot(o,o),off=sqrt(max(0.,cc-bb*bb)),t=-bb-sqrt(max(0.,.0100-cc+bb*bb)),aa=max(t0*.0011,1e-4),in0=smoothstep(.1+aa,.1-aa,off)*step(0.,t);
          vec2 pd2=AT(.112)-m;float pr=length(pd2),pad=smoothstep(.138+fp,.138-fp,pr);
          if(in0+pad<=0.)col*=1.-.35*smoothstep(.30,.12,length(p+so*.13-m));
          vec3 cp=metal(vec3(m+pd2,.112),normalize(vec3(pd2/max(pr,1e-4)*smoothstep(.125,.138,pr)*.9,1.)),rd,vec3(.95,.62,.40),.15,pl)*mix(.25,1.,smoothstep(.07,.125,pr));col=mix(col,cp,pad);
          if(in0>0.){vec3 q=o+rd*t,n=normalize(q),r=reflect(rd,n);n=normalize(n+(vec3(vn(q.xy*90.),vn(q.yz*90.+7.),vn(q.zx*90.+3.))-.5)*.10);
            vec3 s=metal(q+vec3(m,.16),n,rd,vec3(.90,.88,.86),.06,pl);s+=vec3(.05,.045,.06)*E*sat(-r.z)*(.4+.6*vn((q.xy+r.xy*.2)*24.));   // it mirrors the die it stands on
            col=mix(col,s*mix(.35,1.,smoothstep(-.06,.02,q.z)),in0);}
          if(in0+pad>.5)break;}
        vec2 tn=((c+max(st,0.))*1.24-C.xy)/(rd.xy+1e-6);if(min(tn.x,tn.y)>tB)break;if(tn.x<tn.y)c.x+=st.x;else c.y+=st.y;}}
    far=1.-exp(-max(0.,t0-1.)*.085);
  }else far=1.;
  float y=max(rd.z,0.);vec3 air=vec3(.030,.012,.018)+vec3(.060,.022,.020)*exp(-y*14.)+vec3(.010,.010,.020)*smoothstep(0.,.5,y);
  col=mix(col,air*E,far);
  // the head of the pulse, as light in the air
  vec3 h=vec3(lane(Q),Q,.03)-C;float along=dot(h,rd),off=length(h-rd*along);
  if(along>0.){col+=vec3(1.,.16,.05)*.0016/(.00012+off*off)*.55;col+=vec3(1.,.82,.7)*.00030/(.00004+off*off)*.5;}
  O=vec4(col,1.)*A;
}`;

/* The Earth at night, lit from behind. */
const SPACE = `
uniform vec3 C,FW,RT,UP;uniform float F;`;
const EARTH = HEAD + SPACE + `
uniform sampler2D tx;uniform vec3 S,G;uniform float GA;
uniform vec3 P0,HD;uniform vec2 JT; // where the request set off and is now; how far the city dims around its path, and how bright that is
uniform vec4 K;             // how high the camera is, that height again as |C|^2-1, how near we are (0 to 1), the way the streets run
uniform vec3 C0,EE,NN;      // the camera measured from the data center, and east and north there
uniform vec2 KA;            // where the request set off, in km from the data center
uniform sampler2D rx,gx;uniform float MP; // roads and the request's path, already drawn; the city's water and how built-up it is; whether there is a real map
const float KM=6371.;
// Without a map, the streets are invented. They are drawn in a plane that bends a little, so that the grid isn't perfect. The route is worked out in the same plane.
vec2 streets(vec2 p){p=rot(K.w)*p;return p+vec2(vn(p*.055+7.)-.5,vn(p*.055+31.)-.5)*3.2;}
// a grid of streets s km apart. Once they are finer than a pixel they fade to their average, so nothing shimmers
float grid(vec2 p,float s,float w,float px){vec2 g=abs(fract(p/s+.5)-.5)*s;float k=min(g.x,g.y),a=smoothstep(w+px,max(0.,w-px),k)*min(1.,w*2./px);return mix(a,min(1.,4.*w/s)*.8,smoothstep(.22,.5,px/s));}
// km to a winding road: where a smooth noise crosses its middle value
float winding(vec2 q,float f,float o){vec2 p=q*f+o;float e=.08,v=vn(p)-.5;vec2 g=vec2(vn(p+vec2(e,0.))-.5-v,vn(p+vec2(0.,e))-.5-v)/e;return abs(v)/max(length(g),.30)/f;}
float road(float k,float w,float px){return smoothstep(w+px,max(0.,w-px),k)*min(1.,w*2./px);}
// a city at night, for a view of tens of kilometres: p and px in km
vec3 town(vec2 p,float px,float land){
  vec2 q=streets(p),ab=-KA;float len=length(ab),one=step(len,110.);
  float ra=length(p),rb=length(p-KA),rs=length(p-KA-ab*sat(dot(p-KA,ab)/max(dot(ab,ab),1e-4)));
  float r=mix(min(ra,rb*1.35),rs,one),big=13.+.20*min(len,110.);
  float den=exp(-pow(r/big,1.35)),patch0=fbm(q*.085+3.),mid=vn(q*.21+50.),fine=vn(q*.62+11.);
  vec3 wd=vec3(0.);for(int i=0;i<3+HOLD;i++){float v=winding(q,i==0?.043:i==1?.036:.024,i==0?61.:i==1?91.:140.);if(i==0)wd.x=v;else if(i==1)wd.y=v;else wd.z=v;}
  float m1=wd.x,m2=wd.y,water=wd.z,mw=min(m1,m2);   // two motorways and a river
  // how built-up it is, from nothing to the middle of town, with no hard edge anywhere
  float built=sat(den*1.35+(patch0-.5)*1.1+(mid-.5)*.45+(fine-.5)*.28+.22*exp(-mw*.8)*den-.10);built*=built*(1.6-.6*built);
  float green=smoothstep(.62,.80,vn(q*.27+17.)*.8+fine*.2);built*=1.-.85*green;                        // parks
  built*=smoothstep(.12,.40+px,water-.30*vn(q*.4+5.))*land;
  vec2 dq=q/5.5+vec2(vn(q*.21),vn(q*.21+9.))*1.1,di=floor(dq);float dh=hash(di+21.);                    // districts, each laid out its own way
  vec2 ql=rot(dh<.45?0.:dh<.75?.62:-.38)*q;
  vec3 amber=vec3(1.,.47,.15),warm=vec3(1.,.70,.38),cool=vec3(.86,.92,1.);
  vec3 lamp=mix(amber,warm,sat(vn(q*.33+70.)*1.5-.35));
  float core=max(exp(-ra*ra/9.),.38*exp(-rb*rb/7.));lamp=mix(lamp,vec3(1.,.86,.68),sat(core));
  float lamps=mix(1.,.15+2.6*pow(vn(ql*23.),2.),smoothstep(.16,.03,px));
  vec3 c=lamp*grid(ql,.42,.014,px)*built*(.15+1.1*pow(hash(floor(ql/.42)+7.),2.))*.80*lamps;           // side streets
  c+=lamp*grid(ql,.14,.009,px)*built*core*.65*lamps;                                                    // tighter in the middle of town
  c+=mix(amber,warm,.35)*grid(q,2.,.026,px)*smoothstep(.02,.55,built)*(.25+1.1*vn(q*2.7)*vn(q*.8+30.)*1.6)*1.25*mix(1.,.5+vn(q*19.),smoothstep(.2,.05,px)); // main roads
  float traffic=.55+.6*vn(vec2(mw*9.,dot(q,vec2(1.3,.7)))),faint=smoothstep(.02,.40,den)*mix(.2,1.,land);
  c+=mix(amber,warm,.5)*(road(m1,.045,px)+road(m2,.036,px)*.7)*1.7*traffic*faint+amber*(.010/(.010+mw*mw))*.13*faint;  // motorways
  vec2 i=floor(q*6.),f=fract(q*6.)-.5-(vec2(hash(i+1.),hash(i+2.))-.5)*.6;float hh=hash(i+33.),sz=max(px*6.,.09);
  c+=mix(warm,cool,step(.6,hash(i+8.)))*step(1.-.20*built-.45*core*built,hh)*exp(-dot(f,f)/(sz*sz)*1.2)*min(1.,.05/(sz*sz))*(1.2+2.*core);  // big buildings
  c+=lamp*built*(.016+.050*den+.13*core);                                                              // light in the haze above it
  return c;
}
// a city with a map: real roads, with the light of the buildings between them
vec3 mapped(vec2 p,float px,vec2 rd,float built,float land){
  vec3 amber=vec3(1.,.50,.17),warm=vec3(1.,.80,.55);
  float away=smoothstep(.10,.50,px);                      // from high up, thin roads fade, so the light of the whole city carries it
  vec3 c=(amber*rd.x+warm*rd.y)*(1.9+3.4*away);
  for(int k=0;k<2+HOLD;k++){float s=k==0?9.:23.;vec2 i=floor(p*s),f=fract(p*s)-.5-(vec2(hash(i+1.),hash(i+2.))-.5)*.7;float z=max(px*s*.8,.10),h=hash(i+33.);
    c+=mix(amber,vec3(.92,.94,1.),step(.72,hash(i+8.)))*step(1.-.55*built,h)*exp(-dot(f,f)/(z*z))*min(1.,.012/(z*z))*land*(k==0?1.1:.7);}
  return c+mix(amber,warm,.3)*built*land*(.020+.075*built)*(1.+7.*away);
}
vec2 ll(vec3 n){return vec2(atan(n.y,n.x)/TAU+.5,.5-asin(clamp(n.z,-1.,1.))/3.14159265);}
float relief(vec3 n){vec2 q=ll(n)*vec2(2.,1.);return fbm(q*60.)*.45+fbm(q*260.)*.40+vn(q*1900.)*.15;}
void main(){
  vec2 uv=(vUv-.5)*R/R.y;
  vec3 rd=normalize(FW*F+RT*uv.x+UP*uv.y);
  float b=dot(C,rd),c=K.y,h=b*b-c;
  vec3 col=vec3(0.);
  float ca=sqrt(max(0.,dot(C,C)-b*b));           // how close the ray passes to the centre
  float sunny=dot(normalize(C+rd*max(0.,-b)),S);
  vec3 air=vec3(.16,.42,1.);
  if(h>0.&&b<0.){
    float t=c/(-b+sqrt(h));vec3 n=C+rd*t;vec2 q=ll(n);   // written this way round so it stays exact close to the ground
    float px=t/(R.y*F)*2048./TAU*1.0/max(.12,dot(n,-rd));
    float lod=clamp(log2(px),0.,5.);
    // the outlines are coarse, so wear the coast a little with noise
    vec2 wob=(vec2(fbm(q*vec2(900.,450.)),fbm(q*vec2(900.,450.)+37.))-.5)*.0022;
    vec4 tx0=textureLod(tx,q+wob,lod);
    float land=max(smoothstep(.38,.62,tx0.r),smoothstep(-.978,-.984,n.z)),near=textureLod(tx,q,max(lod,2.4)).r;
    vec3 g0=C0+rd*t;vec2 km=vec2(dot(g0,EE),dot(g0,NN))*KM;float kpx=t/(R.y*F)*KM/max(.25,dot(n,-rd)); // km from the middle of the trip, and km per pixel
    vec4 rd0=texelFetch(rx,ivec2(gl_FragCoord.xy),0);float inside=0.,mine=0.,soft=0.,deep=1.-smoothstep(0.,.30,near);vec2 gm=vec2(0.);
    if(MP*K.z>0.){
      float in0=smoothstep(0.,.35,K.z),r=length(km),N=float(textureSize(gx,0).x);inside=smoothstep(38.,30.,r)*in0;vec2 mq=vec2(km.x,-km.y);
      gm=textureLod(gx,mq/80.+.5,log2(max(1.,kpx*N/80.))).rg;float e=.5-min(.3,.02/kpx),wide=textureLod(gx,mq/280.+.5,log2(max(1.,kpx*N/280.))).b;
      mine=smoothstep(138.,112.,r)*in0;soft=smoothstep(460.,130.,r)*smoothstep(1.2,.55,kpx)*in0;land=mix(mix(land,1.-smoothstep(.3,.7,wide),mine),1.-smoothstep(e,1.-e,gm.r),inside);
      deep=mix(deep,smoothstep(.55,1.,textureLod(gx,mq/280.+.5,log2(N/280.*5.)).b),mine);}   // away from the shore
    vec3 ex=normalize(cross(vec3(0,0,1),n)),ny=cross(n,ex),rl=vec3(0.);
    for(int i=0;i<3+HOLD;i++){float v=relief(normalize(n+(i==0?vec3(0.):i==1?ex:ny)*.004));if(i==0)rl.x=v;else if(i==1)rl.y=v;else rl.z=v;}
    float flat1=smoothstep(.995,.95,abs(n.z)),r0=mix(.5,rl.x,flat1),gx=(rl.y-rl.x)*flat1,gy=(rl.z-rl.x)*flat1;   // the noise pinches at the poles
    vec3 bn=normalize(n-(ex*gx+ny*gy)*land*1.15);
    float day=dot(n,S);
    float lit=smoothstep(-.02,.34,dot(bn,S))*.8;
    vec3 moon=normalize(C+UP*1.2-RT*1.4);
    float ml=sat(dot(bn,moon));
    float lat=abs(n.z);
    vec3 soil=mix(vec3(.20,.24,.13),vec3(.46,.36,.22),smoothstep(.35,.7,r0+.25*(1.-abs(lat-.4)*3.)));
    soil=mix(soil,vec3(.8,.85,.92),smoothstep(.86,.97,lat+.12*r0-.10*K.z));
    vec3 sea=vec3(.010,.030,.060);
    vec3 alb=mix(sea,soil,land);
    float spec=pow(sat(dot(reflect(rd,n),moon)),7.)*(1.-land);
    float glint=pow(sat(dot(reflect(rd,n),S)),40.)*(1.-land);
    // night: blue moonlight; day: a thin crescent
    col=alb*vec3(.13,.21,.42)*(.05+.60*ml*ml)*(1.+land*.7);
    col+=spec*vec3(.012,.022,.045)*(.7+.6*mix(.48,fbm(q*vec2(300.,150.)),smoothstep(0.,.03,min(q.x,1.-q.x))));
    col+=alb*vec3(1.6,1.35,1.1)*lit+glint*vec3(1.3,.9,.6)*.4*step(0.,day);
    col+=vec3(1.1,.34,.10)*smoothstep(.07,.0,abs(day-.02))*.045;
    // shallow water at the coasts
    col+=vec3(.03,.10,.16)*(1.-land)*smoothstep(.05,.5,near)*(.35+.6*ml)*(1.-.8*K.z);
    float ngt=1.-smoothstep(-.05,.18,day);
    // ground around each data center city
    float gl=textureLod(tx,q,max(lod,1.)).g;
    vec2 gq=q*vec2(1100.,550.),gw=vec2(fbm(gq*3.),fbm(gq*3.+19.))-.5;                       // bent, so the patches have no straight sides
    float sprawl=fbm(gq+gw*2.2),fineG=fbm(gq*9.+gw*7.);
    gl*=smoothstep(.22,.62,sprawl);float townAt=smoothstep(.50,.98,fineG*.72+gl*.72)*mix(.72,.25+1.5*pow(vn(gq*46.),1.6),smoothstep(3.,.8,kpx));
    col+=vec3(1.,.62,.28)*(gl*townAt*2.6+gl*gl*.30)*(.03+.97*land)*ngt*(1.-mix(smoothstep(.10,.92,K.z),max(soft,.8*smoothstep(.5,1.,K.z)),MP));
    if(K.z>0.){if(MP>.5)col=col*(1.-.40*K.z*soft*land)+K.z*mine*(1.-JT.x)*mapped(km,kpx,rd0.rg,gm.g,land)+K.z*(1.-land)*mix(vec3(.004,.012,.024),vec3(-.002,-.004,-.004),deep);
      else col=mix(col,col*.6+town(km,kpx,mix(.55,1.,land))*(1.-JT.x),K.z);}
    // cloud
    vec2 cq=q*vec2(9.,5.)+vec2(T*.002,0.);float cw=fbm(cq+fbm(cq*2.)*1.4);
    float cl=smoothstep(.52,.86,cw)*(.6+.6*fbm(q*vec2(120.,60.)))*smoothstep(0.,.05,min(q.x,1.-q.x)); // the noise doesn't meet itself at the date line
    float cv=cl*.55*smoothstep(.02,.35,length(n-G)+.02)*smoothstep(.03,.6,K.x);
    col=mix(col,vec3(.24,.32,.48)*(.05+.5*ml)+vec3(1.5,1.25,1.05)*lit,cv);
    float fr=pow(1.-sat(dot(n,-rd)),3.2);
    col+=air*fr*(.16+1.5*smoothstep(-.35,.5,day))+vec3(1.,.5,.25)*fr*.6*smoothstep(.25,.0,abs(day))*.6;
    // the request lands
    float pw=t/(R.y*F),gd=length(n-G)/K.x*1.4;
    col+=vec3(1.,.16,.05)*GA*(.0009/(.00016+gd*gd))*.10;
    // its path, dimming what's under it so the red reads
    if(rd0.b>.002){float q=9.*(1./rd0.b-1.);col*=1.-mix(.35,.75,K.z)*exp(-q/22.);
      col+=JT.y*(vec3(1.,.11,.03)*(rd0.a*mix(2.4,5.,K.z)+rd0.b*mix(.42,.85,K.z))+vec3(1.,.70,.55)*pow(rd0.a,4.5)*mix(.5,2.,K.z));}
    float hd=length(n-HD)/pw,sd=length(n-P0)/pw;
    col*=1.-K.z*JT.y*(.80*exp(-hd*hd*.0011)+.55*exp(-sd*sd*.004)*(1.-exp(-hd*hd*.0011)));   // the city dims around it, so the red reads
    hd/=1.+.9*K.z;
    col+=JT.y*(vec3(1.,.16,.05)*(3.2*exp(-hd*hd*.008)+110./(110.+hd*hd)*1.0)+vec3(1.,.8,.7)*exp(-hd*hd*.05)*3.);
    col+=JT.y*vec3(1.,.16,.05)*(exp(-sd*sd*.035)*2.2+40./(40.+sd*sd)*.5);
  }else{
    vec3 a=abs(rd);vec2 s=(a.z>.5?rd.xy/rd.z:a.x>a.y?rd.yz/rd.x+7.:rd.xz/rd.y+13.)*170.;
    float st=hash(s);vec2 sf=fract(s)-.5;
    if(st>.9915)col+=mix(vec3(.7,.8,1.),vec3(1.,.85,.7),hash(s+5.))*smoothstep(.32,.0,length(sf))*pow((st-.9915)*117.,3.)*1.5;
    float o=max(0.,ca-1.);if(b>0.)o=1.;
    col+=air*(exp(-o*26.)*(.10+1.25*smoothstep(-.45,.55,sunny))+exp(-o*90.)*.9*smoothstep(-.3,.6,sunny));
    col+=vec3(1.,.55,.3)*exp(-o*120.)*smoothstep(.25,.9,sunny)*1.2;
  }
  O=vec4(col,1.)*A;
}`;

/* Roads, and the path the request takes, as lines on the globe. They go into a picture of their own, where the brightest wins,
   so lines that cross or join don't add up. Red: amber light. Green: whiter light. Blue: the glow of the path. Alpha: its core. */
const LINE_V = `#version 300 es
precision highp float;layout(location=0) in vec3 a;layout(location=1) in vec3 b;layout(location=2) in vec2 info;
uniform vec3 C0,EE,NN,FW,RT,UP,G;uniform float F,PATH;uniform vec2 R;
flat out vec2 vA;flat out vec2 vB;flat out vec2 vI;flat out float vW;flat out float vK;out vec2 vP;out vec2 vM;out float vH;
void main(){
  vec3 da=a-C0,db=b-C0;float za=dot(da,FW),zb=dot(db,FW),z=min(za,zb);gl_Position=vec4(2.,2.,2.,1.);if(z<1e-5)return;
  vA=vec2(dot(da,RT),dot(da,UP))/za*F*R.y+R*.5;vB=vec2(dot(db,RT),dot(db,UP))/zb*F*R.y+R*.5;vI=info;
  vK=(za+zb)*.5*6371./(F*R.y);                              // km across one pixel
  float w=info.x<.5?.045:info.x<1.5?.028:info.x<2.5?.021:info.x<3.5?.014:info.x<4.5?.008:info.x<5.5?.045:7.5-(info.x-6.)*1.45; // the last are towns, by size
  vW=PATH>.5?max(PATH,.035/vK):w/vK;
  float edge=PATH>.5?vW*14.:max(vW,.5)+1.;vec2 d=vB-vA;float l=length(d);d=l>1e-4?d/l:vec2(1.,0.);
  vec2 s=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vP=(s.x<0.?vA:vB)+(d*s.x+vec2(-d.y,d.x)*s.y)*edge;  // towns have no length, so d is (1, 0) for them
  vec3 o=s.x<0.?a:b;vM=vec2(dot(o,EE),dot(o,NN))*6371.;if(info.x>5.5)vM+=s*edge*vK;vH=dot(o+G,C0+G)-1.;  // above 0, it's on the near side of the globe
  gl_Position=vec4(vP/R*2.-1.,0.,1.);
}`;
const LINE_F = `#version 300 es
precision highp float;flat in vec2 vA;flat in vec2 vB;flat in vec2 vI;flat in float vW;flat in float vK;in vec2 vP;in vec2 vM;in float vH;out vec4 O;
uniform float PATH;uniform vec3 WR;                          // how far the request has got, and how long the lit stretch behind it is, in km
#define sat(x) clamp(x,0.,1.)
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 e=vB-vA,w=vP-vA;float k=clamp(dot(w,e)/max(dot(e,e),1e-6),0.,1.),d=length(w-e*k);
  if(PATH>.5){
    float at=mix(vI.x,vI.y,k),on=smoothstep(WR.x+vK,WR.x-vK,at)*smoothstep(-.0004,.0006,vH)*(.60+.40*exp(-(WR.x-at)/WR.y)),q=d*d/(vW*vW);
    O=vec4(0.,0.,on*9./(9.+q)*smoothstep(14.,9.,sqrt(q)),on*exp(-q));return;
  }
  float kind=vI.x,line=smoothstep(vW+.75,max(0.,vW-.75),d)*min(1.,vW*2.);
  if(kind>5.5){                                             // a town seen from far off: a patch of small lights
    float r=d/vW,m=length(vM),k2=vK<.12?2.6:1.3,z=max(vK*k2*.75,.17);vec2 q=vM*k2,f=fract(q)-.5-(vec2(hash(floor(q)+1.7),hash(floor(q)+9.2))-.5)*.6;
    float lamp=step(1.-.85*exp(-r*r*5.),hash(floor(q)+31.))*exp(-dot(f,f)/(z*z))*(.5+.8*hash(floor(q)+77.));
    float s=mix(lamp*.75+exp(-r*r*7.)*.10,exp(-r*r*9.)*.5,smoothstep(.3,1.1,vK))*smoothstep(27.,36.,m)*smoothstep(140.,115.,m)*smoothstep(1.,.8,r);O=vec4(s,s*.55,0.,0.);return;
  }
  float level=kind>4.5?.62:kind<.5?.95:kind<1.5?.72:kind<2.5?.50:kind<3.5?.34:.22,near=smoothstep(.10,.02,vK);
  float lamps=mix(1.,.35+1.5*vn(vM*19.),near)*(.60+.80*vn(vM*.9+vI.y*40.));   // street lamps, and busier and quieter stretches
  float white=kind<.5?.22:.25+.55*vI.y;
  O=vec4(vec2(1.-white,white)*line*level*lamps*(kind>4.5?smoothstep(32.5,34.,length(vM))*smoothstep(141.,115.,length(vM)):kind<.5?smoothstep(34.,32.5,length(vM)):smoothstep(34.,25.,length(vM))),0.,0.);
}`;

/* One light for every city where Cloudflare lists a data center. */
const CITY_V = `#version 300 es
precision highp float;in vec3 pos;in float rnd;
uniform vec3 C,FW,RT,UP,G;uniform float F,SPREAD,T,NEAR;uniform vec2 R;out float vB;out float vS;
void main(){
  vec3 d=pos*1.001-C;float z=dot(d,FW);
  vec2 q=vec2(dot(d,RT),dot(d,UP))/z*F;q.x*=R.y/R.x;
  float vis=smoothstep(-.02,.14,dot(normalize(C-pos),pos));
  float ang=acos(clamp(dot(pos,G),-1.,1.));
  float on=smoothstep(ang-.05,ang+.05,SPREAD*3.3);
  float front=exp(-pow((SPREAD*3.3-ang)*9.,2.))*step(SPREAD,.995);
  vB=vis*(on*(.55+.45*rnd)+front*2.)*(.9+.1*sin(T*2.+rnd*40.))*(1.-NEAR);vS=z>0.?1.:0.;
  gl_Position=vec4(q*2.,0.,1.);
  gl_PointSize=vB*vS>.001?clamp(R.y*.030/z,5.,R.y*.05)*(1.+front):0.;
}`;
const CITY_F = `#version 300 es
precision highp float;in float vB;in float vS;out vec4 O;uniform float A;
void main(){float d=length(gl_PointCoord-.5)*2.;float g=exp(-d*d*42.)*3.2+exp(-d*d*7.)*.22;g*=smoothstep(1.,.7,d);O=vec4(vec3(1.,.78,.52)*g*vB*vS*A,0.);}`;

/* An aisle between racks, with a floor polished enough to see them in. */
const AISLE = HEAD + `
uniform vec3 C;uniform vec3 V;uniform vec4 Q;uniform vec2 HL;uniform vec3 HC;
const float WX=1.18,TOP=2.75,END=39.;
float box(vec2 p,vec2 b,float fp){vec2 d=abs(p)-b;float s=max(d.x,d.y);return smoothstep(fp,-fp,s);}
float gFar=0.;                                       // 0 close by, 1 where the lamps' spacing is too fine to see
float strips(float z){return .5+.5*cos((z/1.8)*TAU)*(1.-gFar);}
// the end of the aisle: a wall with two glass doors and light behind them
vec3 endWall(vec2 p,float fp){
  vec3 c=vec3(.020,.030,.030)*(.6+.5*smoothstep(0.,TOP,p.y));c*=1.-.35*smoothstep(.012+fp,.0,abs(fract(p.x/.59)-.5)*-.59+.295);
  vec2 q=abs(p-vec2(0.,1.06))-vec2(.80,1.06);float d=max(q.x,q.y);
  if(d<0.){
    c=vec3(.012,.016,.016);float x=abs(p.x);
    vec2 g=abs(vec2(x-.40,p.y-1.08))-vec2(.315,.93);float pane=smoothstep(fp,-fp,max(g.x,g.y));
    float bar=smoothstep(.012+fp,.012,abs(p.y-.98)-.02);
    c+=vec3(.42,.92,.78)*pane*(1.-bar*.9)*(.30+.50*smoothstep(0.,2.1,p.y)+.25*smoothstep(.3,.0,abs(p.y-1.7)));
    c+=vec3(.5,.6,.6)*.25*smoothstep(.010+fp,.0,abs(x-.12))*step(abs(p.y-1.05),.16);
  }
  vec2 s=abs(p-vec2(0.,2.36))-vec2(.20,.065);c+=vec3(.05,1.,.40)*1.1*smoothstep(fp,-fp,max(s.x,s.y));
  return c;
}
vec3 rack(float sd,float z,float y,float fp,float grz){
  float i=floor(z/.8),f=z-i*.8;vec3 c=vec3(0.);
  float top=smoothstep(1.4,2.35,y);
  float amb=(.30+1.5*pow(sat(y/2.35),1.5))*(.45+.55*strips(z));
  vec3 metal=vec3(.34,.40,.42);
  if(y>2.28){                                       // cables along the top of the racks
    float k=floor((y-2.28)/.035),w=sin(z*1.7+k*2.)*.012,cy=fract((y-2.28+w)/.035)-.5;
    float sh=sqrt(sat(1.-cy*cy*4.));vec3 cc=hash(vec2(k,sd+4.))>.72?vec3(.9,.75,.1):hash(vec2(k,sd+9.))>.5?vec3(.05,.35,.75):vec3(.10,.55,.30);
    return y>2.52?vec3(.006,.009,.010):cc*sh*.10*(.4+strips(z));
  }
  float post=max(smoothstep(.035+fp,.030,f),smoothstep(.765-fp,.770,f));
  float U=.0585,u=floor(y/U),v=y-u*U;float h=hash(vec2(i*3.+sd*57.,u)),h2=hash(vec2(i+sd*31.,floor(u/2.)));
  float w=f-.4;
  c=metal*amb*.085*mix(1.,.45+1.1*hash(vec2(i,u+sd*9.)),sat(1.6-fp*22.));
  c*=mix(.9,smoothstep(0.,.006+fp,v)*smoothstep(U,U-.004-fp,v),sat(1.6-fp*22.));
  float det=sat(1.7-fp*140.);
  if(h<.34){                                        // vents
    vec2 g=fract(vec2(f*95.+floor(y*95.)*.5,y*95.))-.5;c*=mix(.62,smoothstep(.20,.36,length(g)),det)*1.25;
  }else if(h<.68){                                  // drives
    float k=floor(f/.062),q=f-k*.062;c*=.65+.7*smoothstep(.003+fp,.006+fp,abs(q-.031)-.024+.004);
    c+=metal*amb*.10*box(vec2(q-.031,v-.029),vec2(.013,.018),fp)*det;
  }else if(h<.84){                                  // a switch, ports in two rows
    vec2 g=vec2(fract(f/.031)-.5,fract(v/.026)-.5);c*=1.-.85*box(g,vec2(.34,.30),fp*30.)*det;
  }else c*=.35;
  c+=metal*amb*.06*smoothstep(U-.012,U,v)*det;
  // status lights
  float n=h<.34?13.:h<.68?13.:26.;float k=floor(f/.8*n),lx=(f/.8*n-k-.5)*.8/n;
  float lh=hash(vec2(i*29.+k+sd*400.,u));
  float blink=hash(vec2(floor(T*(2.+9.*lh)+lh*40.),k+u*31.+i*7.));
  float on=step(h<.34?.94:h<.68?.60:.50,lh)*step(.25,blink)*step(h,.84)*step(.38,h2);
  float sz=.0042+fp*.55,ld=length(vec2(lx,v-U*.76));
  float br=min(1.,.0055*.0055*2.2/(sz*sz));
  vec3 lc=lh>.965?vec3(1.,.35,.05):lh>.90?vec3(.10,.35,1.):vec3(.06,1.,.32);
  float hl=HL.y*step(.5,sd)*step(abs(i-HL.x),.5);
  on=max(on,hl*step(.3,hash(vec2(floor(T*24.)+k,u*3.))));
  lc=mix(lc,HC,hl);
  c*=1.-post*.5;c+=metal*amb*.16*post*(.5+.5*smoothstep(.02,.0,abs(f-.03)));
  c+=lc*on*(exp(-ld*ld/(sz*sz))*7.*br+exp(-ld*150.)*.10)*(1.-post);
  c+=HC*hl*(.05+.10*hash(vec2(u,floor(T*18.))));
  return c;
}
// what a ray sees once it has left the floor
vec3 room(vec3 p,vec3 rd,float fp0,out float t){
  float tx=(rd.x>0.?WX-p.x:-WX-p.x)/(abs(rd.x)<1e-4?1e-4*(rd.x<0.?-1.:1.):rd.x);
  float ty=rd.y>0.?(TOP-p.y)/rd.y:1e5;
  vec3 c;float te=rd.z>0.?(END-p.z)/rd.z:1e5;gFar=smoothstep(7.,20.,min(min(tx,ty),te));
  if(te<min(tx,ty)){t=te;vec3 h=p+rd*t;return endWall(h.xy,fp0*t*1.2);}
  if(tx<ty){t=tx;vec3 h=p+rd*t;float fp=fp0*t/max(.10,abs(rd.x));c=rack(rd.x>0.?1.:0.,h.z,h.y,fp*.55,0.);}
  else{t=ty;vec3 h=p+rd*t;float z=mod(h.z,1.8)-.9;
    float fz=fp0*t/max(.04,rd.y),bar=smoothstep(.10,.07,abs(h.x))*mix(smoothstep(.66,.62,abs(z)),.70,smoothstep(.35,1.3,fz));
    c=vec3(.75,1.,.92)*bar*5.+vec3(.010,.014,.015)*mix(.5+.5*step(.03,abs(fract(h.x*1.6)-.5)),1.,gFar);}
  return c;
}
void main(){
  vec2 uv=(vUv-.5)*R/min(R.y,R.x*1.25);uv=rot(V.z)*uv;
  vec3 rd=normalize(vec3(uv.x,uv.y,.86));
  float cp=cos(V.y),sp=sin(V.y);rd.yz=vec2(rd.y*cp+rd.z*sp,rd.z*cp-rd.y*sp);
  float cy=cos(V.x),sy=sin(V.x);rd.xz=vec2(rd.x*cy+rd.z*sy,rd.z*cy-rd.x*sy);
  float fp0=1.1/min(R.y,R.x*1.25);
  float t;vec3 col;
  float tf=rd.y<0.?-C.y/rd.y:1e5,tw=(rd.x>0.?WX-C.x:-WX-C.x)/(abs(rd.x)<1e-4?1e-4*(rd.x<0.?-1.:1.):rd.x);
  if(tf<tw&&C.z+rd.z*tf<END){
    t=tf;vec3 h=C+rd*t;vec2 g=h.xz/.6;vec2 gi=floor(g),gf=fract(g);
    float fp=fp0*t/max(.06,-rd.y);
    float seam=mix(smoothstep(.0,.012+fp,min(min(gf.x,1.-gf.x),min(gf.y,1.-gf.y))),.93,smoothstep(.12,.5,fp));
    float perf=mix(step(.72,hash(gi+3.)),.28,smoothstep(.15,.6,fp));vec2 pf=fract(h.xz*42.)-.5;float ho=mix(.8,smoothstep(.16,.30,length(pf)),sat(1.6-fp*60.));
    float gr=.8+.4*vn(h.xz*60.)*sat(1.5-fp*40.);
    float t2;vec3 rr=normalize(vec3(rd.x+(vn(h.xz*2.2)-.5)*.010,-rd.y+(vn(h.xz*2.2+9.)-.5)*.010,rd.z));
    vec3 rf=room(h,rr,fp0*2.2,t2);gFar=smoothstep(7.,20.,t);
    float fr=.16+.84*pow(1.-sat(-rd.y),4.);
    col=vec3(.018,.024,.026)*gr*(.5+.5*strips(h.z))+rf*fr*.85*seam*mix(1.,ho*.75,perf);
    col*=mix(.35,1.,seam);
    t+=0.;
  }else col=room(C,rd,fp0,t);
  // haze, brighter under each lamp
  float ez=C.z+rd.z*t*.5;gFar=smoothstep(4.,13.,t);   // haze is lit evenly once you look through enough of it
  float fog=1.-exp(-min(t,17.)*.060);
  vec3 air=vec3(.020,.075,.060)*(.55+.45*strips(ez))*(1.2+rd.y*1.4);
  col=mix(col,air,fog);
  // the request
  vec3 pc=Q.w>0.?HC:vec3(1.,.14,.04);
  vec3 d=Q.xyz-C;float al=dot(d,rd),of=length(d-rd*al);
  if(al>0.&&al<t+.4){col+=pc*.0060/(.0009+of*of)*.30+vec3(1.)*.0010/(.00022+of*of)*.30;}
  if(tf<tw&&C.z+rd.z*tf<END){vec3 h=C+rd*tf;float q=length(h-Q.xyz);col+=pc*.030/(.05+q*q);
    vec3 dm=vec3(Q.x,-Q.y,Q.z)-C;float a2=dot(dm,rd),o2=length(dm-rd*a2);if(a2>0.)col+=pc*.0040/(.0040+o2*o2)*.20;}
  else{vec3 h=C+rd*t;float q=length(h-Q.xyz);col+=pc*.022/(.06+q*q)*(.4+.6*hash(floor(h.yz*vec2(17.,60.))));}
  O=vec4(col,1.)*A;
}`;

/* Bloom, depth of field, film response. */
const DOWN = `#version 300 es
precision highp float;in vec2 vUv;out vec4 O;uniform sampler2D tx;uniform vec2 H;
void main(){vec3 c=texture(tx,vUv).rgb*4.;c+=texture(tx,vUv-H).rgb+texture(tx,vUv+H).rgb+texture(tx,vUv+vec2(H.x,-H.y)).rgb+texture(tx,vUv-vec2(H.x,-H.y)).rgb;O=vec4(min(c/8.,vec3(60.)),1.);}`;
const UP = `#version 300 es
precision highp float;in vec2 vUv;out vec4 O;uniform sampler2D tx;uniform vec2 H;uniform float W;
void main(){vec3 c=texture(tx,vUv+vec2(-H.x*2.,0)).rgb+texture(tx,vUv+vec2(H.x*2.,0)).rgb+texture(tx,vUv+vec2(0,-H.y*2.)).rgb+texture(tx,vUv+vec2(0,H.y*2.)).rgb;
c+=2.*(texture(tx,vUv+vec2(-H.x,H.y)).rgb+texture(tx,vUv+H).rgb+texture(tx,vUv+vec2(H.x,-H.y)).rgb+texture(tx,vUv-H).rgb);O=vec4(c/12.*W,W);}`;
const FINAL = `#version 300 es
precision highp float;in vec2 vUv;out vec4 O;
uniform sampler2D tx,b0,b1;uniform vec2 R;uniform float T,BL,TN,CA,GR,VG;uniform vec3 DF,FC;uniform vec2 SC;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 c=vUv-.5;float r2=dot(c,c);
  vec2 o=c*r2*CA;
  vec3 col=vec3(texture(tx,vUv-o).r,texture(tx,vUv).g,texture(tx,vUv+o).b);
  vec3 bl=texture(b1,vUv).rgb;
  // macro lens: sharp along one band of the picture, soft away from it
  if(DF.x>0.){float k=clamp(abs(vUv.y-DF.y)/DF.z-.35,0.,1.);k=smoothstep(0.,1.,k)*DF.x;
    vec3 s=texture(b0,vUv).rgb;col=mix(col,s,clamp(k*2.,0.,1.));}
  col=mix(col,bl,BL);
  col+=FC;
  float tall=step(R.x,R.y);   // on a phone the words sit higher and run the full width
  col*=1.-min(.96,SC.x*smoothstep(mix(.62,.52,tall),mix(.08,.26,tall),vUv.y)*mix(smoothstep(1.05,.10,vUv.x),1.,tall)+SC.y*(smoothstep(.30,0.,vUv.y)*.45+smoothstep(.86,1.,vUv.y)*.8));
  col*=1.-VG*smoothstep(.12,.62,r2);
  col=mix(clamp(col,0.,1.),aces(col*.92),TN);
  col=mix(col*12.92,1.055*pow(max(col,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,col));
  float g=h(vUv*R+fract(T*7.3)*91.)-.5;
  col+=g*GR*(1.-.6*dot(col,vec3(.33)));
  O=vec4(col,1.);
}`;

/* ---------- helpers ---------- */
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  mix: (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
// The middle of the fiber the light runs in, as in CABLE: 0 is the red one, for the way out, and 1 the blue one, for the way home.
const fiberAt = (i, x) => {
  const s = smooth(seg(x, 6.3, 12.8)), a = 5.06 - i * 0.69813, e = [0.235 * Math.cos(a), 0.235 * Math.sin(a)], w = Math.sin(x * 0.5 + i * 2.4), k = 1 + 2.3 * s, b = 0.35 * s * w;
  return [0.20 * Math.sin(x * 0.23) + 0.05 * Math.sin(x * 0.61 + 2) + k * (e[0] - b * e[1]) + s * (0.07 * w - 0.12 * s), 0.24 * Math.sin(x * 0.17 + 1) + k * (e[1] + b * e[0]) + s * (0.05 - 0.10 * w * w)];
};
const onSphere = (lat, lon) => {
  const a = (lat * Math.PI) / 180, o = (lon * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)];
};
// the part of a great circle from a to b, k of the way along
function along(a, b, k) {
  const w = Math.acos(clamp(v3.dot(a, b), -1, 1)); if (w < 1e-6 || w > 3.13) return k < 0.5 ? a : b;
  return v3.add(v3.mul(a, Math.sin((1 - k) * w) / Math.sin(w)), v3.mul(b, Math.sin(k * w) / Math.sin(w)));
}
const RED = [1, 0.10, 0.03], GREEN = [0.05, 1, 0.36], BLUE = [0.06, 0.22, 1], BLUE_LIGHT = [0.10, 0.34, 1];

/* ---------- the renderer ---------- */
export function createFilm(canvas) {
  const want = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" };
  let gl = canvas.getContext("webgl2", { ...want, failIfMajorPerformanceCaveat: true });
  const soft = !gl; // no graphics chip: fine for a few stills, far too slow for a film
  if (soft) gl = canvas.getContext("webgl2", want);
  if (!gl) return null;
  const HALF = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
  const PAR = gl.getExtension("KHR_parallel_shader_compile");
  gl.getExtension("OES_texture_float_linear");

  /* programs: started together, checked later, so compiling never blocks the page */
  const sources = { page: [VERT, PAGE], down: [VERT, DOWN], up: [VERT, UP], final: [VERT, FINAL], chip: [VERT, CHIP], room: [VERT, HEAD + ROOM], street: [VERT, HEAD + STREET], glass: [VERT, HEAD + CABLE], lens: [VERT, HEAD + LENS], earth: [VERT, EARTH], line: [LINE_V, LINE_F], city: [CITY_V, CITY_F], aisle: [VERT, AISLE] };
  const prog = {};
  function begin(name) {
    const p = gl.createProgram();
    const sh = sources[name].map((src, i) => {
      const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s;
    });
    if (name === "city") { gl.bindAttribLocation(p, 0, "pos"); gl.bindAttribLocation(p, 1, "rnd"); }
    gl.linkProgram(p);
    prog[name] = { p, sh, ok: null, at: {} };
  }
  function ready(name) {
    const o = prog[name];
    if (!o) return false;
    if (o.ok === null) {
      if (PAR && !gl.getProgramParameter(o.p, PAR.COMPLETION_STATUS_KHR)) return false;
      o.ok = gl.getProgramParameter(o.p, gl.LINK_STATUS);
      if (!o.ok && !gl.isContextLost()) console.warn("film: " + name, o.sh.map((s) => gl.getShaderInfoLog(s)).join("\n"), gl.getProgramInfoLog(o.p));
    }
    return o.ok;
  }
  for (const n of ["page", "down", "up", "final"]) begin(n);
  function warm() { for (const n in sources) if (!prog[n]) begin(n); }
  // How far the film can run for now: up to the first scene whose shader is still compiling.
  const needs = [["chip", 1.54], ["room", AT.room - 0.1], ["street", AT.street - 0.02], ["glass", AT.glass - 0.03], ["lens", AT.glass - 0.03], ["earth", AT.globe - 0.06], ["line", AT.globe - 0.06], ["city", AT.globe - 0.06], ["aisle", AT.hall]];
  const settled = (n) => prog[n] && (ready(n) || prog[n].ok === false);
  function reach() { for (const [n, at] of needs) if (!settled(n)) return at - 0.02; return LENGTH; }
  const broken = () => Object.values(prog).some((o) => o.ok === false);

  const F1 = new Set(["NEAR", "T", "A", "Y", "X", "Q", "E", "F", "GA", "SPREAD", "W", "MP", "PATH", "BL", "TN", "CA", "GR", "VG"]);
  function use(name, values) {
    const o = prog[name]; gl.useProgram(o.p);
    for (const k in values) {
      if (!(k in o.at)) o.at[k] = gl.getUniformLocation(o.p, k);
      const at = o.at[k], v = values[k]; if (at === null) continue;
      if (v && v.unit !== undefined) { gl.activeTexture(gl.TEXTURE0 + v.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(at, v.unit); }
      else if (typeof v === "number" || F1.has(k) && !Array.isArray(v)) gl.uniform1f(at, v);
      else if (v.length === 2) gl.uniform2f(at, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(at, v[0], v[1], v[2]);
      else gl.uniform4f(at, v[0], v[1], v[2], v[3]);
    }
  }
  const empty = gl.createVertexArray();
  const tri = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  /* textures and targets */
  function texture(filter, mips) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    return t;
  }
  const blank = (t, v) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(v)); gl.generateMipmap(gl.TEXTURE_2D); };
  const text = { name: texture(gl.LINEAR, true), time: texture(gl.LINEAR, true) }, map = texture(gl.LINEAR, true);
  gl.bindTexture(gl.TEXTURE_2D, map); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  for (const t of [text.name, text.time, map]) blank(t, [0, 0, 0, 255]);
  const screen = texture(gl.LINEAR); blank(screen, [255, 255, 255, 255]);
  function setText(which, source) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.bindTexture(gl.TEXTURE_2D, text[which]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D);
  }
  // What the loupe sees. With x and y, only that part of the picture is replaced.
  function setScreen(source, x, y) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.bindTexture(gl.TEXTURE_2D, screen);
    if (x === undefined) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source); else gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }
  function setMap(source) { gl.bindTexture(gl.TEXTURE_2D, map); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D); }

  let cityCount = 0; const cityVAO = gl.createVertexArray(), cityBuf = gl.createBuffer();
  function setCities(list) {
    const d = new Float32Array(list.length * 4);
    list.forEach((c, i) => { d.set(onSphere(c.la, c.lo), i * 4); d[i * 4 + 3] = hash(i, 77); });
    gl.bindVertexArray(cityVAO); gl.bindBuffer(gl.ARRAY_BUFFER, cityBuf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null); cityCount = list.length;
  }

  /* lines on the globe: the roads of one city, and the request's path */
  function lines() {
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([at, n, from]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, 32, from); gl.vertexAttribDivisor(at, 1); });
    gl.bindVertexArray(null);
    return { n: 0, set(d) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); this.n = d.length / 8; }, draw() { if (this.n) { gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); } } };
  }
  const roads = lines(), path = lines(), land = texture(gl.LINEAR, true); blank(land, [0, 0, 0, 255]);
  // A city's map: its roads as [x, y, x, y, kind, own number] in km from the middle, a picture of its water, and a way to find a route.
  // One that arrives while the globe is already coming down waits, so that nothing changes in view.
  let city = null, coming, cables = null, laid;
  function setCity(m) { coming = m; }
  // For a trip too long for a city's map: the way there along real cables, as points on a globe of radius 1.
  function setWay(w) { laid = w; }
  const isFar = (p, q) => apart(onSphere(p.la, p.lo), onSphere(q.la, q.lo)) >= NEAR_KM;
  function arrive() {
    if (laid !== undefined) { cables = laid; laid = undefined; trip = null; }
    if (coming === undefined) return;
    city = coming; coming = undefined; trip = null; if (!city) return;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.bindTexture(gl.TEXTURE_2D, land); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, city.ground); gl.generateMipmap(gl.TEXTURE_2D);
    const s = city.segments, d = new Float32Array((s.length / 6) * 8), o = ground(goal); for (let i = 0, j = 0; i < s.length; i += 6, j += 8) { d.set(o.off(s[i], s[i + 1]), j); d.set(o.off(s[i + 2], s[i + 3]), j + 3); d[j + 6] = s[i + 4]; d[j + 7] = s[i + 5]; }
    roads.set(d);
  }

  let W = 0, H = 0, PW = 1, PH = 1, chain = [], macro0 = null, traced = null;
  const LEVELS = 6;
  function target(w, h, mips) {
    const tex = texture(gl.LINEAR, mips); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (HALF) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }
  // w,h: size drawn at. pw,ph: the page's size in device pixels.
  function resize(w, h, pw, ph) {
    PW = pw; PH = ph; w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (w === W && h === H) return;
    W = w; H = h; canvas.width = w; canvas.height = h;
    for (const c of [...chain, macro0, traced]) if (c) { gl.deleteTexture(c.tex); gl.deleteFramebuffer(c.fb); }
    traced = null;
    chain = [target(w, h)]; macro0 = target(Math.round(w * 0.74), Math.round(h * 0.74), true); // mostly out of focus, so it can be drawn smaller
    for (let i = 1; i <= LEVELS; i++) chain.push(target(Math.max(2, w >> i), Math.max(2, h >> i)));
  }

  /* where the request is going, and the letter to dive into */
  let goal = { la: 43.7, lo: -79.6 }, home = goal, dot = [0, 0, 10];
  // from: roughly where the visitor is. Without it, the globe opens over the data center itself,
  // and if the data center isn't on the map, it stays over the visitor.
  function setGoal(la, lo, from) { goal = { la, lo }; home = from || { la: null, lo: null }; trip = null; city = cables = null; coming = laid = undefined; roads.n = 0; }
  function setDot(x, y, half = 10) { dot = [x, y, half]; }

  /* ---------- the Earth's camera ---------- */
  // The same noise as in the shaders, so the route here follows the streets drawn there.
  function vn(x, y) { const i = Math.floor(x), j = Math.floor(y), a = smooth(x - i), b = smooth(y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); }
  const KM = 6371, NEAR_KM = 110;
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * KM; // near enough, for short distances
  let trip = null;
  // A flat map centred on p. off: how far a point on it, in km east and north, is from p. flat: the other way round.
  function ground(p) {
    const o = Array.isArray(p) ? p : onSphere(p.la, p.lo), E = v3.norm(v3.cross([0, 0, 1], o)), N = v3.cross(o, E);
    const off = (x, y) => { x /= KM; y /= KM; const d = x * x + y * y, h = -d / (1 + Math.sqrt(Math.max(0, 1 - d))); return [E[0] * x + N[0] * y + o[0] * h, E[1] * x + N[1] * y + o[1] * h, E[2] * x + N[2] * y + o[2] * h]; };
    return { o, E, N, off, lift: ([x, y]) => v3.norm(v3.add(o, off(x, y))), flat: (q) => { const d = v3.add(q, v3.mul(o, -1)); return [v3.dot(d, E) * KM, v3.dot(d, N) * KM]; } };
  }
  const long = (w) => w.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - w[i - 1][0], p[1] - w[i - 1][1]) : 0), 0);
  // The way through the city, in km from the data center. The start is only known to about 10 km, so it moves to the nearest road.
  function streetsTo(from, seed) {
    const near = Math.hypot(...from) < 3.2, turn = 0.15 + 0.35 * hash(seed, 5);
    if (city) {
      if (!near) { const w = city.route(from); return Math.hypot(w[0][0] - from[0], w[0][1] - from[1]) > Math.max(10, 0.15 * Math.hypot(...from)) ? [from, ...w] : w; }
      // On top of the data center, begin a few streets away instead, so there is a trip to see: wherever the roads lead there most directly.
      let best = null, least = Infinity;
      for (let i = 0; i < 12; i++) { const h = (hash(seed, 3) + i / 12) * 2 * Math.PI, at = [4.6 * Math.sin(h), 4.6 * Math.cos(h)], w = city.route(at), l = long(w) + 4 * Math.hypot(w[0][0] - at[0], w[0][1] - at[1]) + 4 * Math.abs(Math.hypot(...w[0]) - 4.6); if (l < least) { least = l; best = w; } }
      return best;
    }
    if (near) { const w = 0.5 + 1.2 * hash(seed, 3); from = [4.6 * Math.sin(w), 4.6 * Math.cos(w)]; }
    const bend = ([x, y]) => { const c = Math.cos(turn), s = Math.sin(turn), p = [x * c - y * s, x * s + y * c]; return [p[0] + (vn(p[0] * 0.055 + 7, p[1] * 0.055 + 7) - 0.5) * 3.2, p[1] + (vn(p[0] * 0.055 + 31, p[1] * 0.055 + 31) - 0.5) * 3.2]; };
    // from the plane of the streets back to the map, by trying and correcting
    const unbend = ([x, y]) => { const c = Math.cos(turn), s = Math.sin(turn); let p = [x, y]; for (let i = 0; i < 6; i++) p = [x - (vn(p[0] * 0.055 + 7, p[1] * 0.055 + 7) - 0.5) * 3.2, y - (vn(p[0] * 0.055 + 31, p[1] * 0.055 + 31) - 0.5) * 3.2]; return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]; };
    // along the main roads, which are 2 km apart: out of one end's street, across, along, across again, into the other's
    const p = bend(from), q = bend([0, 0]), snap = (x) => Math.round(x / 2) * 2, k = 0.35 + 0.3 * hash(seed, 9);
    let way;
    if (Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1])) { const y0 = snap(p[1]), x1 = snap(lerp(p[0], q[0], k)), y1 = snap(q[1]); way = [p, [p[0], y0], [x1, y0], [x1, y1], [q[0], y1], q]; }
    else { const x0 = snap(p[0]), y1 = snap(lerp(p[1], q[1], k)), x1 = snap(q[0]); way = [p, [x0, p[1]], [x0, y1], [x1, y1], [x1, q[1]], q]; }
    const out = [from]; way.forEach((b, i) => { if (!i) return; const a = way[i - 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let j = 1; j <= n; j++) out.push(unbend([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n)])); });
    return out;
  }
  // Everything about the trip that doesn't change while the camera moves.
  function plan() {
    const known = goal.la != null, begun = home.la != null, seed = Math.round(goal.la * 7 + goal.lo * 3) || 1;
    const b = known ? onSphere(goal.la, goal.lo) : begun ? onSphere(home.la, home.lo) : onSphere(15, 0), at = ground(b);
    let a = begun ? onSphere(home.la, home.lo) : b, way = [b];
    const near = known && begun && apart(a, b) < NEAR_KM;
    if (near) { way = streetsTo(at.flat(a), seed).map(at.lift); a = way[0]; }
    else if (known && begun && cables) way = cables;
    else if (known && begun) { const n = 96; way = Array.from({ length: n + 1 }, (_, i) => v3.norm(along(a, b, i / n))); }
    const S = [0]; for (let i = 1; i < way.length; i++) S.push(S[i - 1] + apart(way[i], way[i - 1]));
    const sum = S[S.length - 1], moved = sum > 0.4;
    const d = new Float32Array(Math.max(0, way.length - 1) * 8); for (let i = 1; i < way.length; i++) { d.set(v3.add(way[i - 1], v3.mul(b, -1)), i * 8 - 8); d.set(v3.add(way[i], v3.mul(b, -1)), i * 8 - 5); d[i * 8 - 2] = S[i - 1]; d[i * 8 - 1] = S[i]; }
    path.set(d);
    const spot = (s) => { let lo = 0, hi = way.length - 1; if (!hi) return way[0]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } return v3.norm(v3.mix(way[lo], way[hi], clamp((s - S[lo]) / Math.max(1e-6, S[hi] - S[lo])))); };
    // the middle of the path, and how wide and tall it is from there
    const far = Math.max(2 * Math.asin(clamp(apart(a, b) / KM / 2)), (0.75 * sum) / KM), o = ground(moved && far < 3.1 ? v3.norm(v3.add(a, b)) : a), box = [1e9, -1e9, 1e9, -1e9];
    for (const p of way) { const q = o.flat(p); box[0] = Math.min(box[0], q[0]); box[1] = Math.max(box[1], q[0]); box[2] = Math.min(box[2], q[1]); box[3] = Math.max(box[3], q[1]); }
    trip = { known, begun, a, b, far, moved, near, at, sum, spot, mid: far > 1 ? o.o : o.lift([(box[0] + box[1]) / 2, (box[2] + box[3]) / 2]), wide: (box[1] - box[0]) / KM, tall: (box[3] - box[2]) / KM, turn: 0.15 + 0.35 * hash(seed, 5) };
  }
  // It opens on the whole Earth, comes down over where the request set off to a height that suits the length of the
  // trip, waits while the request travels, and drops onto the data center that answered. It never climbs back up.
  // When the data center isn't in the list, it still comes down to where the request set off, and stays there.
  function earthCamera(u) {
    if (!trip) plan();
    const e = u - AT.globe, { known, begun, a, b, far, moved, mid, at } = trip, tall = clamp((H / W) * 0.9, 1, 1.35);
    // the height from which the trip fills about half the width, or a third of the height, whichever is higher
    const F = 1.55 * Math.min(1, (W / H) * 1.25), dx = trip.wide, dy = trip.tall;
    const TOP = 1.95 * tall, low = far > 1 ? TOP : clamp(Math.max((dx * F) / (0.66 * (W / H)), (dy * F) / 0.46), moved ? 0.0016 : 0.005, TOP), end = AT.hall - AT.globe;
    const down = known || begun ? smooth(seg(e, 0.50, 1.42)) : 0, run = moved && known ? inOut(seg(e, 1.40, LANDS)) : known ? 1 : 0, dive = known ? seg(e, end - 0.4, end) : 0;
    const alt = Math.exp(lerp(Math.log(TOP * (1.14 - 0.14 * seg(e, 0, 0.8))), Math.log(low), down) + Math.log(0.0011 / low) * dive ** 1.8);
    // what the camera is over: the start, then the middle of the trip, then the data center
    const long = smooth(clamp((far - 1) / 1.2)), on = trip.sum * lerp(0.22, 0.78, run), spread = trip.sum * 0.12; // on a long trip it follows along, and keeps off the poles
    const way = v3.norm(v3.mix(mid, long ? v3.norm(v3.add(v3.add(trip.spot(on - spread), trip.spot(on)), trip.spot(on + spread))) : mid, long));
    const over = v3.norm(v3.mix(v3.mix(a, v3.norm([way[0], way[1], way[2] * (1 - 0.5 * long)]), smooth(seg(e, 0.85, 1.42))), b, known ? smooth(seg(e, LANDS + 0.12, end - 0.14)) : 0));
    const e1 = v3.norm(v3.cross([0, 0, 1], over)), n1 = v3.cross(over, e1), high = smooth(clamp((Math.log(alt) - Math.log(0.12)) / (Math.log(1.6) - Math.log(0.12))));
    // Close up it looks north from a little south, which keeps the city above the words. From far away it leans toward the
    // equator instead, from either side, so there are cities in view rather than a pole.
    const tilt = Math.tan(0.09 + 0.51 * Math.asin(clamp(over[2], -1, 1)));
    const lean = lerp(0.5, tilt, high) * (1 - Math.exp(-1.9 * alt)) * (1 - 0.3 * down) * (1 - 0.85 * dive), side = 0.16 * alt * (1 - high) * Math.sin(e * 0.9 + 0.4) + 0.17 * high;
    const C1 = v3.norm(v3.add(over, v3.add(v3.mul(n1, -lean), v3.mul(e1, side)))), C = v3.mul(C1, 1 + alt);
    const aim = v3.add(over, v3.mul(n1, -0.15 * Math.min(alt, 1.2) * (1 - high * (1 - down)) * (1 - dive))), look = v3.mul(aim, 1 - smooth(clamp(Math.log(alt / 0.5) / Math.log(3.8))) ** 1.5 * (1 - down)); // from far enough up, it looks at the whole globe
    const FW = v3.norm(v3.add(look, v3.mul(C, -1))), RT = v3.norm(v3.cross(FW, v3.norm(v3.mix(n1, v3.norm(C), 0.25 * high)))), UP = v3.cross(RT, FW);
    const S = v3.norm(v3.add(v3.add(v3.mul(RT, -0.74), v3.mul(UP, 0.42)), v3.mul(FW, 0.72)));
    const s = trip.sum * run, P = trip.spot(s); // the head of the light
    const close = 1 - smooth(clamp((Math.log(alt) - Math.log(0.05)) / (Math.log(0.30) - Math.log(0.05))));
    return { C, FW, RT, UP, S, F, g: b, v: a, P, alt, close, dive, JT: [trip.near ? 0.5 * smooth(clamp(run * 10)) : 0, smooth(begun ? seg(e, 0, 0.2) : known ? seg(e, LANDS - 0.1, LANDS + 0.06) : 0) * (1 - 0.7 * dive)],
      K: [alt, alt * (2 + alt), close, trip.turn], C0: v3.add(C, v3.mul(at.o, -1)), EE: at.E, NN: at.N, KA: at.flat(a), WR: [s, Math.max(trip.sum * 0.25, 0.5), 0] };
  }
  // where the data center is on screen, for the page's own label (0..1, from the top left)
  function goalOnScreen(u) {
    const c = earthCamera(u), d = v3.add(c.g, v3.mul(c.C, -1)), z = v3.dot(d, c.FW);
    const s = v3.add(c.v, v3.mul(c.C, -1)); // which side the request comes from, so the name can sit on the other
    return { left: v3.dot(s, c.RT) / v3.dot(s, c.FW) > v3.dot(d, c.RT) / z + 1e-4, x: 0.5 + (v3.dot(d, c.RT) / z) * c.F * (H / W), y: 0.5 - (v3.dot(d, c.UP) / z) * c.F, front: v3.dot(v3.norm(v3.mul(d, -1)), c.g) > 0.02 && z > 0 };
  }

  /* ---------- one frame ---------- */
  function frame(u, t, o = {}) {
    if (!W || !ready("page") || !ready("final") || !ready("down") || !ready("up")) return false;
    if ((coming !== undefined || laid !== undefined) && (u < AT.globe + 0.45 || u > AT.hall + 0.2)) arrive();
    const loupe = o.loupe || [0, 0, 1, 0], speed = clamp(Math.abs(o.speed || 0), 0, 3), R = [W, H];
    const list = [];
    const scene = (name, a, vals, after, before) => { if (a > 0.001 && ready(name) && (name !== "glass" || ready("lens"))) list.push([name, Object.assign({ R, T: t, A: a }, vals), after, before]); };

    /* 1. into the page */
    if (u < 2.1) {
      const z = seg(u, 0.32, 1.98), e = z ** 1.25, k = Math.exp(Math.log(1 / 260) * e), w = 1 - k ** 0.75;
      // It dives at the right edge of the dot, so the lit pixels fill most of the picture, and slips into the dot at the end, where it is dark.
      // Both moves are shares of the page's width: the edge then stays at the same place in the picture, wherever the letter is on the page.
      const aside = smooth(seg(u, 0.7, 1.3)), slip = smooth(seg(u, 1.70, 1.90)), far = lerp(PW / 2, dot[0], w), near = dot[0] + dot[2] * 1.03 + PW * (0.138 * (1 - w) - 0.014 * slip);
      const pitch = 1.02 * Math.sin(Math.PI * smooth(seg(u, 0.38, 1.9))) ** 1.2, roll = 0.16 * Math.sin(Math.PI * smooth(z));
      scene("page", 1 - seg(u, 1.86, 2.0), { tx: { tex: text.name, unit: 0 }, lx: { tex: screen, unit: 1 }, P: [PW, PH], K: [lerp(far, near, aside), lerp(PH / 2, dot[1] - dot[2] * 0.72 * aside * (1 - slip), w), k, pitch], Y: roll, L: loupe, N: [1, 1, 1], X: lerp(0.62, 0.34, seg(u, 1, 1.8)) });
    }
    /* 2. over the chip */
    if (u > 1.8 && u < 3.62) {
      const k = seg(u, 1.8, 3.6), y = 2 + 22 * (k * 0.75 + 0.25 * k * k), d = smooth(seg(u, 1.8, 2.5)), run = y + lerp(0.2, 2.1, d);
      const z = lerp(2.7, 0.30, d) + 0.06 * Math.sin(t * 0.4), x = lerp(lane(run), (lane(y + 0.4) + lane(y + 1.4) + lane(y + 2.2)) / 3, d);
      scene("chip", smooth(seg(u, 1.8, 1.98)), { C: [x + 0.20 * d, y, z], V: [Math.atan2(lane(run) - x - 0.20 * d, 2.1) * 0.55 * d, lerp(1.42, 0.30, d), lerp(-0.5, 0.09 * Math.sin(y * 0.5), d)], Q: run, E: seg(u, 1.82, 2.2) });
    }
    /* 3. radio, across the room */
    if (u > AT.room - 0.1 && u < AT.street + 0.14) {
      const r = u - AT.room, k = seg(r, -0.1, 1.34), z = lerp(-0.34, 5.1, 0.45 * k + 0.55 * k * k), w = smooth(k);
      scene("room", smooth(seg(r, -0.1, 0.06)), { C: [lerp(0.02, -0.5, w), lerp(1.04, 1.62, w) + 0.012 * Math.sin(t * 0.7), z], V: [0.16 * Math.sin(Math.PI * k) - 0.02, lerp(-0.10, 0.02, w), 0.02 * Math.sin(t * 0.4)], Q: [0, 0.94, -0.62, lerp(0.3, 10, seg(r, -0.05, 0.8))], H: RED, E: seg(r, 0, 0.35) });
    }
    /* 4. out of the window and over the city, following the cable */
    if (u > AT.street - 0.02 && u < AT.glass + 0.06) {
      const s = u - AT.street, k = seg(s, -0.02, 1.34), climb = Math.sin(Math.PI * Math.min(1, k * 1.04)) ** 1.3, z = lerp(-1.4, 30, 0.3 * k + 0.7 * k * k), land = smooth(seg(k, 0.38, 0.62));   // between the buildings before the tall ones start
      scene("street", smooth(seg(s, 0, 0.14)), { C: [lerp(-0.62, 0, smooth(seg(k, 0.1, 0.55))) + 0.5 * climb * (1 - land), lerp(0.42, 0.10, k) + 2.1 * climb, z], V: [-0.10 * climb * (1 - land), -0.03 - 0.30 * climb - 0.75 * seg(k, 0.88, 1) ** 2, 0.08 * Math.sin(k * 5) * (1 - land)], Q: [z + lerp(1.6, 4.2, climb) * (1 - 0.93 * smooth(seg(s, 1.0, 1.25))), 1], H: RED, E: 1 });
    }
    /* 5 and 9. along the cable to the ends of its fibers, and the same way back */
    const strand = (go, out, hue) => { // go: 0 with the whole cable in view, 1 right in front of the end of the lit fiber
      const at = 12, i = out ? 0 : 1, run = smooth(seg(go, 0.10, 0.68)), tx = lerp(2.75, at, run), round = smooth(seg(go, 0.42, 0.92)), th = lerp(1.80, 0.16, round);
      const wide = Math.max(1, Math.min(1.5, (H / W) * 0.7)), d = Math.exp(lerp(lerp(Math.log(12 * wide), Math.log(2.5 * wide), smooth(seg(go, 0.06, 0.58))), Math.log(0.105), seg(go, 0.56, 1) ** 1.35)), c = fiberAt(i, tx);
      const off = [Math.cos(th), 0.24 - 0.17 * round, -Math.sin(th)], n = Math.hypot(...off), eye = [tx + (off[0] / n) * d, c[0] + (off[1] / n) * d, c[1] + (off[2] / n) * d], L = v3.norm(v3.mul(off, -1));
      const low = lerp(0.075, 0, seg(go, 0.7, 0.95)); // it sits above the words
      return { C: eye, V: [Math.atan2(L[0], L[2]), Math.asin(L[1]) - low, 0.05 * Math.sin(go * 4 + 0.6) * (1 - round)], H: hue, Q: [out ? lerp(5.2, at + 0.6, smooth(seg(go, 0, 0.62))) : lerp(at, 3.5, smooth(seg(1 - go, 0.1, 0.95))), out ? 1 : -1, at], B: [d - lerp(1.0, 0.04, smooth(seg(go, 0.05, 0.5))), lerp(1.3, 1.7, smooth(seg(go, 0.1, 0.6)))] };
    };
    if (u > AT.glass - 0.03 && u < AT.globe + 0.02) scene("glass", smooth(seg(u, AT.glass - 0.03, AT.glass + 0.04)), strand(seg(u, AT.glass - 0.03, AT.globe), true, RED));
    if (u > AT.back - 0.02 && u < AT.streetBack + 0.1) scene("glass", smooth(seg(u, AT.back - 0.02, AT.back + 0.03)), strand(1 - 0.92 * seg(u, AT.back - 0.02, AT.streetBack + 0.1), false, BLUE_LIGHT));
    /* 6. the Earth */
    if (u > AT.globe - 0.06 && u < AT.hall + 0.16) {
      const c = earthCamera(u), e = u - AT.globe, cam = { C: c.C, FW: c.FW, RT: c.RT, UP: c.UP, F: c.F }, a = smooth(seg(e, -0.06, 0.04)) * (1 - seg(u, AT.hall - 0.01, AT.hall + 0.09)), known = goal.la != null; if (!traced) traced = target(W, H);
      scene("earth", a, { ...cam, tx: { tex: map, unit: 0 }, S: c.S, G: c.g, P0: c.v, HD: c.P, JT: c.JT, K: c.K, C0: c.C0, EE: c.EE, NN: c.NN, KA: c.KA, rx: { tex: traced.tex, unit: 1 }, gx: { tex: land, unit: 2 }, MP: city ? 1 : 0, GA: known ? smooth(seg(e, LANDS - 0.08, LANDS + 0.06)) * (1 + 6 * seg(u, AT.hall - 0.3, AT.hall)) : 0 }, () => {
        if (!cityCount || !ready("city")) return;
        use("city", { R, T: t, A: a, ...cam, G: c.v, SPREAD: smooth(seg(e, 0.04, 0.56)), NEAR: smooth(clamp((c.close - 0.1) / 0.85)) });
        gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(cityVAO); gl.drawArrays(gl.POINTS, 0, cityCount); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }, () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, traced.fb); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (!ready("line")) return;
        gl.blendEquation(gl.MAX); use("line", { R, ...cam, G: c.g, C0: c.C0, EE: c.EE, NN: c.NN, WR: c.WR, PATH: 0 }); if (city && c.close > 0) roads.draw();
        if (c.JT[1] > 0) { use("line", { PATH: Math.max(1.7, H / 520) * lerp(0.85, 1, c.close) }); path.draw(); }
        gl.blendEquation(gl.FUNC_ADD);
      });
    }
    /* 8. the server hall */
    if (u > AT.hall && u < AT.hall + 1.48) {
      const h = u - AT.hall, k = seg(h, 0, 1.46), z = 13.1 * smooth(seg(h, -0.14, 0.98)) + 0.5 * seg(h, 0.96, 1.46) ** 2, tz = 15.6;
      const into = smooth(seg(h, 0.62, 0.82)), out = smooth(seg(h, 1.14, 1.44)), rackI = Math.floor(tz / 0.8);
      const at = [lerp(0, 1.12, into), lerp(1.05, 1.25, into) + 0.05 * Math.sin(t * 1.3), lerp(z + lerp(1.4, 4.2, seg(h, 0, 0.46)), tz + 0.4, into)];
      const pos = out > 0 ? v3.mix(at, [0, 1.12, z + 0.35], out) : at;
      scene("aisle", smooth(seg(h, 0, 0.12)), { C: [0.10 * Math.sin(k * 5), lerp(0.62, 1.18, smooth(k)), z], V: [0.34 * smooth(seg(h, 0.56, 0.96)) * (1 - 0.8 * out) + 0.03 * Math.sin(t * 0.3), 0.02 + 0.03 * into, 0.05 * Math.sin(k * 4)], Q: [...pos, seg(h, 0.96, 1.14) > 0.5 ? 1 : 0], HL: [rackI, bump(h, 0.76, 0.84, 1.18, 1.36)], HC: h > 1.05 ? BLUE : GREEN });
    }
    /* 9. home again, faster: the street, then the room, up to the screen */
    if (u > AT.streetBack - 0.25 && u < AT.roomBack + 0.1) {
      const k = seg(u, AT.streetBack - 0.25, AT.roomBack + 0.1), climb = Math.sin(Math.PI * k), z = lerp(31, -1.2, 0.35 * k + 0.65 * k * k);
      scene("street", 1, { C: [0, lerp(0.30, 0.42, k) + 0.75 * climb ** 1.5, z], V: [Math.PI, -0.10 - 0.16 * climb, -0.10 * Math.sin(k * 6)], Q: [z - lerp(1.6, 3.2, climb), -1], H: BLUE_LIGHT, E: 1 });
    }
    if (u > AT.roomBack && u < AT.screen + 0.02) {
      const r = u - AT.roomBack, k = seg(r, 0, 0.6), w = smooth(k), e = 1 - (1 - k) ** 1.6;
      scene("room", smooth(seg(r, 0, 0.12)), { C: [lerp(-0.5, 0, w), lerp(1.62, 0.8775, w), lerp(5.0, -0.42, e)], V: [Math.PI - 0.10 * Math.sin(Math.PI * k), -0.10 * Math.sin(Math.PI * k), 0], Q: [1.55, 1.0, 5.12, lerp(1.2, 11, seg(r, -0.05, 0.4))], H: BLUE_LIGHT, E: 1 });
    }
    /* 10. the screen, still dark, until its lights come on */
    if (u > AT.screen - 0.12) {
      const s = u - AT.screen, z = seg(s, 0, 1.17), e = z < 0.3 ? z * 0.35 : lerp(0.105, 1, 1 - (1 - (z - 0.3) / 0.7) ** 1.7), k = Math.exp(Math.log(1 / 200) * (1 - e)), w = 1 - k ** 0.8;
      const c = o.land || [PW / 2, PH / 2], on = (a) => seg(s, a, a + 0.85);
      scene("page", smooth(seg(s, -0.12, 0)), { tx: { tex: text.time, unit: 0 }, lx: { tex: screen, unit: 1 }, P: [PW, PH], K: [lerp(PW / 2, c[0], w), lerp(PH / 2, c[1], w), k, 0.95 * Math.sin(Math.PI * smooth(seg(s, 0.05, 1.11))) ** 1.2], Y: -0.2 * Math.sin(Math.PI * smooth(z)), L: s > 1.17 ? loupe : [0, 0, 1, 0], N: [on(0.17), on(0.05), on(-0.09)], X: lerp(0.34, 0.62, z) });
    }
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, chain[0].fb); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    for (const [name, vals, after, before] of list) {
      if (before) { before(); gl.bindFramebuffer(gl.FRAMEBUFFER, chain[0].fb); }
      if (name === "glass") { // through a lens: drawn on its own first, then blurred by how far each point is out of focus
        gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, macro0.fb); gl.viewport(0, 0, macro0.w, macro0.h); use(name, { ...vals, R: [macro0.w, macro0.h] }); tri();
        gl.bindTexture(gl.TEXTURE_2D, macro0.tex); gl.generateMipmap(gl.TEXTURE_2D);
        gl.enable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, chain[0].fb); gl.viewport(0, 0, W, H); use("lens", { R, T: t, A: vals.A, tx: { tex: macro0.tex, unit: 0 }, M: 0.030 * Math.min(H, W * 1.3) }); tri(); continue;
      }
      use(name, vals); tri(); after && after();
    }

    /* light spreads: down through smaller pictures, then back up */
    const s = u - AT.screen, plain = u < 0.45 || s > 1.17;
    gl.disable(gl.BLEND);
    if (!plain) {
      for (let i = 1; i <= LEVELS; i++) { const a = chain[i - 1], d = chain[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb); gl.viewport(0, 0, d.w, d.h); use("down", { tx: { tex: a.tex, unit: 0 }, H: [1 / a.w, 1 / a.h] }); tri(); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (let i = LEVELS; i > 1; i--) { const a = chain[i], d = chain[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb); gl.viewport(0, 0, d.w, d.h); use("up", { tx: { tex: a.tex, unit: 0 }, H: [0.5 / a.w, 0.5 / a.h], W: 0.62 }); tri(); }
      gl.disable(gl.BLEND);
    }
    const film = smooth(seg(u, 0.55, 1.15)) * (1 - smooth(seg(s, 0.5, 1.1)));
    const dim = o.scrim ?? smooth(seg(u, 1.06, 1.18)) * (1 - smooth(seg(s, 0.63, 0.75)));   // darkens the picture behind the words
    const bright = Math.max(1 - seg(u, 1.8, 2), seg(s, -0.15, 0.25));                        // more so over lit pixels
    const macro = Math.max(bump(u, 0.8, 1.2, 1.6, 1.95), 0.9 * bump(u, 2.05, 2.5, 3.3, 3.5), bump(s, 0.2, 0.45, 0.65, 0.95));
    const flash = (a, b, c, hue, k) => v3.mul(hue, bump(u, a, b, b, c) ** 2 * k);
    let FC = [0, 0, 0];
    for (const f of [[AT.room, 0.16, 0.22, [1, 0.22, 0.10], 2.4], [AT.glass, 0.16, 0.20, [1, 0.22, 0.10], 3.2], [AT.globe, 0.10, 0.20, [1, 0.22, 0.10], 3.4], [AT.hall + 0.06, 0.18, 0.22, [0.35, 1, 0.62], 3], [AT.back, 0.14, 0.20, [0.16, 0.36, 1], 3.2]]) FC = v3.add(FC, flash(f[0] - f[1], f[0], f[0] + f[2], f[3], f[4]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    use("final", {
      tx: { tex: chain[0].tex, unit: 0 }, b0: { tex: chain[plain ? 0 : 2].tex, unit: 1 }, b1: { tex: chain[plain ? 0 : 1].tex, unit: 2 },
      R, T: t % 61, BL: plain ? 0 : 0.24 * film, TN: film, CA: film * (0.012 + 0.02 * speed), GR: 0.055 * film, VG: 0.62 * film, DF: [macro, u < 2 || s > -0.2 ? 0.46 : 0.42, u < 2 || s > -0.2 ? 0.34 : 0.30], FC, SC: [lerp(H > W ? 0.67 : 0.84, 1.05, bright) * dim, lerp(0.7, 1, 1 - seg(u, 1.8, 2)) * dim],
    });
    tri();
    return true;
  }

  return { gl, soft, canvas, frame, resize, setText, setScreen, setMap, setCities, setGoal, setCity, setWay, isFar, setDot, goalOnScreen, warm, reach, broken, ready: () => Object.keys(sources).every(settled), pageReady: () => ["page", "down", "up", "final"].every(ready), get size() { return [W, H]; } };
}
