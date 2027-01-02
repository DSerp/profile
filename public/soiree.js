// The two demos in the Soiree section: searching a gallery, and scoring a shot.
// Every number comes from soiree/answers.json, which tools/build-soiree.py recorded from the models Soiree uses.

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const photo = (p, size = "") => `soiree/${p.name}${size}.webp`;
const pic = (p, alt = "") => el("img", { src: photo(p), alt, width: p.width, height: p.height, decoding: "async", draggable: false });

// Fetches the answers once the section is close, then starts each demo when it comes into view.
export function soiree() {
  const root = $("soiree-demos");
  const near = new IntersectionObserver(async (seen) => {
    if (!seen.at(-1).isIntersecting) return; // a busy page can hand over several at once, the latest last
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
const whenSeen = (node, then) => new IntersectionObserver((seen, io) => { if (seen.at(-1).isIntersecting) { io.disconnect(); then(); } }, { threshold: 0.35 }).observe(node);

// Runs a drawing until it says it's at rest, so nothing is drawn while nothing moves
const still = matchMedia("(prefers-reduced-motion: reduce)");
const ticker = (step) => { let id = 0, last = 0; const run = (t) => { const dt = Math.min(50, t - (last || t - 16)); last = t; id = 0; if (step(still.matches ? 1e9 : dt)) id = requestAnimationFrame(run); else last = 0; }; return () => { id ||= requestAnimationFrame(run); }; };
const toward = (dt, ms) => 1 - Math.exp(-dt / ms);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------- search: what Soiree finds, at the embedding size it uses and at others ---------- */
function search({ photos, search: { minSimilarity, belowBest, sizes, size: used, queries } }) {
  const n = photos.length, home = sizes.indexOf(used), most = (list) => Math.max(...list), least = (list) => Math.min(...list);
  // Soiree's cutoff at every size, as PhotoEmbeddingRepository.java draws it: a little below the closest match, and never under the least
  const asks = queries.map(({ text, scores }) => { const cutoffs = scores.map((at) => +Math.max(minSimilarity, most(at) - belowBest).toFixed(4)); return { text, scores, cutoffs, lines: photos.map((_, i) => scores.map((at) => press(at[i]))) }; });
  const line = $("cutoff"), range = $("size"), say = $("say"), HINT = say.textContent, under = most(asks.map((a) => a.cutoffs[home] - least(a.scores[home])));
  let ask = asks[0], held = null, size = home, shift = 0; // how far the cutoff has been moved from Soiree's
  const all = asks.flatMap((a) => a.lines.flat()), scene = threads(photos, sizes, home, most(all), least(all), { hold, turn });

  function tell() {
    const scores = ask.scores[size], cutoff = ask.cutoffs[size], min = +(cutoff + shift).toFixed(4), shown = scores.map((v, i) => [v, i]).filter(([v]) => v >= min).sort((a, b) => b[0] - a[0]);
    Object.assign(line, { min: cutoff - under, max: cutoff + belowBest + 0.005, step: "any", value: min }); // any step, so it can stand exactly at a search's cutoff
    range.value = size; range.ariaValueText = $("numbers").textContent = `${sizes[size].toLocaleString("en")} numbers`;
    $("cut-at").textContent = min.toFixed(4);
    $("found").textContent = shown.length ? `${shown.length} of ${n} photos match` : "No photos match";
    $("results").replaceChildren(...shown.slice(0, 6).map(([v, i], k) => { const li = el("li", {}, pic(photos[i], photos[i].alt), el("span", { textContent: v.toFixed(4) })); li.style.gridColumn = k + 1; return li; }));
    scene.show(ask, size, ask.cutoffs.map((c) => press(+(c + shift).toFixed(4))));
  }
  function hold(i) {
    if (i === held) return; held = i; scene.hold(i); const scores = ask.scores[size];
    say.textContent = i == null ? HINT : `${scores[i].toFixed(4)}, ${nth(1 + scores.filter((v) => v > scores[i]).length)} of ${n}. ${photos[i].alt}.`;
  }
  function turn(to) { to = clamp(Math.round(to), 0, sizes.length - 1); if (to === size) return; hold(null); size = to; tell(); }
  const cut = (at) => { shift = clamp(at, +line.min, +line.max) - ask.cutoffs[size]; tell(); }, pick = (a) => { hold(null); ask = a; shift = 0; tell(); };
  $("asks").append(...asks.map((a, i) => el("label", { className: "ask" }, el("input", { type: "radio", name: "ask", checked: !i, onchange: () => pick(a) }), el("span", { textContent: a.text }))));
  line.oninput = () => cut(+line.value); range.oninput = () => turn(+range.value); range.max = sizes.length - 1;
  // The keys are handled here because Firefox would move it by 1, the whole range
  line.onkeydown = (e) => { const by = { ArrowLeft: -0.01, ArrowDown: -0.01, ArrowRight: 0.01, ArrowUp: 0.01, PageDown: -0.05, PageUp: 0.05 }[e.key]; if (by && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); cut(+line.value + by); } };
  tell();
}

// Scores under 0.29 are drawn closer and closer together, so the far misses at small sizes leave room for the matches
const press = (v) => (v > 0.29 ? v : 0.29 - 0.03 * Math.log(1 + (0.29 - v) / 0.03)), unpress = (v) => (v > 0.29 ? v : 0.32 - 0.03 * Math.exp((0.29 - v) / 0.03));

// Every photo is a thread through its scores at each embedding size, with the photo at the chosen one. The cutoff is a line through
// the search's cutoff at each size. Every search is drawn on the same scale, from the lowest score to the highest.
function threads(photos, sizes, home, high, low, { hold, turn }) {
  const box = $("threads"), cv = box.querySelector("canvas"), g = cv.getContext("2d", { alpha: false }), range = $("size"), count = photos.length, K = sizes.length - 1, each = photos.map((_, i) => i);
  const faces = photos.map((p) => Object.assign(new Image(), { src: photo(p), onload: () => wake() })), soft = el("canvas"), glow = soft.getContext("2d");
  const list = (size) => new Float64Array(size), lines = [...each, count].map(() => list(K + 1)), speeds = lines.map(() => list(K + 1)), lit = list(count), lift = list(count), left = list(count), leftward = list(count), drop = list(count), downward = list(count), side = list(count), growth = list(count);
  const rest = [list(2), list(2)]; // where the threads end, and how much of their size the photos have, each with its speed. The last of the lines is the cutoff
  let ask = null, size = home, held = null, aim = [], front = 1, quick = 0.03, settled = null, begun = false, turned = false, stood = [], seen = [], W = 0, H = 0, from = 0, to = 0, small = false, edge = 0, top = 0, foot = 0, tall = 0; const wake = ticker(step);
  const y = (v) => top + (high - v) * tall, x = (k) => from + (to - from) * k / K, mix = (a, b, t) => a + (b - a) * t, face = getComputedStyle(box).fontFamily;
  // Moves one number toward another like a weight on a spring, without passing it. It can turn around halfway.
  const pull = (at, speed, i, aim, quick, dt) => { const d = at[i] - aim; if (Math.abs(d) < 1e-6 && Math.abs(speed[i]) < 1e-6) { at[i] = aim; speed[i] = 0; return false; } const e = Math.exp(-quick * dt), t = (speed[i] + quick * d) * dt; at[i] = aim + (d + t) * e; speed[i] = (speed[i] - quick * t) * e; return true; };
  const fade = (at, i, aim, ms, dt) => { const d = aim - at[i]; at[i] = Math.abs(d) < 0.004 ? aim : at[i] + d * toward(dt, ms); return at[i] !== aim; };
  // A thread's height at any point, on a smooth curve through its scores
  const slope = (l, k) => (l[Math.min(K, k + 1)] - l[Math.max(0, k - 1)]) / (k && k < K ? 2 : 1);
  const height = (l, at) => { if (at >= K) return l[K]; const k = Math.min(K - 1, Math.floor(at)), t = at - k, a = l[k], b = l[k + 1], p = slope(l, k), q = slope(l, k + 1); return a + t * (p + t * (3 * (b - a) - 2 * p - q + t * (2 * (a - b) + p + q))); };

  // Photos stand beside the end of their threads, the closest match first. Each takes the nearest free place, as far left and as level
  // with its thread as it can, and never covers the line. They get smaller until all fit and none is much more than its own size away. The smallest give up their score to stay on the screen.
  function stand([a, k]) {
    const line = a.lines[count][k], key = [W, H, a.text, k, line].join(); if (stood[0] === key) return stood[1]; const ends = each.map((i) => a.lines[i][k]), order = [...each].sort((i, j) => ends[j] - ends[i]), gap = small ? 4 : 6, first = small ? 12 : 20, room = W - edge - x(k), cut = y(line);
    // The largest that could fit by area alone, which saves trying the sizes above it, and never taller than the room over the line or under it
    const among = (number, tall) => Math.sqrt((room + gap) * (tall + gap) / number) - gap, on = ends.filter((v) => v >= line).length;
    const over = cut - 10, under = H - foot - cut - 4; let big = Math.min(over, clamp(2 * Math.ceil(among(on, over) / 2), 22, small ? 72 : 112)), little = Math.min(under, clamp(Math.ceil(among(count - on, under)), 11, small ? 32 : 48)); again: for (;;) {
      const put = [], spots = [];
      for (const i of order) {
        const on = ends[i] >= line, side = on ? big : little, end = y(ends[i]), high = on ? 6 : cut + 4, low = (on ? cut - 4 : H - foot) - side, level = clamp(end - side / 2, high, low); let best = null;
        for (const l of new Set([first, ...put.map((p) => p.l + p.side + gap)])) if (!best || l < best.cost) for (const t of [level, ...put.flatMap((p) => [p.t - side - gap, p.t + p.side + gap])]) {
          const off = Math.max(0, t - end, end - t - side), poor = off > side * 0.8 || l + side > room, cost = l + Math.abs(t - level) + 2 * off + (l + side > room ? 1e5 : poor ? 1e3 : 0); if (t < high || t > low || best && cost >= best.cost) continue;
          if (!put.some((p) => l < p.l + p.side + gap && p.l < l + side + gap && t < p.t + p.side + gap && p.t < t + side + gap)) best = { l, t, side, cost, poor };
        }
        const off = best.cost > 1e5; if (best.poor && on && big > (off ? 22 : 32)) { big -= 2; continue again; } if (best.poor && !on && little > (off ? 11 : 16)) { little -= 1; continue again; }
        put.push(best); spots[i] = [best.l, best.t - end, side];
      }
      stood = [key, spots]; return spots;
    }
  }
  function step(dt) {
    if (!ask || !W) return false; let busy = false;
    // A new search runs along the threads from the start, and the photos move when it gets to them
    if (front < 1) { front = Math.min(1, front + dt / 224); busy = true; } for (let k = 0; k <= K; k++) if (front === 1 || k <= front * size) aim[k] = ask;
    lines.forEach((l, i) => { for (let k = 0; k <= K; k++) busy = pull(l, speeds[i], k, aim[k].lines[i][k], i < count ? 0.014 : quick, dt) || busy; });
    settled = [front === 1 ? ask : settled[0], size]; const spots = stand(settled);
    [[begun ? size : 0, turned ? 0.03 : 0.0034], [+begun, 0.006]].forEach(([aim, quick], i) => { busy = pull(...rest, i, aim, quick, dt) || busy; });
    const end = rest[0][0], near = Math.round(end), tips = lines.map((l) => height(l, end)); let focus = 0;
    // Between two sizes, the nearer one says what matches
    for (const i of each) { busy = pull(left, leftward, i, spots[i][0], 0.014, dt) || busy; busy = pull(drop, downward, i, spots[i][1], 0.014, dt) || busy; busy = pull(side, growth, i, spots[i][2], 0.014, dt) || busy; busy = fade(lit, i, +(lines[i][near] >= lines[count][near]), 90, dt) || busy; busy = fade(lift, i, +(held === i), 80, dt) || busy; focus = Math.max(focus, lift[i]); }
    paint(x(end), tips, rest[0][1], focus); return busy;
  }
  function paint(tip, tips, born, focus) {
    const line = tips[count], ratio = cv.width / W, cut = y(line), order = [...each].sort((i, j) => lift[i] - lift[j] || tips[i] - tips[j]), show = (i) => 1 - 0.72 * focus * (1 - lift[i]);
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.fillStyle = "#060607"; g.fillRect(0, 0, W, H); g.textBaseline = "middle"; g.textAlign = "left"; g.imageSmoothingQuality = "high";
    const curve = (l, p = new Path2D()) => { const w = (to - from) / K / 3; p.lineTo(from, y(l[0])); for (let k = 0; k < K; k++) p.bezierCurveTo(x(k) + w, y(l[k] + slope(l, k) / 3), x(k + 1) - w, y(l[k + 1] - slope(l, k + 1) / 3), x(k + 1), y(l[k + 1])); return p; };
    // Everything over the cutoff, or under it
    const part = (far) => { const p = new Path2D(); p.moveTo(W, far); p.lineTo(0, far); p.lineTo(0, y(lines[count][0])); curve(lines[count], p); p.lineTo(W, y(lines[count][K])); return p; }, over = part(0), under = part(H), paths = lines.map((l) => curve(l));
    const sky = g.createLinearGradient(0, cut, 0, 0); sky.addColorStop(0, "rgba(120,180,255,.13)"); sky.addColorStop(0.35, "rgba(120,180,255,.03)"); sky.addColorStop(1, "rgba(120,180,255,0)"); g.fillStyle = sky; g.fillRect(tip, 0, W - tip, cut); g.save(); g.beginPath(); g.rect(from, 0, tip - from, H); g.clip(); g.fill(over); g.restore();
    g.font = `400 ${small ? 11 : 13}px ${face}`; for (let v = Math.ceil(unpress(low) / 0.02); v * 0.02 < high + 0.02; v++) { const at = v * 0.02, h = y(press(at)); g.globalAlpha = at > 0.29 ? 1 : 0.03 / (0.32 - at); g.fillStyle = "#1d1f25"; g.fillRect(0, Math.round(h), W, 1); g.globalAlpha = +(h > 20 && at > 0.27); g.fillStyle = "#8b8d96"; g.fillText(at.toFixed(2), edge, h - (small ? 8 : 10)); } g.globalAlpha = 1;
    // The size Soiree uses, and the two ends
    const mark = x(home), names = [[from, "left", sizes[0]], [mark, "center", to - from > 150 ? `Soiree’s ${sizes[home]}` : sizes[home]], [to, "right", sizes[K]]]; g.fillStyle = "#3a3d47"; g.fillRect(Math.round(mark), 0, 1, H - foot + 2); g.fillStyle = "#8b8d96"; for (const [l, side, name] of names) { g.textAlign = side; g.fillText(name.toLocaleString("en"), l, H - foot + (small ? 11 : 13)); } g.textAlign = "left";
    g.save(); g.beginPath(); g.rect(0, 0, tip, H); g.clip(); g.strokeStyle = "#cfe6ff"; g.lineWidth = 1.5; g.stroke(paths[count]); g.restore(); g.fillStyle = "#cfe6ff"; g.fillRect(tip, cut - 0.75, W - tip, 1.5);
    // Blue under the cutoff, and warmer to white above it, so a thread takes light where it crosses
    const lights = (c, draw) => { for (const [where, off, ...stops] of [[over, 0.05, "#ff9d52", "#ffc27a", "#ffe9c4"], [under, -0.05, "#6fb1e6", "#4d83b4"]]) { const a = c.createLinearGradient(0, cut, 0, y(line + off)); stops.forEach((s, i) => a.addColorStop(i / (stops.length - 1), s)); c.save(); c.clip(where); c.strokeStyle = a; draw(); c.restore(); } };
    const s = soft.width / W; glow.setTransform(s, 0, 0, s, 0, 0); glow.clearRect(0, 0, W, H); glow.lineWidth = small ? 5 : 7; lights(glow, () => { for (const i of each) if (lit[i] > 0.01) { glow.globalAlpha = lit[i] * show(i); glow.stroke(paths[i]); } }); glow.clearRect(tip, 0, W, H);
    g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.34; g.drawImage(soft, 0, 0, W, H); g.globalCompositeOperation = "source-over";
    g.save(); g.beginPath(); g.rect(0, 0, tip, H); g.clip(); g.lineJoin = "round"; lights(g, () => { for (const i of order) { const on = Math.max(lit[i], lift[i]); g.globalAlpha = mix(0.5, 1, on) * show(i); g.lineWidth = mix(1, small ? 1.6 : 2, on); g.stroke(paths[i]); } }); g.restore(); g.globalAlpha = 1;
    seen = order.map((i) => {
      const up = lift[i], size = mix(side[i], small ? 168 : 260, up) * born, wide = faces[i].naturalWidth || 1, high = faces[i].naturalHeight || 1, w = size * mix(1, Math.min(1, wide / high), up), h = size * mix(1, Math.min(1, high / wide), up), at = y(tips[i]);
      const l = Math.min(tip + left[i] * born, mix(W, W - w - edge, up)), t = mix(at + drop[i] * born, clamp(at - h / 2, 8, H - h - 52), up); return [i, l, t, l + w, t + h];
    });
    // What leads from the end of each thread to its photo
    g.lineWidth = 1; for (const [i, l, t, , b] of seen) { const at = y(tips[i]), to = clamp(at, t + 1, b - 1); g.globalAlpha = mix(0.35, 0.6, lit[i]) * show(i); g.strokeStyle = lit[i] > 0.5 ? "#ffb066" : "#5f9bcb"; g.beginPath(); g.moveTo(tip, at); g.lineTo(Math.min(l, tip + (small ? 12 : 20) * born), to); g.lineTo(l, to); g.stroke(); }
    for (const [i, l, t, r, b] of seen) {
      const im = faces[i], w = r - l, h = b - t, on = Math.max(lit[i], lift[i]), sw = Math.min(im.naturalWidth, im.naturalHeight * w / h), sh = Math.min(im.naturalHeight, im.naturalWidth * h / w); if (!im.naturalWidth || w < 1) continue;
      g.globalAlpha = 1; g.fillStyle = "#060607"; g.fillRect(l - 2, t - 2, w + 4, h + 4); g.globalAlpha = mix(0.5, 1, on) * show(i); g.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, l, t, w, h);
      const told = on * clamp((w - 26) / 6, 0, 1), px = Math.min(small ? 12 : 15, w / 3), said = unpress(tips[i]).toFixed(3); if (told < 0.3) continue;
      const dusk = g.createLinearGradient(0, b, 0, b - px * 2.4); dusk.addColorStop(0, "rgba(0,0,0,.82)"); dusk.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha *= (told - 0.3) / 0.7; g.fillStyle = dusk; g.fillRect(l, b - px * 2.4, w, px * 2.4);
      g.font = `600 ${px}px ${face}`; g.fillStyle = "#fff"; g.fillText(said, l + Math.min(px / 2, (w - g.measureText(said).width) / 2), b - px * 0.75);
    }
    g.globalAlpha = 1;
  }
  // Pointing at a photo or a thread picks it. Dragging sideways changes the embedding size.
  const find = (e) => {
    const b = box.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top; let best = null, near = 10;
    for (const [i, l, t, r, d] of seen) { const off = Math.max(l - px, px - r, t - py, py - d); if (off <= 0 || off < near) { best = i; near = Math.max(0, off); } }
    if (best == null && px > from && px < x(rest[0][0])) for (const i of each) { const off = Math.abs(y(height(lines[i], (px - from) / (to - from) * K)) - py); if (off < near) { best = i; near = off; } } hold(best);
  };
  let down = null, moved = false;
  cv.onpointerdown = (e) => { down = [e.clientX, size]; moved = false; };
  cv.onpointermove = (e) => { if (!down) { if (e.pointerType === "mouse") find(e); return; } const by = e.clientX - down[0]; if (!moved && Math.abs(by) > 5) { moved = true; hold(null); cv.setPointerCapture(e.pointerId); } if (moved) turn(down[1] + by / (to - from) * K); };
  cv.onpointerup = (e) => { if (down && !moved) find(e); down = null; }; cv.onpointercancel = () => { down = null; }; cv.onpointerleave = (e) => { if (e.pointerType === "mouse" && !down) hold(null); };
  new ResizeObserver(() => {
    const r = Math.min(devicePixelRatio || 1, 3), thumb = 11; W = box.clientWidth; H = box.clientHeight; small = W < 700 || H < 420; edge = -parseFloat(getComputedStyle(box).marginLeft); from = range.offsetLeft + thumb; to = range.offsetLeft + range.offsetWidth - thumb; top = small ? 38 : 60; foot = small ? 62 : 68; tall = (H - top - foot - (small ? 14 : 20)) / (high - low);
    cv.width = W * r; cv.height = H * r; soft.width = W / 4; soft.height = H / 4; stood = []; wake();
  }).observe(box);
  whenSeen(box, () => { begun = true; wake(); });
  return {
    show({ text, lines: threads }, k, cutoff) {
      const a = { text, lines: [...threads, cutoff] };
      if (!ask) { aim = Array(K + 1).fill(a); settled = [a]; lines.forEach((l, i) => l.set(a.lines[i])); } else { if (ask.text !== text) front = 0; if (size !== k) turned = true; quick = ask.text === text ? 0.03 : 0.014; } // with a new search the cutoff keeps pace with the threads, so none lights up on the way
      ask = a; size = k; wake();
    },
    hold(i) { held = i; wake(); },
  };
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
    // Gemini rates from 0 to 4. The page shows that as 0 to 1, like the scale beside the dots.
    for (const [k, out] of Object.entries(outs)) { out.textContent = (a[k].score / 4).toFixed(2); $("sum-" + k).style.width = (100 * WEIGHTS[k] * (a[k].score / 4) * (1 - a.junk)).toFixed(2) + "%"; }
    const [most] = Object.entries(WEIGHTS).map(([k, w]) => [k, w * (p.answers[k].score - a[k].score)]).sort((x, y) => y[1] - x[1])[0], { levels } = a[most];
    $("why").textContent = a.junk > 0.1 ? `The model puts the chance that this was taken by accident at ${percent(a.junk)}. That share of the dots falls to the floor.` : b || l ? `${title(most)} costs it the most. ${rubrics[most][levels.indexOf(Math.max(...levels))]}` : "Blur it or darken it, and the dots fall. The faint ones show where they were.";
    fall(a, p.answers, q);
    $("junk").textContent = percent(a.junk); $("explicit").textContent = percent(a.explicit);
    $("quality").textContent = q.toFixed(2);
    $("formula").textContent = `(1 − ${a.junk.toFixed(2)}) × (${Object.entries(WEIGHTS).map(([k, w]) => `${w} × ${(a[k].score / 4).toFixed(2)}`).join(" + ")})`;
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
