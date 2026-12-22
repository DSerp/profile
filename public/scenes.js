// Three of the film's scenes: the room the request crosses, the street it runs under,
// and the undersea cable it runs through as light. film.js draws them; see there for how.
//
// Each uses the uniforms C (camera), V (turn, tilt, roll), H (the light's colour) and E (how lit the scene is).

const AIM = `
vec3 aim(vec2 uv,float f){
  uv=rot(V.z)*uv;vec3 d=normalize(vec3(uv.x,uv.y,f));
  float cp=cos(V.y),sp=sin(V.y);d.yz=vec2(d.y*cp+d.z*sp,d.z*cp-d.y*sp);
  float cy=cos(V.x),sy=sin(V.x);d.xz=vec2(d.x*cy+d.z*sy,d.z*cy-d.x*sy);return d;
}`;

/* A living room at night. The only light that moves is the radio wave: shells spreading from one point,
   drawn in the air and as rings where they sweep over the furniture. */
export const ROOM = `
uniform vec3 C,V,H;uniform vec4 Q;uniform float E;   // Q: where the wave starts, how far it has spread
${AIM}
const vec3 LO=vec3(-2.7,0.,-1.4),HI=vec3(2.7,2.6,5.4);
const vec4 WIN=vec4(-1.55,.85,.55,2.25);             // the window, on the far wall
const float GAP=.36;                                 // between one shell and the next
float bt,bi;vec3 bn;
void bx(vec3 o,vec3 k,vec3 a,vec3 b,float id){
  vec3 p=(a-o)*k,q=(b-o)*k,l=min(p,q),h=max(p,q);
  float n=max(max(l.x,l.y),l.z),f=min(min(h.x,h.y),h.z);
  if(n<f&&n>0.&&n<bt){bt=n;bi=id;bn=n==l.x?vec3(-sign(k.x),0.,0.):n==l.y?vec3(0.,-sign(k.y),0.):vec3(0.,0.,-sign(k.z));}
}
void things(vec3 o,vec3 rd){
  vec3 k=1./(rd+vec3(1.3e-5,1.7e-5,1.1e-5)),h=max((LO-o)*k,(HI-o)*k);
  bt=min(min(h.x,h.y),h.z);bi=0.;bn=bt==h.x?vec3(-sign(k.x),0.,0.):bt==h.y?vec3(0.,-sign(k.y),0.):vec3(0.,0.,-sign(k.z));
  bx(o,k,vec3(-2.62,0.,1.5),vec3(-1.55,.42,3.9),1.);     // sofa
  bx(o,k,vec3(-2.70,.3,1.5),vec3(-2.36,.86,3.9),1.);
  bx(o,k,vec3(-2.66,0.,1.28),vec3(-1.50,.62,1.5),1.);
  bx(o,k,vec3(-2.66,0.,3.9),vec3(-1.50,.62,4.12),1.);
  bx(o,k,vec3(2.32,0.,.9),vec3(2.70,2.16,3.4),2.);       // bookcase
  bx(o,k,vec3(-.95,.36,2.0),vec3(.05,.40,3.3),3.);       // low table
  bx(o,k,vec3(-.92,0.,2.03),vec3(.02,.36,2.07),3.);
  bx(o,k,vec3(-.92,0.,3.23),vec3(.02,.36,3.27),3.);
  bx(o,k,vec3(-.74,.40,2.42),vec3(-.44,.465,2.80),2.5);
  bx(o,k,vec3(.95,0.,4.93),vec3(2.32,.74,5.4),4.);       // sideboard, with the router on it
  bx(o,k,vec3(1.33,.74,5.02),vec3(1.77,.79,5.26),5.);
  bx(o,k,vec3(1.36,.79,5.20),vec3(1.38,1.08,5.22),5.5);
  bx(o,k,vec3(1.72,.79,5.20),vec3(1.74,1.08,5.22),5.5);
  bx(o,k,vec3(-1.0,.70,-1.3),vec3(1.0,.74,-.22),6.);     // desk, with the laptop on it
  bx(o,k,vec3(-1.0,0.,-1.3),vec3(-.95,.70,-.22),6.);
  bx(o,k,vec3(.95,0.,-1.3),vec3(1.0,.70,-.22),6.);
  bx(o,k,vec3(-.19,.74,-.64),vec3(.19,.755,-.38),7.);
  bx(o,k,vec3(-.19,.755,-.655),vec3(.19,1.0,-.645),8.);
}
vec3 outside(vec3 rd){                               // the city, out of focus
  float y=rd.y/max(rd.z,.2),x=rd.x/max(rd.z,.2);
  vec3 c=mix(vec3(.030,.034,.060),vec3(.004,.006,.014),smoothstep(-.05,.55,y));
  for(int i=0;i<2;i++){float s=i==0?9.:15.,b=floor(x*s+float(i)*3.7),top=.02+.30*hash(vec2(b,8.+float(i)))*(i==0?1.:.6);
    if(y<top){c*=.35;vec2 g=vec2(x*s*3.,y*42.);vec2 q=fract(g)-.5;float on=step(.60,hash(floor(g)+float(i)*31.));
      c+=mix(vec3(1.,.62,.28),vec3(.7,.8,1.),step(.8,hash(floor(g)+5.)))*on*smoothstep(.5,.1,length(q))*(i==0?.34:.16);}}
  return c;
}
// the wave where it touches something
float rings(vec3 p,vec3 n){
  vec3 d=Q.xyz-p;float r=length(d),x=(r-.05)/GAP-T*1.5,m=floor(x+.5),k=x-m;
  float on=.22+.78*step(.40,hash(vec2(-m+900.,3.)));
  float fall=smoothstep(Q.w,Q.w-.6,r)/(1.+r*r*.16);
  return (exp(-k*k*150.)*2.6+exp(-k*k*18.)*.30)*on*fall*(.25+.75*sat(dot(n,d/r)));
}
vec3 shade(vec3 p,vec3 n,float id,vec3 rd,float t,out float gloss){
  vec3 a=vec3(.30,.29,.28);gloss=0.;float fp=t*1.2/min(R.x,R.y);
  if(id<.5){
    if(n.y>.5){                                      // floorboards and a rug
      float w=floor(p.x/.17),j=floor(p.z/1.3+hash(vec2(w,2.))*9.);a=vec3(.30,.20,.13)*(.55+.7*hash(vec2(w,j)))*(.8+.35*vn(p.xz*vec2(70.,5.)));
      a*=smoothstep(0.,.008+fp,abs(fract(p.x/.17)-.5)*-.17+.085);gloss=.55;
      vec2 q=abs(p.xz-vec2(-.45,2.65))-vec2(1.05,1.25);if(max(q.x,q.y)<0.){gloss=0.;a=vec3(.34,.30,.27)*(.7+.5*vn(p.xz*160.))*(.75+.25*step(.0,abs(max(q.x,q.y)+.12)-.018));}
    }else if(n.z<-.5){                               // the far wall and its window
      vec2 w=p.xy;vec2 q=max(WIN.xy-w,w-WIN.zw);float e=max(q.x,q.y);
      if(e<0.){float bar=min(abs(w.x+.5),abs(w.y-1.72));if(e<-.035&&bar>.018)return outside(rd)*E;a=vec3(.5);}
      else{float cu=smoothstep(.62,.58,max(WIN.x-w.x,w.x-WIN.z))*step(.30,w.y);a=mix(vec3(.38,.37,.36),vec3(.42,.38,.34)*(.55+.45*sin(w.x*62.+sin(w.y*2.)*.6)),cu*step(0.,max(WIN.x-w.x,w.x-WIN.z)));}
    }else if(n.x>.5){vec2 q=abs(p.zy-vec2(2.1,1.62))-vec2(.30,.38),s=abs(p.zy-vec2(3.15,1.55))-vec2(.42,.30);float d=min(max(q.x,q.y),max(s.x,s.y));
      a=d<0.?(d>-.03?vec3(.08):vec3(.6)*(.35+.75*vn(p.zy*7.+floor(p.z)*9.))):vec3(.38,.37,.36);}
    else a=vec3(.38,.37,.36);
  }else if(id<1.5)a=vec3(.26,.27,.31)*(.75+.35*vn(p.xz*90.+p.y*50.))*(p.y>.40&&n.y>.5?smoothstep(0.,.02,abs(fract((p.z-1.5)/.8)-.5)*-.8+.4):1.);
  else if(id<2.2&&n.x<-.5){                          // books
    float s=.42,k=floor(p.y/s),y=p.y-k*s,b=p.z*24.+hash(vec2(k,1.))*5.,w=floor(b),bh=.20+.13*hash(vec2(w,k));
    a=y<.03?vec3(.24,.17,.12):y<bh+.03?mix(vec3(.40,.16,.12),vec3(.16,.26,.36),hash(vec2(w,k+3.)))*(.6+.9*hash(vec2(w,k+7.)))*smoothstep(0.,.12,.5-abs(fract(b)-.5)):vec3(.025);
  }else if(id<2.2)a=vec3(.24,.17,.12);
  else if(id<2.8)a=vec3(.5,.45,.36);
  else if(id<4.5||id>5.8&&id<6.5){a=vec3(.32,.22,.15)*(.7+.5*vn(p.xz*vec2(60.,6.)+p.y*40.));gloss=n.y>.5?.35:.0;}
  else if(id<5.8)a=vec3(.42);
  else a=id>7.5?vec3(.02):vec3(.35);
  // moonlight through the window
  vec3 L=normalize(vec3(-.20,.52,1.));vec3 q=p+L*((HI.z-p.z)/L.z);
  float win=smoothstep(0.,.10,min(min(q.x-WIN.x,WIN.z-q.x),min(q.y-WIN.y,WIN.w-q.y)))*smoothstep(.02,.07,min(abs(q.x+.5),abs(q.y-1.72)));
  vec3 c=a*(vec3(.20,.29,.50)*1.5*win*sat(dot(n,L))+vec3(.046,.056,.084)*(.65+.35*n.y)+vec3(.10,.13,.21)*sat(dot(n,normalize(vec3(-.3,.35,1.))))/(1.+.12*dot(p-vec3(-.5,1.5,5.4),p-vec3(-.5,1.5,5.4))))*E;
  c+=(a+.07)*H*rings(p,n)*2.1;
  if(id>4.9&&id<5.2&&n.z<-.5){                       // the router's lights
    float k=floor((p.x-1.36)/.05);vec2 g=vec2((p.x-1.36)/.05-k-.5,(p.y-.765)/.05);if(k>=0.&&k<6.)c+=mix(vec3(.8,1.,.9),H,step(.5,hash(vec2(k,floor(T*9.)))))*smoothstep(.16,.08,length(g))*3.*E;}
  if(id>7.5&&n.z>.5){vec2 g=abs(p.xy-vec2(0.,.8775))-vec2(.178,.111);c+=vec3(.020,.024,.034)*step(max(g.x,g.y),0.)*E;}
  return c;
}
vec3 shells(vec3 o,vec3 rd,float tm){
  vec3 d=Q.xyz-o;float tc=dot(d,rd),b2=dot(d,d)-tc*tc,c=0.,ph=T*1.5,f=fract(ph),n0=floor(ph);
  for(int i=0;i<18;i++){
    float r=(float(i)+f)*GAP+.05;if(r>Q.w)break;float s2=r*r-b2;if(s2<=0.)continue;float s=sqrt(s2);
    float on=.22+.78*step(.40,hash(vec2(n0-float(i)+900.,3.)));
    float a=step(.05,tc-s)*step(tc-s,tm)+step(.05,tc+s)*step(tc+s,tm);
    c+=(min(r/s,11.)-1.)/(1.+r*r*.26)*on*a*smoothstep(Q.w,Q.w-.6,r)*smoothstep(0.,.25,r);}
  return H*c*.075;
}
void main(){
  vec3 rd=aim((vUv-.5)*R/min(R.y,R.x*1.3),.98);
  things(C,rd);float t=bt,g,g2;vec3 p=C+rd*t,n=bn,col=shade(p,n,bi,rd,t,g);
  if(g>0.){vec3 rr=reflect(rd,n);float f=(.05+.95*pow(1.-sat(-dot(rd,n)),4.))*g;things(p+n*.002,rr);col+=shade(p+rr*bt,bn,bi,rr,t+bt,g2)*f;}
  col+=shells(C,rd,t);
  vec3 d=Q.xyz-C;float al=dot(d,rd),of=length(d-rd*al);
  if(al>0.&&al<t+.3)col+=H*.0030/(.0010+of*of)*.5+vec3(1.)*.0004/(.0002+of*of)*.4;
  O=vec4(col,1.)*A;
}`;

/* A city at night from the air. The roads show the cables that run under them, and one carries the request. */
export const STREET = `
uniform vec3 C,V,H;uniform vec2 Q;uniform float E;   // Q: how far the request has got, and which way it runs
${AIM}
const float S=.5,TOP=3.4;
float tall(vec2 c){
  float h=hash(c+3.),town=smoothstep(14.,40.,c.y)*exp(-c.x*c.x*.0060)*(1.-smoothstep(62.,84.,c.y));
  return .07+.11*h+town*(.16+3.0*pow(hash(c+41.),4.5));
}
bool city(vec3 o,vec3 rd,out float t,out vec3 n,out vec2 c,out float h){
  float t0=0.;h=0.;t=1e5;n=vec3(0);c=vec2(0);
  if(o.y>TOP){if(rd.y>=0.)return false;t0=(TOP-o.y)/rd.y;}
  vec3 k=1./(rd+vec3(1.3e-5));vec2 p=o.xz+rd.xz*t0;c=floor(p/S);
  vec2 st=sign(k.xz),tn=((c+max(st,0.))*S-o.xz)*k.xz,dt=abs(S*k.xz);
  for(int i=0;i<88;i++){
    h=tall(c);vec2 e=mod(c,2.),a=c*S+mix(vec2(.135),vec2(.018),e),b=(c+1.)*S-mix(vec2(.018),vec2(.135),e);
    vec3 l=(vec3(a.x,0.,a.y)-o)*k,q=(vec3(b.x,h,b.y)-o)*k,mn=min(l,q),mx=max(l,q);
    float N=max(max(mn.x,mn.y),mn.z),F=min(min(mx.x,mx.y),mx.z);
    if(N<F&&N>0.){t=N;n=N==mn.x?vec3(-st.x,0.,0.):N==mn.y?vec3(0.,1.,0.):vec3(0.,0.,-st.y);return true;}
    if(tn.x<tn.y){t0=tn.x;tn.x+=dt.x;c.x+=st.x;}else{t0=tn.y;tn.y+=dt.y;c.y+=st.y;}
    float y=o.y+rd.y*t0;if(y<0.||y>TOP&&rd.y>0.||t0>46.)return false;
  }
  return false;
}
float run(float z){float b=(Q.x-z)*Q.y;return b>0.?.34+.66*exp(-b*.35):exp(b*5.);} // bright at the head, glowing behind it
void main(){
  vec3 rd=aim((vUv-.5)*R/min(R.y,R.x*1.3),1.12),n,col;float t,h,fp0=1.05/min(R.y,R.x*1.3);vec2 c;
  vec3 haze=vec3(.040,.034,.052);
  bool hit=city(C,rd,t,n,c,h);float tg=rd.y<0.?-C.y/rd.y:1e5;
  if(hit&&t<tg){
    vec3 p=C+rd*t;float fp=fp0*t/max(.15,abs(dot(rd,n)));
    vec3 body=vec3(.055,.058,.070)*(.6+.8*hash(c+7.));
    if(n.y>.5){                                      // roofs
      vec2 g=p.xz*22.;col=body*(.22+.25*step(.80,hash(floor(g)+c))*sat(1.5-fp*30.));
      if(h>1.6&&hash(c+2.)>.4){vec2 m=(c+.5)*S+mix(vec2(.058),vec2(-.058),mod(c,2.));col+=vec3(1.,.95,.85)*.0006/(.0004+dot(p.xz-m,p.xz-m))*(.5+.5*sin(T*2.+h*9.))*.5;}
    }else{                                           // walls of windows
      float x=abs(n.x)>.5?p.z:p.x;vec2 sz=h>.5?vec2(.026,.036):vec2(.036,.050),g=vec2(x,p.y)/sz,i=floor(g),f=fract(g)-.5;
      float w=hash(i+c*17.+n.xz*5.),fl=hash(vec2(i.y,c.x*3.+c.y)),lit=step(h>.5?.62:.70,w*.75+fl*.25+.08);
      float pane=smoothstep(.36,.28,abs(f.x))*smoothstep(.36,.26,abs(f.y)),sharp=sat(1.7-fp/sz.x*1.5);
      vec3 wc=mix(vec3(1.,.60,.26),vec3(.72,.84,1.),step(.78,hash(i.yy+c)))*(.35+.9*hash(i+c+9.));
      col=body*.20+mix(vec3(.85,.55,.30)*.13,wc*lit*pane*.95,sharp);
      col+=vec3(1.,.55,.22)*.05*exp(-p.y*14.);       // lamplight from the road
      float dx=abs(p.x);col+=H*run(p.z)*.018/(.03+dx*dx)*exp(-p.y*3.2)*(abs(n.x)>.5?1.:.35);
    }
    col*=E;
  }else if(tg<46.){
    t=tg;vec3 p=C+rd*t;float fp=fp0*t/max(.08,-rd.y);
    vec2 r=floor(p.xz+.5),d=p.xz-r,a=abs(d);float road=max(smoothstep(.125+fp,.115,a.x),smoothstep(.125+fp,.115,a.y));
    col=mix(vec3(.010,.013,.011),vec3(.017,.018,.022)*(.7+.5*vn(p.xz*50.)),road);
    // lamps on both kerbs, and the cars between them
    vec2 lz=vec2(a.x-.112,(fract(p.z*3.)-.5)/3.),lx=vec2(a.y-.112,(fract(p.x*3.)-.5)/3.);
    float lamp=(1./(1.+dot(lz,lz)*900.)+1./(1.+dot(lx,lx)*900.))*road+exp(-dot(lz,lz)*9000.)*1.6+exp(-dot(lx,lx)*9000.)*1.6;
    col+=vec3(1.,.58,.24)*mix(.17,lamp*.34,sat(1.6-fp*9.))*max(road,.25);
    float lane=sign(d.x)*step(a.y,2.)*step(.13,a.y),cz=p.z*2.1-sign(d.x)*T*(.5+.35*hash(vec2(r.x,sign(d.x)))),ci=floor(cz),cf=fract(cz)-.5;
    float car=step(.55,hash(vec2(ci,r.x*2.+sign(d.x))))*exp(-(pow((a.x-.050)/.008,2.)+pow(cf/.030,2.)));
    col+=vec3(1.,.93,.80)*car*2.4*sat(1.5-fp*18.);
    // cables under every road, busy with other people's traffic
    float k=min(a.x+step(.13,a.x),a.y+step(.13,a.y)),al=a.x<a.y?p.z:p.x,id=a.x<a.y?r.x:r.y+50.,sp=.4+.6*hash(vec2(id,4.)),sg=hash(vec2(id,6.))>.5?1.:-1.;
    float bead=pow(fract(al*.55*sg-T*sp+hash(vec2(id,2.))),10.);
    float mine=step(abs(p.x),.5);
    col+=vec3(.55,.70,1.)*(smoothstep(.006+fp,.0,k)*(.05+1.1*bead))*(1.-mine*step(a.x,.13))*.8;
    float x=abs(p.x),rn=run(p.z);
    col+=H*rn*(smoothstep(.012+fp,.0,x)*2.6+.0060/(.0045+x*x))*1.0;
    col*=mix(1.,E,.8);
  }else{                                             // sky
    t=46.;float y=max(rd.y,0.);col=mix(vec3(.105,.062,.052),vec3(.006,.008,.018),smoothstep(0.,.30,y))*E;
  }
  float fog=1.-exp(-max(0.,t-1.2)*.050);col=mix(col,(haze+vec3(.055,.024,.012)*exp(-abs(rd.y)*7.))*E,fog);
  vec3 q=vec3(0.,.012,Q.x)-C;float al=dot(q,rd),of=length(q-rd*al);
  if(al>0.&&al<t+.5)col+=H*.0060/(.0010+of*of)*.45+vec3(1.)*.0007/(.0002+of*of)*.4;
  O=vec4(col,1.)*A;
}`;

/* An undersea cable, cut back in steps to show what is in it: tarred yarn, steel wires, polyethylene, copper, finer steel wires,
   a steel tube, and in that twelve glass fibers in the industry's standard colours. The request leaves in the red one and the page
   comes home in the blue one, because fibers work in pairs, one for each direction. The fibers are drawn much too thick, so they show. */
export const CABLE = `
uniform vec3 C,V,H,Q;uniform vec2 B;                 // Q: where the light has got to, which way it runs, where the fibers end. B: focus, blur
${AIM}
const float X0=.45,X1=2.05,X2=3.15,X3=4.35,X4=5.35,X5=6.3; // where each layer is cut, from the outside in
const float RF=.062,BARE=1.25;                       // the fibers, and how much of their ends is bare glass
float what,which;
// How long a ray takes to cover a distance: across the cable, across its winding wires, back towards the start, on towards the end.
// Everything here runs along x, so a ray that looks along the cable can take long steps. All 1 gives plain distances.
float kr=1.,kw=1.,kb=1.,kf=1.;
void pace(vec3 d){float a=length(d.yz),x=abs(d.x);kr=1./(a+.30*x);kw=1./(a+.72*x);kb=d.x<-.001?1./x:1e3;kf=d.x>.001?1./x:1e3;}
vec2 sway(float x){return vec2(.20*sin(x*.23)+.05*sin(x*.61+2.),.24*sin(x*.17+1.));}
const vec2 SEAT[12]=vec2[12](vec2(0.0801,-0.2209),vec2(-0.0807,-0.2207),vec2(-0.2037,-0.1172),vec2(-0.2314,0.0411),vec2(-0.1508,0.1802),vec2(0.0003,0.2350),vec2(0.1513,0.1798),vec2(0.2315,0.0405),vec2(0.2033,-0.1178),vec2(0.0702,0.0480),vec2(-0.0766,0.0368),vec2(0.0065,-0.0848));  // in the tube: nine around three
float spread(float x){return smoothstep(X5,X5+6.5,x);}
vec2 fiber(float i,float x,float s){                 // where fiber i is, measured from the middle of the cable. s: how far they have spread
  vec2 e=SEAT[int(i)];float w=sin(x*.5+i*2.4);return (1.+2.3*s)*(e+.35*s*w*vec2(-e.y,e.x))+s*vec2(.07*w-.12*s,.05-.10*w*w);
}
vec2 fiber(float i,float x){return fiber(i,x,spread(x));}
float tip(float i){return i==(Q.y>0.?0.:1.)?Q.z:Q.z-.25-1.5*hash(vec2(i,77.));}
float thick(float i,float x){return x>tip(i)-BARE?.040:RF;}
// wires laid side by side around the middle, winding slowly: how many, how far out, how fast they turn, where they are cut
float wires(vec2 q,float r,float x,float n,float m,float turn,float cut,out float id){
  float a=atan(q.y,q.x)+turn*x,k=floor(a*n/TAU+.5);a-=k*TAU/n;id=mod(k,n);
  return max((length(vec2(r*cos(a)-m,r*sin(a)))-m*sin(3.14159/n)*.985)*kw,(x-cut-.20*hash(vec2(id,n)))*kb);
}
float map(vec3 p){
  vec2 q=p.yz-sway(p.x);float r=length(q),x=p.x,id,d=max((r-1.46)*kr,(x-X0)*kb),e;what=1.;which=0.;
  if(x<X1+.6||r>1.5){e=wires(q,r,x,22.,1.15,.55,X1,id);if(e<d){d=e;what=2.;which=id;}}
  e=max((r-.97)*kr,(x-X2)*kb);if(e<d){d=e;what=3.;}
  e=max((r-.66)*kr,(x-X3)*kb);if(e<d){d=e;what=4.;}
  if(x<X4+.6||r>.8){e=wires(q,r,x,12.,.52,-.75,X4,id);if(e<d){d=e;what=5.;which=id;}}
  e=max((abs(r-.352)-.018)*kr,(x-X5)*kb);if(e<d){d=e;what=6.;}
  float s=spread(x),near=max((r-.36-.68*s)*kr,(X5-.7-x)*kf);
  if(near>.12){if(near<d){d=near;what=0.;}return d;}
  for(int i=0;i<12+HOLD;i++){float k=float(i);float l=length(q-fiber(k,x,s)),end=x-tip(k);e=min(max((l-.040)*kr,end*kb),max((l-RF)*kr,(end+BARE)*kb));if(e<d){d=e;what=7.;which=k;}}
  return d;
}
float lit(float x){float b=(Q.x-x)*Q.y;return b>0.?.34+.66*exp(-b*.42):exp(b*5.);}   // brightest at the head, glowing behind it
float packet(float x){                               // the flashes that follow it
  float a=x*.62-T*.55*Q.y,i=floor(a),f=a-i-.5,k=hash(vec2(i,41.));return .25+1.5*step(.35,k)*exp(-f*f*22.)+2.2*exp(-pow((x-Q.x)*1.5,2.));
}
// The lamps around it: a long soft one above and in front, a thin one behind, a faint one low down. soft: how rough the surface is.
vec3 studio(vec3 d,float soft){
  float a=atan(d.y,-d.z),w=.05+soft,e=.72+.28*sin(d.x*2.6+.8);
  vec3 c=vec3(1.,.96,.90)*smoothstep(.70-w,.70+w,a)*smoothstep(1.32+w,1.32-w,a)*1.7*e/(1.+soft*1.8);
  c+=vec3(.50,.68,1.)*smoothstep(2.36-w,2.36+w,a)*smoothstep(2.66+w,2.66-w,a)*1.5/(1.+soft*2.);
  c+=vec3(.40,.52,.80)*smoothstep(-.80-w,-.80+w,a)*smoothstep(-.50+w,-.50-w,a)*.42/(1.+soft*2.);
  return c*smoothstep(1.02,.55,abs(d.x))+vec3(.016,.020,.030)*(1.3+d.y);
}
const vec3 COAT[12]=vec3[12](vec3(.80,.03,.02),vec3(.02,.13,.85),vec3(1.,.25,.015),vec3(.02,.42,.10),vec3(.22,.085,.03),vec3(.18,.20,.24),vec3(.72,.73,.72),vec3(.015,.015,.02),vec3(.95,.54,.015),vec3(.22,.05,.50),vec3(.85,.20,.32),vec3(.03,.50,.55));
vec4 look(vec3 rd){
  float hero=Q.y>0.?0.:1.,fpk=1./(1.9*min(R.y,R.x*1.3));
  vec3 col=mix(vec3(.004,.005,.009),vec3(.016,.020,.034),smoothstep(-.5,.6,rd.y));
  for(int j=0;j<2+HOLD;j++){float z=j==0?9.:15.;vec2 g=vec2(atan(rd.x,rd.z),rd.y)*z+float(j)*40.,i=floor(g),f=fract(g)-.5-(vec2(hash(i+3.),hash(i+4.))-.5)*.4;float h=hash(i+9.),q=length(f)/(.16+.12*hash(i+6.));  // far lamps, already as wide as the lens would blur them
    col+=mix(vec3(.42,.62,1.),vec3(1.,.58,.28),step(.45,hash(i+12.)))*step(.85,h)*smoothstep(1.04,.96,q)*(.55+.45*smoothstep(.5,1.,q))*(.04+.17*pow(hash(i+21.),2.));}
  // nothing is further than 1.8 from the x axis
  float a2=dot(rd.yz,rd.yz),b2=dot(C.yz,rd.yz),h2=b2*b2-a2*(dot(C.yz,C.yz)-3.24);if(h2<0.)return vec4(col,.10);
  float t=max(.004,(-b2-sqrt(h2))/a2),far=min(44.,(-b2+sqrt(h2))/a2),d=0.;bool hit=false;vec3 p;pace(rd);
  for(int i=0;i<80;i++){p=C+rd*t;d=map(p);if(d<.0008*t){hit=true;break;}t+=d*.94;if(t>far||(p.x>Q.z+.1&&rd.x>0.))break;}
  if(!hit)return vec4(col,.10);
  kr=kw=kb=kf=1.;float m=what,id=which,fp=t*fpk;vec2 q=p.yz-sway(p.x);float r=length(q);
  vec3 n=vec3(0.);
  if(m>6.5){vec2 l=q-fiber(id,p.x);float rl=length(l);l/=max(rl,1e-6);float end=p.x-tip(id);n=end>rl-.044||(rl>.043&&end+BARE>rl-RF-.002)?vec3(1.,0.,0.):normalize(vec3(-dot(l,(sway(p.x+.05)+fiber(id,p.x+.05)-sway(p.x-.05)-fiber(id,p.x-.05))*10.),l));}
  else for(int i=0;i<4+HOLD;i++){vec3 e=(vec3(float(((i+3)>>1)&1),float((i>>1)&1),float(i&1))*2.-1.)*.5773;n+=e*map(p+e*max(.0012,fp));}n=normalize(n);
  float nv=sat(-dot(n,rd)),fr=pow(1.-nv,4.),key=sat(dot(n,normalize(vec3(.12,.80,-.60)))),fill=sat(dot(n,normalize(vec3(.35,-.45,-.80)))),cut=smoothstep(.55,.85,n.x);
  vec3 rr=reflect(rd,n);
  // shade where a layer meets the one it comes out of
  float gap=p.x-(m<1.5?-9.:m<2.5?X0:m<3.5?X1+.1:m<4.5?X2:m<5.5?X3:m<6.5?X4+.1:X5),ao=m<6.5?mix(.22,1.,smoothstep(-.02,.42,gap)):1.;ao=mix(ao,1.,cut*.6);
  // the request's light, in the open past the end of the tube
  vec2 hv=sway(p.x)+fiber(hero,p.x)-p.yz;float open=smoothstep(X5-.25,X5+.1,p.x),hd=dot(hv,hv);
  vec3 mouth=vec3(X5+.35,sway(X5)+fiber(hero,X5+.35))-p;float md=dot(mouth,mouth);
  vec3 glow=H*(open*lit(p.x)*(.35+.65*packet(p.x))*.030/(.012+hd)*(.25+.75*sat(dot(n.yz,hv)/sqrt(max(hd,1e-5))))+(1.-open)*lit(X5+.3)*.16*sat(dot(n,mouth)/sqrt(md)+.15)/(.10+md));
  // and as it shows in anything shiny
  vec3 mir=vec3(0.);{float l=max(dot(rr.yz,rr.yz),.004),k=dot(hv,rr.yz)/l,x=p.x+rr.x*k,o=abs(hv.x*rr.z-hv.y*rr.y)/sqrt(l);if(k>0.&&x>X5&&x<Q.z)mir=H*lit(x)*packet(x)*(.0030/(.0030+o*o))*.9/(1.+k*.6);}
  // The slow parts, noise and lamps, are each written once and fed by whichever surface was hit. It keeps the shader quick to compile.
  vec3 low=normalize(vec3(.12,.80,-.60));float an=atan(q.y,q.x),k=hash(vec2(id,m)),soft=sat(dot(n,low)*.7+.3);
  float ya=(an+.95*p.x)*46./TAU,yw=fract(ya)-.5,yn=mod(floor(ya),46.);                                          // the yarn: across one strand, and which
  vec2 l=vec2(0.),g0=vec2(p.x*2.3+k*40.,k*9.),g1=vec2(0.);float rl=0.,w=1.,on=0.,bare=0.,end=0.,kin=0.;
  if(m<1.5){g0=vec2(yw*13.+yn*7.,p.x*5.+yn*3.);g1=vec2(yw*31.+yn*3.,p.x*11.);}
  else if(m>3.5&&m<4.5)g0=vec2(p.x*1.7,an*70.);
  else if(m>6.5){
    l=q-fiber(id,p.x);rl=length(l);w=thick(id,p.x);on=id==hero?1.:0.;bare=step(tip(id)-BARE,p.x);end=cut>.5&&p.x>tip(id)-.02?1.:0.;kin=hash(vec2(id,3.));
    g0=end>.5?l*330.+vec2(T*.7,0.):vec2(p.x*60.+id*9.,atan(l.x,l.y)*9.);g1=l*760.-T*.5;
  }
  float v0=0.,v1=0.,grit=0.,fine=0.;
  for(int i=0;i<5+HOLD;i++){float v=vn(i==0?g0:i==1?g1:i==2?vec2(p.x*7.,an*9.):i==3?p.xy*60.:p.xz*140.);if(i==0)v0=v;else if(i==1)v1=v;else if(i==2)grit=v;else fine+=v*(i==3?.6:.4);}
  float strand=v0*.6+v1*.4,groove=smoothstep(.5,.30,abs(yw)),steel=m<2.5||(m>4.5&&m<5.5)?1.:0.;
  float rough=m<1.5?.45:steel>.5?(m<3.?.16:.10)+.10*grit:m<3.5?.12:m<4.5?.09+.10*v0:m<6.5?.05:.03;
  vec3 nn=m<1.5?normalize(n+normalize(vec3(.35,-q.y/r,q.x/r))*(yw*1.25+(strand-.5)*.55)*(1.-cut)):n;
  // through a fiber: the ray bends going in and again going out. off: how far from the middle it passes, 0 to 1
  vec3 rf=refract(rd,n,1./1.46);float ry=max(dot(rf.yz,rf.yz),.02),off=abs(l.x*rf.z-l.y*rf.y)/sqrt(ry)/w;
  vec2 l2=l-rf.yz*2.*dot(l,rf.yz)/ry;vec3 sh=vec3(0.),thru=sh;
  for(int i=0;i<2+HOLD;i++){if(i==1&&m<6.5)break;vec3 c=studio(i==0?reflect(rd,nn):normalize(rf+vec3(0.,normalize(l2+1e-5)*.35)),i==0?rough:.10);if(i==0)sh=c;else thru=c;}
  float pulse=lit(p.x)*packet(p.x),blur=clamp((t-B.x)/t*B.y,-1.,1.),shine=.8;vec3 face=vec3(0.);
  if(m<1.5){                                         // yarn soaked in tar, with a yellow stripe
    vec3 base=mix(vec3(.014,.014,.016),vec3(.60,.36,.015),step(yn,2.5))*(.45+.9*strand);shine=.03;
    col=base*(sat(dot(nn,low))*1.5+fill*.35+.10)*mix(.25,1.,groove)+sh*(.035+.16*fr)*mix(.3,1.,groove)*(.5+strand);
    face=vec3(.020,.020,.022)*(.4+1.3*fine)*(.5+key);
  }else if(steel>.5){                                // steel wires, galvanized
    vec3 tint=m<3.?vec3(.60,.64,.70):vec3(.70,.71,.74);shine=m<3.?.55:.8;
    col=tint*(.82+.30*k)*(sh*(.80+.35*fine)+vec3(.030,.034,.042)*(key+.35*fill+.3))*(.75+.5*smoothstep(.25,.75,v0*.6+grit*.4));
    face=tint*(.16+.30*fine)*(.35+key+.5*fill);
  }else if(m<3.5){                                   // polyethylene: milky, so light goes a little way in
    vec3 base=vec3(.74,.77,.78);shine=.12;
    col=base*(.05+.40*soft+.10*fill)*(.94+.10*grit)+sh*(.05+.60*fr)+base*vec3(.8,.9,1.)*.05*pow(1.-nv,2.);
    face=base*(.13+.22*key+.18*fill)*(.9+.2*fine);
  }else if(m<4.5){                                   // copper, with the seam where the tape was closed
    vec3 tint=vec3(.98,.47,.26);shine=.75;
    col=(tint*(sh*(.85+.25*v0)+vec3(.075,.050,.040)*(key+.5*fill+.25))+tint*fr*.10)*(1.-.35*smoothstep(.030,.010,abs(an+1.05)));
    face=tint*(.18+.42*key+.40*fill)*(.75+.5*fine);
  }else if(m<6.5){                                   // the steel tube, and the light inside it
    vec3 tint=vec3(.74,.76,.80);col=r<.345?vec3(.012,.014,.020)+H*lit(p.x)*.10*open:tint*(sh+vec3(.022,.026,.034)*(key+.4*fill+.3));
    face=r<.334?col:tint*(.22+.5*key+.4*fill);
  }else{
    vec3 coat=COAT[int(id)];
    if(end>.5){                                      // a fiber's polished end. Laser light always lands grainy
      float c=w*.56,core=smoothstep(c+fp,c-fp,rl),grain=.62+.76*v0*(.5+v1),go=on*smoothstep(-1.2,.1,Q.y>0.?Q.x-Q.z:1.),u=rl*rl/(w*w);
      col=vec3(.10,.13,.19)*smoothstep(-1.,1.4,(l.x-l.y*.6)/w)*.55+vec3(.014,.018,.028)+vec3(.35,.45,.6)*.10*smoothstep(w*.07+fp,0.,abs(rl-w*.94));
      col+=(H*(1.+2.4*exp(-u*6.3))+vec3(1.,.80,.68)*exp(-u*17.)*2.6)*grain*core*go*(1.05+.2*sin(T*5.))+H*go*.35*smoothstep(w,c,rl);
      col+=mix(coat*1.4,vec3(.8),.25)*core*(1.-on)*pow(.5+.5*sin(T*(.8+1.7*kin)+kin*50.),6.)*.7+H*.10*(1.-on)*lit(Q.z-.5)*.02/(.02+hd);
    }else{                                           // its side: dyed and a little see-through, then bare glass with the core showing
      vec3 glass=thru*vec3(.80,.92,1.)*.34*(.3+.7*nv)+vec3(.25,.34,.5)*.10*smoothstep(.10,0.,abs(off-.56));
      col=mix(coat*(.020+.30*pow(soft,1.5)+.08*fill)+coat*thru*.42,glass,bare);
      if(on>.5){
        float c=exp(-off*off*mix(2.4,9.,bare)),hot=exp(-off*off*mix(26.,42.,bare)),pk=mix(1.5*(1.-exp(-pulse/1.5)),pulse,bare);
        col=mix(col,col*.30,sat(pulse*1.6))+(H*c*(.85+.45*bare)+mix(H,vec3(1.,.90,.84),.62)*hot*mix(smoothstep(.02,.7,ry),1.,bare)*1.15)*pk;
      }else{
        float x=p.x*.16*(kin>.5?1.:-1.)-T*(.16+.22*kin)+kin*50.,f=fract(x)-.5,go=step(.45,hash(vec2(floor(x),kin*99.)));   // now and then, someone else's
        col+=mix(coat,vec3(.9),.15)*go*(exp(-f*f*160.)*1.1+exp(-f*f*24.)*.16)*exp(-off*off*3.)*(.4+.6*bare)+glow*(coat+.08)*1.2+mir*(.06+.5*fr);
      }
      float rim=smoothstep(tip(id)-BARE-.03,tip(id)-BARE-.028,p.x)*(1.-bare);
      col=(col+coat*rim*.2+sh*(.05+.70*fr))*mix(.30,1.,smoothstep(-.10,.45,gap))+vec3(.7,.8,1.)*smoothstep(.95,.99,v0)*.05*(.3+n.y);
    }
  }
  if(m<6.5)col=mix(col,face,cut)*ao+glow*(m<1.5?.05:m<3.5&&m>2.5?.8:m>3.5&&m<4.5?.5:.45)+mir*shine;
  if(end<.5)col=mix(col,vec3(.010,.013,.022),1.-exp(-max(0.,t-B.x-(m<6.5?1.:0.))*.05));
  return vec4(col,blur);
}
void main(){                                         // two looks per pixel, one above the other: the cable lies flat, so that is where edges step
  vec2 uv=(vUv-.5)*R,h=vec2(0.,.25);float k=1./min(R.y,R.x*1.3);
  vec4 c=vec4(0.);for(int i=0;i<2+HOLD;i++)c+=look(aim((uv+(i==0?h:-h))*k,1.9))*.5;O=vec4(c.rgb,.5+.5*c.a);
}`;

/* A lens, for scenes that say how far out of focus each point is. Bright points open into discs, as they do in a camera. */
export const LENS = `
uniform sampler2D tx;uniform float M;                // M: the widest blur, in pixels
void main(){
  vec4 c0=textureLod(tx,vUv,0.);float s0=c0.a*2.-1.,a0=abs(s0)*M,tot=1.,r=.9;vec3 c=c0.rgb;const float N=38.;
  float ang=0.;
  for(float i=1.;i<N;i++){
    r=M*sqrt(i/N);ang+=2.39996323;vec2 q=vUv+vec2(cos(ang),sin(ang))*r/R;vec4 s=textureLod(tx,q,log2(max(1.,M*.13)));
    float k=s.a*2.-1.,z=abs(k)*M;if(k>s0)z=min(z,a0*2.);  // what lies behind can't spread over something sharp in front
    c+=mix(c/tot,s.rgb,smoothstep(r-1.5,r+1.5,z));tot+=1.;
  }
  O=vec4(c/tot,1.)*A;
}`;
