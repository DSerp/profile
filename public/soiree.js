// The two demos in the Soiree section: searching a gallery, and scoring a shot.
// Every number comes from soiree/answers.json, which tools/build-soiree.py recorded from the models Soiree uses.
import { Island } from "./island.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const photo = (p, size = "") => `soiree/${p.name}${size}.webp`;
const pic = (p, alt = "") => el("img", { src: photo(p), alt, width: p.width, height: p.height, decoding: "async", draggable: false });

// Fetches the answers once the section is close, then starts each demo when it comes into view.
export function soiree() {
  const root = $("soiree-demos");
  const near = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    try {
      const r = await fetch("soiree/answers.json"); if (!r.ok) throw new Error(r.status);
      const said = await r.json(); search(said); scoring(said);
      const day = new Date(said.recorded + "T12:00").toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" });
      $("recorded").textContent = `Recorded on ${day} from ${[...new Set([said.search.model, said.scoring.model])].join(" and ")}.`;
    } catch (e) { root.hidden = true; } // the words around the demos stand on their own
  }, { rootMargin: "1200px 0px" });
  near.observe(root);
}
const whenSeen = (node, then) => new IntersectionObserver((e, io) => { if (e[0].isIntersecting) { io.disconnect(); then(); } }, { threshold: 0.35 }).observe(node);

// Runs a drawing until it says it's at rest, so nothing is drawn while nothing moves
const still = matchMedia("(prefers-reduced-motion: reduce)");
const ticker = (step) => { let id = 0, last = 0; const run = (t) => { const dt = Math.min(50, t - (last || t - 16)); last = t; id = 0; if (step(still.matches ? 1e9 : dt)) id = requestAnimationFrame(run); else last = 0; }; return () => { id ||= requestAnimationFrame(run); }; };
const toward = (dt, ms) => 1 - Math.exp(-dt / ms);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------- search: a search raises every photo by its similarity to the words, and the sea stands at the cutoff ---------- */
function search({ photos, search: { minSimilarity, belowBest, places, queries } }) {
  const line = $("cutoff"), say = $("say"), all = queries.flatMap((q) => q.similarities);
  const lo = Math.floor((Math.min(...all) - 0.005) * 50) / 50, hi = Math.ceil((Math.max(...all) + 0.005) * 50) / 50;
  // Soiree's cutoff, as PhotoEmbeddingRepository.java draws it: a little below the closest match, and never under the least
  const cutoff = (q) => Math.max(minSimilarity, Math.max(...q.similarities) - belowBest);
  let query = queries[0], held = null, scene = null;
  try { scene = island(photos, queries, places, lo, hold); } catch (e) { console.warn("The island needs WebGL2:", e.message); $("island").hidden = say.hidden = true; } // without WebGL2, the search and its results still work

  function tell() {
    const s = query.similarities, min = +line.value, shown = s.map((v, i) => [v, i]).filter(([v]) => v >= min).sort((a, b) => b[0] - a[0]);
    $("cut-at").textContent = min.toFixed(4);
    $("found").textContent = shown.length ? `${shown.length} of ${photos.length} photos match` : "No photos match";
    $("results").replaceChildren(...shown.slice(0, 6).map(([v, i], n) => { const li = el("li", {}, pic(photos[i], photos[i].alt), el("span", { textContent: v.toFixed(4) })); li.style.gridColumn = n + 1; return li; }));
    scene?.show(s, min);
  }
  function hold(i) {
    if (i === held) return; held = i; scene.hold(i);
    say.textContent = i == null ? "Point at a photo, or tap it, to see the three most like it. Drag to turn." : `${query.similarities[i].toFixed(4)}  ${photos[i].alt}. The lines go to the three photos most like it.`;
  }
  const cut = (at) => { line.value = at.toFixed(4); tell(); }; // four decimals, like the similarities
  $("asks").append(...queries.map((q, i) => {
    const box = el("input", { type: "radio", name: "ask", checked: !i, onchange: () => { query = q; if (scene) hold(null); cut(cutoff(q)); } });
    return el("label", { className: "ask" }, box, el("span", { textContent: q.text }));
  }));
  // Any step, so the sea can stand exactly at a search's cutoff. The keys are handled here because Firefox would move it by 1, the whole range.
  Object.assign(line, { min: lo, max: hi, step: "any", value: cutoff(query).toFixed(4) }); line.oninput = () => cut(+line.value);
  line.onkeydown = (e) => { const by = { ArrowLeft: -0.01, ArrowDown: -0.01, ArrowRight: 0.01, ArrowUp: 0.01, PageDown: -0.05, PageUp: 0.05 }[e.key]; if (by && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); cut(+line.value + by); } };
  tell();
}

const PLOT = 0.038, APART = 0.122, TALL = 2; // half a plot's width, the room each plot needs, and how much height one point of similarity gets

function island(photos, queries, places, lo, hold) {
  const box = $("island"), svg = box.querySelector("svg"), tall = box.clientHeight > box.clientWidth, floor = lo - 0.005, high = (s) => (s - floor) * TALL;
  // As near to the map as they can be without two plots touching, whichever way they're turned
  const mid = [0, 1].map((k) => { const v = photos.map((p) => p.at[k]); return (Math.min(...v) + Math.max(...v)) / 2; }), spots = photos.map(({ at }) => [(at[0] - mid[0]) * 1.02, (at[1] - mid[1]) * 1.2]);
  for (let t = 0; t < 600; t++) for (let i = 0; i < spots.length; i++) for (let j = 0; j < i; j++) {
    const a = spots[i], b = spots[j], dx = a[0] - b[0], dz = a[1] - b[1], d = Math.hypot(dx, dz) || 1e-6, push = (APART - d) * 0.3; if (push <= 0) continue;
    a[0] += dx / d * push; a[1] += dz / d * push; b[0] -= dx / d * push; b[1] -= dz / d * push;
  }
  // The light comes over the left shoulder, whether the map lies across the page or down it
  const reach = [0, 1].map((k) => Math.max(...spots.map((s) => Math.abs(s[k]))) + 0.26);
  const land = new Island(box.querySelector("canvas"), spots, { plot: PLOT, size: reach, sun: tall ? [0.3, 0.62, 0.72] : [-0.72, 0.62, 0.3], cells: reach.map((r) => Math.round(r * (tall ? 340 : 420))) });
  land.yaw = tall ? 1.45 : -0.2; land.pitch = tall ? 0.95 : 0.8; land.look = high(0.35);

  const draw = (tag, name = "", text = "") => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); n.setAttribute("class", name); n.textContent = text; svg.append(n); return n; };
  const wires = [0, 1, 2].map(() => draw("line")), marks = photos.map(() => draw("text")), towns = Object.entries(places).map(([name, list]) => ({ name, spot: 0, shown: false, gone: 1e9, node: draw("text", "town", name), list: list.map((n) => photos.findIndex((p) => p.name === n)) }));
  const peaks = photos.map((_, i) => high(Math.max(...queries.map((q) => q.similarities[i]))) + PLOT * 1.4);
  let similar = photos.map(() => floor), sea = floor, level = null, pace = 16, sharp = 3, held = null, planned = false, seen = false, middles = [];
  const wake = ticker(step);

  // The camera keeps every photo in view at the highest any search takes it, however the land is turned
  function look() { planned = true; land.orbit(spots.flatMap(([x, z], i) => [[x, 0, z], [x, peaks[i], z]]), tall ? [28, 26, 28, 30] : [60, 40, 60, 28]); }
  function step(dt) {
    if (!planned) look();
    let busy = false; const ease = (from, to, ms, near) => { if (Math.abs(to - from) <= near) return to; busy = true; return from + (to - from) * toward(dt, ms); };
    level = level == null ? high(sea) : ease(level, high(sea), 90, 1e-4);
    similar.forEach((s, i) => { land.level[i] = ease(land.level[i], seen ? high(s) : 0, 170, 2e-4); land.up[i] = ease(land.up[i], +(seen && s >= sea), 130, 0.004); });
    // A slow device draws fewer pixels. That's settled while a search moves the land, the most work there is, and never in the middle of
    // a turn. Browsers hold some pages to 30 frames a second, and that isn't slow.
    if (busy && dt < 1e9) { pace += (dt - pace) * 0.25; if (pace > 42 && sharp > 1) { sharp = Math.max(1, Math.min(sharp, devicePixelRatio || 1) * 0.75); pace = 16; } }
    land.held = held ?? -1; land.draw(level, Math.min(devicePixelRatio || 1, sharp)); return label(dt) || busy;
  }
  // Words and lines over the picture. A photo's number hides when a nearer photo covers it, and each place's name takes the clearest spot beside its photos.
  // They come and go softly, and a name only moves to another spot while it can't be seen.
  function label(dt) {
    const set = (n, x, y, on) => { n.setAttribute("x", x.toFixed(1)); n.setAttribute("y", y.toFixed(1)); n.style.opacity = +on; }, W = box.clientWidth, H = box.clientHeight;
    const cards = photos.map((_, i) => land.card(i)), taken = [], over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    middles = cards.map((c) => [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]);
    const near = held == null ? [] : photos[held].near;
    [...photos.keys()].sort((a, b) => cards[a][4] - cards[b][4]).forEach((i) => {
      const c = cards[i], x = middles[i][0], y = c[3] + 9, word = [x - 17, y - 6, x + 17, y + 6], link = near.find(([j]) => j === i);
      const on = held == null ? land.up[i] > 0.5 && !taken.some((t) => over(t, word)) && !cards.some((d) => d[4] < c[4] - 0.01 && over(d, word)) : !!link; if (on) taken.push(word);
      set(marks[i], x, y, on); marks[i].textContent = (link ? link[1] : similar[i]).toFixed(link ? 2 : 3);
    });
    for (const t of towns) {
      const half = t.name.length * 4 + 4, spot = (k) => { const i = t.list[k >> 1], c = cards[i], x = middles[i][0], y = k & 1 ? c[1] - 11 : c[3] + 13 + 14 * land.up[i], w = [x - half, y - 8, x + half, y + 8]; return [[...cards, ...taken].reduce((s, d) => s + over(d, w), 0) + (w[0] < 4 || w[2] > W - 4 || w[1] < 4 || w[3] > H - 4 ? 1e5 : 0), x, y, w]; };
      if (t.shown && spot(t.spot)[0] > 60) { t.shown = false; t.gone = 0; } // no name is better than one over a photo
      if (!t.shown && (t.gone += dt) > 250) { t.spot = t.list.flatMap((_, m) => [m * 2, m * 2 + 1]).map((k) => [spot(k), k]).sort(([a], [b]) => a[0] - b[0] || b[2] - a[2])[0][1]; t.shown = spot(t.spot)[0] <= 60; }
      const [, x, y, w] = spot(t.spot); if (t.shown && held == null) taken.push(w); set(t.node, x, y, t.shown && held == null);
    }
    wires.forEach((n, k) => { n.style.opacity = +!!near[k]; if (near[k]) [["x1", held, 0], ["y1", held, 1], ["x2", near[k][0], 0], ["y2", near[k][0], 1]].forEach(([a, i, d]) => n.setAttribute(a, middles[i][d].toFixed(1))); });
    return towns.some((t) => t.gone <= 250 && !t.shown); // still waiting to move a name
  }

  // Point at a photo, or tap it, to hold it. Drag sideways to turn the land, or use the arrow keys.
  const find = (e) => { const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, least = Infinity; middles.forEach(([a, c], i) => { const d = Math.max(Math.abs(a - x), Math.abs(c - y)); if (d < least) { least = d; best = i; } }); const c = best == null ? null : land.card(best); hold(c && least < Math.max(22, (c[2] - c[0]) * 0.6) ? best : null); };
  let from = null, moved = false;
  box.addEventListener("pointerdown", (e) => { from = [e.clientX, land.yaw]; moved = false; });
  box.addEventListener("pointermove", (e) => {
    if (from && (e.buttons || e.pointerType !== "mouse")) { if (!moved && Math.abs(e.clientX - from[0]) > 4) { moved = true; box.setPointerCapture(e.pointerId); } if (moved) { land.yaw = from[1] + (e.clientX - from[0]) * (tall ? 0.009 : 0.006); wake(); } }
    else if (e.pointerType === "mouse") find(e);
  });
  box.addEventListener("pointerup", (e) => { if (from && !moved) find(e); from = null; });
  box.addEventListener("pointercancel", () => { if (from && moved) { land.yaw = from[1]; wake(); } from = null; }); // the page took the swipe to scroll
  box.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hold(null); });
  box.addEventListener("keydown", (e) => { const by = { ArrowLeft: -0.15, ArrowRight: 0.15 }[e.key]; if (by && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); land.yaw += by; wake(); } });

  const faces = photos.map((p) => Object.assign(new Image(), { src: photo(p) }));
  Promise.allSettled(faces.map((f) => f.decode())).then(() => { land.photos(faces); wake(); });
  land.onrestore = wake;
  new ResizeObserver(() => { planned = false; wake(); }).observe(box);
  whenSeen(box, () => { seen = true; wake(); }); // the island rises when it's looked at
  return { show(s, min) { similar = s; sea = min; wake(); }, hold(i) { held = i; wake(); } };
}

/* ---------- scoring: spoil a shot, and see the answers, the sum and its place in the gallery change ---------- */
const WEIGHTS = { sharpness: 0.3, lighting: 0.2, moment: 0.5 }; // PhotoAssessment.java
const quality = (a) => (1 - a.junk) * Object.entries(WEIGHTS).reduce((sum, [k, w]) => sum + w * a[k].score, 0) / 4;
const nth = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
const percent = (p) => (p < 0.01 ? "under 1%" : p > 0.99 ? "over 99%" : Math.round(p * 100) + "%");

function scoring({ photos, scoring: { blur, light, spoiled, rubrics } }) {
  const shot = $("shot"), img = shot.querySelector("img"), blurry = $("blur"), dark = $("dark"), rank = $("rank");
  const names = Object.keys(spoiled), byName = (n) => photos.find((p) => p.name === n);
  const tiles = new Map(photos.map((p) => { const n = el("div", { className: "tile" }, pic(p)); rank.append(n); return [p.name, n]; }));
  let name = names[0];
  const title = (k) => k[0].toUpperCase() + k.slice(1), outs = Object.fromEntries(Object.keys(WEIGHTS).map((k) => { const out = el("output"); $("heads").append(el("div", { className: k }, el("h4", { textContent: title(k) }), out)); return [k, out]; }));
  const fall = dots($("dots"), $("quality"));

  function draw() {
    const b = +blurry.value, l = +dark.value, a = spoiled[name][b][l], p = byName(name), q = quality(a);
    // the same blur and dimming the recorded copies had: the radius is a share of the photo's longest side
    img.style.filter = `blur(${(blur[b] * Math.max(img.clientWidth, img.clientHeight)).toFixed(2)}px) brightness(${light[l]})`;
    for (const [k, out] of Object.entries(outs)) { out.textContent = a[k].score.toFixed(1); $("sum-" + k).style.width = (100 * WEIGHTS[k] * (a[k].score / 4) * (1 - a.junk)).toFixed(2) + "%"; }
    const [most] = Object.entries(WEIGHTS).map(([k, w]) => [k, w * (p.answers[k].score - a[k].score)]).sort((x, y) => y[1] - x[1])[0], { levels } = a[most];
    $("why").textContent = a.junk > 0.1 ? `The model puts the chance that this was taken by accident at ${percent(a.junk)}. That share of the dots falls to the floor.` : b || l ? `${title(most)} costs it the most. ${rubrics[most][levels.indexOf(Math.max(...levels))]}` : "Blur it or darken it, and the dots fall. The faint ones show where they were.";
    fall(a, p.answers, q);
    $("junk").textContent = percent(a.junk); $("explicit").textContent = percent(a.explicit);
    $("quality").textContent = q.toFixed(2);
    $("formula").textContent = `(1 − ${a.junk.toFixed(2)}) × (${Object.entries(WEIGHTS).map(([k, w]) => `${w} × ${a[k].score.toFixed(1)}`).join(" + ")}) ÷ 4`;
    const order = photos.map((x) => [x.name, x === p ? q : quality(x.answers)]).sort((x, y) => y[1] - x[1]).map(([n]) => n), place = order.indexOf(name);
    const across = parseInt(getComputedStyle(rank).getPropertyValue("--across")), side = rank.clientWidth / across;
    order.forEach((n, i) => { const t = tiles.get(n); t.style.transform = `translate(${(i % across) * side}px,${Math.floor(i / across) * side}px)`; t.classList.toggle("lit", n === name); });
    $("place").textContent = `${nth(place + 1)} of ${photos.length} under Best shots`;
  }
  function pick(n) { name = n; const p = byName(n); img.src = photo(p, "-large"); img.alt = p.alt; img.width = p.width; img.height = p.height; draw(); }
  $("shots").append(...names.map((n, i) => el("label", { className: "pick" }, el("input", { type: "radio", name: "shot", checked: !i, onchange: () => pick(n) }), pic(byName(n), byName(n).alt))));
  for (const s of [blurry, dark]) { s.max = blur.length - 1; s.oninput = draw; }
  new ResizeObserver(draw).observe(shot); pick(name);
}

// A thousand dots, shared between the rubrics by weight. Each stands at a level of its rubric, as many at each as the model thinks
// likely, so their average height is the quality. Faint dots stay where the unspoiled photo had them.
function dots(cv, line) {
  const g = cv.getContext("2d"), keys = Object.keys(WEIGHTS), colour = keys.map((k) => getComputedStyle($("sum-" + k)).backgroundColor), PAD = 40;
  const all = keys.flatMap((key, part) => Array.from({ length: WEIGHTS[key] * 1000 }, (_, k) => ({ key, part, k, x: 0, y: 0, to: [0, 0], was: [0, 0], fell: false, ms: 90 + ((k * 7919) % 97) * 3 })));
  let W = 0, H = 0, side = 0, size = 3, now = null, mean = 0, fresh = true; const y = (v) => H - PAD - v * (H - PAD * 2), wake = ticker(step);
  // Dot k of a rubric takes the level its chances give it, lowest first, so a change moves as few dots as it can. Accidents fall first.
  function stand(a, put) {
    const gap = clamp(W / 82, 3.2, 6.4); size = gap * 0.72; let left = 0;
    keys.forEach((key, part) => {
      const mine = all.filter((d) => d.part === part), { levels } = a[key], sum = levels.reduce((x, z) => x + z, 0), room = W * WEIGHTS[key] - 10, ends = [a.junk], shelf = [[], [], [], [], []];
      levels.forEach((p, i) => ends.push(ends[i] + (1 - a.junk) * p / sum));
      for (const d of mine) { const i = ends.findIndex((e) => (d.k + 0.5) / mine.length < e); shelf[i < 0 ? 4 : Math.max(0, i - 1)].push([d, i === 0]); }
      shelf.forEach((list, level) => { const per = clamp(Math.ceil(Math.sqrt(list.length * 4)), 1, Math.floor(room / gap)), rows = Math.ceil(list.length / per); list.forEach(([d, fell], i) => { const r = Math.floor(i / per), inRow = Math.min(per, list.length - r * per); put(d, [left + 5 + room / 2 + (i % per - (inRow - 1) / 2) * gap, y(level / 4) + ((rows - 1) / 2 - r) * gap], fell); }); });
      left += W * WEIGHTS[key];
    });
  }
  function place() {
    if (!now || !W) return; stand(now.before, (d, at) => { d.was = at; }); stand(now.a, (d, at, fell) => { d.to = at; d.fell = fell; });
    if (fresh) { for (const d of all) [d.x, d.y] = d.to; mean = now.q; fresh = false; } wake();
  }
  function step(dt) {
    let busy = false; const r = cv.width / (W + side); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W + side, H); g.font = `400 13px ${getComputedStyle(cv).fontFamily}`; g.textBaseline = "middle"; g.textAlign = "right";
    for (let i = 0; i < 5; i++) { g.fillStyle = "#26282e"; g.fillRect(0, Math.round(y(i / 4)), W, 1); if (Math.abs(mean - i / 4) > 0.07) { g.fillStyle = "#a9abb3"; g.fillText(i / 4, W + side, y(i / 4)); } }
    g.globalAlpha = 0.2; for (const d of all) { g.fillStyle = colour[d.part]; g.fillRect(d.was[0] - size / 2, d.was[1] - size / 2, size, size); } g.globalAlpha = 1;
    for (const d of all) { const k = toward(dt, d.ms), dx = d.to[0] - d.x, dy = d.to[1] - d.y; if (Math.abs(dx) + Math.abs(dy) > 0.2) busy = true; d.x += dx * k; d.y += dy * k; g.fillStyle = d.fell ? "#8b8d96" : colour[d.part]; g.fillRect(d.x - size / 2, d.y - size / 2, size, size); }
    if (Math.abs(now.q - mean) > 0.0005) busy = true; mean += (now.q - mean) * toward(dt, 170); line.style.transform = `translateY(${y(mean).toFixed(1)}px)`; return busy;
  }
  new ResizeObserver(() => { const r = Math.min(devicePixelRatio || 1, 2); side = parseFloat(getComputedStyle(cv).getPropertyValue("--side")); W = cv.clientWidth - side; H = cv.clientHeight; cv.width = (W + side) * r; cv.height = H * r; fresh = true; place(); }).observe(cv);
  return (a, before, q) => { now = { a, before, q }; place(); };
}
