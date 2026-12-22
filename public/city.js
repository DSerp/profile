// The real roads and water around a data center's city, and the way a request takes through them.
// Each file in maps/ covers about 35 km around the middle of one city. tools/build-maps.mjs makes them from OpenStreetMap.

const SIDE = 80, WIDE = 280; // km across the two pictures of the water: one close up, one further out
const cache = new Map();

// Resolves to null when there is no map, or the browser can't unpack it. The film then invents the streets.
export function loadCity(code) {
  if (!cache.has(code)) cache.set(code, (async () => {
    try {
      const r = await fetch(`maps/city-${code}.bin`); if (!r.ok) return null;
      return read(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()));
    } catch (e) { return null; }
  })());
  return cache.get(code);
}

// Every number is the difference from the one before it, in as few bytes as it needs.
function read(b) {
  let p = 0, x = 0, y = 0;
  const num = () => { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
  const step = () => { const v = num(); return v % 2 ? -(v + 1) / 2 : v / 2; };
  const points = (unit) => Array.from({ length: num() }, () => { x += step(); y += step(); return [x * unit, y * unit]; });
  const roads = []; // [kind, points]: 0 motorway, 1 main road, 2 and 3 smaller ones, 4 side streets. Points are km east and north of the middle
  for (let kind = 0; kind < 5; kind++) for (let n = num(); n--;) roads.push([kind, points(0.005)]);
  const bodies = (unit) => { x = y = 0; return Array.from({ length: num() }, () => Array.from({ length: num() }, () => points(unit))); };
  const water = bodies(0.02), outer = bodies(0.1); x = y = 0;
  const far = Array.from({ length: num() }, () => points(0.1)); x = y = 0; // motorways beyond the edge of the map
  const towns = Array.from({ length: num() }, () => { const size = num(); x += step(); y += step(); return [size, x * 0.1, y * 0.1]; }); // 0 a big city, 4 a village
  return { roads, water, outer, far, towns, graph: null };
}

/* ---------- for the graphics chip ---------- */
export function segments(map) {
  const out = []; let id = 0;
  const add = (kind, l) => { const own = Math.abs(Math.sin(++id * 12.9898) * 43758.5453) % 1; for (let i = 1; i < l.length; i++) out.push(l[i - 1][0], l[i - 1][1], l[i][0], l[i][1], kind, own); };
  for (const [kind, l] of map.roads) add(kind, l);
  for (const l of map.far) add(5, l);
  for (const [size, x, y] of map.towns) add(6 + size, [[x, y], [x, y]]);
  return new Float32Array(out);
}
// Red: water. Green: how built-up it is, from how close together the roads are. Blue: water again, further out and coarser.
export function ground(map, size) {
  const canvas = (n) => { const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, n, n); g.globalCompositeOperation = "lighter"; return [c, g]; };
  const across = (g, n, km) => g.setTransform(n / km, 0, 0, -n / km, n / 2, n / 2);
  const trace = (g, l) => l.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  const [small, s] = canvas(160), [big, g] = canvas(size), SPREAD = [0.9, 1.1, 1.2, 1, 0.6], INK = [0.16, 0.16, 0.16, 0.18, 0.12];
  across(s, 160, SIDE); s.lineCap = "round";
  for (const [kind, l] of map.roads) { s.lineWidth = SPREAD[kind]; s.strokeStyle = `rgb(0 ${Math.round(255 * INK[kind])} 0)`; s.beginPath(); trace(s, l); s.stroke(); }
  g.globalCompositeOperation = "lighter";
  for (const [km, color, water] of [[SIDE, "#f00", map.water], [WIDE, "#00f", map.outer]]) { across(g, size, km); g.fillStyle = color; for (const body of water) { g.beginPath(); for (const ring of body) { trace(g, ring); g.closePath(); } g.fill("evenodd"); } }
  g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = "high"; g.drawImage(small, 0, 0, size, size);
  return big;
}

/* ---------- the way there ---------- */
const PACE = [0.62, 0.8, 1, 1.25, 1.7]; // bigger roads are worth a detour
function graph(map) {
  if (map.graph) return map.graph;
  const ids = new Map(), at = [], to = [];
  const node = (p) => { const k = Math.round(p[0] * 200) * 40000 + Math.round(p[1] * 200); let i = ids.get(k); if (i === undefined) { i = at.length; ids.set(k, i); at.push(p); to.push([]); } return i; };
  for (const [kind, l] of map.roads) for (let i = 1, a = node(l[0]); i < l.length; i++) { const b = node(l[i]), d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) * PACE[kind]; to[a].push([b, d]); to[b].push([a, d]); a = b; }
  // The motorways further out come from a coarser map, so their ends and crossings only nearly meet. Join points that are close.
  const inner = at.length, cell = (p) => Math.round(p[0] / 1.2) * 1000 + Math.round(p[1] / 1.2), near = new Map(), park = (i) => { const k = cell(at[i]); if (near.has(k)) near.get(k).push(i); else near.set(k, [i]); }, line = [];
  for (const [kind, l] of map.roads) if (kind === 0) for (const p of l) if (Math.hypot(...p) > 28) park(node(p));
  map.far.forEach((l, id) => { let last = -1; l.forEach((q, i) => { const p = l[Math.max(0, i - 1)], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.5)); for (let k = i ? 1 : n; k <= n; k++) { const me = at.length; at.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); to.push([]); line[me] = id; if (last >= 0) { const d = Math.hypot(at[me][0] - at[last][0], at[me][1] - at[last][1]) * PACE[0]; to[me].push([last, d]); to[last].push([me, d]); } park(me); last = me; } }); });
  for (let i = inner; i < at.length; i++) { const k = cell(at[i]); for (const dx of [-1000, 0, 1000]) for (const dy of [-1, 0, 1]) for (const j of near.get(k + dx + dy) || []) { const d = Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]); if (line[j] !== line[i] && d < 1.2) { to[i].push([j, d + 0.5]); to[j].push([i, d + 0.5]); } } }
  // the quickest way from everywhere to the middle, worked out once
  const n = at.length, cost = new Float64Array(n).fill(Infinity), next = new Int32Array(n).fill(-1), heap = [];
  const push = (c, i) => { let k = heap.length; heap.push([c, i]); while (k) { const u = (k - 1) >> 1; if (heap[u][0] <= c) break; heap[k] = heap[u]; k = u; } heap[k] = [c, i]; };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[k] = heap[c]; k = c; } heap[k] = e; } return top; };
  let mid = 0; at.forEach((p, i) => { if (Math.hypot(...p) < Math.hypot(...at[mid])) mid = i; });
  cost[mid] = 0; push(0, mid);
  while (heap.length) { const [c, i] = pop(); if (c > cost[i]) continue; for (const [j, d] of to[i]) if (c + d < cost[j]) { cost[j] = c + d; next[j] = i; push(c + d, j); } }
  return (map.graph = { at, cost, next, mid });
}
// From a point (km from the middle) to the middle, along the roads. It begins at the nearest road that leads there.
export function route(map, from) {
  const { at, cost, next } = graph(map); let best = -1, far = Infinity;
  at.forEach((p, i) => { if (cost[i] === Infinity) return; const d = Math.hypot(p[0] - from[0], p[1] - from[1]); if (d < far) { far = d; best = i; } });
  const way = []; for (let i = best; i >= 0; i = next[i]) way.push(at[i]);
  return way;
}
