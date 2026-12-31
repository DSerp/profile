// Three of the film's scenes: the room the request crosses, the street it runs under,
// and the undersea cable it runs through as light. film.js draws them; see there for how. The city is shared: the room looks out on it.
//
// Each uses the uniforms C (camera), V (turn, tilt, roll), H (the light's colour) and E (how lit the scene is).

const AIM = `
vec3 aim(vec2 uv,float f){
  uv=rot(V.z)*uv;vec3 d=normalize(vec3(uv.x,uv.y,f));
  float cp=cos(V.y),sp=sin(V.y);d.yz=vec2(d.y*cp+d.z*sp,d.z*cp-d.y*sp);
  float cy=cos(V.x),sy=sin(V.x);d.xz=vec2(d.x*cy+d.z*sy,d.z*cy-d.x*sy);return d;
}`;

/* The city, as something to look at from anywhere: STREET flies over it and ROOM has it outside the window.
   One unit is about 60 m. Every lot is a stack of up to three boxes, each set back on the one below. */
const CITY = `
const float S=.5,TOP=3.4;
const vec3 MOON=vec3(-.175,.454,.873);               // the way to the moon, in the room as well
vec2 way;                                            // how far the request has got, and which way it runs
float run(float z){float b=(way.x-z)*way.y;return b>0.?.34+.66*exp(-b*.35):exp(b*5.);} // bright at the head, glowing behind it
float tall(vec2 c){
  float h=hash(c+3.),town=smoothstep(14.,40.,c.y)*exp(-c.x*c.x*.0060)*(1.-smoothstep(62.,84.,c.y));
  return .07+.11*h+town*(.16+3.0*pow(hash(c+41.),4.5));
}
vec4 lot(vec2 c){vec2 e=mod(c,2.);return vec4(c*S+mix(vec2(.135),vec2(.018),e),(c+1.)*S-mix(vec2(.018),vec2(.135),e));}
bool park(vec2 c,float h){return h<.20&&hash(c+90.)<.12;}
// box j of a lot, h tall in all: how far each side is set back from the one below, and how high it goes
vec4 tier(float j,vec2 c,float h,out float top){
  float k=hash(c+61.),m=hash(c+62.),w;
  if(j<.5){top=h<.30?h:h<1.1?h*(.35+.5*k):.13+.22*k;return vec4(0.);}
  if(h<.30){top=h+.014+.016*k;return vec4(.045,.045,.045,.045)+.19*vec4(k,m,1.-k,1.-m);}      // a stair head or a machine room, anywhere on the roof
  if(j<1.5){top=h<1.1?h:h*(.72+.24*k);w=.022+.030*k;return vec4(w,w,w+.05*m*k,w);}
  top=h<1.1?h+.03:h;w=h<1.1?.085:.055+.040*k;return vec4(w,w+.03*m,w+.05*m,w);
}
bool city(vec3 o,vec3 rd,out float t,out vec3 n,out vec2 c,out float h,out vec4 b,out float top){
  float t0=0.;h=0.;t=1e5;n=vec3(0);c=vec2(0);b=vec4(0);top=0.;
  if(o.y>TOP){if(rd.y>=0.)return false;t0=(TOP-o.y)/rd.y;}
  vec3 k=1./(rd+vec3(1.3e-5));vec2 p=o.xz+rd.xz*t0;c=floor(p/S);
  vec2 st=sign(k.xz),tn=((c+max(st,0.))*S-o.xz)*k.xz,dt=abs(S*k.xz);
  for(int i=0;i<88+HOLD;i++){
    h=tall(c);float out1=min(tn.x,tn.y);
    if(o.y+min(rd.y*t0,rd.y*out1)<h+.04){            // low enough here to hit something
      vec4 l4=lot(c);bool flat1=park(c,h);
      for(int j=0;j<3+HOLD;j++){
        float y1;vec4 s=tier(float(j),c,h,y1);if(flat1){if(j>0)break;y1=.012;}
        vec3 l=(vec3(l4.x+s.x,0.,l4.y+s.y)-o)*k,q=(vec3(l4.z-s.z,y1,l4.w-s.w)-o)*k,mn=min(l,q),mx=max(l,q);
        float N=max(max(mn.x,mn.y),mn.z),F=min(min(mx.x,mx.y),mx.z);
        if(N<F&&N>0.&&N<t){t=N;n=N==mn.x?vec3(-st.x,0.,0.):N==mn.y?vec3(0.,1.,0.):vec3(0.,0.,-st.y);b=l4+vec4(s.xy,-s.zw);top=y1;}
      }
      if(t<1e4)return true;
    }
    if(tn.x<tn.y){t0=tn.x;tn.x+=dt.x;c.x+=st.x;}else{t0=tn.y;tn.y+=dt.y;c.y+=st.y;}
    float y=o.y+rd.y*t0;if(y<0.||y>TOP&&rd.y>0.||t0>46.)return false;
  }
  return false;
}
// The sky, and the haze that far things fade into. It is brightest low over the middle of town.
vec3 heaven(vec3 rd){
  float y=max(rd.y,0.);vec3 c=mix(vec3(.040,.046,.086),vec3(.005,.008,.022),smoothstep(0.,.45,y));
  float over=.55+.45*rd.z/length(rd.xz+1e-4);
  c+=vec3(.100,.054,.030)*exp(-y*9.)*over+vec3(.10,.13,.20)*.35*pow(sat(dot(rd,MOON)),8.);
  if(y>.015){vec2 q=rd.xz/(rd.y+.10);float w=smoothstep(.42,.85,fbm(q*.55+vec2(T*.006,3.)));   // thin cloud, lit from below
    c+=(vec3(.075,.045,.035)*over*exp(-y*3.5)+vec3(.012,.016,.028))*w*smoothstep(.015,.12,y);}
  return c;
}
// how much of a pixel a stripe covers. d: from its middle, w: half its width, a: a pixel. Once a pixel holds a whole repeat, it is the average
float cover(float d,float w,float a){return mix(sat((w-abs(d))/max(a,1e-4)+.5),min(1.,2.*w),smoothstep(.45,1.1,a));}
vec3 mood(float k){return k<.62?vec3(1.,.60,.28):k<.82?vec3(1.,.80,.56):k<.97?vec3(.74,.87,1.):vec3(.35,.55,1.);}  // warm lamps, whiter ones, offices, a television
// a wall with its windows
vec3 facade(vec3 p,vec3 n,vec3 rd,vec2 c,float h,vec4 b,float top,float fp){
  bool ax=abs(n.x)>.5;float id=hash(c+7.),k=hash(c+23.),nd=max(.04,-dot(rd,n)),big=step(.5,h);
  float u=ax?p.z-b.y:p.x-b.x,w=ax?b.w-b.y:b.z-b.x;
  vec2 sz=mix(vec2(.036,.050),vec2(.027,.036),big);sz.x=w/max(1.,floor(w/sz.x));                    // a whole number of windows across
  vec2 g=vec2(u,p.y)/sz,i=floor(g),f=g-i-.5,a=vec2(fp/nd,fp*(1.+abs(rd.y)/nd*.5))/sz;
  // three ways to build: glass from floor to floor, bands of windows, and brick or stone with a window at a time
  bool glassy=big>.5&&k<.42,band=big>.5&&k>.78;
  vec2 pw=glassy?vec2(.465,.43):band?vec2(.485,.27):vec2(.25+.07*id,.31);
  vec3 stone=glassy?vec3(.050,.058,.072):mix(mix(vec3(.23,.12,.085),vec3(.25,.215,.175),step(.4,id)),vec3(.17,.18,.20),step(.75,id));
  float far=smoothstep(.35,1.,max(a.x,a.y)),s=ax?n.x*3.:n.z*5.;
  float edge=min(u,w-u),pier=band||glassy?1.:cover(fract(g.x*.25)-.5,.44,a.x*.25);                    // wider piers now and then
  float pane=cover(f.x,pw.x,a.x)*cover(f.y,pw.y,a.y)*pier*smoothstep(.004,.007,edge)*step(p.y,top-.008);
  // which rooms are lit: whole floors of an office go together, homes don't
  vec2 q=i+c*17.+s;float floor1=hash(vec2(i.y,c.x*3.+c.y+s)),busy=.24+.30*hash(c+15.);
  float lit=step(1.-busy,mix(hash(q),floor1,glassy||band?.55:.15)),r1=hash(q+9.);
  float some=hash(floor(i/vec2(3.,2.))+c*5.+s);lit=mix(lit,busy*(.35+1.3*some*some),far);
  vec3 hue1=mood(mix(hash(q+31.),k<.42||band?.55+.42*hash(c+77.):.62*hash(c+78.),.62));
  // stone, in what light there is: the sky, the moon from one side, the street below
  float grain=mix(.75+.5*vn(vec2(u,p.y)*vec2(130.,190.)),1.,sat(fp*200.));
  vec3 sky=vec3(.078,.096,.155)*(.5+.5*sat(p.y*1.5))+vec3(.17,.21,.32)*sat(dot(n,MOON));
  vec3 lamp=vec3(1.,.53,.22)*(.50*exp(-p.y*20.)+.075*exp(-p.y*3.));
  vec3 col=stone*grain*(sky+lamp)*(1.-.35*cover(f.y+.5,.05,a.y)*(1.-far));
  if(!glassy)col*=1.+.6*cover(f.y+pw.y+.07,.035,a.y)*cover(f.x,pw.x+.05,a.x)*(1.-far);               // sills catch the light
  // glass: it mirrors the sky, more so at a glance
  vec3 rr=reflect(rd,n);float fr=.06+.94*pow(1.-nd,4.);
  vec3 mir=mix(vec3(.055,.042,.045),vec3(.020,.028,.060),smoothstep(-.1,.5,rr.y))*(.5+.9*hash(i+c*3.));
  {vec2 m=vec2(ax?rr.z:rr.x,rr.y)/max(.2,abs(ax?rr.x:rr.z)),e=m*vec2(44.,62.),j=floor(e);e=abs(e-j-.5);     // and the buildings across the street
    float up1=.75*hash(vec2(floor(m.x*5.),id*90.))-.12,in0=smoothstep(.02,-.02,m.y-up1)*(1.-far);
    mir=mix(mir,vec3(.016,.017,.022)+mood(hash(j+3.))*step(.70,hash(j+8.))*smoothstep(.40,.22,e.x)*smoothstep(.40,.22,e.y)*.16,in0);}
  vec3 gl1=vec3(.007,.009,.014)+mir*(fr*.9+(glassy?.30:.08));
  vec3 in1=hue1*(.40+.75*r1);
  if(far<.95&&lit>.05){                              // the room behind it: a box one window wide, lit from its ceiling
    vec3 d=vec3((ax?rd.z:rd.x)/sz.x,rd.y/sz.y,-dot(rd,n)/(sz.x*1.5)),o=vec3(f,0.);
    vec3 v=(vec3(sign(d.xy)*.5,1.)-o)/(d+vec3(1e-5));float m=min(min(v.x,v.y),v.z);vec3 e=o+d*m;
    float wall=m==v.z?1.:m==v.y?(d.y>0.?1.5:.40):.72;
    wall*=.45+.75*exp(-3.*dot(e-vec3(0.,.5,.5),e-vec3(0.,.5,.5)));
    if(m==v.z){float x=e.x*6.+r1*40.;wall*=1.-.72*step(e.y,-.5+.42*hash(vec2(floor(x),r1*99.)));}         // things standing against the back wall
    float drawn=hash(q+55.);                           // curtains, or a blind part of the way down
    float cloth=drawn<.35?step(.16+.22*hash(q+56.),abs(f.x)*.5/pw.x):drawn<.60?step(pw.y-2.*pw.y*hash(q+57.),f.y):0.;
    wall=mix(wall,.42+.12*sin(f.x*70.)*step(drawn,.35),cloth*(glassy?.35:.9));
    in1*=mix(wall,.62,far);
  }else in1*=.62;
  col=mix(col,gl1+in1*lit*1.25,pane);
  if(glassy)col+=vec3(.05,.06,.08)*cover(f.x+.5,.03,a.x)*(1.-far)*sat(.3+fr);
  // shops on the ground floor
  if(p.y<.034&&hash(c+12.)<.25+.75*big){float x=u/.075,j=floor(x);vec2 m=vec2(fract(x)-.5,(p.y-.015)/.03);float r=hash(vec2(j,c.x+c.y*7.+s));
    float on=step(.35,r)*cover(m.x,.42,fp/nd/.075)*smoothstep(.55,.42,abs(m.y));
    col=mix(col,mix(mood(fract(r*7.)),mix(vec3(1.,.25,.18),vec3(.15,.75,.65),step(.5,fract(r*31.))),step(.86,fract(r*13.)))*(.55+.9*hash(vec2(floor(x*6.),r*50.))),on*.85);}
  if(top>h-.001&&h>1.1)col+=mix(vec3(1.,.62,.30),vec3(.55,.75,1.),step(.6,id))*.30*exp(-(top-p.y)*16.)*step(.45,hash(c+5.))*(1.-pane*.6);  // some crowns are floodlit
  return col+H*run(p.z)*.018/(.03+p.x*p.x)*exp(-p.y*3.2)*(ax?1.:.35)*(.25+stone*3.);
}
vec3 roof(vec3 p,vec2 c,float h,vec4 b,float top,float fp){
  vec2 q=min(p.xz-b.xy,b.zw-p.xz);float ed=min(q.x,q.y),id=hash(c+7.),near=sat(1.6-fp*90.);
  vec3 sky=vec3(.060,.074,.125)*1.1+vec3(.17,.21,.32)*MOON.y;
  if(park(c,h)){                                     // trees, and paths with lamps between them
    vec2 w=p.xz*34.;float tr=0.,sh=0.;for(int j=0;j<2+HOLD;j++){vec2 g=w*(j==0?1.:1.7)+float(j)*9.,i=floor(g),f=fract(g)-.5-(vec2(hash(i+1.),hash(i+2.))-.5)*.5;
      float d=1.-length(f)*(2.1+hash(i+3.));if(d>tr){tr=d;sh=.6+.7*dot(f,vec2(-.5,1.3))+.4*hash(i+5.);}}
    vec2 m=(p.xz-(b.xy+b.zw)*.5);float path=smoothstep(.012,.007,min(abs(m.x-.02*sin(m.y*30.)),abs(m.y-.02*sin(m.x*24.))));tr*=1.-path;
    vec3 col=mix(vec3(.030,.040,.022),vec3(.16,.14,.12),path)*sky*2.;col=mix(col,vec3(.045,.085,.040)*sh*sky*4.,smoothstep(0.,.12,tr)*near);
    vec2 l=vec2(abs(m.x)-.09,abs(m.y)-.016);float d2=dot(l,l);return col+vec3(1.,.66,.32)*(.00045/(.0009+d2)*(.10+.9*tr)+exp(-d2*60000.)*1.5);
  }
  vec3 a=mix(vec3(.11,.11,.12),vec3(.21,.19,.17),id)*(.72+.4*vn(p.xz*24.+c)+.25*(hash(p.xz*260.)-.5)*near);
  a*=mix(1.,.80,cover(fract((id>.5?p.x:p.z)*22.)-.5,.05,fp*22.)*near);                                   // seams in the felt
  float wall=smoothstep(.0085+fp,.0085,ed);                                                            // a low wall around it, and its shadow
  a*=mix(1.,.45,smoothstep(.030,.010,min(p.x-b.x,b.w-p.z))*(1.-wall));a=mix(a,vec3(.26,.25,.24),wall);
  vec3 col=a*sky;
  vec2 g=p.xz*17.,i=floor(g),f=fract(g)-.5;float r=hash(i+c*3.);                                        // vents, skylights and machines
  if(ed>.03&&r>.66){vec2 e=abs(f)-vec2(.20+.16*hash(i+4.),.18+.14*hash(i+6.));float d=max(e.x,e.y),in0=smoothstep(fp*17.,-fp*17.,d);
    vec2 e2=abs(f-vec2(.09,-.09))-vec2(.20+.16*hash(i+4.),.18+.14*hash(i+6.));col*=1.-.55*smoothstep(.04,-.06,max(e2.x,e2.y))*near*(1.-in0);
    bool sun=r>.95;vec3 m=sun?vec3(1.,.72,.42)*.42:vec3(.30,.31,.33)*sky*(1.15+.5*step(f.y,f.x))*(.75+.25*cover(fract(f.x*9.)-.5,.3,fp*150.));col=mix(col,m,in0*mix(.4,1.,near));}
  if(h>1.6&&top>=h-.001){vec2 m=p.xz-b.xy-.02;col+=vec3(1.,.10,.05)*.0005/(.0003+dot(m,m))*(.5+.5*sin(T*2.+h*9.));}   // a warning light for aircraft
  return col;
}
vec3 street(vec3 p,vec3 rd,float fp){
  vec2 r=floor(p.xz+.5),d=p.xz-r,a=abs(d);bool ns=a.x<a.y;                                               // ns: on a street that runs along z
  float x=ns?d.x:d.y,al=ns?p.z:p.x,id=ns?r.x:r.y+50.,ax=abs(x),cross1=max(a.x,a.y),near=sat(1.5-fp*40.);
  float drive=smoothstep(.092+fp,.092-fp,min(a.x,a.y)),walk=smoothstep(.135+fp,.135-fp,min(a.x,a.y));
  vec3 tar=vec3(.050,.052,.058)*(.65+.55*vn(p.xz*19.)+.5*(vn(p.xz*330.)-.5)*near);
  vec2 sl=abs(fract(p.xz*56.)-.5);vec3 pave=vec3(.150,.145,.140)*(.8+.3*hash(p.xz*56.)*near)*(1.-.4*smoothstep(.44,.48,max(sl.x,sl.y))*near);
  vec3 alb=mix(vec3(.040,.042,.040),mix(pave,tar,drive),walk);
  alb*=1.-.6*smoothstep(.004+fp,0.,abs(min(a.x,a.y)-.093));                                              // the kerb
  float open=smoothstep(.132,.140,cross1),paint=0.;                                                    // paint on the road, but not across junctions
  paint+=cover(ax-.047,.0016,fp)*step(.5,fract(al*14.))*open*step(ax,.09);
  paint+=smoothstep(.0035,.002,abs(cross1-.128))*step(ax,.088)*.9;
  paint+=cover(fract(x*42.)-.5,.27,fp*42.)*step(abs(cross1-.111),.0105)*step(ax,.088);                 // zebra crossings
  alb=mix(alb,vec3(.42,.41,.38)*(.6+.4*vn(p.xz*150.)),paint*.75*sat(1.6-fp*60.));
  // lamps on both kerbs. The road is a little wet, so each leaves a streak toward the eye
  float cell=(floor(al*3.)+.5)/3.;vec3 L=vec3(ax-.104,.075,al-cell);vec2 k=vec2(L.x,L.z);
  float d2=dot(L,L),pool=.0056/d2*.075/sqrt(d2)*6.;L.x*=-sign(x);L.z*=-1.;
  vec3 hv=normalize(normalize(L)-(ns?rd:rd.zyx));float rough=.55+.45*vn(p.xz*28.),wet=pow(sat(hv.y),240.*rough)*drive*rough;
  vec3 warm=vec3(1.,.58,.25);
  vec3 c=alb*(vec3(.060,.074,.125)*1.3+vec3(.17,.21,.32)*.15)+warm*mix(alb*2.+.03,alb*pool*1.5+wet*.55+exp(-dot(k,k)*16000.)*2.2,sat(1.6-fp*9.));
  // cars: white ahead of them, red behind
  float dir=sign(x),v=T*(.5+.35*hash(vec2(id,dir))),cz=al*2.1-dir*v+hash(vec2(id,dir+5.))*7.,ci=floor(cz),cf=(cz-ci-.5)/2.1*dir,on=step(.50,hash(vec2(ci,id*2.+dir)))*(ns?1.:open)*step(ax,.092),sx=ax-.066+.040*step(.5,hash(vec2(ci,id+8.)));
  if(on>.5){float body=smoothstep(fp+.001,-fp,max(abs(sx)-.0105,abs(cf)-.024));c=mix(c,vec3(.020,.022,.028)+vec3(.05)*step(abs(cf+.003),.010)*step(abs(sx),.008),body*near);
    float two=min(abs(sx-.007),abs(sx+.007)),z=max(fp*.7,.0022);vec2 hl=vec2(two,cf-.024),tl=vec2(two,cf+.024);float dim=min(1.,.000016/(z*z));
    c+=vec3(1.,.94,.82)*exp(-dot(hl,hl)/(z*z))*5.*dim+vec3(1.,.05,.02)*exp(-dot(tl,tl)/(z*z))*3.*dim;
    float ah=cf-.024;c+=vec3(1.,.90,.72)*(alb*4.+.02)*step(0.,ah)*exp(-ah*16.)*smoothstep(.012+ah*.25,0.,abs(sx))*near;}
  // cables under every road, busy with other people's traffic
  float sp=.4+.6*hash(vec2(id,4.)),sg=hash(vec2(id,6.))>.5?1.:-1.,bead=pow(fract(al*.55*sg-T*sp+hash(vec2(id,2.))),10.),mine=step(abs(p.x),.5);
  c+=vec3(.55,.70,1.)*(smoothstep(.006+fp,.0,ax)*open*(.05+1.1*bead))*(1.-mine*step(a.x,.13))*.8;
  float m=abs(p.x);return c+H*run(p.z)*(smoothstep(.012+fp,.0,m)*2.6+.0060/(.0045+m*m)*(.35+alb*9.));
}
// What a ray sees of it all, and how far off. fp0: how much a pixel grows with distance
vec3 night(vec3 o,vec3 rd,float fp0,out float t){
  vec3 n,col;float h,top;vec2 c;vec4 b;bool hit=city(o,rd,t,n,c,h,b,top);float tg=rd.y<0.?-o.y/rd.y:1e5;vec3 sky=heaven(rd);
  if(hit&&t<tg){vec3 p=o+rd*t;float fp=fp0*t;col=n.y>.5?roof(p,c,h,b,top,fp/max(.12,-rd.y)):facade(p,n,rd,c,h,b,top,fp);}
  else if(tg<46.){t=tg;col=street(o+rd*t,rd,fp0*t/max(.08,-rd.y));}
  else{t=46.;return sky;}
  return mix(col,heaven(normalize(vec3(rd.x,max(rd.y,.0),rd.z))),1.-exp(-max(0.,t-1.2)*.050));
}`;

/* A living room at night, with a lamp in the corner, the moon in the window and the city outside. The light that moves is the
   radio wave: shells spreading from one point, drawn in the air and as rings where they sweep over the furniture.
   Straight things are boxes. Soft and round ones (sofa, lamps, plant, mugs) are shapes in a box: a ray only steps through the shape once it is in there. */
export const ROOM = `
uniform vec3 C,V,H;uniform vec4 Q;uniform float E;   // Q: where the wave starts, how far it has spread
${AIM}${CITY}
const vec3 LO=vec3(-2.7,0.,-1.4),HI=vec3(2.7,2.6,5.4);
const vec4 WIN=vec4(-1.55,.85,.55,2.25);             // the window, on the far wall
const float GAP=.36;                                 // between one shell and the next
const vec3 LAMP=vec3(-2.12,1.50,4.70),DLAMP=vec3(-.52,1.075,-.86),WARM=vec3(1.,.60,.29);  // the floor lamp's bulb, the desk lamp's, and their colour
float bt,bi,part;vec3 bn;
void bx(vec3 o,vec3 k,vec3 a,vec3 b,float id){
  vec3 p=(a-o)*k,q=(b-o)*k,l=min(p,q),h=max(p,q);
  float n=max(max(l.x,l.y),l.z),f=min(min(h.x,h.y),h.z);
  if(n<f&&n>0.&&n<bt){bt=n;bi=id;bn=n==l.x?vec3(-sign(k.x),0.,0.):n==l.y?vec3(0.,-sign(k.y),0.):vec3(0.,0.,-sign(k.z));}
}
// the soft and round things, and the boxes they are in
const int FORMS=6;
const vec3 FA[FORMS]=vec3[FORMS](vec3(-2.68,0.,1.26),vec3(-2.36,0.,4.46),vec3(1.92,0.,3.86),vec3(-.27,.40,2.92),vec3(.42,.74,-.74),vec3(-.76,.74,-1.04));
const vec3 FB[FORMS]=vec3[FORMS](vec3(-1.46,.93,4.14),vec3(-1.88,1.74,4.94),vec3(2.56,1.16,4.50),vec3(-.13,.50,3.05),vec3(.56,.84,-.61),vec3(-.42,1.19,-.76));
float rb(vec3 p,vec3 b,float r){vec3 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.)-r;}
float rod(vec2 q,float r,float h){return max(q.x-r,abs(q.y)-h);}
float form(int i,vec3 p){
  float d,e;part=0.;
  if(i==0){                                          // the sofa, the same on both sides of its middle
    vec3 q=vec3(p.x,p.y,abs(p.z-2.7));float puff=.018*cos(min(1.,abs(q.z-.59)*1.7)*1.57);
    d=rb(q-vec3(-2.07,.17,0.),vec3(.51,.10,1.28),.03);d=min(d,rb(q-vec3(-2.08,.33,1.30),vec3(.55,.29,.12),.075));d=min(d,rb(q-vec3(-2.53,.45,0.),vec3(.12,.40,1.26),.07));
    e=rb(q-vec3(-1.98,.355+puff,.59),vec3(.47,.095,.582),.055);if(e<d){d=e;part=1.;}
    vec3 b=q-vec3(-2.28+puff,.655,.59);b.xy=rot(-.13)*b.xy;e=rb(b,vec3(.115,.225,.565),.095);if(e<d){d=e;part=1.;}
    vec3 c=p-vec3(-2.03,.62,1.72);c.xy=rot(-.32)*c.xy;c.xz=rot(.45)*c.xz;e=rb(c,vec3(.085-.9*dot(c.yz,c.yz),.20,.20),.045)*.8;if(e<d){d=e;part=2.;}
    c=p-vec3(-2.05,.61,3.62);c.xy=rot(-.36)*c.xy;c.xz=rot(-.35)*c.xz;e=rb(c,vec3(.080-.9*dot(c.yz,c.yz),.18,.18),.045)*.8;if(e<d){d=e;part=3.;}
    return d;
  }
  if(i==1){                                          // the floor lamp
    vec2 q=vec2(length(p.xz-LAMP.xz),p.y);d=min(rod(q-vec2(0.,.012),.14,.012),rod(q-vec2(0.,.80),.010,.80));
    e=max(abs(q.x-mix(.205,.145,(q.y-1.37)/.30))-.003,abs(q.y-1.52)-.15)*.9;if(e<d){d=e;part=1.;}return d;
  }
  if(i==2){                                          // a snake plant in a pot
    vec3 q=p-vec3(2.24,0.,4.18);float r=length(q.xz),w=.155+.05*q.y;d=max(r-w,abs(q.y-.17)-.17);d=max(d,-max(r-w+.014,.30-q.y));
    e=max(r-.17,abs(q.y-.29)-.01);if(e<d){d=e;part=2.;}
    for(int j=0;j<2+HOLD;j++){float n=j==0?5.:7.,a=atan(q.z,q.x)+float(j)*.5,k=floor(a*n/TAU+.5),m=hash(vec2(k,float(j)+3.)),y=q.y-.28,top=(j==0?.80:.56)*(.72+.4*m);a-=k*TAU/n;
      float u=clamp(y/top,0.,1.),lean=(j==0?.030:.065)+(j==0?.10:.20)*u*u,x=r*sin(a),z=r*cos(a)-lean,tw=(m-.5)*1.6*u;vec2 l=rot(tw)*vec2(x,z);
      float wide=.036*sqrt(max(0.,1.-u*u*u))*(.65+.8*u*(1.-u)*1.6)+.001;e=max(max(abs(l.x)-wide,abs(l.y+l.x*l.x*7.)-.004),max(-y,y-top))*.55;if(e<d){d=e;part=1.+.1*m;}}
    return d;
  }
  if(i<5){                                           // a mug on the low table, and one on the desk
    vec3 q=p-(i==3?vec3(-.20,.40,2.98):vec3(.485,.74,-.67));vec2 g=vec2(length(q.xz),q.y);
    d=max(g.x-.040,abs(g.y-.047)-.045);d=max(d,-max(g.x-.036,.012-g.y));e=length(vec2(length(vec2((q.z-q.x)*.707-.044,q.y-.048))-.022,(q.x+q.z)*.707))-.005;
    d=min(d,max(e,.038-g.x));if(g.y<.075){e=max(g.x-.037,g.y-.072);if(e<d){d=e;part=1.;}}return d;
  }
  vec3 q=p-vec3(-.66,.74,-.93);vec2 g=vec2(length(q.xz),q.y);                                            // the desk lamp
  d=min(rod(g-vec2(0.,.01),.065,.01),rod(g-vec2(0.,.19),.006,.19));
  vec3 a=vec3(0.,.38,0.),b=vec3(.14,.40,.07),w=q-a;float h=sat(dot(w,b-a)/dot(b-a,b-a));d=min(d,length(w-(b-a)*h)-.006);
  w=p-DLAMP;e=max(abs(length(w)-.072)-.003,-w.y-.012);if(e<d){d=e;part=1.;}return d;
}
void things(vec3 o,vec3 rd){
  vec3 k=1./(rd+vec3(1.3e-5,1.7e-5,1.1e-5)),h=max((LO-o)*k,(HI-o)*k);
  bt=min(min(h.x,h.y),h.z);bi=0.;bn=bt==h.x?vec3(-sign(k.x),0.,0.):bt==h.y?vec3(0.,-sign(k.y),0.):vec3(0.,0.,-sign(k.z));
  bx(o,k,vec3(2.32,0.,.9),vec3(2.70,2.16,3.4),2.);       // bookcase
  bx(o,k,vec3(-.95,.365,2.0),vec3(.05,.40,3.3),3.);      // low table
  for(int i=0;i<4+HOLD;i++){vec2 a=vec2((i&1)==0?-.92:-.02,(i>>1)==0?2.03:3.23);bx(o,k,vec3(a.x,0.,a.y),vec3(a.x+.04,.365,a.y+.04),3.2);}
  bx(o,k,vec3(-.92,.13,2.05),vec3(.02,.15,3.25),3.);
  bx(o,k,vec3(-.78,.40,2.42),vec3(-.46,.43,2.86),2.5);   // two books on it, and one below
  bx(o,k,vec3(-.74,.43,2.45),vec3(-.50,.455,2.79),2.6);
  bx(o,k,vec3(-.70,.15,2.6),vec3(-.34,.19,2.95),2.7);
  bx(o,k,vec3(.95,.10,4.93),vec3(2.32,.74,5.4),4.);      // sideboard, with the router on it
  bx(o,k,vec3(1.02,0.,5.0),vec3(2.25,.10,5.4),4.2);
  bx(o,k,vec3(1.33,.745,5.02),vec3(1.77,.79,5.26),5.);
  bx(o,k,vec3(1.36,.79,5.20),vec3(1.375,1.06,5.212),5.5);
  bx(o,k,vec3(1.545,.79,5.20),vec3(1.56,1.06,5.212),5.5);
  bx(o,k,vec3(1.725,.79,5.20),vec3(1.74,1.06,5.212),5.5);
  bx(o,k,vec3(-1.0,.705,-1.3),vec3(1.0,.74,-.22),6.);    // desk, with the laptop on it
  bx(o,k,vec3(.52,.12,-1.27),vec3(.97,.705,-.27),6.3);
  for(int i=0;i<4+HOLD;i++){vec2 a=vec2((i&1)==0?-.98:.94,(i>>1)==0?-1.28:-.28);bx(o,k,vec3(a.x,0.,a.y),vec3(a.x+.04,.705,a.y+.04),6.2);}
  bx(o,k,vec3(-.19,.742,-.64),vec3(.19,.755,-.38),7.);
  bx(o,k,vec3(-.19,.755,-.655),vec3(.19,1.0,-.645),8.);
  for(int i=0;i<FORMS+HOLD;i++){
    vec3 p=(FA[i]-o)*k,q=(FB[i]-o)*k,l=min(p,q),m=max(p,q);float t=max(max(max(l.x,l.y),l.z),0.),f=min(min(min(m.x,m.y),m.z),bt);if(t>=f)continue;
    bool hit=false;for(int j=0;j<44+HOLD;j++){float d=form(i,o+rd*t);if(d<.0006+.0004*t){hit=true;break;}t+=d;if(t>f)break;}
    if(hit){bt=t;bi=10.+float(i);vec3 c=o+rd*t,s=vec3(0.);for(int j=0;j<4+HOLD;j++){vec3 e=(vec3(float(((j+3)>>1)&1),float((j>>1)&1),float(j&1))*2.-1.)*.5773;s+=e*form(i,c+e*.0015);}bn=normalize(s);}
  }
}
// the bulky things again, for the shadows they cast and the light they keep out of corners
const int BULK=7;
const vec3 GA[BULK]=vec3[BULK](vec3(-2.62,.04,1.20),vec3(-2.66,.30,1.24),vec3(-.95,.33,2.0),vec3(2.32,0.,.9),vec3(.95,.08,4.93),vec3(-1.,.68,-1.3),vec3(.52,.12,-1.27));
const vec3 GB[BULK]=vec3[BULK](vec3(-1.53,.42,4.20),vec3(-2.18,.86,4.16),vec3(.05,.40,3.3),vec3(2.7,2.16,3.4),vec3(2.32,.74,5.4),vec3(1.,.74,-.22),vec3(.97,.705,-.27));
float shadow(vec3 p,vec3 l,float far,float id){      // soft: a ray that only clips a corner is only partly stopped
  vec3 k=1./(l+vec3(1.3e-5,1.7e-5,1.1e-5));float s=1.;
  for(int i=0;i<BULK+HOLD;i++){if(id==10.&&i<2)continue;vec3 a=(GA[i]-p)*k,b=(GB[i]-p)*k,m=min(a,b),h=max(a,b);
    float n=max(max(max(m.x,m.y),m.z),0.),f=min(min(h.x,h.y),h.z);if(f>.004&&n<far)s*=1.-smoothstep(0.,.015+.09*n,f-n);}
  return s;
}
float corner(vec3 p,vec3 n,float id){                // how open the space in front of a surface is
  float s=1.;for(int j=0;j<2+HOLD;j++){float r=j==0?.07:.30;vec3 c=p+n*r,w=min(c-LO,HI-c);float d=min(min(w.x,w.y),w.z);
    for(int i=0;i<BULK+HOLD;i++){if(id==10.&&i<2)continue;vec3 e=max(GA[i]-c,c-GB[i]);d=min(d,length(max(e,0.))+min(max(e.x,max(e.y,e.z)),0.));}
    s*=mix(j==0?.50:.45,1.,sat(d/r));}
  return s;
}
// the wave where it touches something
float rings(vec3 p,vec3 n){
  vec3 d=Q.xyz-p;float r=length(d),x=(r-.05)/GAP-T*1.5,m=floor(x+.5),k=x-m;
  float on=.22+.78*step(.40,hash(vec2(-m+900.,3.)));
  float fall=smoothstep(Q.w,Q.w-.6,r)/(1.+r*r*.16);
  return (exp(-k*k*150.)*2.6+exp(-k*k*18.)*.30)*on*fall*(.25+.75*sat(dot(n,d/r)));
}
// q.x runs along the grain. far: 1 once the grain is too fine to draw
vec3 wood(vec2 q,vec3 tone,float far){
  float g=fbm(q*vec2(1.3,9.)),a=.5+.5*sin((q.y*26.+g*9.)*2.2),fine=vn(q*vec2(14.,420.));
  return tone*(.62+.55*g+(.26*a*a+.30*(fine-.5))*(1.-far));
}
vec3 art(vec2 q,float k){                            // q: -1 to 1 across the picture
  if(k<.34){vec3 c=mix(vec3(.80,.50,.28),vec3(.86,.76,.58),sat(q.y*.6+.5));c=mix(c,vec3(.82,.24,.10),smoothstep(.34,.32,length((q-vec2(.25,.28))*vec2(.8,1.))));    // hills and a low sun
    for(int i=0;i<3+HOLD;i++){float f=float(i);c=mix(c,mix(vec3(.30,.38,.40),vec3(.05,.10,.14),f*.5),smoothstep(.01,-.01,q.y+.10+.28*f-.16*sin(q.x*(2.1+f)+f*2.+k*30.)));}return c;}
  if(k<.67){float r=length(q-vec2(0.,-1.)),b=floor(r*5.);vec3 c=mix(vec3(.84,.80,.70),b<2.?vec3(.12,.24,.28):b<4.?vec3(.78,.40,.20):vec3(.60,.62,.52),step(b,6.)*step(.12,fract(r*5.)));return c;}  // arches
  vec3 c=vec3(.86,.83,.76);float s=q.y*9.,j=floor(s);return mix(c,vec3(.10,.13,.18),smoothstep(.30,.22,abs(fract(s)-.5-.22*sin(q.x*3.+j*.7+k*9.)*sin(q.x*1.3-j*.4)))*step(max(abs(q.x),abs(q.y)),.8));  // lines
}
// a framed picture on a wall. q: from its middle, h: half its size. Darkens the wall beside it, where its shadow falls
void picture(inout vec3 a,inout float gloss,vec2 q,vec2 h,float k,vec2 drop,float fp){
  vec2 s=abs(q-drop)-h;a*=1.-.5*smoothstep(.035,-.02,max(s.x,s.y));
  vec2 e=abs(q)-h;float d=max(e.x,e.y);if(d>fp)return;vec3 c=d>-.022?vec3(.055,.040,.030)*(1.+1.4*step(d,-.018)+step(-.003,d)):max(abs(q.x)-h.x,abs(q.y)-h.y)>-.022-.22*min(h.x,h.y)?vec3(.70,.68,.63):art(q/(h-.022-.22*min(h.x,h.y)),k)*.8;
  a=mix(c,a,smoothstep(-fp,fp,d));gloss=d<-.022?.35:.1;
}
// What a surface is made of and the light on it. p and n change where there is depth behind the surface: the window, the bookcase
vec3 shade(inout vec3 p,inout vec3 n,float id,vec3 rd,float t,out float gloss){
  vec3 a=vec3(.40,.37,.33),glow=vec3(0.);gloss=0.;float fp=t*1.05/min(R.y,R.x*1.3),gz=fp/max(.08,abs(dot(rd,n))),near=sat(1.5-gz*90.),open=1.;
  if(id<.5){
    if(n.y>.5){                                      // oak boards and a rug
      float x=p.x/.155,w=floor(x),z=p.z/1.5+hash(vec2(w,2.))*9.,j=floor(z),k=hash(vec2(w,j));
      a=wood(vec2(p.z+k*31.,p.x+k*7.),mix(vec3(.34,.205,.115),vec3(.46,.31,.185),k),1.-near)*(.80+.35*hash(vec2(j,w+50.)));
      float s=min((.5-abs(fract(x)-.5))*.155,(.5-abs(fract(z)-.5))*1.5);a*=mix(.80,mix(.22,1.,smoothstep(.0008,.0035+gz*.5,s)),near);
      gloss=.75-.45*vn(p.xz*vec2(9.,2.));n=normalize(n+vec3((vn(p.xz*vec2(40.,3.))-.5)*.020,0.,(vn(p.xz*vec2(9.,2.)+9.)-.5)*.012));
      vec2 c=p.xz-vec2(-.45,2.65),q=abs(c)-vec2(1.25,1.52);float d=max(q.x,q.y);a*=1.-.45*smoothstep(.05,0.,d);
      if(d<0.){gloss=0.;vec2 m=vec2(c.x*2.4,c.y*2.0);float l=abs(abs(fract(m.x)-.5)+abs(fract(m.y)-.5)-.5),l2=abs(abs(fract(m.x+.5)-.5)+abs(fract(m.y+.5)-.5)-.30);   // wool, with a pattern of diamonds
        a=vec3(.60,.54,.45);a=mix(a,vec3(.20,.085,.055),smoothstep(.055,.035,l));a=mix(a,vec3(.10,.13,.17),smoothstep(.03,.015,l2)*step(d,-.18));
        a=mix(a,vec3(.20,.085,.055),smoothstep(.012,.006,abs(d+.10))+smoothstep(.006,.003,abs(d+.135)));a=mix(a,vec3(.52,.47,.40),step(-.10,d));
        a*=mix(.8,.45+.8*vn(p.xz*vec2(210.,120.)),near)*(.85+.3*vn(p.xz*9.));}
    }else if(n.y<-.5){a=vec3(.46,.44,.41);}
    else{
      float trim=smoothstep(.095+fp,.095,p.y),x=abs(n.z)>.5?p.x:p.z;
      a=(n.z>.5?vec3(.150,.215,.215):vec3(.42,.385,.335))*(.93+.10*vn(vec2(x,p.y)*vec2(150.))*near+.05*vn(vec2(x,p.y)*3.));
      if(n.z>.5){picture(a,gloss,p.xy-vec2(.36,1.60),vec2(.40,.28),.10,vec2(.02,-.03),gz);picture(a,gloss,p.xy-vec2(-.32,1.68),vec2(.19,.25),.80,vec2(.02,-.03),gz);}
      else if(n.x>.5){picture(a,gloss,p.zy-vec2(2.05,1.58),vec2(.30,.40),.50,vec2(-.03,-.02),gz);picture(a,gloss,p.zy-vec2(2.86,1.60),vec2(.42,.31),.20,vec2(-.03,-.02),gz);picture(a,gloss,p.zy-vec2(3.62,1.58),vec2(.25,.34),.90,vec2(-.03,-.02),gz);}
      else if(n.z<-.5){
        vec2 w=p.xy,q=max(WIN.xy-w,w-WIN.zw);float e=max(q.x,q.y);
        if(e<0.){                                    // the window is set into the wall
          vec3 k=1./(rd+vec3(1.3e-5));float zt=.11*k.z,xt=((rd.x>0.?WIN.z:WIN.x)-p.x)*k.x,yt=((rd.y>0.?WIN.w:WIN.y)-p.y)*k.y,m=min(zt,min(xt,yt));p+=rd*m;
          if(m==zt){w=p.xy;q=min(w-WIN.xy,WIN.zw-w);e=min(q.x,q.y);float bar=min(abs(w.x+.5)-.016,abs(w.y-1.72)-.013);
            if(e>.04&&bar>0.){float tt;vec3 v=(p-vec3(-.5,1.62,5.1))*.0167+vec3(-.62,.42,-1.4);way=vec2(-1e3,1.);
              return (night(v,rd,1.05/min(R.y,R.x*1.3),tt)+WARM*.012*exp(-6.*dot(w-vec2(-1.1,1.6),w-vec2(-1.1,1.6))))*E*(1.-.55*smoothstep(.012,0.,min(e-.04,bar)));}
            a=vec3(.62,.60,.56)*(.75+.35*smoothstep(0.,.012,e>.04?-bar:.04-e));
          }else{n=m==xt?vec3(-sign(rd.x),0.,0.):vec3(0.,-sign(rd.y),0.);a=vec3(.62,.60,.56);}
          open=.75;
        }else{
          float side=max(WIN.x-w.x,w.x-WIN.z),frame=smoothstep(.055+fp,.055,e);a=mix(a,vec3(.60,.58,.54),frame);a*=1.-.35*smoothstep(.006,.0,abs(e-.058));
          float cu=smoothstep(.62+fp,.62,side)*step(-.02,side)*step(.03,w.y)*step(w.y,2.40);              // linen curtains, in folds
          if(cu>0.){float f=w.x*52.+1.4*sin(w.x*13.)+.35*sin(w.y*2.3+w.x*9.),fold=.5+.5*sin(f);n=normalize(vec3(-cos(f)*1.05,0.,-1.));a=vec3(.50,.44,.36)*(.88+.16*vn(w*vec2(420.,300.))*near);open=mix(.30,1.,fold);trim=0.;
            glow=vec3(.020,.026,.046)*(.3+.7*fold)*smoothstep(.5,0.,side);}
          else a*=1.-.35*smoothstep(.70,.60,side)*step(0.,side)*step(w.y,2.40);
          float rodd=abs(w.y-2.42);if(side<.70&&rodd<.012){a=vec3(.10,.085,.07);n=normalize(vec3(0.,(w.y-2.42)/.012,-1.));gloss=.1;}
        }
      }
      if(p.z<HI.z+.01)a=mix(a,vec3(.58,.56,.52)*(1.-.5*smoothstep(.006,.0,abs(p.y-.088))),trim);
    }
  }else if(id<2.2){                                  // the bookcase
    a=wood(p.yz*vec2(1.,1.),vec3(.27,.165,.095),1.-near);gloss=.0;
    if(n.x<-.5){
      const float S1=.425;float k=floor((p.y-.03)/S1),y=p.y-.03-k*S1,z1=p.z<2.15?.93:2.165,z2=z1+1.205;
      if(y<S1-.03&&p.z>z1&&p.z<z2&&p.y<2.13){         // look in: along the row, book by book
        vec3 kk=1./(rd+vec3(1.3e-5));vec3 o=p;float s=0.,W=.043,b=floor(p.z/W),st=sign(rd.z),nz=((b+max(st,0.))*W-p.z)*kk.z,dz=abs(W*kk.z);
        float back=(2.62-p.x)*kk.x,ty=rd.y>0.?(S1-.03-y)*kk.y:-y*kk.y,tz=((rd.z>0.?z2:z1)-p.z)*kk.z,end=min(back,min(ty,tz));
        a=vec3(.12,.075,.045);n=end==back?vec3(-1.,0.,0.):end==ty?vec3(0.,-sign(rd.y),0.):vec3(0.,0.,-st);p=o+rd*end;open=.35;
        for(int i=0;i<16+HOLD;i++){
          float gap=step(.80,hash(vec2(floor(b/5.),k+20.))),h1=hash(vec2(b,k)),bh=.22+.13*h1,bx1=2.335+.05*hash(vec2(b,k+9.)),in1=max((bx1-o.x)*kk.x,s),out1=min(nz,end);
          float yh=y+rd.y*in1,ty2=(bh-y)*kk.y;bool top=yh>bh&&rd.y<0.&&ty2>in1&&ty2<out1;
          if(gap<.5&&in1<out1&&(yh<bh||top)){float th=top?ty2:in1;p=o+rd*th;float u=(p.z-b*W)/W-.5,v=(p.y-.03-k*S1)/bh;n=top?vec3(0.,1.,0.):in1==s&&i>0?vec3(0.,0.,-st):normalize(vec3(-1.,0.,u*1.3));
            vec3 hue1=h1<.18?vec3(.42,.10,.07):h1<.36?vec3(.09,.19,.27):h1<.52?vec3(.52,.43,.29):h1<.66?vec3(.10,.20,.13):h1<.80?vec3(.50,.27,.09):h1<.9?vec3(.60,.57,.50):vec3(.07,.07,.08);
            a=top?vec3(.62,.57,.47):hue1*(.7+.5*hash(vec2(b,k+7.)));float r=hash(vec2(b,k+31.));
            if(!top&&near>0.){vec3 ink=h1>.36&&h1<.52||h1>.8&&h1<.9?vec3(.08,.06,.05):vec3(.72,.58,.32);float line=step(abs(v-.12-.05*r),.010)+step(abs(v-.86),.010)+step(abs(u),.17)*step(.35,v)*step(v,.35+.35*r)*step(.35,hash(vec2(floor(v*46.),b+k*9.)));a=mix(a,ink,sat(line)*.75*near);}
            a*=top?1.:smoothstep(.5,.40,abs(u))*.75+.25;open=mix(1.,.45,sat((p.x-2.335)/.10))*(.55+.45*sat((S1-.03-(p.y-.03-k*S1))/.12));break;}
          s=nz;if(s>end)break;nz+=dz;b+=st;}
      }
    }
  }else if(id<2.8){a=id<2.55?vec3(.30,.075,.05):id<2.65?vec3(.62,.58,.50):vec3(.07,.13,.17);gloss=.12;if(abs(n.y)<.5)a=mix(a,vec3(.62,.58,.48)*(.75+.3*sin(p.y*3000.)*near),step(abs(fract(p.y*(id<2.65?33.3:25.)+(id<2.55?.7:0.))-.5),.36));
    else if(id>2.55&&id<2.65){vec2 q=(p.xz-vec2(-.62,2.62));a=mix(a,vec3(.70,.28,.12),smoothstep(.062,.060,length(q))*near);}}
  else if(id<4.5||id>5.8&&id<6.5){                   // tables, sideboard and desk
    bool flat1=n.y>.5;vec2 q=id>5.8||id>3.9?(flat1?p.xz:abs(n.z)>.5?p.xy:p.zy):(flat1?p.zx:abs(n.z)>.5?p.xy:p.zy);
    a=wood(q+id,id>5.8?vec3(.40,.27,.165):id>3.9?vec3(.30,.175,.10):vec3(.33,.20,.115),1.-near);gloss=flat1?(id>5.8?.08:.24):.0;
    if(id>4.1&&id<4.5)a*=.25;
    if(id<4.1&&id>3.9&&n.z<-.5){float x=(p.x-.95)/.4567,j=floor(x),u=(fract(x)-.5)*.4567;vec2 e=vec2(abs(u)-.2284,abs(p.y-.42)-.305);a*=mix(1.,smoothstep(0.,.004+fp,-max(e.x,e.y)),.8);   // three doors
      float s=j==0.?.17:-.17;a=mix(a,vec3(.55,.40,.20),smoothstep(.007,.005,abs(u-s))*step(abs(p.y-.50),.06));a*=1.-.4*smoothstep(.02,.0,abs(u-s-.012))*step(abs(p.y-.49),.065)*step(.007,abs(u-s));}
    if(id>6.25&&n.z>.5){float j=floor((p.y-.12)/.195);vec2 e=vec2(abs(p.x-.745)-.215,abs(p.y-.2175-j*.195)-.092);a*=mix(.25,1.,smoothstep(0.,.004+fp,-max(e.x,e.y)));a=mix(a,vec3(.50,.37,.19),smoothstep(.0065,.005,abs(p.y-.262-j*.195))*step(abs(p.x-.745),.05));}   // drawers
  }else if(id<5.8){a=vec3(.055,.058,.064);gloss=.25;if(id<5.2&&n.y>.5)a*=.35+.65*step(.35,fract(p.x*60.))*step(abs(p.z-5.15),.06)+.65*step(.06,abs(p.z-5.15));}
  else if(id<7.5){a=vec3(.34,.35,.37);gloss=.18;     // the laptop: keys and a trackpad
    if(n.y>.5){vec2 q=vec2(p.x,p.z+.555)/vec2(.0205,.0195),i=floor(q),f=abs(fract(q)-.5);bool keys=abs(p.x)<.164&&abs(p.z+.555)<.0585;
      if(keys){float bar=i.y>1.5&&abs(p.x)<.0615?1.:0.;float k=smoothstep(.45,.40,bar>.5?0.:f.x)*smoothstep(.45,.40,f.y);a=mix(vec3(.015),vec3(.045,.047,.052)*(1.+.5*smoothstep(.2,.4,f.y)),k);gloss=.05;}
      vec2 e=abs(vec2(p.x,p.z+.435))-vec2(.060,.038);a*=1.-.35*smoothstep(.0016+fp,.0,abs(max(e.x,e.y)));}
  }else if(id<9.){a=vec3(.30,.31,.33);gloss=.15;if(n.z>.5){vec2 g=abs(p.xy-vec2(0.,.8775))-vec2(.178,.111);float in0=step(max(g.x,g.y),0.);a=vec3(.012);gloss=.55;glow=vec3(.010,.012,.018)*in0;}}
  else if(id<10.5){                                  // the sofa: a woven cloth, and two cushions
    float x=abs(n.y)>.6?p.x:p.y,weave=mix(.80,.55+.5*vn(vec2(p.z,x)*vec2(260.,240.)),near);a=part>2.5?vec3(.46,.42,.35):part>1.5?vec3(.50,.215,.07):vec3(.155,.205,.235);
    a*=weave*(.86+.25*vn(vec2(p.z,x)*11.));if(part>2.5)a*=.55+.45*step(.35,fract(p.z*17.+p.y*4.));
    open=mix(.35,1.,sat(form(0,p+n*.05)/.05))*mix(.55,1.,sat(form(0,p+n*.16)/.16));a+=.05*pow(1.-sat(-dot(rd,n)),3.);
  }else if(id<11.5){if(part>.5){a=vec3(.5,.44,.36);float v=(p.y-1.37)/.30;glow=WARM*vec3(1.,.93,.80)*(.62+.75*exp(-pow((v-.42)*2.6,2.)))*(.93+.07*sin(atan(p.x-LAMP.x,p.z-LAMP.z)*90.)*near);}else{a=vec3(.10,.085,.065);gloss=.15;}}
  else if(id<12.5){                                  // the plant
    if(part>1.5)a=vec3(.05,.035,.025);else if(part>.5){vec3 q=p-vec3(2.24,0.,4.18);float s=vn(vec2(p.y*34.+part*90.,atan(q.z,q.x)*5.));a=mix(vec3(.030,.085,.040),vec3(.16,.26,.12),smoothstep(.45,.75,s));gloss=.10;open=.45+.55*sat((p.y-.25)*2.2);}
    else{a=vec3(.56,.53,.48)*(.9+.15*vn(p.xy*60.));a*=1.-.5*step(p.y,.10);}
  }else if(id<14.5){a=part>.5?vec3(.030,.015,.008):id<13.5?vec3(.62,.60,.55):vec3(.10,.20,.24);gloss=part>.5?.5:.2;}
  else{a=vec3(.045,.048,.050);gloss=.2;if(part>.5&&dot(n,p-DLAMP)<0.)glow=WARM*1.6;}
  // the light on it: the moon through the window, two lamps, and a little from everywhere
  float ao=corner(p,n,id)*open;vec3 q=p+MOON*((HI.z-p.z)/MOON.z);
  float win=smoothstep(0.,.10,min(min(q.x-WIN.x,WIN.z-q.x),min(q.y-WIN.y,WIN.w-q.y)))*smoothstep(.02,.07,min(abs(q.x+.5),abs(q.y-1.72)))*step(p.z,HI.z-.001),ml=sat(dot(n,MOON));if(p.z>HI.z+.001)win=.6;
  vec3 c=vec3(.085,.098,.140)*(.75+.35*n.y)*ao;vec3 e=p-vec3(-.5,1.5,5.4);c+=vec3(.10,.13,.21)*sat(dot(n,normalize(vec3(-.3,.35,1.))))/(1.+.12*dot(e,e))*ao;
  if(win*ml>0.)c+=vec3(.30,.42,.70)*1.45*win*ml*shadow(p,MOON,9.,id);
  vec3 l=LAMP-p;float d2=dot(l,l),d=sqrt(d2);l/=d;float beam=.30+smoothstep(.48,.66,l.y)+smoothstep(.66,.82,-l.y),nl=sat(dot(n,l));if(id>10.5&&id<11.5)nl*=.15;
  if(nl>0.){float s=beam*shadow(p,l,d,id);c+=WARM*.95*nl*s/(d2+.10);if(gloss>0.)glow+=WARM*gloss*.30*s*pow(sat(dot(n,normalize(l-rd))),90.)/(.3+d2);}
  e=p-vec3(-1.7,2.2,4.4);c+=WARM*.21*(.7+.3*dot(n,normalize(-e)))/(1.+.34*dot(e,e))*ao;                 // what the lamp's light does after it lands
  l=DLAMP-p;d2=dot(l,l);l/=sqrt(d2);c+=WARM*.075*(smoothstep(.25,.55,l.y)*sat(dot(n,l))/(d2+.015)+.22*ao/(.5+d2));
  c=(a*c+glow)*E;
  c+=(a+.05)*H*rings(p,n)*2.1*(.35+.65*open);
  if(id>4.9&&id<5.2&&n.z<-.5){                       // the router's lights
    float k=floor((p.x-1.36)/.05);vec2 g=vec2((p.x-1.36)/.05-k-.5,(p.y-.768)/.05);if(k>=0.&&k<6.)c+=mix(vec3(.8,1.,.9),H,step(.5,hash(vec2(k,floor(T*9.)))))*smoothstep(.13,.06,length(g))*3.*E;}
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
  vec3 rd=aim((vUv-.5)*R/min(R.y,R.x*1.3),.98),o=C,d=rd,col=vec3(0.);float w=1.,all=0.,t=0.;
  for(int i=0;i<2+HOLD;i++){                         // what is there, then what shines in it
    things(o,d);float g;vec3 p=o+d*bt,n=bn;all+=bt;if(i==0)t=bt;col+=shade(p,n,bi,d,all,g)*w;if(g<=0.)break;
    w=(.045+.955*pow(1.-sat(-dot(d,n)),5.))*g;if(w<.012)break;d=reflect(d,n);o=p+n*.003;}
  col+=shells(C,rd,t);
  vec3 q=LAMP-C;float al=dot(q,rd),of=length(q-rd*al);if(al>0.&&al<t+.35)col+=WARM*E*(.0085/(.05+of*of));   // the air around the lamp
  q=Q.xyz-C;al=dot(q,rd);of=length(q-rd*al);
  if(al>0.&&al<t+.3)col+=H*.0030/(.0010+of*of)*.5+vec3(1.)*.0004/(.0002+of*of)*.4;
  O=vec4(col,1.)*A;
}`;

/* The city at night from the air. The roads show the cables that run under them, and one carries the request. */
export const STREET = `
uniform vec3 C,V,H;uniform vec2 Q;uniform float E;   // Q: how far the request has got, and which way it runs
${AIM}${CITY}
void main(){
  vec3 rd=aim((vUv-.5)*R/min(R.y,R.x*1.3),1.12);float t;way=Q;
  vec3 col=night(C,rd,1.05/min(R.y,R.x*1.3),t)*E;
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
const float YARNS=46.;
float yarn(vec2 q,float x){return (atan(q.y,q.x)+.95*x)*YARNS/TAU;}   // which strand of yarn, and how far across it
float map(vec3 p){
  vec2 q=p.yz-sway(p.x);float r=length(q),x=p.x,id,d,e,ra=r-1.46,cut=X0;what=1.;which=0.;
  if(abs(ra)<.10&&x<X0+.25){float y=yarn(q,x),f=fract(y)-.5;ra+=.10*f*f;cut+=.09*(hash(vec2(mod(floor(y),YARNS),5.))-.5);}   // round strands, cut a little unevenly
  d=max(ra*kr,(x-cut)*kb);
  if(x<X1+.6||r>1.5){e=wires(q,r,x,22.,1.15,.55,X1,id);if(e<d){d=e;what=2.;which=id;}}
  e=max((r-.97)*kr,(x-X2)*kb);if(e<d){d=e;what=3.;}
  e=max((r-.66)*kr,(x-X3)*kb);if(e<d){d=e;what=4.;}
  if(x<X4+.6||r>.8){e=wires(q,r,x,12.,.52,-.75,X4,id);if(e<d){d=e;what=5.;which=id;}}
  e=max((abs(r-.352)-.018)*kr,(x-X5)*kb);if(e<d){d=e;what=6.;which=0.;}
  e=max((r-.336)*kr,(x-X5+.05)*kb);if(e<d){d=e;what=6.;which=1.;}                                        // the jelly the tube is filled with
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
float seen=44.;                                      // how far the last look went before it met something
// Light leaving the lit fiber's end spreads into the water as a faint cone
vec3 beam(vec3 rd){
  float hero=Q.y>0.?0.:1.,on=Q.y>0.?smoothstep(-.6,.2,Q.x-Q.z):1.;if(on<=0.)return vec3(0.);
  vec3 o=vec3(Q.z,sway(Q.z)+fiber(hero,Q.z)),a=normalize(vec3(.1,sway(Q.z+.05)+fiber(hero,Q.z+.05)-sway(Q.z-.05)-fiber(hero,Q.z-.05))),w=C-o;
  float b=dot(rd,a),k=max(1e-4,1.-b*b),s=max(0.,(dot(a,w)-b*dot(rd,w))/k),t=dot(o+a*s-C,rd);if(t<0.||t>seen)return vec3(0.);
  vec3 q=C+rd*t-o-a*s;float wide=.035+.20*s;
  return (H+vec3(.10,.08,.06))*on*(.75+.25*packet(Q.z))*.015/wide*exp(-dot(q,q)/(wide*wide)*1.6)*exp(-s*.95)*smoothstep(0.,.025,s)*smoothstep(.10,.80,k);
}
vec4 look(vec3 rd){seen=44.;
  float hero=Q.y>0.?0.:1.,fpk=1./(1.9*min(R.y,R.x*1.3));
  // deep water: a little light from far above, and specks drifting in it, already as wide as the lens would blur them
  float az=atan(rd.x,rd.z),ray=vn(vec2(az*5.+rd.y*1.6,T*.05))*.6+vn(vec2(az*13.+rd.y*3.,T*.08+7.))*.4;
  vec3 col=mix(vec3(.002,.005,.011),vec3(.009,.036,.060),smoothstep(-.50,.55,rd.y))+vec3(.016,.066,.092)*smoothstep(-.30,.60,rd.y)*smoothstep(.40,.80,ray);
  for(int j=0;j<3+HOLD;j++){float f=float(j),z=j==0?8.:j==1?15.:27.;vec2 g=vec2(az,asin(clamp(rd.y,-1.,1.)))*z+f*40.+vec2(T*.05*(f-.7),T*.035),i=floor(g),c=fract(g)-.5-(vec2(hash(i+3.),hash(i+4.))-.5)*.5;c.x*=sqrt(1.-rd.y*rd.y);
    float h=hash(i+9.),q=length(c)/(.07+.15*hash(i+6.));
    col+=mix(vec3(.30,.62,.80),mix(H,vec3(1.,.72,.50),.6),step(.72,hash(i+12.)))*step(.80,h)*smoothstep(1.10,.86,q)*(.62+.38*smoothstep(.4,1.,q))*(.008+.10*pow(hash(i+21.),4.));}
  // nothing is further than 1.8 from the x axis
  float a2=dot(rd.yz,rd.yz),b2=dot(C.yz,rd.yz),h2=b2*b2-a2*(dot(C.yz,C.yz)-3.24);if(h2<0.)return vec4(col,.10);
  float t=max(.004,(-b2-sqrt(h2))/a2),far=min(44.,(-b2+sqrt(h2))/a2),d=0.;bool hit=false;vec3 p;pace(rd);
  for(int i=0;i<80;i++){p=C+rd*t;d=map(p);if(d<.0008*t){hit=true;break;}t+=d*.94;if(t>far||(p.x>Q.z+.1&&rd.x>0.))break;}
  if(!hit&&d>.010*max(0.,t-.8))return vec4(col,.10);             // a ray that only skims a surface can run out of steps just above it
  seen=t;kr=kw=kb=kf=1.;float m=what,id=which,fp=t*fpk;vec2 q=p.yz-sway(p.x);float r=length(q);
  // Which way the surface faces, worked out from its shape. l: from the middle of the wire, fiber or cable. w: that thing's radius.
  vec2 bend=(sway(p.x+.05)-sway(p.x-.05))*10.,l=q,turn=vec2(0.);float w=m<1.5?1.46:m<3.5?.97:m<4.5?.66:.370,cutx=m<1.5?X0:m<3.5?X2:m<4.5?X3:X5,crease=1.;
  if(m>1.5&&m<2.5||m>4.5&&m<5.5){bool big=m<3.;float N=big?22.:12.,mid=big?1.15:.52,tw=big?.55:-.75,a=id*TAU/N-tw*p.x;vec2 e=vec2(cos(a),sin(a));
    l=q-mid*e;w=mid*sin(3.14159/N)*.985;turn=mid*tw*vec2(e.y,-e.x);cutx=(big?X1:X4)+.20*hash(vec2(id,N));crease=dot(normalize(l+1e-6),e);}
  if(m>6.5){l=q-fiber(id,p.x);w=thick(id,p.x);turn=(fiber(id,p.x+.05)-fiber(id,p.x-.05))*10.;cutx=p.x>tip(id)-BARE-.004?tip(id):tip(id)-BARE;}
  if(m>5.5&&m<6.5&&id>.5){cutx=X5-.05;w=.336;}
  float rl=length(l),inner=m>5.5&&m<6.5&&id<.5&&r<.350?-1.:1.;vec2 lr=l/max(rl,1e-6);
  vec3 side=normalize(vec3(-dot(lr,bend+turn),lr)*inner);float over=p.x-cutx,rim=rl-w-(m>6.5?.004:0.);
  vec3 n=over>rim?vec3(1.,0.,0.):side;
  {float edge=over>rim?-rim:-over,bev=m<1.5||m>6.5?0.:.016;n=normalize(mix(n,normalize(side+vec3(1.,0.,0.)),step(1e-4,bev)*smoothstep(bev+1e-5,bev*.25,edge)*step(0.,inner)*step(-.05,edge)*.9));}   // cut edges are a little worn, and catch the light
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
  float steel=m>1.5&&m<2.5||m>4.5&&m<5.5?1.:0.,ya=yarn(q,p.x),yw=fract(ya)-.5,yn=mod(floor(ya),YARNS);                                          // the yarn: across one strand, and which
  vec2 g0=vec2(p.x*2.3+k*40.,k*9.),g1=vec2(0.);float on=0.,bare=0.,end=0.,kin=0.;
  if(m<1.5){g0=vec2(yw*13.+yn*7.,p.x*5.+yn*3.);g1=vec2(yw*31.+yn*3.,p.x*11.);}
  else if(m>3.5&&m<4.5)g0=vec2(p.x*1.7,an*70.);
  else if(steel>.5){g0=vec2(p.x*9.+k*40.,atan(l.y,l.x)*2.5+k*9.);g1=vec2(p.x*2.2+k*70.,atan(l.y,l.x)*26.);}
  else if(m<3.5){g0=vec2(p.x*1.3,an*3.);g1=vec2(p.x*90.,an*2.);}
  else if(m>6.5){
    on=id==hero?1.:0.;bare=step(tip(id)-BARE,p.x);end=cut>.5&&p.x>tip(id)-.02?1.:0.;kin=hash(vec2(id,3.));
    g0=end>.5?l*330.+vec2(T*.7,0.):vec2(p.x*60.+id*9.,atan(l.x,l.y)*9.);g1=l*760.-T*.5;
  }
  float v0=0.,v1=0.,grit=0.,fine=0.;
  for(int i=0;i<5+HOLD;i++){float v=vn(i==0?g0:i==1?g1:i==2?vec2(p.x*7.,an*9.):i==3?p.xy*60.:p.xz*140.);if(i==0)v0=v;else if(i==1)v1=v;else if(i==2)grit=v;else fine+=v*(i==3?.6:.4);}
  float strand=v0*.6+v1*.4,groove=smoothstep(.5,.30,abs(yw));
  float rough=m<1.5?.45:steel>.5?(m<3.?.16:.10)+.10*grit:m<3.5?.12:m<4.5?.09+.10*v0:m<6.5?.05:.03;
  vec3 nn=m<1.5?normalize(n+normalize(vec3(.35,-q.y/r,q.x/r))*(yw*1.5+(strand-.5)*.60)*(1.-cut)):steel>.5?normalize(n+vec3(.0,-lr.y,lr.x)*(v1-.5)*.16+vec3((v0-.5)*.10,0.,0.)):m>3.5&&m<4.5?normalize(n+vec3(0.,-lr.y,lr.x)*(v0-.5)*.09+vec3((grit-.5)*.05,0.,0.)):n;
  // through a fiber: the ray bends going in and again going out. off: how far from the middle it passes, 0 to 1
  vec3 rf=refract(rd,n,1./1.46);float ry=max(dot(rf.yz,rf.yz),.02),off=abs(l.x*rf.z-l.y*rf.y)/sqrt(ry)/w;
  vec2 l2=l-rf.yz*2.*dot(l,rf.yz)/ry;vec3 sh=vec3(0.),thru=sh;
  for(int i=0;i<2+HOLD;i++){if(i==1&&m<6.5)break;vec3 c=studio(i==0?reflect(rd,nn):normalize(rf+vec3(0.,normalize(l2+1e-5)*.35)),i==0?rough:.10);if(i==0)sh=c;else thru=c;}
  float pulse=lit(p.x)*packet(p.x),blur=clamp((t-B.x)/t*B.y,-1.,1.),shine=.8;vec3 face=vec3(0.);
  if(m<1.5){                                         // yarn soaked in tar, with a yellow stripe
    float wet=smoothstep(.45,.75,grit);vec3 base=mix(vec3(.011,.011,.013),vec3(.66,.38,.012),step(yn,2.5))*(.35+1.1*strand);shine=.03;
    col=base*(sat(dot(nn,low))*1.6+fill*.4+.12)*mix(.18,1.,groove)+sh*(.075+.10*wet+.20*fr)*mix(.10,1.,groove)*(.25+1.3*strand);
    face=mix(vec3(.022,.021,.022),vec3(.34,.20,.02),step(yn,2.5))*(.3+1.6*fine)*(.5+key)*(.5+.7*smoothstep(.5,.3,abs(yw)));
  }else if(steel>.5){                                // steel wires, galvanized, with tar left in the gaps between them
    vec3 tint=m<3.?vec3(.60,.64,.70):vec3(.72,.73,.76);shine=m<3.?.55:.8;float tar=m<3.?smoothstep(.34,.06,crease+(grit-.5)*.55):smoothstep(.30,.05,crease);
    float flake=.80+.40*floor(v0*4.)*.33;             // zinc sets in flakes
    col=tint*(.82+.30*k)*(sh*(.72+.35*fine)*flake+vec3(.030,.034,.042)*(key+.35*fill+.3))*(.80+.3*smoothstep(.25,.75,grit))*smoothstep(-.35,.55,crease);
    col=mix(col,vec3(.012,.011,.011)*(.5+key+fill)+sh*.07,tar*.92);
    face=tint*(.13+.30*fine)*(.40+key+.6*fill)*(.80+.25*sin(dot(p.yz,vec2(70.,30.))+k*30.)*sat(1.5-fp*120.));   // sawn across
  }else if(m<3.5){                                   // polyethylene: milky, so light goes a little way in
    vec3 base=vec3(.74,.77,.78);shine=.14;float thin=exp(-max(0.,-over)*5.);
    col=base*(.045+.36*soft+.10*fill)*(.90+.14*grit)*(.96+.08*v1)+sh*(.06+.60*fr)*(.8+.4*v0)+base*vec3(.8,.9,1.)*.05*pow(1.-nv,2.);
    col+=base*vec3(1.,.80,.62)*.10*thin*soft;          // copper shows warm through the end of it
    face=base*(.13+.22*key+.18*fill)*(.86+.2*fine+.10*sin(r*160.))+vec3(.30,.13,.06)*smoothstep(.86,.66,r)*.35;
  }else if(m<4.5){                                   // copper, drawn into a tube, with the seam where the tape was closed
    float worn=smoothstep(.40,.85,grit*.6+v0*.4);vec3 tint=mix(vec3(.98,.47,.26),vec3(.62,.25,.13),worn*.6);shine=.75;
    float seam=abs(an+1.05);
    col=(tint*(sh*(.72+.55*v0)*(1.-.35*worn)+vec3(.075,.050,.040)*(key+.5*fill+.25))+tint*fr*.10)*(1.-.55*smoothstep(.022,.006,seam))+tint*sh*.35*smoothstep(.02,.0,abs(seam-.034));
    face=vec3(.98,.47,.26)*(.18+.42*key+.40*fill)*(.70+.5*fine);
  }else if(m<6.5){                                   // the steel tube, and the light inside it
    vec3 tint=vec3(.74,.76,.80);bool in1=id>.5||r<.345;
    vec3 jelly=vec3(.060,.052,.036)*(.5+key+fill)+studio(reflect(rd,normalize(n+vec3(0.,vn(q*22.)-.5,vn(q*22.+9.)-.5)*.5)),.10)*.20+H*lit(p.x)*open*.030/(.020+hd);
    col=in1?jelly:tint*(sh*(.80+.35*fine)*(.92+.14*sin(p.x*150.)*sin(p.x*61.))+vec3(.022,.026,.034)*(key+.4*fill+.3));
    face=in1?jelly:tint*(.22+.5*key+.4*fill);
  }else{
    vec3 coat=COAT[int(id)];
    if(end>.5){                                      // a fiber's polished end. Laser light always lands grainy
      float c=w*.56,core=smoothstep(c+fp,c-fp,rl),grain=.62+.76*v0*(.5+v1),go=on*smoothstep(-1.2,.1,Q.y>0.?Q.x-Q.z:1.),u=rl*rl/(w*w);
      col=vec3(.10,.13,.19)*smoothstep(-1.,1.4,(l.x-l.y*.6)/w)*.55+vec3(.014,.018,.028)+vec3(.35,.45,.6)*.10*smoothstep(w*.07+fp,0.,abs(rl-w*.94));
      col+=(H*(1.+2.4*exp(-u*6.3))+vec3(1.,.80,.68)*exp(-u*17.)*2.6)*grain*core*go*(1.05+.2*sin(T*5.))+H*go*.35*smoothstep(w,c,rl);
      col+=mix(coat*1.4,vec3(.8),.25)*core*(1.-on)*pow(.5+.5*sin(T*(.8+1.7*kin)+kin*50.),6.)*.7+H*.10*(1.-on)*lit(Q.z-.5)*.02/(.02+hd);
    }else{                                           // its side: dyed and a little see-through, then bare glass with the core showing
      vec3 glass=(col*1.2+thru*thru*.10+vec3(.004,.007,.012))*(.35+.65*nv)+vec3(.42,.60,.85)*(.55*pow(sat(off*1.46),9.)*(.25+soft)+.09*smoothstep(.06,.01,abs(off-.12))*(.4+soft));
      col=mix(coat*(.020+.34*pow(soft,1.5)+.10*fill)+coat*thru*.50,glass,bare);
      if(on>.5){
        float c=exp(-off*off*mix(2.4,9.,bare)),hot=exp(-off*off*mix(26.,42.,bare)),pk=mix(1.5*(1.-exp(-pulse/1.5)),pulse,bare);
        col=mix(col,col*.30,sat(pulse*1.6))+(H*c*(.85+.45*bare)+mix(H,vec3(1.,.90,.84),.62)*hot*mix(smoothstep(.02,.7,ry),1.,bare)*1.15)*pk;
      }else{
        float x=p.x*.16*(kin>.5?1.:-1.)-T*(.16+.22*kin)+kin*50.,f=fract(x)-.5,go=step(.45,hash(vec2(floor(x),kin*99.)));   // now and then, someone else's
        col+=mix(coat,vec3(.9),.15)*go*(exp(-f*f*160.)*1.1+exp(-f*f*24.)*.16)*exp(-off*off*3.)*(.4+.6*bare)+glow*(coat+.08)*1.2+mir*(.06+.5*fr);
      }
      float ring=smoothstep(tip(id)-BARE-.03,tip(id)-BARE-.028,p.x)*(1.-bare);
      col=(col+coat*ring*.2+sh*(.06+.75*fr))*mix(.30,1.,smoothstep(-.10,.45,gap))+vec3(.7,.8,1.)*smoothstep(.95,.99,v0)*.05*(.3+n.y);
    }
  }
  if(m<6.5)col=mix(col,face,cut)*ao+glow*(m<1.5?.05:m<3.5&&m>2.5?.8:m>3.5&&m<4.5?.5:.45)+mir*shine;
  if(end<.5)col=mix(col,vec3(.010,.013,.022),1.-exp(-max(0.,t-B.x-(m<6.5?1.:0.))*.05));
  return vec4(col,blur);
}
void main(){                                         // two looks per pixel, one above the other: the cable lies flat, so that is where edges step
  vec2 uv=(vUv-.5)*R,h=vec2(0.,.25);float k=1./min(R.y,R.x*1.3);
  vec4 c=vec4(0.);for(int i=0;i<2+HOLD;i++){vec3 d=aim((uv+(i==0?h:-h))*k,1.9);c+=(look(d)+vec4(beam(d),0.))*.5;}O=vec4(c.rgb,.5+.5*c.a);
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
