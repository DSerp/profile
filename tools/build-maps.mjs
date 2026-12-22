// Makes public/maps/city-CODE.bin: the roads and water around each city in public/places.js, from OpenStreetMap by way of OpenFreeMap.
//
//   node tools/build-maps.mjs            every city (about 700 MB of tiles the first time)
//   node tools/build-maps.mjs YYZ,LHR    only these
//
// The names start with "city-" because Windows reserves some three-letter names, and Pristina's code, PRN, is one of them.
// public/city.js reads the files, and describes how they're laid out. Lengths here are in km from the middle of the city unless a
// line says otherwise.
import fs from "node:fs";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { cities, byCode } from "../public/places.js";
import { around, download, read, thin, thinRing } from "./tiles.mjs";

const OUT = new URL("../public/maps/", import.meta.url), KM = 6371, D = Math.PI / 180, STEP = 0.005; // roads are stored in steps of 5 m
// Five kinds of road, how far out each is kept, how much each may be straightened, and how many points a city may have in all
const KIND = { motorway: 0, trunk: 0, primary: 1, secondary: 2, tertiary: 3, minor: 4 }, REACH = [34, 34, 30, 14, 3.6], LOOSE = [0.018, 0.018, 0.018, 0.018, 0.014], BUDGET = 21000;
const tilesFor = ({ la, lo }) => [...around(la, lo, 6, 145), ...around(la, lo, 10, 36), ...around(la, lo, 11, 15), ...around(la, lo, 12, 4)];
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const length = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
const area = (r) => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return Math.abs(s / 2); };
const push = (map, key, v) => { const l = map.get(key); if (l) l.push(v); else map.set(key, [v]); };

// The parts of a line inside its own tile, so roads meet at the border instead of overlapping past it.
function clip(line, size) {
  const out = []; let cur = [];
  const add = (p) => { if (!cur.length || !same(cur[cur.length - 1], p)) cur.push(p); }, end = () => { if (cur.length > 1) out.push(cur); cur = []; };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, a[0]], [dx, size - a[0]], [-dy, a[1]], [dy, size - a[1]]]) { if (!p) { if (q < 0) t1 = -1; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p); }
    if (t0 >= t1) { end(); continue; }
    if (t0 > 0) end();
    add([a[0] + dx * t0, a[1] + dy * t0]); add([a[0] + dx * t1, a[1] + dy * t1]);
    if (t1 < 1) end();
  }
  end(); return out;
}
// A ring cut down to a square of `half` in each direction.
function square(ring, half) {
  for (const [k, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
    const out = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], inA = a[k] * s <= half, inB = b[k] * s <= half; if (inA) out.push(a);
      if (inA !== inB) { const p = [0, 0]; p[k] = s * half; p[1 - k] = Math.round(a[1 - k] + (b[1 - k] - a[1 - k]) * (s * half - a[k]) / (b[k] - a[k])); out.push(p); }
    });
    ring = out; if (!ring.length) break;
  }
  return ring;
}
// Pieces that share an end become one line. key says which ends match.
function join(lines, key) {
  const ends = new Map(), used = new Uint8Array(lines.length), out = [];
  lines.forEach((l, i) => { push(ends, key(l[0], i), i); push(ends, key(l[l.length - 1], i), i); });
  lines.forEach((first, i) => {
    if (used[i]) return;
    used[i] = 1; let l = first.slice();
    for (let turn = 0; turn < 2; turn++) {
      for (let n; (n = (ends.get(key(l[l.length - 1], i)) || []).find((j) => !used[j])) !== undefined;) { used[n] = 1; const m = lines[n]; l = l.concat(same(m[0], l[l.length - 1]) ? m.slice(1) : m.slice(0, -1).reverse()); }
      l.reverse();
    }
    out.push([i, l]);
  });
  return out;
}

// What the tiles have around a city, on a plane that touches the Earth there: x east, y north.
function gather(city) {
  const { la, lo } = city, sl = Math.sin(la * D), cl = Math.cos(la * D);
  const flat = (tile, ext) => (p) => {
    const n = 2 ** tile[0], lon = ((tile[1] + p[0] / ext) / n * 360 - 180 - lo) * D, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (tile[2] + p[1] / ext) / n)));
    return [Math.cos(lat) * Math.sin(lon) * KM, (cl * Math.sin(lat) - sl * Math.cos(lat) * Math.cos(lon)) * KM];
  };
  const wet = (layer, tile) => layer.features.filter((f) => f.type === 3 && !f.is.intermittent && f.is.class !== "swimming_pool").map((f) => f.lines.map((r) => r.map(flat(tile, layer.ext))));
  const roads = [], water = [], outer = [], far = [], towns = [];
  for (const [zoom, km, kinds] of [[10, 36, [0, 1, 2]], [11, 15, [3]], [12, 4, [4]]]) for (const t of around(la, lo, zoom, km)) {
    const { transportation: ways, water: w } = read(t, ["transportation", "water"]) || {};
    if (w && zoom === 10) water.push(...wet(w, t));
    if (ways) for (const f of ways.features) { const kind = KIND[f.is.class]; if (f.type === 2 && kinds.includes(kind) && !f.is.ramp) for (const l of f.lines) for (const part of clip(l, ways.ext)) roads.push([kind, part.map(flat(t, ways.ext)).map((p) => p.map((v) => Math.round(v / STEP)))]); }
  }
  // Further out, to about 140 km, in steps of 100 m: water, the motorways between towns, and the towns.
  const tenth = (p) => p.map((v) => Math.round(v * 10));
  for (const t of around(la, lo, 6, 145)) {
    const { transportation: ways, water: w, place } = read(t, ["transportation", "water", "place"]) || {};
    if (w) outer.push(...wet(w, t));
    if (ways) for (const f of ways.features) if (f.type === 2 && ["motorway", "trunk"].includes(f.is.class)) for (const l of f.lines) for (const part of clip(l, ways.ext)) {
      let cur = [];
      for (const p of [...part.map(flat(t, ways.ext)), null]) { const r = p ? Math.hypot(...p) : 0; if (r > 31 && r < 142) cur.push(tenth(p)); else { if (cur.length > 1) far.push(cur); cur = []; } }
    }
    if (place) for (const f of place.features) {
      const size = ["city", "town", "village"].indexOf(f.is.class), g = f.lines[0][0]; if (size < 0 || g[0] < 0 || g[1] < 0 || g[0] >= place.ext || g[1] >= place.ext) continue;
      const p = flat(t, place.ext)(g), r = Math.hypot(...p); if (r > 27 && r < 140) towns.push([...tenth(p), size === 0 ? (f.is.rank <= 5 ? 0 : 1) : size === 1 ? (f.is.rank <= 11 ? 2 : 3) : 4]);
    }
  }
  return { roads, water, outer, far, towns };
}

// Loose lines from the tiles, made into roads that connect: the film finds a way through them.
function network(found) {
  let lines = [];
  for (const [kind, l] of found) { // keep what is inside each kind's reach
    let cur = []; const end = () => { if (cur.length > 1) lines.push([kind, cur]); cur = []; };
    for (const p of l) if (Math.hypot(...p) * STEP < REACH[kind]) { if (!cur.length || !same(cur[cur.length - 1], p)) cur.push(p); } else end();
    end();
  }
  // Where two roads cross, give both a point there. The grid, in squares of 500 m, saves comparing every road with every other.
  const G = 100, bits = [], grid = new Map(), extra = new Map(), cell = (v) => Math.floor(v / G);
  lines.forEach(([, l], i) => { for (let k = 1; k < l.length; k++) bits.push([i, k - 1, l[k - 1], l[k]]); });
  bits.forEach(([, , a, b], i) => { for (let x = cell(Math.min(a[0], b[0])); x <= cell(Math.max(a[0], b[0])); x++) for (let y = cell(Math.min(a[1], b[1])); y <= cell(Math.max(a[1], b[1])); y++) push(grid, x * 1e5 + y, i); });
  for (const [key, list] of grid) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const s = bits[list[i]], r = bits[list[j]]; if (s[0] === r[0] && Math.abs(s[1] - r[1]) < 2) continue;
    const dx = s[3][0] - s[2][0], dy = s[3][1] - s[2][1], ex = r[3][0] - r[2][0], ey = r[3][1] - r[2][1], den = dx * ey - dy * ex; if (!den) continue;
    const fx = r[2][0] - s[2][0], fy = r[2][1] - s[2][1], t = (fx * ey - fy * ex) / den, v = (fx * dy - fy * dx) / den, es = 4 / Math.hypot(dx, dy), er = 4 / Math.hypot(ex, ey); // 20 m short still counts
    if (t < -es || t > 1 + es || v < -er || v > 1 + er) continue;
    const p = [Math.round(s[2][0] + dx * t), Math.round(s[2][1] + dy * t)]; if (cell(p[0]) * 1e5 + cell(p[1]) !== key) continue;
    push(extra, s[0] + "/" + s[1], [clampTo1(t), p]); push(extra, r[0] + "/" + r[1], [clampTo1(v), p]);
  }
  lines = lines.map(([kind, l], i) => [kind, l.flatMap((p, k) => (k ? [...(extra.get(i + "/" + (k - 1)) || []).sort((a, b) => a[0] - b[0]).map((e) => e[1]), p] : [p]))]);

  // Points closer than 30 m become one, so loose ends meet. Then every stretch between two points, once.
  const S = 6, near = new Map(), id = (p) => p[0] * 4e4 + p[1], seen = new Set(), edges = [], at = new Map();
  const snap = (p) => {
    const x = Math.round(p[0] / S), y = Math.round(p[1] / S);
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = near.get((x + a) * 1e5 + y + b); if (h && Math.hypot(h[0] - p[0], h[1] - p[1]) <= S) return h; }
    near.set(x * 1e5 + y, p); return p;
  };
  for (const [kind, l] of lines.sort((a, b) => a[0] - b[0])) l.map(snap).forEach((b, k, m) => {
    const a = m[k - 1]; if (!k || a === b) return;
    const key = Math.min(id(a), id(b)) + "_" + Math.max(id(a), id(b)); if (seen.has(key)) return;
    seen.add(key); push(at, id(a), edges.length); push(at, id(b), edges.length); edges.push([kind, a, b]);
  });
  // Drop bits that touch nothing else and add up to less than 4 km.
  const group = new Map(), sum = [];
  for (const start of at.keys()) if (!group.has(start)) {
    const todo = [start], me = sum.push(0) - 1; group.set(start, me);
    while (todo.length) for (const i of at.get(todo.pop())) for (const p of edges[i].slice(1)) if (!group.has(id(p))) { group.set(id(p), me); todo.push(id(p)); }
  }
  for (const [, a, b] of edges) sum[group.get(id(a))] += Math.hypot(a[0] - b[0], a[1] - b[1]) * STEP;
  // Runs of one kind of road between junctions
  const used = new Uint8Array(edges.length), runs = [], junction = (k) => { const l = at.get(k); return l.length !== 2 || edges[l[0]][0] !== edges[l[1]][0]; };
  const follow = (i, p) => { const l = [p]; while (i !== undefined && !used[i]) { used[i] = 1; const [, a, b] = edges[i]; p = id(a) === id(p) ? b : a; l.push(p); if (junction(id(p))) break; i = at.get(id(p)).find((j) => !used[j]); } return l; };
  for (const loops of [false, true]) edges.forEach(([kind, a, b], i) => { if (used[i] || sum[group.get(id(a))] <= 4) return; const p = junction(id(a)) ? a : junction(id(b)) ? b : loops ? a : null; if (p) runs.push([kind, follow(i, p)]); });

  // Straighten them until there are few enough points. If that isn't enough, keep the smaller streets only nearer the middle.
  let out, more = 1; const total = () => out.reduce((s, [, l]) => s + l.length, 0);
  for (let k = 0; k < 5; k++) { out = runs.map(([kind, l]) => [kind, thin(l, LOOSE[kind] / STEP * more)]); if (total() <= BUDGET) break; more *= 1.3; }
  for (const [kind, km] of [[4, 2.8], [4, 2], [3, 11], [4, 0], [3, 8.5], [2, 22], [3, 6], [2, 16]]) { if (total() <= BUDGET) break; out = out.filter(([k, l]) => k !== kind || Math.hypot(...l[0]) * STEP < km); }
  return join(out.map((r) => r[1]), (p, i) => out[i][0] + ":" + id(p)).map(([i, l]) => [out[i][0], l]).sort((a, b) => a[0] - b[0]);
}
const clampTo1 = (v) => Math.max(0, Math.min(1, v));

// Rings of water in steps of `step` km, without the ones smaller than `least` square km or wholly past `reach`.
const shores = (found, step, least, reach, loose, half) => found.map((f) => f.map((r) => r.map((p) => p.map((v) => Math.round(v / step)))).filter((r) => area(r) * step * step > least)
  .map((r) => { if (half) { r = square(r, half / step); if (r.length) r.push(r[0]); } return thinRing(r, loose); }).filter((r) => r.length > 2))
  .filter((f) => f.some((r) => r.some((p) => Math.hypot(...p) * step < reach)));

function build(city) {
  const { roads, water, outer, far, towns } = gather(city), lines = network(roads);
  // Numbers as differences from the one before, small ones in one byte
  const out = []; let x = 0, y = 0;
  const num = (v) => { while (v > 127) { out.push((v & 127) | 128); v = Math.floor(v / 128); } out.push(v); }, step = (v) => num(v < 0 ? -v * 2 - 1 : v * 2);
  const point = (p) => { step(p[0] - x); step(p[1] - y); [x, y] = p; }, list = (l, each) => { num(l.length); l.forEach(each); }, line = (l) => list(l, point);
  for (let kind = 0; kind < 5; kind++) list(lines.filter((l) => l[0] === kind), (l) => line(l[1]));
  x = y = 0; list(shores(water, 0.02, 0.09, 40, 2.4), (f) => list(f, line));
  x = y = 0; list(shores(outer, 0.1, 1.2, 142, 1.6, 150), (f) => list(f, line));
  const once = [...new Map(far.map((l) => [l.join(";"), l])).values()];
  x = y = 0; list(join(once, (p) => p.join()).map(([, l]) => thin(l, 1.6)).filter((l) => length(l) > 30), line);
  x = y = 0; list(towns.sort((a, b) => a[2] - b[2]).slice(0, 260), (t) => { num(t[2]); point(t.slice(0, 2)); });
  const file = zlib.deflateSync(Buffer.from(out), { level: 9 });
  fs.writeFileSync(new URL(`city-${city.code}.bin`, OUT), file);
  return file.length;
}

const only = process.argv[2] ? process.argv[2].split(",") : null, todo = only ? only.map((c) => byCode.get(c)).filter(Boolean) : cities;
fs.mkdirSync(OUT, { recursive: true });
await download(todo.flatMap(tilesFor));
if (only) { let sum = 0; for (const c of todo) sum += build(c); console.log(`${todo.length} cities, ${(sum / 1e6).toFixed(2)} MB`); }
else await Promise.all(Array.from({ length: 6 }, (_, i) => new Promise((ok, no) => { // all of them: six at a time
  spawn(process.execPath, [fileURLToPath(import.meta.url), todo.filter((_, k) => k % 6 === i).map((c) => c.code).join()], { stdio: "inherit" }).on("exit", (c) => (c ? no(new Error("exit " + c)) : ok()));
})));
