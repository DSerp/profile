// The way to a data center far away: over land from city to city, and along undersea cables between the places where they come
// ashore. cables.json has the cables; tools/build-cables.mjs makes it. The film uses this only when the trip is a long one.
import { cities } from "./places.js";

const KM = 6371, RAD = Math.PI / 180, OVERLAND = 1.6; // lines over land really wind along roads and railways
const unit = ([la, lo]) => [Math.cos(la * RAD) * Math.cos(lo * RAD), Math.cos(la * RAD) * Math.sin(lo * RAD), Math.sin(la * RAD)];
const apart = (a, b) => 2 * KM * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2));
let net;

// Resolves to null if the file doesn't arrive. The film then draws a plain arc.
export function loadCables() {
  return (net ??= fetch("cables.json").then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d) return null;
    const deg = (l, i) => [l[i] / 50, l[i + 1] / 50], at = cities.map((p) => unit([p.la, p.lo]));
    for (let i = 0; i < d.at.length; i += 2) at.push(unit(deg(d.at, i)));
    const to = at.map(() => []);
    d.links.forEach(([a, b, ...way], k) => {
      const pts = [at[a]]; for (let i = 0; i < way.length; i += 2) pts.push(unit(deg(way, i))); pts.push(at[b]);
      let km = 0; for (let i = 1; i < pts.length; i++) km += apart(pts[i - 1], pts[i]);
      const cost = k < d.land ? km + 40 : km * OVERLAND; // a little extra for every landing, so it doesn't hop along the coast
      to[a].push([b, cost, pts, false, k < d.land]); to[b].push([a, cost, pts, true, k < d.land]);
    });
    return { at, to };
  }).catch(() => null));
}
// The same way as evenly spaced points, with its corners rounded.
function even(way) {
  const s = [0]; for (let i = 1; i < way.length; i++) s.push(s[i - 1] + apart(way[i - 1], way[i]));
  const sum = s[s.length - 1], n = Math.max(24, Math.min(420, Math.ceil(sum / 12))), out = [];
  for (let k = 0, i = 1; k <= n; k++) {
    const d = (sum * k) / n; while (i < way.length - 1 && s[i] < d) i++;
    const a = way[i - 1], b = way[i], t = s[i] > s[i - 1] ? (d - s[i - 1]) / (s[i] - s[i - 1]) : 0, w = Math.max(1e-9, apart(a, b) / KM), f = Math.sin((1 - t) * w) / Math.sin(w), g = Math.sin(t * w) / Math.sin(w);
    out.push([0, 1, 2].map((c) => a[c] * f + b[c] * g));
  }
  return out.map((_, k) => { const r = Math.min(3, k, n - k), q = [0, 0, 0]; for (let j = -r; j <= r; j++) for (let c = 0; c < 3; c++) q[c] += out[k + j][c] * (r + 1 - Math.abs(j)); const l = Math.hypot(...q); return q.map((v) => v / l); });
}
// From one place to another: points on a globe of radius 1, and whether any of it is under the sea. The start joins the network at
// whichever nearby place makes the whole way shortest.
export function wayBetween({ at, to }, from, goal) {
  const a = unit(from), b = unit(goal), cost = at.map(() => Infinity), prev = [], done = [];
  const near = (p) => at.map((q, i) => [apart(p, q), i]).sort((x, y) => x[0] - y[0]);
  const ends = new Map(near(b).slice(0, 1).map(([d, i]) => [i, d]));
  for (const [d, i] of near(a).slice(0, 6)) cost[i] = d * OVERLAND * 1.2;
  for (;;) {
    let i = -1; for (let k = 0; k < at.length; k++) if (!done[k] && cost[k] < (i < 0 ? Infinity : cost[i])) i = k;
    if (i < 0) return null;
    done[i] = true;
    if (ends.has(i)) {
      const legs = []; let k = i, sea = false;
      while (prev[k]) { const [j, pts, back, wet] = prev[k]; legs.unshift(back ? pts.slice().reverse() : pts); sea ||= wet; k = j; }
      return { way: even([a, at[k], ...legs.flatMap((l) => l.slice(1)), b]), sea };
    }
    for (const [j, c, pts, back, wet] of to[i]) if (cost[i] + c < cost[j]) { cost[j] = cost[i] + c; prev[j] = [i, pts, back, wet]; }
  }
}
