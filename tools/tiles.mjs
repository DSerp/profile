// Street tiles from OpenFreeMap, which are cut from OpenStreetMap: downloading them, and reading the parts the maps need.
// They're kept in tools/tiles/, which git ignores, so a second run downloads nothing. Set TILES to keep them somewhere else.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = process.env.TILES || fileURLToPath(new URL("./tiles", import.meta.url)), D = Math.PI / 180;
const file = ([z, x, y]) => path.join(DIR, `${z}-${(x + 2 ** z) % 2 ** z}-${y}.pbf`);

// Every tile that touches a square reaching `km` in each direction from a place. x can run past the date line.
export function around(la, lo, z, km) {
  const n = 2 ** z, r = km / (40075 * Math.cos(la * D) / n), X = (lo + 180) / 360 * n, Y = (1 - Math.asinh(Math.tan(la * D)) / Math.PI) / 2 * n, out = [];
  for (let y = Math.floor(Y - r); y <= Math.floor(Y + r); y++) for (let x = Math.floor(X - r); x <= Math.floor(X + r); x++) out.push([z, x, y]);
  return out;
}

// Downloads whatever isn't here yet, eight at a time. Open water has no tile, and is kept as an empty file.
export async function download(tiles) {
  const todo = [...new Map(tiles.map((t) => [file(t), t])).values()].filter((t) => !fs.existsSync(file(t)));
  if (!todo.length) return;
  fs.mkdirSync(DIR, { recursive: true });
  const about = await (await fetch("https://tiles.openfreemap.org/planet")).json(), from = about.tiles[0];
  console.log(`downloading ${todo.length} tiles`);
  let failed = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let t; (t = todo.pop());) {
      let done = false;
      for (let go = 0; go < 5 && !done; go++) {
        try {
          const [z, x, y] = t, r = await fetch(from.replace("{z}", z).replace("{x}", (x + 2 ** z) % 2 ** z).replace("{y}", y), { signal: AbortSignal.timeout(30000) });
          if (!r.ok && r.status !== 404) throw new Error(r.status);
          fs.writeFileSync(file(t), r.status === 200 ? Buffer.from(await r.arrayBuffer()) : ""); done = true;
        } catch (e) { await new Promise((ok) => setTimeout(ok, 800 * 2 ** go)); }
      }
      if (!done) failed++;
    }
  }));
  if (failed) throw new Error(`${failed} tiles didn't download. Run it again to fetch the rest.`);
}

// The layers asked for, from one tile: each feature's kind (1 points, 2 lines, 3 areas), its tags and its lines. null for open water.
// This is just enough of the protobuf format to read a vector tile.
export function read(tile, layers) {
  if (!fs.existsSync(file(tile))) throw new Error(`no tile at ${file(tile)}`);
  const buf = fs.readFileSync(file(tile)), text = new TextDecoder(), out = {}; let p = 0;
  if (!buf.length) return null;
  const num = () => { let v = 0, m = 1, b; do { b = buf[p++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const str = () => { const n = num(), s = text.decode(buf.subarray(p, p + n)); p += n; return s; };
  const skip = (type) => { if (type === 0) num(); else if (type === 1) p += 8; else if (type === 5) p += 4; else { const n = num(); p += n; } };
  const fields = (end, on) => { while (p < end) { const k = num(); if (!on(k >> 3, k & 7)) skip(k & 7); } };
  const value = () => {
    let v = null; const at = new DataView(buf.buffer, buf.byteOffset);
    fields(num() + p, (f) => {
      if (f === 1) v = str(); else if (f === 2) { v = at.getFloat32(p, true); p += 4; } else if (f === 3) { v = at.getFloat64(p, true); p += 8; }
      else if (f === 4 || f === 5) v = num(); else if (f === 6) { const z = num(); v = z % 2 ? -(z + 1) / 2 : z / 2; } else if (f === 7) v = !!num(); else return false;
      return true;
    });
    return v;
  };
  fields(buf.length, (f) => {
    if (f !== 3) return false;
    const end = num() + p, keys = [], values = [], parts = []; let name = "", ext = 4096;
    fields(end, (g) => {
      if (g === 1) name = str(); else if (g === 2) { const n = num(); parts.push([p, p + n]); p += n; } else if (g === 3) keys.push(str()); else if (g === 4) values.push(value()); else if (g === 5) ext = num(); else return false;
      return true;
    });
    if (layers.includes(name)) out[name] = { ext, features: parts.map(([a, b]) => {
      const tags = [], shape = []; let type = 0; p = a;
      fields(b, (g) => {
        if (g === 2) { const e = num() + p; while (p < e) tags.push(num()); } else if (g === 3) type = num(); else if (g === 4) { const e = num() + p; while (p < e) shape.push(num()); } else return false;
        return true;
      });
      const is = {}; for (let i = 0; i < tags.length; i += 2) is[keys[tags[i]]] = values[tags[i + 1]];
      const lines = []; let x = 0, y = 0, line = null;
      for (let i = 0; i < shape.length;) {
        const op = shape[i] & 7, n = shape[i++] >> 3;
        if (op === 7) { if (line) line.push(line[0].slice()); continue; } // back to the start
        for (let j = 0; j < n; j++) {
          const dx = shape[i++], dy = shape[i++]; x += (dx >>> 1) ^ -(dx & 1); y += (dy >>> 1) ^ -(dy & 1);
          if (op === 1) lines.push(line = [[x, y]]); else line.push([x, y]);
        }
      }
      return { type, is, lines };
    }) };
    p = end; return true;
  });
  return out;
}

// Leaves out the points of a line that are within `far` of where it would run without them.
export function thin(line, far) {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length), todo = [[0, line.length - 1]]; keep[0] = keep[line.length - 1] = 1;
  while (todo.length) {
    const [a, b] = todo.pop(), dx = line[b][0] - line[a][0], dy = line[b][1] - line[a][1], len = Math.hypot(dx, dy); let most = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const ex = line[i][0] - line[a][0], ey = line[i][1] - line[a][1], d = len ? Math.abs(ex * dy - ey * dx) / len : Math.hypot(ex, ey); if (d > most) { most = d; at = i; } }
    if (most > far) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return line.filter((_, i) => keep[i]);
}
// The same for a closed ring, done in two halves because it ends where it starts.
export const thinRing = (r, far) => { const h = r.length >> 1; return h > 1 ? [...thin(r.slice(0, h + 1), far), ...thin(r.slice(h), far).slice(1, -1)] : r; };
