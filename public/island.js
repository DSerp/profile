// The island in the Soiree section. Every photo has a plot of land, a search raises each plot to the photo's
// similarity, and the sea stands at the cutoff. The ground is worked out here, once for each change, and WebGL2 lights
// and colours it. Only a match can stand above the water: weather carves the land between plots, and never adds to it.

const REACH = 0.24, FOOT = 0.062, LEDGE = 0.03, CARVE = 0.05, SHELF = 0.016; // how far a plot shapes the land around it, where its hill is half as high, its rim, the depth of gullies, and how flat beaches are
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/* ---------- textures: four tiles in one image, made once ---------- */
const TILE = 256;
let grain;
function texture() {
  if (grain) return grain;
  grain = new Uint8Array(TILE * TILE * 4);
  let seed = 7; const random = () => { seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; const h = Math.imul(seed ^ (seed >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  // Smooth noise that repeats, in layers that halve in size and strength
  const layers = (channel, n, count, folded) => {
    const sum = new Float32Array(TILE * TILE); let all = 0;
    for (let k = 0, a = 1; k < count; k++, a /= 2, n *= 2) {
      const dots = Float32Array.from({ length: n * n }, random), step = Array.from({ length: TILE }, (_, x) => [Math.floor(x * n / TILE), (Math.floor(x * n / TILE) + 1) % n, smooth(x * n / TILE % 1)]); all += a;
      for (let y = 0, o = 0; y < TILE; y++) { const [j0, j1, v] = step[y]; for (let x = 0; x < TILE; x++, o++) { const [i0, i1, u] = step[x], p = dots[j0 * n + i0], q = dots[j1 * n + i0], top = p + (dots[j0 * n + i1] - p) * u, low = q + (dots[j1 * n + i1] - q) * u, h = top + (low - top) * v; sum[o] += a * (folded ? 1 - Math.abs(2 * h - 1) : h); } }
    }
    for (let o = 0; o < sum.length; o++) grain[o * 4 + channel] = 255 * sum[o] / all;
  };
  layers(0, 4, 6); // soft patches
  layers(2, 32, 3); // fine grain
  layers(3, 4, 5, true); // gullies: the noise folded, so it has creases
  // Treetops: round, at different heights, each hiding the ones behind it
  const across = 22, cell = TILE / across;
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) {
    const x = (i + 0.15 + 0.7 * random()) * cell, y = (j + 0.15 + 0.7 * random()) * cell, r = cell * (0.65 + 0.35 * random()), R = Math.ceil(r);
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const px = Math.floor(x) + a, py = Math.floor(y) + b, d = ((px + 0.5 - x) ** 2 + (py + 0.5 - y) ** 2) / (r * r); if (d < 1) { const o = (((py + TILE) % TILE) * TILE + (px + TILE) % TILE) * 4 + 1; grain[o] = Math.max(grain[o], 255 * Math.sqrt(1 - d)); } }
  }
  return grain;
}

/* ---------- shaders ---------- */
const HEAD = `#version 300 es
precision highp float;precision highp int;
uniform vec4 cam,lens;uniform vec2 size;uniform float sea;uniform vec2 shift;uniform vec3 sun;uniform sampler2D grain,atlas;
// cam: cosine and sine of the turn, then of the tilt. lens: distance, focal length, aspect, height looked at
vec4 see(vec3 p){p.y-=lens.w;float X=cam.x*p.x-cam.y*p.z,Z=cam.y*p.x+cam.x*p.z,w=lens.x-(p.y*cam.w+Z*cam.z);
return vec4(lens.y/lens.z*X+shift.x*w,lens.y*(p.y*cam.z-Z*cam.w)+shift.y*w,(w*8.3-4.8)/7.7,w);}
const vec3 INK=vec3(.0235,.0235,.0275);
vec3 toEye(){return normalize(vec3(cam.y*cam.z,cam.w,cam.x*cam.z));}
float edge(vec2 p){vec2 e=1.-abs(p)/size;return smoothstep(.04,.34,min(e.x,e.y));}
`;
const GROUND = [`layout(location=0) in vec2 q;layout(location=1) in vec3 g;layout(location=2) in vec3 l;out vec3 P,G,L;
void main(){P=vec3(q.x,g.x,q.y);G=vec3(g.y,1.,g.z);L=l;gl_Position=see(P);}`, `in vec3 P,G,L;out vec4 O;
void main(){vec3 N=normalize(G);float up=P.y-sea,steep=1.-N.y;
vec4 broad=texture(grain,P.xz*1.7),near=texture(grain,P.xz*8.),fine=texture(grain,P.xz*21.);
vec2 wall=vec2(P.x*.8+P.z*.6,P.y*1.3);vec4 cliff=texture(grain,wall*vec2(4.6,2.6)),chip=texture(grain,wall*vec2(15.,8.)+.6);cliff.a=cliff.a*.62+chip.a*.38;float side=smoothstep(.22,.5,steep);vec4 hang=texture(grain,wall*vec2(8.,9.6)+.3);near=mix(near,hang,side);
float beach=1.-smoothstep(.004,.013,up+(broad.r-.5)*.02),bare=smoothstep(.50,.66,steep+(broad.r-.5)*1.1+(cliff.r-.5)*.8)*smoothstep(.002,.012,up);
float woods=(1.-beach)*(1.-bare)*(1.-smoothstep(.55,.95,L.z))*smoothstep(.36,.46,broad.r+steep*.4);
// Treetops are only shading: their light leans with them, but the ground stays where it is
float e=.0011;float crown=texture(grain,P.xz*8.).g;vec2 lean=mix(vec2(texture(grain,(P.xz+vec2(e,0))*8.).g-crown,texture(grain,(P.xz+vec2(0,e))*8.).g-crown),vec2(texture(grain,(wall+vec2(e,0))*vec2(8.,9.6)+.3).g-hang.g),side);
vec2 rough=vec2(texture(grain,(wall+vec2(e,0))*vec2(15.,8.)+.6).a-chip.a,texture(grain,(wall+vec2(0,e))*vec2(15.,8.)+.6).a-chip.a);
N=normalize(N+vec3(-lean.x,0.,-lean.y)*1.7*woods+vec3(-rough.x*.8,-rough.y*1.2,-rough.x*.6)*2.6*bare);
vec3 sand=vec3(.93,.80,.58)*(.84+.16*near.b+.16*fine.b),lawn=mix(vec3(.24,.35,.17),vec3(.43,.49,.27),broad.a)*(.62+.36*near.b+.42*fine.b);
vec3 tree=mix(vec3(.08,.21,.13),vec3(.27,.38,.18),near.r)*(.3+.8*near.g+.25*fine.b),rock=mix(vec3(.27,.28,.30),vec3(.58,.57,.55),cliff.r)*(.35+.9*cliff.a);
vec3 c=mix(lawn,tree,woods);c=mix(c,rock,bare);c=mix(c,sand,beach*(1.-bare*.6));
if(up<0.)c=mix(sand,vec3(.30,.42,.40),smoothstep(0.,.10,-up))*(.75+.5*broad.r);
float light=max(dot(N,sun),0.)*L.x;
c*=vec3(1.25,1.14,.92)*light+vec3(.27,.34,.46)*(.55+.45*N.y)*L.y;
// the sea floor ends where the water over it does, as the camera sees it
vec3 eye=toEye();O=vec4(mix(INK,c,min(edge(P.xz),edge(P.xz+eye.xz*max(0.,-up)/eye.y))),1);}`];
const WATER = [`layout(location=0) in vec2 q;layout(location=1) in vec3 g;layout(location=2) in vec3 l;out vec2 p;out vec2 D;
void main(){p=q;D=vec2(sea-g.x,l.x);gl_Position=see(vec3(q.x,sea,q.y));}`, `in vec2 p,D;out vec4 O;
void main(){float d=D.x;if(d<0.)discard;float a=texture(grain,p*2.3).r,b=texture(grain,p.yx*3.7+.37).r,ripple=a+b-1.;
float shallow=exp(-d*24.),w=max(fwidth(d),1e-5);
vec3 c=mix(vec3(.012,.075,.185),vec3(.05,.56,.60),shallow)*(.92+.5*ripple)*mix(.72,1.,D.y);
vec2 s=vec2(texture(grain,p*2.3+vec2(.012,0)).r-a+texture(grain,p.yx*3.7+.37+vec2(0,.012)).r-b,texture(grain,p*2.3+vec2(0,.012)).r-a+texture(grain,p.yx*3.7+.37+vec2(.012,0)).r-b);
float glint=pow(max(dot(normalize(vec3(-s.x*1.3,1.,-s.y*1.3)),normalize(sun+toEye())),0.),90.);
float foam=(1.-smoothstep(0.,.0045,d+(texture(grain,p*7.).r-.5)*.006))*.85+(1.-smoothstep(.0,.0016,abs(d-.011+(b-.5)*.012)))*.28*shallow;
float line=(1.-smoothstep(.6,1.8,abs(fract(d/.022+.5)-.5)*.022/w))*.10*(1.-shallow);
c+=glint*vec3(.30,.33,.32)*D.y+line*vec3(.4,.7,1.);
O=vec4(mix(INK,mix(c,vec3(.95,.98,.97),clamp(foam,0.,1.)),edge(p)),mix(mix(.90,.42,shallow),.95,clamp(foam,0.,1.)));}`];
// Each photo lies on its plot. The matches tilt up towards the camera, hinged on their near side, so they never leave their place.
const PRINT = [`layout(location=0) in vec4 v;layout(location=1) in vec2 c;layout(location=2) in vec3 m;out vec2 t,e;flat out vec2 k;
void main(){t=c;e=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));k=m.xy;gl_Position=see(v.xyz);}`, `in vec2 t,e;flat in vec2 k;out vec4 O;
void main(){vec3 c=texture(atlas,t).rgb;float g=dot(c,vec3(.3,.59,.11)),on=max(k.x,k.y);vec2 m=min(e,1.-e);float w=max(fwidth(m.x),fwidth(m.y));
c=mix(vec3(.05,.13,.19)+vec3(.50,.68,.74)*g,c,on);float rim=1.-smoothstep(.035+.02*k.y-w*.5,.035+.02*k.y+w*.5,min(m.x,m.y));
O=vec4(mix(c,mix(vec3(.38,.56,.62),vec3(1.),on),rim),1);}`];

export class Island {
  // spots: where each photo's plot is, in x and z. plot: half the width of one. sun: the way to the light.
  constructor(canvas, spots, { plot, size, sun, cells }) {
    const gl = this.gl = canvas.getContext("webgl2", { antialias: true, alpha: false }); if (!gl) throw new Error("no WebGL2");
    const len = Math.hypot(...sun);
    Object.assign(this, { canvas, spots, plot, size, sun: sun.map((v) => v / len), cells, yaw: 0, pitch: 0.8, look: 0, dist: 2, shift: [0, 0], focal: 3.2, sharp: 2 });
    this.level = new Float32Array(spots.length); this.up = new Float32Array(spots.length); this.held = -1;
    this.survey(); this.start();
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault()); canvas.addEventListener("webglcontextrestored", () => { this.start(); if (this.images) this.photos(this.images); this.onrestore?.(); });
  }

  /* ---------- the ground ---------- */
  // Everything about the ground that no search or turn changes
  survey() {
    const { spots, plot, size: [sx, sz], cells: [cx, cz] } = this, count = (cx + 1) * (cz + 1), tex = texture(), near = [], far = (REACH + plot * 1.5) ** 2;
    this.place = new Float32Array(count * 2); this.rough = new Float32Array(count); this.wind = new Float32Array(count); this.ledge = new Float32Array(count); this.high = new Float32Array(count); this.ground = new Float32Array(count * 6); this.from = new Uint32Array(count + 1);
    for (let j = 0, v = 0; j <= cz; j++) for (let i = 0; i <= cx; i++, v++) {
      const x = (i / cx * 2 - 1) * sx, z = (j / cz * 2 - 1) * sz, at = (k, c) => tex[(Math.floor((z * k + 9) * TILE) % TILE * TILE + Math.floor((x * k + 9) * TILE) % TILE) * 4 + c] / 255; this.place[v * 2] = x; this.place[v * 2 + 1] = z;
      this.rough[v] = 1 - at(1.7, 3); this.wind[v] = 0.55 + 0.9 * at(1.3, 0);
      for (let a = 0; a < spots.length; a++) if ((x - spots[a][0]) ** 2 + (z - spots[a][1]) ** 2 < far) near.push(a); this.from[v + 1] = near.length;
    }
    this.near = Uint8Array.from(near); this.pull = new Float32Array(near.length);
  }
  // The plots stay square to the camera, so turning the land turns each one where it stands
  face() {
    if (this.faced === this.yaw) return; this.faced = this.yaw;
    // The land is an average of the photos around it, by how close each plot is, and of the sea floor. So it passes
    // exactly through every plot, and is never higher than the photos it lies between.
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), { place, near, pull, from, wind, ledge, spots, plot } = this, floor = ((REACH - FOOT) / (REACH * FOOT)) ** 2;
    for (let v = 0; v < ledge.length; v++) {
      let all = floor, least = 9;
      for (let k = from[v]; k < from[v + 1]; k++) {
        const at = spots[near[k]], x = place[v * 2] - at[0], z = place[v * 2 + 1] - at[1], dx = (c * x - s * z) ** 2, dz = (s * x + c * z) ** 2, gap = Math.max(0, Math.sqrt(Math.sqrt(dx * dx + dz * dz)) - plot * 0.9); // a square with round corners
        if (gap < least) least = gap; const g = gap * (gap < LEDGE ? 1 + (wind[v] - 1) * gap / LEDGE : wind[v]) + 1e-5, w = g < REACH ? (REACH - g) / (REACH * g) : 0; all += pull[k] = w * w;
      }
      for (let k = from[v]; k < from[v + 1]; k++) pull[k] /= all;
      ledge[v] = 1 - smooth(least / LEDGE);
    }
  }
  shape(sea) {
    this.face();
    const { level, high, ground, near, pull, from, rough, ledge, size, cells: [cx, cz], sun } = this, W = cx + 1;
    for (let v = 0; v < high.length; v++) {
      let y = 0; for (let k = from[v]; k < from[v + 1]; k++) y += pull[k] * level[near[k]];
      y -= CARVE * rough[v] * (1 - ledge[v]) * Math.min(1, y * 6);
      const u = y - sea; y = sea + u * (ledge[v] + (1 - ledge[v]) * u * u / (u * u + SHELF * SHELF)); // beaches and shallows, without moving the shore
      high[v] = y;
    }
    // shadows: walk away from the sun, remembering the height its light has come down to
    const along = Math.abs(sun[0]) > Math.abs(sun[2]) ? 0 : 1, lines = along ? W : cz + 1, steps = along ? cz + 1 : W, stride = along ? W : 1, across = along ? 1 : W, back = sun[along * 2] > 0, fall = sun[1] / Math.abs(sun[along * 2]) * 2 * size[along] / (steps - 1);
    for (let a = 0; a < lines; a++) for (let b = 0, top = -1; b < steps; b++) { const v = a * across + (back ? steps - 1 - b : b) * stride; top = Math.max(top - fall, high[v]); ground[v * 6 + 3] = 1 - smooth((top - high[v]) / 0.018); }
    const ex = cx / (4 * size[0]), ez = cz / (4 * size[1]), R = 4;
    for (let j = 0, v = 0; j <= cz; j++) for (let i = 0; i <= cx; i++, v++) {
      const l = i ? 1 : 0, r = i < cx ? 1 : 0, u = j ? W : 0, d = j < cz ? W : 0, o = v * 6, y = high[v];
      ground[o] = y; ground[o + 1] = (high[v - l] - high[v + r]) * ex; ground[o + 2] = (high[v - u] - high[v + d]) * ez;
      const around = (high[i < R ? v : v - R] + high[i > cx - R ? v : v + R] + high[j < R ? v : v - R * W] + high[j > cz - R ? v : v + R * W]) / 4;
      ground[o + 4] = clamp(1 - (around - y) * 14, 0.35, 1.15); ground[o + 5] = ledge[v];
    }
  }

  /* ---------- the camera ---------- */
  // Where a point lands on the page, in CSS pixels, and how far away it is: the same sum as see() in the shaders
  put(x, y, z) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), W = this.canvas.clientWidth, H = this.canvas.clientHeight; y -= this.look;
    const X = c * x - s * z, Z = s * x + c * z, w = this.dist - (y * sp + Z * cp);
    return [W / 2 * (1 + this.focal * H / W * X / w + this.shift[0]), H / 2 * (1 - this.focal * (y * cp - Z * sp) / w - this.shift[1]), w];
  }
  // Finds the closest distance that keeps every given point inside the margins, and centres them
  fit(points, [left, above, right, below]) {
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight; let near = 1, far = 9, box = null; this.shift = [0, 0];
    const fits = () => { const [x, y, w] = [0, 1, 2].map((k) => points.map((q) => this.put(...q)[k])); box = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; return box[2] - box[0] < W - left - right && box[3] - box[1] < H - above - below && Math.min(...w) > 0.4; };
    for (let i = 0; i < 18; i++) { this.dist = (near + far) / 2; if (fits()) far = this.dist; else near = this.dist; }
    this.dist = far; fits(); this.shift = [((left + W - right) - (box[0] + box[2])) / W, ((box[1] + box[3]) - (above + H - below)) / H];
  }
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
      for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join("\n"));
      const at = {}; return { p, u: (name) => (at[name] ??= gl.getUniformLocation(p, name)) };
    };
    this.programs = [GROUND, WATER, PRINT].map(program);
    const buffer = (target, data, use) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };
    const attribute = (at, n, stride, offset) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, stride * 4, offset * 4); };
    const tri = new Uint32Array(cx * cz * 6); for (let j = 0, o = 0; j < cz; j++) for (let i = 0; i < cx; i++) { const a = j * (cx + 1) + i, b = a + cx + 1; tri.set([a, b, a + 1, a + 1, b, b + 1], o); o += 6; }
    this.land = gl.createVertexArray(); gl.bindVertexArray(this.land);
    buffer(gl.ARRAY_BUFFER, this.place, gl.STATIC_DRAW); attribute(0, 2, 2, 0);
    this.groundBuffer = buffer(gl.ARRAY_BUFFER, this.ground.byteLength, gl.DYNAMIC_DRAW); attribute(1, 3, 6, 0); attribute(2, 3, 6, 3);
    buffer(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW); this.triangles = tri.length;
    this.prints = new Float32Array(this.spots.length * 4 * 9); this.sheets = gl.createVertexArray(); gl.bindVertexArray(this.sheets);
    this.printBuffer = buffer(gl.ARRAY_BUFFER, this.prints.byteLength, gl.DYNAMIC_DRAW); attribute(0, 4, 9, 0); attribute(1, 2, 9, 4); attribute(2, 3, 9, 6);
    buffer(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(this.spots.flatMap((_, i) => [0, 2, 1, 1, 2, 3].map((k) => i * 4 + k))), gl.STATIC_DRAW); gl.bindVertexArray(null);
    const tile = (unit, wrap) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); };
    tile(0, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TILE, TILE, 0, gl.RGBA, gl.UNSIGNED_BYTE, texture()); gl.generateMipmap(gl.TEXTURE_2D);
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic"); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    tile(1, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 44, 50, 255]));
    this.across = 1;
  }
  // One picture with every photo in it, cropped square
  photos(images) {
    const gl = this.gl, S = 192, across = Math.ceil(Math.sqrt(images.length)), c = Object.assign(document.createElement("canvas"), { width: across * S, height: across * S }), g = c.getContext("2d"); this.images = images; this.across = across;
    images.forEach((im, i) => { if (!im.naturalWidth) return; const m = Math.min(im.naturalWidth, im.naturalHeight); g.drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, i % across * S, Math.floor(i / across) * S, S, S); });
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  }
  draw(sea) {
    const gl = this.gl, c = this.canvas, r = Math.min(devicePixelRatio || 1, this.sharp), W = Math.round(c.clientWidth * r), H = Math.round(c.clientHeight * r); if (gl.isContextLost() || !W) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    this.shape(sea); gl.bindBuffer(gl.ARRAY_BUFFER, this.groundBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ground);
    const n = this.across, pad = 0.01;
    this.spots.forEach((_, i) => this.corners(i).forEach(([x, y, z], k) => this.prints.set([x, y, z, 1, (i % n + pad + (k & 1) * (1 - 2 * pad)) / n, (Math.floor(i / n) + pad + (k >> 1) * (1 - 2 * pad)) / n, this.up[i], +(i === this.held), 0], (i * 4 + k) * 9)));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.printBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.prints);
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(0.0235, 0.0235, 0.0275, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    this.programs.forEach(({ p, u }, k) => {
      gl.useProgram(p); gl.uniform4f(u("cam"), Math.cos(this.yaw), Math.sin(this.yaw), Math.cos(this.pitch), Math.sin(this.pitch)); gl.uniform4f(u("lens"), this.dist, this.focal, W / H, this.look);
      gl.uniform2f(u("shift"), ...this.shift); gl.uniform1f(u("sea"), sea); gl.uniform2f(u("size"), ...this.size); gl.uniform3f(u("sun"), ...this.sun); gl.uniform1i(u("grain"), 0); gl.uniform1i(u("atlas"), 1);
      if (k === 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); }
      gl.bindVertexArray(k === 2 ? this.sheets : this.land); if (k === 2) gl.drawElements(gl.TRIANGLES, this.spots.length * 6, gl.UNSIGNED_SHORT, 0); else gl.drawElements(gl.TRIANGLES, this.triangles, gl.UNSIGNED_INT, 0);
    });
    gl.bindVertexArray(null);
  }
}
