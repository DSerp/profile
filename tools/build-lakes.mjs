// Adds the world's big lakes to public/world.json, for the globe. The land outlines already in it stay as they are.
//
//   node tools/build-lakes.mjs
import fs from "node:fs";
import { download, read, thinRing } from "./tiles.mjs";

const FILE = new URL("../public/world.json", import.meta.url), STEP = 0.02; // lakes are stored in steps of 0.02 degrees
const lat = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
const area = (l) => { let s = 0; for (let i = 1; i < l.length; i++) s += l[i - 1][0] * l[i][1] - l[i][0] * l[i - 1][1]; return Math.abs(s / 2) * 12364 * Math.cos(l[0][1] * Math.PI / 180); }; // square km

const tiles = []; for (let x = 0; x < 16; x++) for (let y = 1; y < 15; y++) tiles.push([4, x, y]);
await download(tiles);
const lakes = [];
for (const t of tiles) {
  const water = read(t, ["water"])?.water; if (!water) continue;
  for (const f of water.features) {
    if (f.is.class !== "lake" || f.is.intermittent) continue;
    const all = f.lines.map((l) => l.map((p) => [(t[1] + p[0] / water.ext) / 16 * 360 - 180, lat((t[2] + p[1] / water.ext) / 16)]));
    if (area(all[0]) <= 450) continue;
    const rings = all.filter((l, i) => area(l) > (i ? 300 : 450)).map((l) => thinRing(l, 0.045)).filter((l) => l.length > 2); // the shore, then its islands
    lakes.push(rings.map((l) => { let a = 0, b = 0; return l.flatMap((p) => { const x = Math.round(p[0] / STEP), y = Math.round(p[1] / STEP), d = [x - a, y - b]; a = x; b = y; return d; }); }));
  }
}
const world = JSON.parse(fs.readFileSync(FILE)); world.lakes = lakes;
fs.writeFileSync(FILE, JSON.stringify(world));
console.log(`${lakes.length} pieces of lakes, ${fs.statSync(FILE).size} bytes in all`);
