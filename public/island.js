// The island in the Soiree section. Every photo has a plot of land, a search raises each plot to the photo's
// similarity, and the sea stands at the cutoff. The ground is worked out here, once for each change, and WebGL2 lights
// and colours it. Turning it only moves the camera. Only a match can stand above the water: weather carves the land between plots, and never adds to it.
// Trees and rocks stand on that land. They're small, and keep clear of the photos.

const REACH = 0.24, FOOT = 0.062, LEDGE = 0.03, CARVE = 0.1, SHELF = 0.024; // how far a plot shapes the land around it, where its hill is half as high, its rim, the depth of gullies, and how flat beaches are
const ROOM = 0.0046, ROUND = 1.32, AROUND = 180, SHADE = 2048, TILE = 1024; // the space between plants, how far a round plot reaches past the sides of its photo, the ways the camera is planned for, and the sizes of the shadows' picture and the textures' in pixels
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/* ---------- noise for the shape of the land ---------- */
const chance = (x, y) => { let h = Math.imul(x, 0x5f356495) ^ Math.imul(y, 0x32b2f3c5); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j), a = chance(i, j), b = chance(i, j + 1), top = a + (chance(i + 1, j) - a) * u; return top + (b + (chance(i + 1, j + 1) - b) * u - top) * v; };

/* ---------- what grows and lies on the land: [x, y, z, what it's made of, and which way it faces] ---------- */
const WOOD = 0, LEAF = 1, STONE = 2, FROND = 3;
// Half a ball with an uneven surface: a treetop, or a rock
function dome(around, rings, uneven, made) {
  const points = [], tris = [];
  for (let r = 0; r <= rings; r++) for (let a = 0; a <= around; a++) {
    const tilt = -0.45 + (Math.PI / 2 + 0.45) * r / rings, turn = (a % around + (r % 2) / 2) / around * 2 * Math.PI, far = 1 + (r === rings ? 0 : (chance(a % around, r + made * 9) - 0.5) * uneven), n = [Math.cos(tilt) * Math.cos(turn), Math.sin(tilt), Math.cos(tilt) * Math.sin(turn)];
    points.push(n[0] * far, 0.35 + n[1] * far * 0.9, n[2] * far, made, ...n);
    if (r < rings && a < around) { const o = r * (around + 1) + a, up = o + around + 1; tris.push(o, up, o + 1, o + 1, up, up + 1); }
  }
  return [points, tris];
}
function palm() {
  const points = [], tris = [], bend = (t) => [0.5 * t * t, 2.5 * t];
  for (let r = 0; r < 4; r++) for (let a = 0; a < 5; a++) { const t = r / 3, [x, y] = bend(t), w = 0.13 - 0.06 * t, c = Math.cos(a * Math.PI / 2), s = Math.sin(a * Math.PI / 2); points.push(x + c * w, y, s * w, WOOD, c, 0, s); if (r < 3 && a < 4) { const o = r * 5 + a; tris.push(o, o + 5, o + 1, o + 1, o + 5, o + 6); } }
  // Each leaf climbs from the top of the trunk, then droops, and folds down on both sides of its rib
  const [tx, ty] = bend(1), leaves = 9, joints = 4;
  for (let l = 0; l < leaves; l++) {
    const turn = (l + 0.6 * chance(l, 3)) / leaves * 2 * Math.PI, c = Math.cos(turn), s = Math.sin(turn), long = 1.35 + 0.35 * chance(l, 4), first = points.length / 7;
    for (let j = 0; j <= joints; j++) { const t = j / joints, out = long * t, y = ty + 0.55 * t - 1.05 * t * t, w = 0.3 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * t) ** 0.8); for (const k of [-1, 0, 1]) points.push(tx + c * out - s * w * k, y - Math.abs(k) * w * 0.45, s * out + c * w * k, FROND, c * t * 0.7 - s * k * 0.5, 0.8, s * t * 0.7 + c * k * 0.5); if (j < joints) for (const k of [0, 1]) { const o = first + j * 3 + k; tris.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); } }
  }
  return [points, tris];
}
const THINGS = [dome(9, 4, 0.5, LEAF), palm(), dome(6, 2, 0.75, STONE)];

/* ---------- shaders ---------- */
const HEAD = `#version 300 es
precision highp float;precision highp int;
uniform vec4 cam,lens;uniform vec2 size;uniform float sea;uniform vec2 shift;uniform vec3 sun;uniform sampler2D grain,slopes,atlas;uniform highp sampler2DShadow shade;
// how the sun sees a point
vec3 sunny(vec3 p){p.y-=.2;vec3 r=normalize(vec3(sun.z,0.,-sun.x));return vec3(dot(p,r),dot(p,cross(sun,r)),-dot(p,sun))/(length(size)+.1);}
#ifdef SUN
vec4 see(vec3 p){return vec4(sunny(p),1.);}
#else
// cam: cosine and sine of the turn, then of the tilt. lens: distance, focal length, aspect, height looked at
vec4 see(vec3 p){p.y-=lens.w;float X=cam.x*p.x-cam.y*p.z,Z=cam.y*p.x+cam.x*p.z,w=lens.x-(p.y*cam.w+Z*cam.z);
return vec4(lens.y/lens.z*X+shift.x*w,lens.y*(p.y*cam.z-Z*cam.w)+shift.y*w,(w*8.3-4.8)/7.7,w);}
#endif
vec3 toEye(){return vec3(cam.y*cam.z,cam.w,cam.x*cam.z);}
`;
// Everything seen, and nothing the sun's own picture needs
const LIGHT = `const vec3 INK=vec3(.0235,.0235,.0275);
float edge(vec2 p){vec2 e=1.-abs(p)/size;return smoothstep(.04,.34,min(e.x,e.y));}
float lit(vec3 p){vec3 s=sunny(p)*.5+.5;float a=0.,r=1.3/${SHADE}.;s.z-=.0012;
a+=texture(shade,s);a+=texture(shade,s+vec3(r,.4*r,0));a+=texture(shade,s+vec3(-.4*r,r,0));a+=texture(shade,s+vec3(-r,-.4*r,0));a+=texture(shade,s+vec3(.4*r,-r,0));return a*.2;}
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
vec3 shine(vec3 c,vec3 n,float sunlight,float open){return film(c*(vec3(2.05,1.72,1.24)*sunlight+vec3(.30,.41,.58)*open*(.6+.4*n.y)+vec3(.16,.13,.08)*open*(1.-n.y)));}
`;
// Four textures in one picture that repeats: soft patches, clumps, a net of cracks, and creases
const GRAIN = [`void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}`, `out vec4 O;
vec2 rnd(ivec2 p,int n){p=(p%n+n)%n;uvec2 q=uvec2(p+n*7)*uvec2(1597334673u,3812015801u);uint h=(q.x^q.y)*1597334673u;h^=h>>15;h*=2246822519u;h^=h>>13;return vec2(h&65535u,h>>16)/65535.;}
float vn(vec2 p,int n){ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(rnd(i,n).x,rnd(i+ivec2(1,0),n).x,f.x),mix(rnd(i+ivec2(0,1),n).x,rnd(i+ivec2(1,1),n).x,f.x),f.y);}
vec2 cells(vec2 p,int n){ivec2 i=ivec2(floor(p));vec2 f=fract(p),d=vec2(9);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 o=ivec2(x,y);float e=length(vec2(o)+.15+.7*rnd(i+o,n)-f);d=e<d.x?vec2(e,d.x):vec2(d.x,min(d.y,e));}return d;}
void main(){vec2 p=gl_FragCoord.xy/${TILE}.;float soft=0.,fold=0.,a=.5;int n=4;
for(int i=0;i<8;i++){float v=vn(p*float(n)+float(i)*.37,n);soft+=a*v;fold+=a*(1.-abs(2.*vn(p*float(n)+.71+float(i)*.19,n)-1.));a*=.52;n*=2;}
vec2 warp=vec2(vn(p*16.,16),vn(p*16.+.5,16))-.5,c=cells(p*16.+warp*.5,16),e=cells(p*40.,40),k=cells(p*12.+warp*1.3,12);
O=vec4(smoothstep(.22,.78,soft/1.04),clamp(1.-c.x*c.x*1.2-.35*e.x*e.x,0.,1.),smoothstep(.0,.5,k.y-k.x),smoothstep(.35,.95,fold/1.04));}`];
// How steep the creases and the clumps are, across and up, to light them by
const SLOPES = [GRAIN[0], `out vec4 O;vec2 at(ivec2 d){return texelFetch(grain,(ivec2(gl_FragCoord.xy)+d+${TILE})%${TILE},0).ag;}
void main(){vec2 x=at(ivec2(1,0))-at(ivec2(-1,0)),y=at(ivec2(0,1))-at(ivec2(0,-1));O=vec4(x.x,y.x,x.y,y.y)*3.+.5;}`];
const GROUND = [`layout(location=0) in vec2 q;layout(location=1) in vec3 g;layout(location=2) in vec2 l;out vec3 P,G;out vec2 L;
void main(){P=vec3(q.x,g.x,q.y);G=vec3(g.y,1.,g.z);L=l;gl_Position=see(P);}`, `in vec3 P,G;in vec2 L;out vec4 O;
// a wall's texture, from whichever side the wall faces
vec4 wall(vec3 p,float turn,vec2 k){return mix(texture(grain,p.xy*k),texture(grain,p.zy*k+.4),turn);}
mat2x3 leans(vec3 p,float turn,vec2 k){vec4 a=(texture(slopes,p.xy*k)-.5)*(1.-turn),b=(texture(slopes,p.zy*k+.4)-.5)*turn;return mat2x3(a.x,a.y+b.y,b.x,a.z,a.w+b.w,b.z);}
void main(){float up=P.y-sea;
// the sea floor ends where the water over it does, as the camera sees it, and deep down it's only dark
vec3 eye=toEye(),deep=vec3(.02,.06,.07);float seen=min(edge(P.xz),edge(P.xz+eye.xz*max(0.,-up)/eye.y));if(up<-.1||seen<=0.){O=vec4(mix(INK,deep,seen),1);return;}
vec3 N=normalize(G);float steep=1.-N.y;vec2 face=abs(N.xz);float turn=smoothstep(.35,.65,face.x/(face.x+face.y+1e-4));
vec4 broad=texture(grain,P.xz*1.4),near=texture(grain,P.xz*5.+.3),fine=texture(grain,P.xz*17.);
// Limestone: fluted by rain, broken by cracks, darker where it's wet at the foot
vec4 flute=wall(P,turn,vec2(7.,1.5)),crack=wall(P,turn,vec2(5.5,4.5)),chip=wall(P,turn,vec2(19.,12.));
float side=smoothstep(.10,.30,steep),stone=mix(near.a,.42*flute.a+.38*crack.a+.20*chip.r,side);
float green=smoothstep(.30,.62,L.y+(mix(near.r,crack.r,side)-.5)*.55);
float shore=up+(broad.r-.5)*.012,beach=(1.-smoothstep(.007,.014,shore))*(1.-smoothstep(.18,.38,steep)),damp=1.-smoothstep(.0005,.0045,up+(near.r-.5)*.003);green*=smoothstep(.004,.012,shore);
vec3 sand=mix(vec3(.86,.70,.47),vec3(.97,.86,.65),near.r)*(.78+.34*fine.r)*(.88+.16*near.a);sand=mix(sand,vec3(.50,.38,.24),damp*.75);
vec3 rock=mix(vec3(.13,.12,.115),mix(vec3(.62,.59,.53),vec3(.66,.50,.33),smoothstep(.5,.8,crack.r)),smoothstep(.12,.72,stone))*(.62+.7*chip.r);rock*=mix(.45,1.,smoothstep(.0,.014,up+(crack.r-.5)*.008));
float leaf=.55*mix(near.g,wall(P,turn,vec2(6.5)).g,side)+.45*mix(fine.g,wall(P,turn,vec2(15.)).g,side);vec3 lawn=mix(vec3(.030,.075,.022),vec3(.175,.24,.075),.6*leaf+.4*fine.r)*(.4+.75*leaf);
vec3 c=mix(mix(rock,lawn,green),sand,beach);vec4 flat5=texture(slopes,P.xz*5.+.3)-.5,flat17=texture(slopes,P.xz*17.)-.5;mat2x3 big=leans(P,turn,vec2(5.5,4.5)),small=leans(P,turn,vec2(19.,12.)),bush=leans(P,turn,vec2(6.5)),twig=leans(P,turn,vec2(15.));
vec3 rocky=mix(vec3(flat5.x,0,flat5.y),big[0]*1.3+leans(P,turn,vec2(7.,1.5))[0]+small[0]*1.2,side)*2.2,leafy=mix(vec3(flat5.z,0,flat5.w)+vec3(flat17.z,0,flat17.w),bush[1]+twig[1],side)*2.4,lean=mix(mix(rocky,leafy,green),vec3(flat17.x,0,flat17.y)*.6+vec3(flat5.x,0,flat5.y)*.5,beach);
if(up<0.){float reef=clamp(smoothstep(.42,.62,broad.a)*smoothstep(.004,.016,-up)+side*.8,0.,1.);
c=mix(mix(vec3(.80,.70,.50),vec3(.36,.46,.38),smoothstep(0.,.07,-up))*(.8+.35*near.r),mix(vec3(.07,.12,.10),vec3(.36,.30,.22),leaf*leaf),reef*.85);lean=mix(vec3(flat5.x,0,flat5.y)*.4,leafy,reef);
c*=1.+.9*pow(1.-smoothstep(.0,.42,texture(grain,P.xz*3.2+(near.r-.5)*.06).b),2.)*exp(up*30.)*smoothstep(0.,.006,-up);}
N=normalize(N-lean);
c=shine(c,N,max(dot(N,sun),0.)*lit(P),L.x);
O=vec4(mix(INK,mix(c,deep,smoothstep(.05,.1,-up)),seen),1);}`];
const THING = [`layout(location=0) in vec4 v;layout(location=1) in vec3 n;layout(location=2) in vec4 at;layout(location=3) in vec2 k;out vec3 P,N,q;flat out vec2 K;
void main(){float c=cos(k.x),s=sin(k.x);mat3 r=mat3(c,0,s,0,1,0,-s,0,c);q=v.xyz;P=at.xyz+r*q*at.w;N=r*n;K=vec2(v.w,k.y);gl_Position=see(P);}`, `in vec3 P,N,q;flat in vec2 K;out vec4 O;
void main(){vec3 n=normalize(N),c;float open=1.,through=0.;vec4 a=texture(grain,q.xz*.17+K.y*7.+q.y*.05);
if(K.x<.5)c=vec3(.36,.27,.18);
else if(K.x<1.5){vec4 l=texture(slopes,q.xz*.17+K.y*7.+q.y*.05)-.5;n=normalize(n-vec3(l.z,0,l.w)*4.);c=mix(vec3(.030,.105,.030),vec3(.21,.29,.055),K.y*K.y*.8+.3*a.r)*(.35+.95*a.g);open=smoothstep(-.3,1.,q.y);through=.12;}
else if(K.x<2.5){n=normalize(cross(dFdx(P),dFdy(P)));n*=sign(dot(n,toEye()));c=mix(vec3(.22,.19,.17),vec3(.58,.51,.43),a.r*.7+K.y*.4);open=smoothstep(-.4,.7,q.y);}
else{c=mix(vec3(.05,.17,.03),vec3(.20,.31,.05),K.y);n.y=abs(n.y);through=.25;}
float s=lit(P+n*.002);O=vec4(mix(INK,shine(c,n,(max(dot(n,sun),0.)*(1.-through)+through)*s,.25+.75*open),edge(P.xz)),1);}`];
const WATER = [`layout(location=0) in vec2 q;layout(location=1) in vec3 g;out vec2 p;out vec3 D;
void main(){p=q;D=vec3(sea-g.x,g.yz);gl_Position=see(vec3(q.x,sea,q.y));}`, `in vec2 p;in vec3 D;out vec4 O;
void main(){float d=max(D.x,0.),seen=edge(p);if(seen<=0.){O=vec4(0);return;}
float a=texture(grain,p*2.1).r,b=texture(grain,p.yx*5.3+.37).r,shallow=exp(-d*26.),sunlight=lit(vec3(p.x,sea,p.y));
vec3 eye=toEye();vec2 r=(texture(slopes,p*1.6).rg+texture(slopes,p.yx*3.9+.37).gr-1.);vec2 rip=texture(slopes,p*9.+a*.12).rg+texture(slopes,p.yx*13.+.2).gr-1.;vec3 n=normalize(vec3(-r.x*.55-rip.x*.30,1.,-r.y*.55-rip.y*.30));
vec3 c=mix(vec3(.003,.048,.108),vec3(.02,.42,.45),shallow)*(.90+.22*a)*mix(.74,1.,sunlight);
c+=vec3(.10,.17,.24)*pow(1.-max(dot(n,eye),0.),2.5)+vec3(1.,.86,.62)*pow(max(dot(n,normalize(sun+eye)),0.),260.)*sunlight*.10;
// Waves come in along the shore, so their lines keep their distance from it however fast the sea floor falls
float off=d/max(length(D.yz),.35)+(b-.5)*.004,lace=texture(grain,p*4.6+(a-.5)*.1).b,w=min(fwidth(off),.0015);
float foam=(1.-smoothstep(.0010,.0038+w,off+.0035*smoothstep(.0,.3,lace)))+.6*(1.-smoothstep(.0,.0026+w,abs(off-.0100)))*smoothstep(.42,.6,a)+.25*(1.-smoothstep(.0,.0024+w,abs(off-.0190)))*smoothstep(.45,.65,b);
foam=clamp(foam+(1.-smoothstep(.0,.22,lace))*(1.-smoothstep(.002,.013,off))*.7,0.,1.)*(.75+.25*b);
O=vec4(mix(INK,mix(film(c*1.5),film(vec3(1.5,1.55,1.5)*mix(.5,1.,sunlight)),foam),seen),mix(mix(.96,.28,shallow),.96,foam));}`];
// Each photo lies on its plot. The matches tilt up towards the camera, hinged on their near side, so they never leave their place.
const PRINT = [`layout(location=0) in vec4 v;layout(location=1) in vec2 c;layout(location=2) in vec3 m;out vec2 t,e;flat out vec2 k;
void main(){t=c;e=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));k=m.xy;gl_Position=see(v.xyz);
// Under water only what stands above it hides a photo, not the slopes below: its depth is taken where the line of sight meets the sea
if(v.y<sea){vec3 to=toEye()*lens.x+vec3(0,lens.w,0)-v.xyz;vec4 s=see(v.xyz+to*(sea-v.y)/to.y);gl_Position.z=(s.z/s.w-float(gl_VertexID>>2)*2e-6)*gl_Position.w;}}`, `in vec2 t,e;flat in vec2 k;out vec4 O;
void main(){vec3 c=texture(atlas,t).rgb;float g=dot(c,vec3(.3,.59,.11)),on=max(k.x,k.y);vec2 m=min(e,1.-e);float w=max(fwidth(m.x),fwidth(m.y));
c=mix(vec3(.05,.13,.19)+vec3(.50,.68,.74)*g,c,on);float rim=1.-smoothstep(.035+.02*k.y-w*.5,.035+.02*k.y+w*.5,min(m.x,m.y));
O=vec4(mix(c,mix(vec3(.38,.56,.62),vec3(1.),on),rim),1);}`];

export class Island {
  // spots: where each photo's plot is, in x and z. plot: half the width of one. sun: the way to the light.
  constructor(canvas, spots, { plot, size, sun, cells }) {
    const gl = this.gl = canvas.getContext("webgl2", { antialias: true, alpha: false }); if (!gl) throw new Error("no WebGL2");
    const len = Math.hypot(...sun);
    Object.assign(this, { canvas, spots, plot, size, sun: sun.map((v) => v / len), cells, yaw: 0, pitch: 0.8, look: 0, dist: 2, shift: [0, 0], focal: 3.2 });
    this.level = new Float32Array(spots.length); this.up = new Float32Array(spots.length); this.held = -1;
    this.survey(); this.start();
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault()); canvas.addEventListener("webglcontextrestored", () => { this.start(); if (this.images) this.photos(this.images); this.onrestore?.(); });
  }

  /* ---------- the ground ---------- */
  // Everything about the ground that no search or turn changes
  survey() {
    const { spots, plot, size: [sx, sz], cells: [cx, cz] } = this, count = (cx + 1) * (cz + 1), near = [], far = (REACH + plot * 1.5) ** 2;
    this.place = new Float32Array(count * 2); this.bent = new Float32Array(count * 2); this.rough = new Float32Array(count); this.ledge = new Float32Array(count); this.gap = new Float32Array(count).fill(9); this.wood = new Float32Array(count); this.high = new Float32Array(count); this.ground = new Float32Array(count * 5); this.from = new Uint32Array(count + 1);
    for (let j = 0, v = 0; j <= cz; j++) for (let i = 0; i <= cx; i++, v++) {
      const x = (i / cx * 2 - 1) * sx, z = (j / cz * 2 - 1) * sz; let least = 9; this.place[v * 2] = x; this.place[v * 2 + 1] = z;
      for (let a = 0; a < spots.length; a++) { const d = (x - spots[a][0]) ** 2 + (z - spots[a][1]) ** 2; if (d < far) near.push(a); if (d < least) least = d; } this.from[v + 1] = near.length;
      // Coasts and ridges wander, but not on the plots themselves
      const wander = 0.05 * smooth((Math.sqrt(least) - plot * 1.3) / 0.05), bend = (o) => noise(x * 13 + o, z * 13) + 0.5 * noise(x * 29 + o, z * 29) - 0.75;
      this.bent[v * 2] = x + wander * bend(3); this.bent[v * 2 + 1] = z + wander * bend(57);
      this.wood[v] = 0.7 * noise(x * 16, z * 16 + 40) + 0.3 * noise(x * 41, z * 41 + 9);
      this.rough[v] = 1 - 0.62 * (1 - Math.abs(2 * noise(x * 17 + 9, z * 17) - 1)) ** 1.5 - 0.38 * (1 - Math.abs(2 * noise(x * 38 + 5, z * 38) - 1));
    }
    // The land is an average of the photos around it, by how close each plot is, and of the sea floor. So it passes
    // exactly through every plot, and is never higher than the photos it lies between. The plots are round, so a photo
    // can turn to face the camera without the land changing.
    const { bent, from, ledge, gap } = this, pull = this.pull = new Float32Array(near.length), floor = ((REACH - FOOT) / (REACH * FOOT)) ** 2; this.near = Uint8Array.from(near);
    for (let v = 0; v < count; v++) {
      let all = floor;
      for (let k = from[v]; k < from[v + 1]; k++) { const at = spots[near[k]], off = Math.max(0, Math.hypot(bent[v * 2] - at[0], bent[v * 2 + 1] - at[1]) - plot * ROUND), g = off + 1e-5, w = g < REACH ? (REACH - g) / (REACH * g) : 0; all += pull[k] = w * w; gap[v] = Math.min(gap[v], off); }
      for (let k = from[v]; k < from[v + 1]; k++) pull[k] /= all;
      ledge[v] = 1 - smooth(gap[v] / LEDGE);
    }
    // Where something could grow: evenly spread, but not in rows
    this.seeds = []; const nx = Math.floor(2 * sx / ROOM), nz = Math.floor(2 * sz / ROOM);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = (i + 0.1 + 0.8 * chance(i, j)) / nx, z = (j + 0.1 + 0.8 * chance(i, j + 999)) / nz, gx = x * cx, gz = z * cz, v = Math.floor(gz) * (cx + 1) + Math.floor(gx);
      if (this.from[v + 1] > this.from[v]) this.seeds.push({ x: (x * 2 - 1) * sx, z: (z * 2 - 1) * sz, v, u: gx % 1, w: gz % 1, rank: chance(i + 11, j + 401), luck: chance(i + 5, j + 77), size: chance(i + 31, j), spin: 6.283 * chance(i, j + 31), tint: chance(i + 71, j + 3) });
    }
    this.plants = THINGS.map(() => ({ count: 0, at: new Float32Array(this.seeds.length * 6) }));
  }
  shape(sea) {
    const { level, high, ground, near, pull, from, rough, ledge, wood, size, cells: [cx, cz] } = this, W = cx + 1;
    for (let v = 0; v < high.length; v++) {
      let y = 0; for (let k = from[v]; k < from[v + 1]; k++) y += pull[k] * level[near[k]];
      y -= CARVE * rough[v] * (1 - ledge[v]) * Math.min(1, y * 6);
      const u = y - sea; y = sea + u * (ledge[v] + (1 - ledge[v]) * u * u / (u * u + SHELF * SHELF)); // beaches and shallows, without moving the shore
      high[v] = y;
    }
    const ex = cx / (4 * size[0]), ez = cz / (4 * size[1]), R = 4;
    for (let j = 0, v = 0; j <= cz; j++) for (let i = 0; i <= cx; i++, v++) {
      const l = i ? 1 : 0, r = i < cx ? 1 : 0, u = j ? W : 0, d = j < cz ? W : 0, o = v * 5, y = high[v];
      ground[o] = y; ground[o + 1] = (high[v - l] - high[v + r]) * ex; ground[o + 2] = (high[v - u] - high[v + d]) * ez;
      const around = (high[i < R ? v : v - R] + high[i > cx - R ? v : v + R] + high[j < R ? v : v - R * W] + high[j > cz - R ? v : v + R * W]) / 4;
      ground[o + 3] = clamp(1 - (around - y) * 16, 0.3, 1.15); ground[o + 4] = smooth((wood[v] - 0.12 - 0.105 * Math.hypot(ground[o + 1], ground[o + 2])) / 0.17); // the steeper it is, the less grows
    }
  }
  // Trees on the higher ground, palms behind the beaches, and rocks at the shore and under cliffs. Each shrinks away as the sea or a photo
  // comes near. One stays low where it would hide a photo, from any side, that the ground under it leaves in view.
  plant(sea) {
    const { seeds, spots, plot, level, near, from, high, ground, gap, plants, cells: [cx] } = this, W = cx + 1, rise = Math.tan(this.pitch); for (const p of plants) p.count = 0;
    for (const s of seeds) {
      const v = s.v; if (high[v] < sea - 0.03) continue; const y = (high[v] * (1 - s.u) + high[v + 1] * s.u) * (1 - s.w) + (high[v + W] * (1 - s.u) + high[v + W + 1] * s.u) * s.w, up = y - sea; if (up < -0.004) continue;
      const slope = Math.hypot(ground[v * 5 + 1], ground[v * 5 + 2]), clear = smooth((gap[v] - 0.005) / 0.005); if (!clear || s.rank > 0.38 * Math.hypot(1, slope)) continue; // as many on a slope as its own area has room for
      let kind = -1, size = 0; const low = up < 0.02 && slope < 0.7;
      if (s.luck > 0.96 - 0.12 * smooth(slope - 0.5)) { if (up < 0.008 || slope > 0.7) { kind = 2; size = (0.0014 + 0.0030 * s.size ** 3) * smooth((up + 0.004) / 0.003); } }
      else if (low) { if (s.luck < 0.35) { kind = 1; size = (0.0062 + 0.0026 * s.size) * smooth((up - 0.004) / 0.003); } }
      else { const thick = ground[v * 5 + 4]; if (s.luck < 0.96 * thick) { kind = 0; size = (0.0036 + 0.0040 * s.size) * smooth((up - 0.012) / 0.006) * (0.6 + 0.4 * thick); } }
      if (kind < 0) continue; size *= clear;
      const tall = kind === 1 ? 2.8 : 1.3; for (let k = from[v]; k < from[v + 1]; k++) { const at = spots[near[k]], free = level[near[k]] + (Math.sqrt(Math.max(0, (s.x - at[0]) ** 2 + (s.z - at[1]) ** 2 - plot * plot)) - plot) * rise - y; if (free > 0) size = Math.min(size, free / tall); }
      if (size < 0.0008) continue; const p = plants[kind]; p.at.set([s.x, y - size * 0.12, s.z, size, s.spin, s.tint], p.count++ * 6);
    }
  }

  /* ---------- the camera ---------- */
  // Where a point lands on the page, in CSS pixels, and how far away it is: the same sum as see() in the shaders
  put(x, y, z) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), W = this.canvas.clientWidth, H = this.canvas.clientHeight; y -= this.look;
    const X = c * x - s * z, Z = s * x + c * z, w = this.dist - (y * sp + Z * cp);
    return [W / 2 * (1 + this.focal * H / W * X / w + this.shift[0]), H / 2 * (1 - this.focal * (y * cp - Z * sp) / w - this.shift[1]), w];
  }
  // Plans where the camera stands for every way the land can be turned: as close as it can be with every given point inside
  // the margins. That's smoothed over the whole circle, so a turn never jolts.
  orbit(points, [left, above, right, below]) {
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight, big = this.focal * H / 2, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), N = AROUND, SOFT = 3;
    const seen = Array.from({ length: N }, (_, a) => { const c = Math.cos(a / N * 2 * Math.PI), s = Math.sin(a / N * 2 * Math.PI); return points.map(([x, y, z]) => { const h = y - this.look, Z = s * x + c * z; return [c * x - s * z, h * cp - Z * sp, h * sp + Z * cp]; }); });
    const box = (list, d) => { let l = 9, b = 9, r = -9, t = -9; for (const [x, y, n] of list) { const k = 1 / (d - n); l = Math.min(l, x * k); r = Math.max(r, x * k); b = Math.min(b, y * k); t = Math.max(t, y * k); } return [l, b, r, t]; };
    const around = (list, f) => list.map((_, a) => f(Array.from({ length: SOFT * 2 + 1 }, (_, k) => list[(a + k - SOFT + N) % N]))), mean = (list) => list.reduce((a, b) => a + b) / list.length;
    const closest = seen.map((list) => { let near = 1, far = 9; for (let i = 0; i < 18; i++) { const d = (near + far) / 2, [l, b, r, t] = box(list, d); if (big * (r - l) < W - left - right && big * (t - b) < H - above - below && list.every((p) => d - p[2] > 0.4)) far = d; else near = d; } return far; });
    const dist = around(around(closest, (list) => Math.max(...list)), mean), middle = seen.map((list, a) => { const [l, b, r, t] = box(list, dist[a]); return [(left - right) / W - big * (l + r) / W, (below - above) / H - big * (b + t) / H]; });
    this.path = [dist, ...[0, 1].map((k) => around(middle.map((m) => m[k]), mean))];
  }
  aim() { const at = (this.yaw / (2 * Math.PI) % 1 + 1) % 1 * AROUND, a = Math.floor(at) % AROUND, k = at % 1, [d, x, y] = this.path.map((p) => p[a] + (p[(a + 1) % AROUND] - p[a]) * k); this.dist = d; this.shift = [x, y]; }
  // The corners of a photo in the scene: far left, far right, near left, near right
  corners(i) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), side = this.plot * 2, lean = 0.75 * this.up[i], [x, z] = this.spots[i];
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => { const back = (1 - b) * side, r = (a - 0.5) * side, n = side / 2 - back * Math.cos(lean); return [x + c * r + s * n, this.level[i] + 0.004 + back * Math.sin(lean), z - s * r + c * n]; });
  }
  // Where a photo shows on the page: left, top, right, bottom, and how far away it is
  card(i) { const k = this.corners(i).map((p) => this.put(...p)), xs = k.map((p) => p[0]), ys = k.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), k[3][2]]; }

  /* ---------- drawing ---------- */
  start() {
    const gl = this.gl, [cx, cz] = this.cells;
    const program = ([vert, frag]) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join("\n"));
      const at = {}; return { p, u: (name) => (at[name] ??= gl.getUniformLocation(p, name)) };
    };
    const seen = ([vert, frag]) => program([HEAD + vert, HEAD + LIGHT + frag]), casts = ([vert]) => program([HEAD.replace("\n", "\n#define SUN\n") + vert, HEAD + "void main(){}"]);
    this.programs = [GROUND, THING, WATER, PRINT].map(seen); this.casters = [GROUND, THING].map(casts);
    const buffer = (target, data, use) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };
    const attribute = (at, n, stride, offset, each = 0) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, stride * 4, offset * 4); gl.vertexAttribDivisor(at, each); };
    const tri = new Uint32Array(cx * cz * 6); for (let j = 0, o = 0; j < cz; j++) for (let i = 0; i < cx; i++) { const a = j * (cx + 1) + i, b = a + cx + 1; tri.set([a, b, a + 1, a + 1, b, b + 1], o); o += 6; }
    this.land = gl.createVertexArray(); gl.bindVertexArray(this.land);
    buffer(gl.ARRAY_BUFFER, this.place, gl.STATIC_DRAW); attribute(0, 2, 2, 0);
    this.groundBuffer = buffer(gl.ARRAY_BUFFER, this.ground.byteLength, gl.DYNAMIC_DRAW); attribute(1, 3, 5, 0); attribute(2, 2, 5, 3);
    buffer(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW); this.triangles = tri.length;
    this.things = THINGS.map(([points, tris], k) => {
      const all = gl.createVertexArray(); gl.bindVertexArray(all); buffer(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW); attribute(0, 4, 7, 0); attribute(1, 3, 7, 4);
      const at = buffer(gl.ARRAY_BUFFER, this.plants[k].at.byteLength, gl.DYNAMIC_DRAW); attribute(2, 4, 6, 0, 1); attribute(3, 2, 6, 4, 1); buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(tris), gl.STATIC_DRAW); return { all, at, count: tris.length };
    });
    this.prints = new Float32Array(this.spots.length * 4 * 9); this.sheets = gl.createVertexArray(); gl.bindVertexArray(this.sheets);
    this.printBuffer = buffer(gl.ARRAY_BUFFER, this.prints.byteLength, gl.DYNAMIC_DRAW); attribute(0, 4, 9, 0); attribute(1, 2, 9, 4); attribute(2, 3, 9, 6);
    buffer(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(this.spots.flatMap((_, i) => [0, 2, 1, 1, 2, 3].map((k) => i * 4 + k))), gl.STATIC_DRAW); gl.bindVertexArray(null);
    const texture = (unit, wrap, least) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, least); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; };
    const into = (t, as) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, as, gl.TEXTURE_2D, t, 0); return f; };
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    [[0, GRAIN], [3, SLOPES]].forEach(([unit, [vert, frag]]) => {
      const t = texture(unit, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR); gl.texStorage2D(gl.TEXTURE_2D, Math.log2(TILE) + 1, gl.RGBA8, TILE, TILE); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      into(t, gl.COLOR_ATTACHMENT0); gl.viewport(0, 0, TILE, TILE); const { p, u } = program([HEAD + vert, HEAD + frag]); gl.useProgram(p); gl.uniform1i(u("grain"), 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.generateMipmap(gl.TEXTURE_2D);
    });
    texture(1, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 44, 50, 255])); gl.generateMipmap(gl.TEXTURE_2D);
    const shade = texture(2, gl.CLAMP_TO_EDGE, gl.LINEAR); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADE, SHADE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.shade = into(shade, gl.DEPTH_ATTACHMENT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.across = 1; this.drawn = null;
  }
  // One picture with every photo in it, cropped square
  photos(images) {
    const gl = this.gl, S = 192, across = Math.ceil(Math.sqrt(images.length)), c = Object.assign(document.createElement("canvas"), { width: across * S, height: across * S }), g = c.getContext("2d"); this.images = images; this.across = across;
    images.forEach((im, i) => { if (!im.naturalWidth) return; const m = Math.min(im.naturalWidth, im.naturalHeight); g.drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, i % across * S, Math.floor(i / across) * S, S, S); });
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  }
  // r: how many pixels to draw for each CSS pixel
  draw(sea, r) {
    const gl = this.gl, c = this.canvas, W = Math.round(c.clientWidth * r), H = Math.round(c.clientHeight * r); if (gl.isContextLost() || !W) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    this.aim(); const send = (buffer, data, count) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count); };
    const state = [sea, ...this.level], changed = !this.drawn || state.some((v, i) => v !== this.drawn[i]); this.drawn = state;
    if (changed) { this.shape(sea); this.plant(sea); send(this.groundBuffer, this.ground); this.things.forEach((t, k) => { if (this.plants[k].count) send(t.at, this.plants[k].at, this.plants[k].count * 6); }); }
    const n = this.across, pad = 0.01;
    // the farthest first, so that a nearer one lies over it
    this.spots.map((_, i) => [i, this.card(i)[4]]).sort((a, b) => b[1] - a[1]).forEach(([i], at) => this.corners(i).forEach(([x, y, z], k) => this.prints.set([x, y, z, 1, (i % n + pad + (k & 1) * (1 - 2 * pad)) / n, (Math.floor(i / n) + pad + (k >> 1) * (1 - 2 * pad)) / n, this.up[i], +(i === this.held), 0], (at * 4 + k) * 9)));
    send(this.printBuffer, this.prints);
    const use = ({ p, u }) => {
      gl.useProgram(p); gl.uniform4f(u("cam"), Math.cos(this.yaw), Math.sin(this.yaw), Math.cos(this.pitch), Math.sin(this.pitch)); gl.uniform4f(u("lens"), this.dist, this.focal, W / H, this.look);
      gl.uniform2f(u("shift"), ...this.shift); gl.uniform1f(u("sea"), sea); gl.uniform2f(u("size"), ...this.size); gl.uniform3f(u("sun"), ...this.sun); ["grain", "atlas", "shade", "slopes"].forEach((name, k) => gl.uniform1i(u(name), k));
    };
    const land = () => { gl.bindVertexArray(this.land); gl.drawElements(gl.TRIANGLES, this.triangles, gl.UNSIGNED_INT, 0); }, sheets = () => { gl.bindVertexArray(this.sheets); gl.drawElements(gl.TRIANGLES, this.spots.length * 6, gl.UNSIGNED_SHORT, 0); };
    const things = () => this.things.forEach((t, k) => { gl.bindVertexArray(t.all); gl.drawElementsInstanced(gl.TRIANGLES, t.count, gl.UNSIGNED_SHORT, 0, this.plants[k].count); });
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    // First as the sun sees it, to know what lies in shadow. The sun turns with the land.
    if (changed) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.shade); gl.viewport(0, 0, SHADE, SHADE); gl.clear(gl.DEPTH_BUFFER_BIT); [land, things].forEach((show, k) => { use(this.casters[k]); show(); }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    gl.viewport(0, 0, W, H); gl.clearColor(0.0235, 0.0235, 0.0275, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    use(this.programs[0]); land(); use(this.programs[1]); things();
    use(this.programs[2]); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); land(); gl.disable(gl.BLEND); gl.depthMask(true);
    use(this.programs[3]); sheets(); gl.bindVertexArray(null);
  }
}
