// Three of the film's scenes: the room the request crosses, the street it runs under,
// and the glass strand it turns into light in. film.js draws them; see there for how.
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

/* Strands of optical fiber, close enough to see into. The light inside the nearest one is the message itself:
   every dot is a flash, and the flashes stand where the letters are. */
export const GLASS = `
uniform vec3 C,V,H;uniform float E;uniform sampler2D tx;uniform vec4 M; // M: columns in the message, where it starts, columns to its repeat, how lit
${AIM}
const float P=1.24;
vec2 sway(float x){return vec2(.17*sin(x*.23),.26*sin(x*.17+1.));}
vec2 lay(vec2 id){return id==vec2(0.)?vec2(0.):id*P+(vec2(hash(id+5.),hash(id+19.))-.5)*.36;}
float thick(vec2 id){return id==vec2(0.)?.43:.27+.12*hash(id+31.);}
float field(vec3 p,out vec2 id){
  vec2 q=p.yz-sway(p.x);id=floor(q/P+.5);vec2 c=abs(q-id*P);float wall=P*.5-max(c.x,c.y)+.10;
  if(id.y<0.&&abs(id.x)<2.)return max(.0,min(-.5*P-q.y,1.5*P-abs(q.x)))+.10; // room for the camera
  return min(length(q-lay(id))-thick(id),wall+.20);
}
float dotAt(float col,float row){
  float c=mod(col,M.z);if(c>=M.x||row<0.||row>7.)return 0.;
  return texelFetch(tx,ivec2(int(c),int(row)),0).r;
}
vec3 sky(vec3 d){                                    // what the glass mirrors: one long soft lamp overhead, one low behind
  return vec3(.86,.93,1.)*(pow(sat(1.-abs(d.y-.72)*2.6),3.)*.55+pow(sat(1.-abs(d.y+.55)*3.2),3.)*.10)+H*.03;
}
void main(){
  vec3 rd=aim((vUv-.5)*R/min(R.y,R.x*1.3),1.35),p;float t=.05;vec2 id;bool hit=false;
  for(int i=0;i<72;i++){p=C+rd*t;float d=field(p,id);if(d<.0015*t&&!(id.y<0.&&abs(id.x)<2.)){hit=true;break;}t+=d*.92;if(t>26.)break;}
  vec3 far=H*.020+vec3(.004,.005,.008),col=far;
  if(hit){
    vec2 c=sway(p.x)+lay(id),l=p.yz-c;float r=thick(id);vec3 n=vec3(0.,l/r);
    float slope=(sway(p.x+.05).y-sway(p.x-.05).y)*10.;n=normalize(n-vec3(n.z*slope,0.,0.));
    float nv=sat(-dot(n,rd)),fr=.035+.965*pow(1.-nv,5.);
    vec3 rf=refract(rd,n,1./1.45);float s=-l.y/(abs(rf.z)<.05?.05:rf.z);
    vec2 in2=vec2(p.x+rf.x*s,l.x+rf.y*s);            // where the bent ray crosses the middle of the strand
    float hero=id==vec2(0.)?1.:0.,core=r*.66,fp=t*1.0/min(R.y,R.x*1.3);
    // light from behind, bent on the way in and again on the way out, as in a glass rod
    vec2 l2=l-rf.yz*2.*dot(l,rf.yz)/max(dot(rf.yz,rf.yz),.01);vec3 go=refract(rf,-vec3(0.,normalize(l2)),1.45);
    if(dot(go,go)<.5)go=reflect(rf,-vec3(0.,normalize(l2)));
    vec3 glass=vec3(.008,.011,.016)+sky(go)*vec3(.80,.92,1.)*1.15*E+vec3(.10,.15,.22)*smoothstep(.35,1.,abs(go.y))*.55*E;
    glass*=.30+.70*smoothstep(.0,.22,nv);             // the dark rim
    float edge=smoothstep(.016,.0,abs(abs(in2.y)-core)-.003);glass+=vec3(.10,.13,.17)*edge*.55; // where the core meets the glass around it
    if(hero>.5){
      float cw=core*2./9.6,x=(in2.x-M.y)/cw,y=(core-in2.y)/cw-.8,col0=floor(x),row=floor(y);vec2 f=vec2(x-col0,y-row)-.5;
      float on=dotAt(col0,row),aa=fp/cw*1.2;
      float d=length(max(abs(f)-vec2(.17,.12),0.))-.21;
      float lamp=on*smoothstep(aa,-aa,d),tw=.82+.18*sin(T*9.+hash(vec2(mod(col0,M.z),row))*40.);
      float halo=0.;for(int j=-1;j<=1;j++)for(int i2=-1;i2<=1;i2++){vec2 o=vec2(float(i2),float(j));halo+=dotAt(col0+o.x,row+o.y)*exp(-dot(f-o,f-o)*2.6);}
      glass+=(H*lamp*(2.7*tw)+vec3(1.,.93,.88)*lamp*exp(-dot(f,f)*15.)*1.8+H*halo*.10)*M.w;
      glass+=H*(.030+.05*pow(1.-nv,2.))*M.w*exp(-pow((in2.x-M.y-M.x*cw*.5)*.55,2.));
    }else{                                           // someone else's flashes
      float k=hash(id+3.),dir=hash(id+8.)>.5?1.:-1.,x=in2.x*1.4+dir*T*(1.6+2.4*k)+k*50.,i=floor(x),f=fract(x)-.5,on=step(.60,hash(vec2(i,k*99.)));
      glass+=mix(vec3(.60,.72,1.),vec3(1.,.86,.66),step(.5,k))*on*smoothstep(.5,.25,abs(f))*exp(-pow(in2.y/core*1.7,2.))*.42*E;
    }
    col=glass*(1.-fr)+sky(reflect(rd,n))*fr*2.2*E+vec3(.8,.9,1.)*pow(sat(dot(reflect(rd,n),normalize(vec3(.1,.9,-.35)))),60.)*.5*E;
    col=mix(col,far,1.-exp(-max(0.,t-2.)*.075));
  }
  O=vec4(col,1.)*A;
}`;

/* The letters, five dots wide and eight tall. Each number is one column, read from the top down. */
const DOTS = {
  " ": [0, 0, 0, 0, 0], "/": [32, 16, 8, 4, 2], "<": [0, 8, 20, 34, 65], ">": [0, 65, 34, 20, 8],
  G: [62, 65, 65, 81, 115], E: [127, 73, 73, 73, 65], T: [3, 1, 127, 1, 3], D: [127, 65, 65, 65, 62], S: [38, 73, 73, 73, 50],
  a: [32, 84, 84, 120, 64], e: [56, 84, 84, 84, 24], i: [0, 68, 125, 64, 0], l: [0, 65, 127, 64, 0], n: [124, 8, 4, 4, 120], p: [252, 24, 36, 36, 24], r: [124, 8, 4, 4, 8], t: [4, 4, 63, 68, 36],
};
// Turns a line of text into a small picture, one pixel per flash.
export function flashes(text) {
  const w = text.length * 6, px = new Uint8Array(w * 8);
  [...text].forEach((ch, i) => (DOTS[ch] || DOTS[" "]).forEach((bits, x) => { for (let y = 0; y < 8; y++) if ((bits >> y) & 1) px[y * w + i * 6 + x] = 255; }));
  return { w, h: 8, px };
}
