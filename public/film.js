// The film: one continuous shot, drawn with WebGL2 and no library.
//
//   the page -> its pixels -> a chip -> radio across a room -> the street -> a strand of glass and the
//   light inside it -> the Earth -> a server hall -> glass, street and room again -> the screen lights up
//
// Every scene is one full-screen shader that finds its surfaces with plain
// geometry (planes, boxes, cylinders, a sphere), so there are no textures to download
// apart from the map outlines. `u` is the position in the film.

import { ROOM, STREET, GLASS, flashes } from "./scenes.js";

// When each scene begins. The captions, clock and sound are timed from these too.
export const AT = { chip: 1.8, room: 3.5, street: 4.75, glass: 6, tunnel: 7, globe: 7.95, hall: 10.2, back: 11.6, streetBack: 12.36, roomBack: 12.92, screen: 13.5 };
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
float hash(vec2 p){uvec2 q=uvec2(ivec2(floor(p)))*uvec2(1597334673u,3812015801u);uint n=(q.x^q.y)*1597334673u;n^=n>>15;n*=2246822519u;n^=n>>13;return float(n)*(1./4294967295.);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 rainbow(float x){return .5+.5*cos(TAU*(x+vec3(0.,.33,.67)));}
`;

/* The page itself, seen from any distance. Far away it is white with black
   letters; up close each pixel resolves into its red, green and blue lights. */
const PAGE = HEAD + `
uniform sampler2D tx;
uniform vec2 P;    // page size in device pixels
uniform vec4 K;    // look-at x,y (pixels), height (1 = natural size), pitch
uniform float Y;   // roll
uniform vec4 L;    // loupe x,y,radius,strength
uniform vec3 N;    // how far red, green and blue have lit up; 1 = everywhere
uniform float X;   // exposure
vec3 lit(vec2 c,float j){float d=log(1.+length(c-K.xy));return smoothstep(vec3(0.),vec3(.5),N*11.-d-j);}
vec3 panel(vec2 p,float fp){
  float near=smoothstep(.40,.13,fp);
  vec3 col=vec3(1.-texture(tx,p/P).r)*lit(p,.4);
  if(near<=0.)return col;
  // subpixels bend like a chevron, as on a real IPS panel
  float fy=fract(p.y);
  float x3=(p.x+(abs(fy-.5)-.25)*.2)*3.;
  float i3=floor(x3),fx=x3-i3,cx=floor(i3/3.),ch=i3-cx*3.;
  vec2 c=vec2(cx,floor(p.y));
  float on=1.-texture(tx,(c+vec2(.5+(ch-1.)/3.,.5))/P).r;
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
void main(){
  vec2 q=vec2(vUv.x,1.-vUv.y)*P;
  float F=P.y*1.3;
  vec3 d=vec3((q-.5*P)/F,1.);d.xy=rot(Y)*d.xy;
  float cp=cos(K.w),sp=sin(K.w);
  d=vec3(d.x,d.y*cp-d.z*sp,d.y*sp+d.z*cp);
  vec3 C=vec3(K.xy,0.)-vec3(0.,-sp,cp)*K.z*F;
  vec2 p=C.xy+d.xy*(-C.z/d.z);
  float fp=max(length(dFdx(p)),length(dFdy(p)));
  vec3 col;
  float r=L.w>0.?length(q-L.xy)/L.z:9.;
  if(r<1.){
    // a glass loupe: strong in the middle, bending hard at its rim
    float m=mix(1./15.,1./6.5,pow(r,5.));m=mix(1.,m,L.w);
    vec2 v=q-L.xy;
    col=panel(L.xy+v*m,fp*m);
    float rim=smoothstep(.80,1.,r);
    if(rim>0.){vec3 c2=vec3(panel(L.xy+v*m*1.10,fp*m).r,col.g,panel(L.xy+v*m*.90,fp*m).b);col=mix(col,c2,rim);}
    vec2 n=v/L.z;
    float hi=smoothstep(.10,.0,abs(length(n-vec2(-.05,-.06))-.90))*smoothstep(.2,1.,dot(normalize(n+1e-4),normalize(vec2(-.6,-.8))));
    float lo=smoothstep(.07,.0,abs(r-.94))*smoothstep(.3,1.,dot(normalize(n+1e-4),normalize(vec2(.6,.8))));
    col=col*(1.-.62*smoothstep(.72,1.,r))+hi*.9+lo*.45;
    float e=smoothstep(1.,1.-2.5/L.z,r);
    col=mix(vec3(.02),col,e);
  }else{
    col=panel(p,fp);
    if(L.w>0.){
      float s=length(q-L.xy-vec2(.10,.17)*L.z)/L.z;
      col*=1.-.42*L.w*smoothstep(1.32,.62,s);
      col+=L.w*.5*smoothstep(.22,.0,length((q-L.xy)/L.z-vec2(.74,.93)))*vec3(1.);
    }
  }
  O=vec4(col,1.)*A;
}`;

/* A processor die from just above it. */
const CHIP = HEAD + `
uniform vec3 C;uniform vec3 V;uniform float Q,E;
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
// one patch of silicon: returns light reflected, before the pulses' own light
vec3 die(vec2 p,float fp,vec3 rd,vec3 li,out float body){
  vec4 b;float id;kd(p,b,id);
  vec2 l=p-b.xy,z=b.zw-b.xy,e=min(l,z-l);float ed=min(e.x,e.y),ty=fract(id*91.7),m,g=1.;vec2 gd;float pitch;
  if(ty<.40){                                     // memory: banks of identical cells
    vec2 bz=vec2(.13,.085),bk=l/bz,bf=abs(fract(bk)-.5);
    g=mix(1.,smoothstep(.5,.47,bf.x)*smoothstep(.5,.455,bf.y),.72);
    vec2 q=p*vec2(210.,130.);
    m=mix(.5,.5+.5*cos(q.x*TAU)*cos(q.y*TAU),fade(fp*210.));
    m*=.75+.5*hash(floor(bk)+id*99.);
    gd=vec2(1.,.15);pitch=2.4;
  }else if(ty<.86){                               // logic: rows of cells, all different
    float fr=120.,row=floor(p.y*fr),rh=hash(vec2(row,5.)),x=p.x*(60.+90.*rh)+rh*31.;
    float s=hash(vec2(floor(x),row)),s2=hash(vec2(floor(x*3.7),row+.5)),ln=.45+.55*smoothstep(.5,.25,abs(fract(p.y*fr)-.5));
    float fine=hash(vec2(floor(p.x*520.),floor(p.y*fr*3.)));
    m=mix(.42,ln*(.12+1.05*s*s+.35*s2*step(.6,s2)),fade(fp*fr*.8))*mix(1.,.6+.8*fine,fade(fp*400.));
    // placed cells crowd together and thin out, like towns seen from the air
    float crowd=fbm(p*6.+id*40.),route=smoothstep(.5,.0,abs(fract(p.x*14.+id*9.)-.5)*5.)*.35;
    m*=.25+1.7*smoothstep(.28,.72,crowd);m+=route*fade(fp*30.)*.35;
    gd=vec2(.2,1.);pitch=1.7;
  }else{                                          // wide analog devices
    vec2 q=p*vec2(18.,18.);float c2=fract(id*7.)>.5?q.x:q.y;
    m=mix(.5,smoothstep(.5,.32,abs(fract(c2)-.5)),fade(fp*18.))*(.8+.3*vn(p*40.));
    gd=vec2(.7,.7);pitch=1.1;
  }
  float street=smoothstep(.004,.012+fp,ed);
  vec3 h=li-rd;                                   // gratings this fine split light into colours
  float ph=dot(h.xy,gd)*pitch+id*1.7;
  vec3 ir=rainbow(ph);ir=mix(vec3(dot(ir,vec3(.33))),ir,.72);
  float lobe=pow(sat(1.-abs(dot(normalize(h),vec3(0,0,-1.))-1.)*2.2),2.);
  body=m*g*street;
  vec3 metal=mix(vec3(.55,.60,.70),vec3(.85,.62,.42),step(.62,fract(id*3.3)));
  return (metal*.14+ir*(.20+.95*lobe))*body*(.40+1.0*fract(id*53.))+vec3(.012,.014,.02)*street;
}
float strap(float x,float w,float fp){float d=abs(fract(x)-.5);return smoothstep(w+fp,w-fp,d);}
void main(){
  vec2 uv=(vUv-.5)*R/R.y;uv=rot(V.z)*uv;
  vec3 rd=normalize(vec3(uv.x,1.35,uv.y));
  float cp=cos(V.y),sp=sin(V.y);rd.yz=vec2(rd.y*cp+rd.z*sp,rd.z*cp-rd.y*sp);
  float cy=cos(V.x),sy=sin(V.x);rd.xy=vec2(rd.x*cy+rd.y*sy,rd.y*cy-rd.x*sy);
  vec3 col=vec3(0.);float far=0.;
  if(rd.z<-.012){
    vec3 li=normalize(vec3(-.35,.75,.62));
    float t0=C.z/-rd.z;vec2 p=C.xy+rd.xy*t0;
    float fp=max(length(dFdx(p)),length(dFdy(p)));
    float body;
    // upper metal casts a soft shadow on the die
    vec2 sh=p+li.xy/li.z*.045;
    float shade=1.-.55*max(strap(sh.y/.62,.07,fp+.05),strap(sh.x/.62+.5,.07,fp+.05));
    vec3 pl=vec3(lane(Q),Q,.05);float pd=length(vec3(p,0.)-pl);
    vec3 base=die(p,fp,rd,li,body)*shade*E;
    vec3 red=vec3(1.,.13,.04);
    float glow=.10/(.03+pd*pd);
    col=base*(.75+.25*vn(p*1.3+4.))+red*glow*(body*.55+.02);
    // the bus: nine traces, the request runs on the middle one
    float slope=(lane(p.y+.02)-lane(p.y-.02))/.04,nrm=inversesqrt(1.+slope*slope);
    float bx=(p.x-lane(p.y))*nrm/.040,bi=clamp(floor(bx+.5),-7.,7.),bd=abs(bx-bi)*.040;
    float wire=smoothstep(.0078+fp,.0066-fp*.3,bd);
    float bed=smoothstep(.312+fp,.302-fp,abs(bx)*.040);
    col=mix(col,col*.22,bed*.85);
    vec3 cu=vec3(.95,.52,.30)*(.10+.55*pow(sat(1.-abs(rd.x*nrm+li.x*.6)),6.))*E*(.7+.5*vn(p*vec2(30.,3.)));
    col=mix(col,cu+red*glow*.30,wire);
    float sp2=hash(vec2(bi,9.)),ph=fract(p.y*.22-T*(.35+.5*sp2)-sp2*7.);
    float tail=pow(ph,18.)*step(.5,abs(bi))*step(.35,sp2);
    col+=red*tail*smoothstep(.018+fp,0.,bd)*2.0*E;
    // the request itself, and the light it leaves in its trace
    float hd=abs(bx)*.040,beh=Q-p.y;
    float tr=beh>0.?exp(-beh*.55):exp(beh*26.);
    col+=red*tr*(smoothstep(.012+fp,0.,hd)*5.+.045/(.010+hd*hd*60.)*.10);
    // two layers of upper metal, higher up, so they slide against the die
    for(int i=0;i<2;i++){
      float hz=i==0?.045:.085;float t1=(C.z-hz)/-rd.z;if(t1<0.)continue;
      vec2 q=C.xy+rd.xy*t1;float w=(i==0?q.y:q.x+.31)/.62,a=max(strap(w,.020,fp/.62),max(strap(w+.075,.010,fp/.62),strap(w-.075,.010,fp/.62)));
      float br=.55+.7*vn(q*(i==0?vec2(3.,60.):vec2(60.,3.)));
      float gl=pow(sat(1.-abs((i==0?rd.y:rd.x)+(i==0?.62:.1))),5.);
      float qd=length(vec3(q,hz)-pl);
      vec3 mt=vec3(.80,.72,.66)*(.045+.42*gl)*br*E+red*(.05/(.02+qd*qd))*.6;
      col=mix(col,mt,a*.93);
    }
    // solder bumps
    vec2 g=C.xy+rd.xy*((C.z-.10)/-rd.z);vec2 gi=floor(g/1.24),gf=(g/1.24-gi-.5)*1.24;
    float br=length(gf);if(br<.15&&hash(gi+70.)>.35&&abs(g.x-lane(g.y))>.5){
      vec3 n=normalize(vec3(gf/.15,sqrt(max(0.,1.-br*br/.0225))+.05));
      vec3 rf=reflect(rd,n);float s=pow(sat(dot(rf,li)),28.)*2.2+pow(sat(rf.z),3.)*.10;
      float dd=length(vec3(g,.12)-pl);vec3 tl=normalize(pl-vec3(g,.12));
      vec3 bc=vec3(.86,.80,.76)*(s+.02)*E+red*sat(dot(n,tl)+.25)*.30/(.05+dd*dd);
      col=mix(col,bc,smoothstep(.15,.15-fp*1.5,br));
    }
    far=1.-exp(-max(0.,t0-1.)*.085);
  }else far=1.;
  col=mix(col,vec3(.030,.012,.018)*E,far);
  // the head of the pulse, as light in the air
  vec3 h=vec3(lane(Q),Q,.03)-C;float along=dot(h,rd),off=length(h-rd*along);
  if(along>0.){col+=vec3(1.,.16,.05)*.0016/(.00012+off*off)*.55;col+=vec3(1.,.82,.7)*.00030/(.00004+off*off)*.5;}
  O=vec4(col,1.)*A;
}`;

/* Inside the glass, with the message running along the floor in flashes. */
const FIBER = HEAD + `
uniform vec4 Z;     // where we are, where the fiber ends, flow, brightness
uniform vec3 H1,H2; // the light, and its darker edge
uniform sampler2D tx;uniform vec2 M; // the message: how many flashes wide, how many times it goes round the wall
vec2 bend(float z){float k=smoothstep(0.,16.,Z.y-z);return k*vec2(sin(z*.115)*.95+.20*sin(z*.27+1.),cos(z*.095)*.75+.18*sin(z*.23));}
float data(float z){float x=z*.55-Z.z*.55,i=floor(x),f=x-i;float a=step(.45,hash(vec2(i,3.))),b=step(.45,hash(vec2(i+1.,3.)));return mix(a,b,smoothstep(.72,1.,f));}
// the message in flashes, lying along the floor of the tunnel like writing on a road
vec2 words(vec3 p,float t){
  vec2 q=p.xy-bend(p.z);float cols=M.x*M.y,hz=.46,x=(atan(q.y,q.x)/TAU+.25)*cols+(M.x-1.)*.5,zz=mod(p.z-Z.z*.22,11.)/hz,row=7.-floor(zz);
  float band=smoothstep(-1.5,0.,zz)*smoothstep(10.,8.5,zz);if(row<0.)return vec2(0.,band);
  float on=texelFetch(tx,ivec2(int(mod(floor(x),M.x)),int(row)),0).r;
  float fp=t*1.1/min(R.x,R.y),fa=fp*cols/TAU,fz=fp*(1.+t)/hz;vec2 f=abs(vec2(fract(x),fract(zz))-.5);
  float d=smoothstep(.44+fa,.40-fa*.5,f.x)*smoothstep(.44+fz,.38-fz*.5,f.y);
  return vec2(on*mix(.62,d,sat(1.6-max(fa,fz)*1.4))*smoothstep(34.,12.,t),band);
}
vec3 wall(vec3 p,float t){
  vec2 q=p.xy-bend(p.z);float a=atan(q.y,q.x)/TAU+p.z*.006;
  float w=a*36.,k=floor(w);
  float fil=0.;
  for(int i=0;i<3;i++){float n=float(i)+1.;float fr=22.*n;float u=fract(a)*fr,c=floor(u),h=hash(vec2(c,n*31.));
    float along=vn(vec2(p.z*(.10+.16*h)-Z.z*(.10+.3*h),c*7.+n*13.));
    fil+=pow(sat(1.-abs(u-c-.5)*2.),6./n)*pow(along,5.)*(1.6/n)*step(.35,h);}
  float d=data(p.z);
  float glaze=.5+.5*vn(vec2(fract(a)*90.,p.z*.6));
  float ring=smoothstep(.06,.0,abs(fract(p.z*.125)-.5)*2.-.0)*.12;
  vec3 c=H2*(.012+.035*glaze)+(H1+.06)*fil*2.6*(.18+1.25*d)+H1*d*.16*glaze*glaze+H1*ring*.25;
  return c;
}
bool trace(vec3 ro,vec3 rd,int n,out vec3 p,out float t){
  t=0.;for(int i=0;i<n;i++){p=ro+rd*t;if(p.z>Z.y&&rd.z>0.)return false;float d=1.-length(p.xy-bend(p.z));if(d<.003)break;float e=.04;vec2 bv=(bend(p.z+e)-bend(p.z-e))/(2.*e);t+=max(d/(length(rd.xy-bv*rd.z)+.10),.004);if(t>90.){t=90.;break;}}
  p=ro+rd*t;return !(p.z>Z.y&&rd.z>0.);
}
void main(){
  vec2 uv=(vUv-.5)*R/min(R.x,R.y);
  float z=Z.x;vec2 b0=bend(z);
  vec3 ro=vec3(b0+vec2(sin(T*.5),cos(T*.4))*.12*smoothstep(0.,8.,Z.y-z),z);
  vec3 f=normalize(vec3(bend(z+3.)-b0,3.)),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r);
  float ro1=sin(z*.05)*.2*smoothstep(0.,16.,Z.y-z);uv=rot(ro1)*uv;
  vec3 rd=normalize(f*.92+r*uv.x+u*uv.y);
  vec3 p;float t;vec3 col;float al=1.;
  if(trace(ro,rd,46,p,t)){
    vec3 n=normalize(vec3(bend(p.z)-p.xy,0.));
    vec2 wd=words(p,t);col=wall(p,t)*(1.-.72*wd.y*smoothstep(26.,10.,t));
    // glass: the wall also mirrors the wall across from it
    vec3 rr=reflect(rd,n),p2;float t2,fr=.12+.88*pow(1.-sat(dot(-rd,n)),4.);
    if(trace(p+n*.02,rr,14,p2,t2))col=mix(col,wall(p2,t+t2)*1.15,fr*.62);
    col+=(H1*3.4+vec3(1.,.93,.88)*.75)*wd.x;
    float fog=1.-exp(-t*.034);
    float open=smoothstep(26.,4.,Z.y-z);
    float heart=fog*fog*fog*(1.-open*.85);col=mix(col,H1*(1.1+.9*data(z+22.)),heart*.9);col+=(H1*.8+vec3(1.,.9,.85)*.9)*pow(fog,9.)*(1.-open)*2.2;
        float lip=exp(-max(0.,Z.y-p.z)*2.2);col+=(H1*2.2+.6)*lip;
  }else{
    vec2 q=ro.xy+rd.xy*((Z.y-ro.z)/rd.z)-bend(Z.y);
    float e=smoothstep(1.,.90,length(q));al=1.-e;col=(H1*2.6+.8)*al;
  }
  O=vec4(col*Z.w,al)*A;
}`;

/* The Earth at night, lit from behind. */
const SPACE = `
uniform vec3 C,FW,RT,UP;uniform float F;`;
const EARTH = HEAD + SPACE + `
uniform sampler2D tx;uniform vec3 S,G;uniform float GA;
uniform vec3 P0,HD;uniform vec4 J;uniform vec2 JT; // where the request set off and is now; the plane it travels in; how far it goes, how bright it is
vec2 ll(vec3 n){return vec2(atan(n.y,n.x)/TAU+.5,.5-asin(clamp(n.z,-1.,1.))/3.14159265);}
float relief(vec3 n){vec2 q=ll(n)*vec2(2.,1.);return fbm(q*60.)*.45+fbm(q*260.)*.40+vn(q*1900.)*.15;}
void main(){
  vec2 uv=(vUv-.5)*R/R.y;
  vec3 rd=normalize(FW*F+RT*uv.x+UP*uv.y);
  float b=dot(C,rd),c=dot(C,C)-1.,h=b*b-c;
  vec3 col=vec3(0.);
  float ca=sqrt(max(0.,dot(C,C)-b*b));           // how close the ray passes to the centre
  float sunny=dot(normalize(C+rd*max(0.,-b)),S);
  vec3 air=vec3(.16,.42,1.);
  if(h>0.&&b<0.){
    float t=-b-sqrt(h);vec3 n=C+rd*t;vec2 q=ll(n);
    float px=t/(R.y*F)*2048./TAU*1.0/max(.12,dot(n,-rd));
    float lod=clamp(log2(px),0.,5.);
    // the outlines are coarse, so wear the coast a little with noise
    vec2 wob=(vec2(fbm(q*vec2(900.,450.)),fbm(q*vec2(900.,450.)+37.))-.5)*.0022;
    vec4 tx0=textureLod(tx,q+wob,lod);
    float land=smoothstep(.38,.62,tx0.r),near=textureLod(tx,q,max(lod,3.2)).r;
    float r0=relief(n);vec3 ex=normalize(cross(vec3(0,0,1),n)),ny=cross(n,ex);float ep=.004;
    float gx=relief(normalize(n+ex*ep))-r0,gy=relief(normalize(n+ny*ep))-r0;
    vec3 bn=normalize(n-(ex*gx+ny*gy)*land*1.15);
    float day=dot(n,S);
    float lit=smoothstep(-.02,.34,dot(bn,S))*.8;
    vec3 moon=normalize(C+UP*1.2-RT*1.4);
    float ml=sat(dot(bn,moon));
    float lat=abs(n.z);
    vec3 soil=mix(vec3(.20,.24,.13),vec3(.46,.36,.22),smoothstep(.35,.7,r0+.25*(1.-abs(lat-.4)*3.)));
    soil=mix(soil,vec3(.8,.85,.92),smoothstep(.86,.97,lat+.12*r0));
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
    col+=vec3(.03,.10,.16)*(1.-land)*smoothstep(.05,.5,near)*(.35+.6*ml);
    float ngt=1.-smoothstep(-.05,.18,day);
    // ground around each data center city
    float gl=textureLod(tx,q,max(lod,1.)).g;
    float fineG=vn(q*vec2(6400.,3200.))*.6+vn(q*vec2(2300.,1150.))*.4,sprawl=vn(q*vec2(520.,260.))*.6+vn(q*vec2(1100.,550.))*.55;
    gl*=smoothstep(.12,.80,sprawl);float town=smoothstep(.45,.95,fineG*.68+gl*.70);
    col+=vec3(1.,.62,.28)*(gl*town*2.6+gl*gl*.30)*(.12+.88*land)*ngt;
    // cloud
    vec2 cq=q*vec2(9.,5.)+vec2(T*.002,0.);float cw=fbm(cq+fbm(cq*2.)*1.4);
    float cl=smoothstep(.52,.86,cw)*(.6+.6*fbm(q*vec2(120.,60.)))*smoothstep(0.,.05,min(q.x,1.-q.x)); // the noise doesn't meet itself at the date line
    float cv=cl*.55*smoothstep(.02,.35,length(n-G)+.02);
    col=mix(col,vec3(.24,.32,.48)*(.05+.5*ml)+vec3(1.5,1.25,1.05)*lit,cv);
    float fr=pow(1.-sat(dot(n,-rd)),3.2);
    col+=air*fr*(.16+1.5*smoothstep(-.35,.5,day))+vec3(1.,.5,.25)*fr*.6*smoothstep(.25,.0,abs(day))*.6;
    // the request lands
    float gd=acos(clamp(dot(n,G),-1.,1.));
    col+=vec3(1.,.16,.05)*GA*(.0009/(.00012+gd*gd))*.10;
    // its path, laid a little unevenly, as cables are
    float pw=max(t/(R.y*F),.0003);
    if(J.w>.0004){float th=atan(dot(n,cross(J.xyz,P0)),dot(n,P0)),s1=sat(th/JT.x),off=dot(n,J.xyz)+(fbm(vec2(th*22.,3.))-.5)*.05*min(JT.x,.6)*sin(s1*3.14159);
      float on=smoothstep(-pw,pw,th)*smoothstep(J.w+pw,J.w-pw,th);
      col+=vec3(1.,.13,.04)*on*JT.y*(smoothstep(pw*2.4,pw*.4,abs(off))*2.2+pw*pw*9./(pw*pw*9.+off*off)*.42);}
    float hd=acos(clamp(dot(n,HD),-1.,1.))/pw,sd=acos(clamp(dot(n,P0),-1.,1.))/pw;
    col+=JT.y*(vec3(1.,.16,.05)*(2.6*exp(-hd*hd*.012)+60./(60.+hd*hd)*.8)+vec3(1.,.8,.7)*exp(-hd*hd*.07)*2.);
    col+=JT.y*vec3(1.,.16,.05)*exp(-sd*sd*.10)*1.4;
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

/* One light for every city where Cloudflare lists a data center. */
const CITY_V = `#version 300 es
precision highp float;in vec3 pos;in float rnd;
uniform vec3 C,FW,RT,UP,G;uniform float F,SPREAD,T;uniform vec2 R;out float vB;out float vS;
void main(){
  vec3 d=pos*1.001-C;float z=dot(d,FW);
  vec2 q=vec2(dot(d,RT),dot(d,UP))/z*F;q.x*=R.y/R.x;
  float vis=smoothstep(-.02,.14,dot(normalize(C-pos),pos));
  float ang=acos(clamp(dot(pos,G),-1.,1.));
  float on=smoothstep(ang-.05,ang+.05,SPREAD*3.3);
  float front=exp(-pow((SPREAD*3.3-ang)*9.,2.))*step(SPREAD,.995);
  vB=vis*(on*(.55+.45*rnd)+front*2.)*(.9+.1*sin(T*2.+rnd*40.));vS=z>0.?1.:0.;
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
const onSphere = (lat, lon) => {
  const a = (lat * Math.PI) / 180, o = (lon * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)];
};
// the part of a great circle from a to b, k of the way along
function along(a, b, k) {
  const w = Math.acos(clamp(v3.dot(a, b), -1, 1)); if (w < 0.002 || w > 3.13) return k < 0.5 ? a : b;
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
  const sources = { page: [VERT, PAGE], down: [VERT, DOWN], up: [VERT, UP], final: [VERT, FINAL], chip: [VERT, CHIP], room: [VERT, HEAD + ROOM], street: [VERT, HEAD + STREET], glass: [VERT, HEAD + GLASS], fiber: [VERT, FIBER], earth: [VERT, EARTH], city: [CITY_V, CITY_F], aisle: [VERT, AISLE] };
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
  const needs = [["chip", 1.54], ["room", AT.room - 0.1], ["street", AT.street - 0.02], ["glass", AT.glass - 0.03], ["fiber", AT.tunnel - 0.08], ["earth", AT.tunnel + 0.45], ["city", AT.tunnel + 0.45], ["aisle", AT.hall]];
  const settled = (n) => prog[n] && (ready(n) || prog[n].ok === false);
  function reach() { for (const [n, at] of needs) if (!settled(n)) return at - 0.02; return LENGTH; }
  const broken = () => Object.values(prog).some((o) => o.ok === false);

  const F1 = new Set(["T", "A", "Y", "X", "Q", "E", "F", "GA", "SPREAD", "W", "BL", "TN", "CA", "GR", "VG"]);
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
  // the two messages, as flashes: what the browser asks, and what comes back
  function message(line) {
    const m = flashes(line), tex = texture(gl.NEAREST); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, m.w, m.h, 0, gl.RED, gl.UNSIGNED_BYTE, m.px); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    return { tex, w: m.w };
  }
  const ASK = message("GET / "), NAME = message("Daniel ");
  function setText(which, source) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.bindTexture(gl.TEXTURE_2D, text[which]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D);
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

  let W = 0, H = 0, PW = 1, PH = 1, chain = [];
  const LEVELS = 6;
  function target(w, h) {
    const tex = texture(gl.LINEAR); gl.bindTexture(gl.TEXTURE_2D, tex);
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
    for (const c of chain) { gl.deleteTexture(c.tex); gl.deleteFramebuffer(c.fb); }
    chain = [target(w, h)];
    for (let i = 1; i <= LEVELS; i++) chain.push(target(Math.max(2, w >> i), Math.max(2, h >> i)));
  }

  /* where the request is going, and the letter to dive into */
  let goal = { la: 43.7, lo: -79.6 }, home = goal, dot = [0, 0, 10];
  // from: roughly where the visitor is. Without it, the globe opens over the data center itself,
  // and if the data center isn't on the map, it stays over the visitor.
  function setGoal(la, lo, from) { goal = { la, lo }; home = from || goal; }
  function setDot(x, y, half = 10) { dot = [x, y, half]; }

  /* ---------- the Earth's camera ---------- */
  // It opens low over where the request set off, climbs until the cities are in view, and comes down on the one that answered.
  function earthCamera(u) {
    const e = u - AT.globe, known = goal.la != null, begun = home.la != null, v = begun ? onSphere(home.la, home.lo) : onSphere(15, 0), g = known ? onSphere(goal.la, goal.lo) : v;
    const run = inOut(seg(e, 0.92, 1.56)), down = known ? smooth(seg(e, 1.32, 2)) : 0, high = smooth(seg(e, 0.12, 0.98)) * (1 - down), dive = known ? seg(e, 2, 2.33) ** 2.2 : 0;
    const P = v3.norm(along(v, g, run)), la = (Math.asin(clamp(P[2], -1, 1)) * 180) / Math.PI, lo = (Math.atan2(P[1], P[0]) * 180) / Math.PI;
    const tall = clamp((H / W) * 0.9, 1, 1.35);
    let C = v3.mul(onSphere(lerp(clamp(la - 14, -80, 80), la * 0.5, high), lo + lerp(-7, 9, high)), lerp(lerp(1.30, 1.42, seg(e, 0.9, 1.9)), 2.95 * tall, high));
    const look = v3.mix(v3.mul(P, begun ? 1 : 0), [0, 0, 0], high);
    C = v3.mix(C, v3.mul(g, 1.012), dive);
    const FW = v3.norm(v3.add(look, v3.mul(C, -1)));
    const RT = v3.norm(v3.cross(FW, v3.norm(v3.mix([0, 0, 1], v3.norm(C), 0.25 * (1 - high))))), UP = v3.cross(RT, FW);
    const S = v3.norm(v3.add(v3.add(v3.mul(RT, -0.74), v3.mul(UP, 0.42)), v3.mul(FW, 0.72)));
    const far = Math.acos(clamp(v3.dot(v, g), -1, 1)), N = far > 0.002 && far < 3.13 ? v3.norm(v3.cross(v, g)) : [0, 0, 1];
    return { C, FW, RT, UP, S, F: 1.55 * Math.min(1, (W / H) * 1.25), g, v, P, J: [...N, far > 0.002 ? far * run : 0], JT: [Math.max(far, 0.002), begun ? smooth(seg(e, 0.05, 0.3)) * (1 - 0.7 * dive) : 0] };
  }
  // where the data center is on screen, for the page's own label (0..1, from the top left)
  function goalOnScreen(u) {
    const c = earthCamera(u), d = v3.add(c.g, v3.mul(c.C, -1)), z = v3.dot(d, c.FW);
    return { x: 0.5 + (v3.dot(d, c.RT) / z) * c.F * (H / W), y: 0.5 - (v3.dot(d, c.UP) / z) * c.F, front: v3.dot(v3.norm(v3.mul(d, -1)), c.g) > 0.02 && z > 0 };
  }

  /* ---------- one frame ---------- */
  function frame(u, t, o = {}) {
    if (!W || !ready("page") || !ready("final") || !ready("down") || !ready("up")) return false;
    const loupe = o.loupe || [0, 0, 1, 0], speed = clamp(Math.abs(o.speed || 0), 0, 3), R = [W, H];
    const list = [];
    const scene = (name, a, vals, after) => { if (a > 0.001 && ready(name)) list.push([name, Object.assign({ R, T: t, A: a }, vals), after]); };

    /* 1. into the page */
    if (u < 2.1) {
      const z = seg(u, 0.32, 1.98), e = z ** 1.25, k = Math.exp(Math.log(1 / 260) * e), w = 1 - k ** 0.75;
      const graze = 1.03 * smooth(seg(u, 0.7, 1.3)) * (1 - smooth(seg(u, 1.70, 1.90)));
      const pitch = 1.02 * Math.sin(Math.PI * smooth(seg(u, 0.38, 1.9))) ** 1.2, roll = 0.16 * Math.sin(Math.PI * smooth(z));
      scene("page", 1 - seg(u, 1.86, 2.0), { tx: { tex: text.name, unit: 0 }, P: [PW, PH], K: [lerp(PW / 2, dot[0] + dot[2] * graze, w), lerp(PH / 2, dot[1] - dot[2] * 0.72 * graze, w), k, pitch], Y: roll, L: loupe, N: [1, 1, 1], X: lerp(0.62, 0.34, seg(u, 1, 1.8)) });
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
    /* 5. a strand of glass, and the message in it */
    if (u > AT.glass - 0.1 && u < AT.tunnel + 0.1) {
      const q = u - AT.glass, k = seg(q, -0.1, 1), into = smooth(seg(q, 0.80, 1.06)), cw = (0.43 * 0.66 * 2) / 9.6, x0 = 3 * k + 0.10 * Math.sin(t * 0.3), mid = x0 + 14.5 * cw, turn = lerp(-0.42, 0.30, smooth(k)) + 0.95 * into;
      const near = 2.45 * Math.max(1, Math.min(1.7, (H / W) * 0.72)), d = lerp(lerp(near + 4.4, near, smooth(seg(q, 0.1, 0.62))), 0.75, into), x = mid - Math.tan(Math.min(turn, 0.9)) * d;
      scene("glass", smooth(seg(q, -0.03, 0.04)), { C: [x, 0.17 * Math.sin(mid * 0.23) + 0.10, 0.26 * Math.sin(mid * 0.17 + 1) - d], V: [turn, -0.13 + 0.10 * into, 0.05 * Math.sin(k * 3 + 1)], H: RED, E: 1, tx: { tex: ASK.tex, unit: 0 }, M: [ASK.w, x0, 74, 1] });
    }
    /* 7. the Earth sits behind the end of the fiber */
    if (u > AT.tunnel + 0.45 && u < AT.hall + 0.16) {
      const c = earthCamera(u), e = u - AT.globe, cam = { C: c.C, FW: c.FW, RT: c.RT, UP: c.UP, F: c.F }, a = 1 - seg(e, 2.31, 2.41), known = goal.la != null;
      scene("earth", a, { ...cam, tx: { tex: map, unit: 0 }, S: c.S, G: c.g, P0: c.v, HD: c.P, J: c.J, JT: c.JT, GA: known ? smooth(seg(e, 1.46, 1.74)) * (1 + 6 * seg(e, 2, 2.35)) : 0 }, () => {
        if (!cityCount || !ready("city")) return;
        use("city", { R, T: t, A: a, ...cam, G: c.v, SPREAD: smooth(seg(e, 0.3, 1.15)) });
        gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(cityVAO); gl.drawArrays(gl.POINTS, 0, cityCount); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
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
      scene("page", smooth(seg(s, -0.12, 0)), { tx: { tex: text.time, unit: 0 }, P: [PW, PH], K: [lerp(PW / 2, c[0], w), lerp(PH / 2, c[1], w), k, 0.95 * Math.sin(Math.PI * smooth(seg(s, 0.05, 1.11))) ** 1.2], Y: -0.2 * Math.sin(Math.PI * smooth(z)), L: [0, 0, 1, 0], N: [on(0.17), on(0.05), on(-0.09)], X: lerp(0.34, 0.62, z) });
    }
    /* 6 and 9. inside the glass, there and back */
    const fiber = (a, end, len, hue, edge, msg, times, flow) => {
      const k = seg(u, a, end), z = len * (0.35 * k + 0.65 * k * k);
      scene("fiber", smooth(seg(u, a - 0.08, a + 0.06)), { Z: [z, len + 0.35, flow, 1], H1: hue, H2: edge, tx: { tex: msg.tex, unit: 0 }, M: [msg.w, times] });
    };
    if (u > AT.tunnel - 0.08 && u < AT.globe + 0.2) fiber(AT.tunnel, AT.globe + 0.18, 76, RED, [0.32, 0.03, 0.05], ASK, 3, t * 9);
    if (u > AT.back - 0.08 && u < AT.streetBack + 0.1) fiber(AT.back, AT.streetBack + 0.08, 62, BLUE, [0.03, 0.05, 0.36], NAME, 3, t * 9);

    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, chain[0].fb); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    for (const [name, vals, after] of list) { use(name, vals); tri(); after && after(); }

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
    const strand = bump(u, AT.glass, AT.glass + 0.2, AT.glass + 0.8, AT.tunnel), macro = Math.max(bump(u, 0.8, 1.2, 1.6, 1.95), 0.9 * bump(u, 2.05, 2.5, 3.3, 3.5), 0.75 * strand, bump(s, 0.2, 0.45, 0.65, 0.95));
    const flash = (a, b, c, hue, k) => v3.mul(hue, bump(u, a, b, b, c) ** 2 * k);
    let FC = [0, 0, 0];
    for (const f of [[AT.room, 0.16, 0.22, [1, 0.22, 0.10], 2.4], [AT.glass, 0.16, 0.20, [1, 0.22, 0.10], 3.2], [AT.tunnel, 0.12, 0.16, [1, 0.22, 0.10], 2.2], [AT.hall + 0.06, 0.18, 0.22, [0.35, 1, 0.62], 3], [AT.back, 0.14, 0.20, [0.16, 0.36, 1], 3.2]]) FC = v3.add(FC, flash(f[0] - f[1], f[0], f[0] + f[2], f[3], f[4]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    use("final", {
      tx: { tex: chain[0].tex, unit: 0 }, b0: { tex: chain[plain ? 0 : 2].tex, unit: 1 }, b1: { tex: chain[plain ? 0 : 1].tex, unit: 2 },
      R, T: t % 61, BL: plain ? 0 : 0.24 * film, TN: film, CA: film * (0.012 + 0.02 * speed), GR: 0.055 * film, VG: 0.62 * film, DF: [macro, strand > 0 ? 0.62 : u < 2 || s > -0.2 ? 0.46 : 0.42, strand > 0 ? 0.42 : u < 2 || s > -0.2 ? 0.34 : 0.30], FC, SC: [lerp(H > W ? 0.67 : 0.84, 1.05, bright) * dim, lerp(0.7, 1, 1 - seg(u, 1.8, 2)) * dim],
    });
    tri();
    return true;
  }

  return { gl, soft, canvas, frame, resize, setText, setMap, setCities, setGoal, setDot, goalOnScreen, warm, reach, broken, ready: () => Object.keys(sources).every(settled), pageReady: () => ["page", "down", "up", "final"].every(ready), get size() { return [W, H]; } };
}
