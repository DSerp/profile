// The two demos in the Soiree section: searching a gallery, and scoring a shot.
// Every number comes from answers.json and vectors.bin in soiree/, which tools/build-soiree.py recorded from the models Soiree uses.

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
      const [answers, vectors] = await Promise.all(["answers.json", "vectors.bin"].map(async (name) => { const r = await fetch("soiree/" + name); if (!r.ok) throw new Error(r.status); return r; }));
      const said = await answers.json(); search(said, new Int16Array(await vectors.arrayBuffer())); scoring(said);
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

/* ---------- search: a photo's score is its 768 numbers times the words' 768, added up ---------- */
const SIZE = 768, KNOTS = 32; // numbers in a vector, and how many of a sum's running totals are drawn: one every 24 numbers
function search({ photos, search: { minSimilarity, belowBest, scale, queries } }, numbers) {
  const n = photos.length, usual = Float64Array.from({ length: SIZE }, (_, d) => photos.reduce((sum, _, i) => sum + numbers[i * SIZE + d], 0) / n);
  // Every sum, in the order the numbers come. The running totals leave out what the average photo adds, so they all start at its score.
  const asks = queries.map((text, q) => {
    const words = numbers.subarray((n + q) * SIZE), start = usual.reduce((sum, x, d) => sum + x * words[d], 0) * scale * scale;
    const sums = photos.map((_, i) => { const line = new Float64Array(KNOTS + 1); let sum = line[0] = start; for (let d = 0; d < SIZE; d++) { sum += (numbers[i * SIZE + d] - usual[d]) * words[d] * scale * scale; line[(d + 1) * KNOTS / SIZE] = sum; } line[KNOTS] = +sum.toFixed(4); return line; });
    const scores = sums.map((line) => line[KNOTS]);
    // Soiree's cutoff, as PhotoEmbeddingRepository.java draws it: a little below the closest match, and never under the least
    return { text, sums, scores, cutoff: +Math.max(minSimilarity, Math.max(...scores) - belowBest).toFixed(4) };
  });
  const line = $("cutoff"), say = $("say"), under = Math.max(...asks.map((a) => a.cutoff - Math.min(...a.scores))), scene = threads(photos, belowBest, under, hold);
  let ask = asks[0], held = null;

  function tell() {
    const min = +line.value, shown = ask.scores.map((v, i) => [v, i]).filter(([v]) => v >= min).sort((a, b) => b[0] - a[0]);
    $("cut-at").textContent = min.toFixed(4);
    $("found").textContent = shown.length ? `${shown.length} of ${n} photos match` : "No photos match";
    $("results").replaceChildren(...shown.slice(0, 6).map(([v, i], k) => { const li = el("li", {}, pic(photos[i], photos[i].alt), el("span", { textContent: v.toFixed(4) })); li.style.gridColumn = k + 1; return li; }));
    scene.show(ask, min);
  }
  function hold(i) {
    if (i === held) return; held = i; scene.hold(i);
    say.textContent = i == null ? HINT : `${ask.scores[i].toFixed(4)}, ${nth(1 + ask.scores.filter((v) => v > ask.scores[i]).length)} of ${n}. ${photos[i].alt}.`;
  }
  const HINT = say.textContent, cut = (at) => { line.value = at.toFixed(4); tell(); }; // four decimals, like the scores
  // Any step, so the line can stand exactly at a search's cutoff
  const pick = (a) => { ask = a; hold(null); Object.assign(line, { min: a.cutoff - under, max: a.cutoff + belowBest + 0.005, step: "any" }); cut(a.cutoff); };
  $("asks").append(...asks.map((a, i) => el("label", { className: "ask" }, el("input", { type: "radio", name: "ask", checked: !i, onchange: () => pick(a) }), el("span", { textContent: a.text }))));
  line.oninput = () => cut(+line.value);
  // The keys are handled here because Firefox would move it by 1, the whole range
  line.onkeydown = (e) => { const by = { ArrowLeft: -0.01, ArrowDown: -0.01, ArrowRight: 0.01, ArrowUp: 0.01, PageDown: -0.05, PageUp: 0.05 }[e.key]; if (by && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); cut(+line.value + by); } };
  pick(ask);
}

// Every photo is a thread: its running total, from the first number to the last, with the photo at the end. Heights are measured from
// the search's cutoff, so that line stays put and the photos move, and 0.01 is as tall in every search.
function threads(photos, over, under, hold) {
  const box = $("threads"), cv = box.querySelector("canvas"), g = cv.getContext("2d", { alpha: false }), sum = $("sum"), summed = $("summed"), count = photos.length, K = KNOTS, each = photos.map((_, i) => i);
  const faces = photos.map((p) => Object.assign(new Image(), { src: photo(p), onload: () => wake() })), soft = el("canvas"), glow = soft.getContext("2d");
  const list = (size) => new Float64Array(size), lines = each.map(() => list(K + 1)), speeds = each.map(() => list(K + 1)), lit = list(count), lift = list(count), left = list(count), leftward = list(count), drop = list(count), downward = list(count), side = list(count), growth = list(count);
  const run = [list(1), list(1)], rest = [list(2), list(2)]; // how much of the sum is done, then the line's height and the cutoff on the scale, each with its speed
  let ask = null, min = 0, held = null, aim = [], front = 0, settled = null, goal = 0, hand = false, stood = [], seen = [], W = 0, H = 0, from = 0, to = 0, small = false, edge = 0, top = 0, tall = 0; const wake = ticker(step);
  const y = (v) => top + (over - v) * tall, x = (k) => from + (to - from) * k / K, mix = (a, b, t) => a + (b - a) * t, face = getComputedStyle(box).fontFamily;
  // Moves one number toward another like a weight on a spring, without passing it. It can turn around halfway.
  const pull = (at, speed, i, aim, quick, dt) => { const d = at[i] - aim; if (Math.abs(d) < 1e-6 && Math.abs(speed[i]) < 1e-6) { at[i] = aim; speed[i] = 0; return false; } const e = Math.exp(-quick * dt), t = (speed[i] + quick * d) * dt; at[i] = aim + (d + t) * e; speed[i] = (speed[i] - quick * t) * e; return true; };
  const fade = (at, i, aim, ms, dt) => { const d = aim - at[i]; at[i] = Math.abs(d) < 0.004 ? aim : at[i] + d * toward(dt, ms); return at[i] !== aim; };
  // A thread's height at any point, on a smooth curve through its running totals
  const slope = (l, k) => (l[Math.min(K, k + 1)] - l[Math.max(0, k - 1)]) / (k && k < K ? 2 : 1);
  const height = (l, at) => { if (at >= K) return l[K]; const k = Math.min(K - 1, Math.floor(at)), t = at - k, a = l[k], b = l[k + 1], p = slope(l, k), q = slope(l, k + 1); return a + t * (p + t * (3 * (b - a) - 2 * p - q + t * (2 * (a - b) + p + q))); };

  // Photos stand beside the end of their threads, the closest match first. Each takes the nearest free place, as far left and as level
  // with its thread as it can, and never covers the line. They get smaller until all fit and none is much more than its own size away.
  function stand([a, min], k) {
    const key = [W, H, a.text, min, k].join(); if (stood[0] === key) return stood[1]; const ends = a.sums.map((l) => l[k]), order = [...each].sort((i, j) => ends[j] - ends[i]), gap = small ? 4 : 6, first = small ? 12 : 20, room = W - edge - to, cut = y(min - a.cutoff);
    let big = small ? 72 : 112, little = small ? 26 : 36; again: for (;;) {
      const put = [], spots = [];
      for (const i of order) {
        const on = ends[i] >= min, side = on ? big : little, end = y(ends[i] - a.cutoff), high = on ? 6 : cut + 4, low = on ? cut - 4 - side : H, level = clamp(end - side / 2, high, low); let best = null;
        for (const l of new Set([first, ...put.map((p) => p.l + p.side + gap)])) if (!best || l < best.cost) for (const t of [level, ...put.flatMap((p) => [p.t - side - gap, p.t + p.side + gap])]) {
          const off = Math.max(0, t - end, end - t - side), poor = off > side * 0.8 || l + side > room, cost = l + Math.abs(t - level) + 2 * off + (l + side > room ? 1e5 : poor ? 1e3 : 0); if (t < high || t > low || best && cost >= best.cost) continue;
          if (!put.some((p) => l < p.l + p.side + gap && p.l < l + side + gap && t < p.t + p.side + gap && p.t < t + side + gap)) best = { l, t, side, cost, poor };
        }
        if (best.poor && on && big > 32) { big -= 2; continue again; } if (best.poor && !on && little > 16) { little -= 1; continue again; }
        put.push(best); spots[i] = [best.l, best.t - end, side];
      }
      stood = [key, spots]; return spots;
    }
  }
  function step(dt) {
    if (!ask || !W) return false; let busy = false;
    // A new search runs along the threads from the words' end, and the photos move when it gets to them
    if (front < K) { front = Math.min(K, front + dt / 7); busy = true; } for (let k = 0; k <= front; k++) aim[k] = ask;
    for (const i of each) for (let k = 0; k <= K; k++) busy = pull(lines[i], speeds[i], k, aim[k].sums[i][k] - aim[k].cutoff, 0.014, dt) || busy;
    if (front === K) settled = [ask, min]; const spots = stand(settled, Math.round((hand ? goal : 1) * K)); busy = pull(...run, 0, goal, hand ? 0.03 : 0.0034, dt) || busy;
    [[min - ask.cutoff, 0.03], [settled[0].cutoff, 0.014]].forEach(([aim, quick], i) => { busy = pull(...rest, i, aim, quick, dt) || busy; });
    const done = run[0][0], tip = x(done * K), tips = lines.map((l) => height(l, done * K)), born = clamp(done * 3, 0, 1); let focus = 0;
    for (const i of each) { busy = pull(left, leftward, i, spots[i][0], 0.014, dt) || busy; busy = pull(drop, downward, i, spots[i][1], 0.014, dt) || busy; busy = pull(side, growth, i, spots[i][2], 0.014, dt) || busy; busy = fade(lit, i, +(tips[i] >= rest[0][0]), 90, dt) || busy; busy = fade(lift, i, +(held === i), 80, dt) || busy; focus = Math.max(focus, lift[i]); }
    if (!hand) sum.value = Math.round(done * SIZE); summed.textContent = `${Math.round(done * SIZE)} of ${SIZE} numbers`;
    paint(tip, tips, born, focus); return busy;
  }
  function paint(tip, tips, born, focus) {
    const [line, middle] = rest[0], ratio = cv.width / W, cut = y(line), order = [...each].sort((i, j) => lift[i] - lift[j] || tips[i] - tips[j]), show = (i) => 1 - 0.72 * focus * (1 - lift[i]);
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.fillStyle = "#060607"; g.fillRect(0, 0, W, H); g.textBaseline = "middle"; g.textAlign = "left"; g.imageSmoothingQuality = "high";
    const sky = g.createLinearGradient(0, cut, 0, 0); sky.addColorStop(0, "rgba(120,180,255,.13)"); sky.addColorStop(0.35, "rgba(120,180,255,.03)"); sky.addColorStop(1, "rgba(120,180,255,0)"); g.fillStyle = sky; g.fillRect(0, 0, W, cut);
    g.font = `400 ${small ? 11 : 13}px ${face}`; for (let v = Math.ceil((middle - under) / 0.02 - 0.3); v * 0.02 < middle + over + 0.02; v++) { const h = y(v * 0.02 - middle), off = Math.abs(h - cut + 12); g.globalAlpha = clamp((Math.abs(h - cut) - 2) / 10, 0, 1); g.fillStyle = "#1d1f25"; g.fillRect(0, Math.round(h), W, 1); g.globalAlpha = h < 20 ? 0 : clamp((off - 18) / 8, 0, 1); g.fillStyle = "#8b8d96"; g.fillText((v * 0.02).toFixed(2), edge, h - (small ? 8 : 10)); } g.globalAlpha = 1;
    g.fillStyle = "#cfe6ff"; g.fillRect(0, cut - 0.75, W, 1.5); g.font = `600 ${small ? 11 : 13}px ${face}`; g.fillText((line + middle).toFixed(3), edge, cut - (small ? 9 : 11));
    // One colour for every height: blue under the line, and warmer to white above it, so a thread takes light where it crosses
    const colour = (c) => { const a = c.createLinearGradient(0, y(line + 0.05), 0, y(line - 0.05)); [[0, "#ffe9c4"], [0.3, "#ffc27a"], [0.492, "#ff9d52"], [0.508, "#6fb1e6"], [1, "#4d83b4"]].forEach((s) => a.addColorStop(...s)); return a; };
    const trace = (c, i) => { const l = lines[i], w = (to - from) / K / 3; c.beginPath(); c.moveTo(from, y(l[0])); for (let k = 0; k < K; k++) c.bezierCurveTo(x(k) + w, y(l[k] + slope(l, k) / 3), x(k + 1) - w, y(l[k + 1] - slope(l, k + 1) / 3), x(k + 1), y(l[k + 1])); };
    const s = soft.width / W; glow.setTransform(s, 0, 0, s, 0, 0); glow.clearRect(0, 0, W, H); glow.strokeStyle = colour(glow); glow.lineWidth = small ? 5 : 7; for (const i of each) if (lit[i] > 0.01) { glow.globalAlpha = lit[i] * show(i); trace(glow, i); glow.stroke(); } glow.clearRect(tip, 0, W, H);
    g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.34; g.drawImage(soft, 0, 0, W, H); g.globalCompositeOperation = "source-over";
    g.save(); g.beginPath(); g.rect(0, 0, tip, H); g.clip(); g.strokeStyle = colour(g); g.lineJoin = "round"; for (const i of order) { const on = Math.max(lit[i], lift[i]); g.globalAlpha = mix(0.5, 1, on) * show(i); g.lineWidth = mix(1, small ? 1.6 : 2, on); trace(g, i); g.stroke(); } g.restore();
    seen = order.map((i) => {
      const up = lift[i], size = mix(side[i], small ? 168 : 260, up) * born, wide = faces[i].naturalWidth || 1, high = faces[i].naturalHeight || 1, w = size * mix(1, Math.min(1, wide / high), up), h = size * mix(1, Math.min(1, high / wide), up), at = y(tips[i]);
      const l = Math.min(tip + left[i] * born, mix(W, W - w - edge, up)), t = mix(at + drop[i] * born, clamp(at - h / 2, 8, H - h - 52), up); return [i, l, t, l + w, t + h];
    });
    // What leads from the end of each thread to its photo
    g.lineWidth = 1; for (const [i, l, t, , b] of seen) { const at = y(tips[i]), to = clamp(at, t + 1, b - 1); g.globalAlpha = mix(0.35, 0.6, lit[i]) * show(i); g.strokeStyle = lit[i] > 0.5 ? "#ffb066" : "#5f9bcb"; g.beginPath(); g.moveTo(tip, at); g.lineTo(Math.min(l, tip + (small ? 12 : 20) * born), to); g.lineTo(l, to); g.stroke(); }
    for (const [i, l, t, r, b] of seen) {
      const im = faces[i], w = r - l, h = b - t, on = Math.max(lit[i], lift[i]), sw = Math.min(im.naturalWidth, im.naturalHeight * w / h), sh = Math.min(im.naturalHeight, im.naturalWidth * h / w); if (!im.naturalWidth || w < 1) continue;
      g.globalAlpha = 1; g.fillStyle = "#060607"; g.fillRect(l - 2, t - 2, w + 4, h + 4); g.globalAlpha = mix(0.5, 1, on) * show(i); g.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, l, t, w, h);
      const told = on * clamp((w - 26) / 6, 0, 1), px = Math.min(small ? 12 : 15, w / 3), said = (tips[i] + middle).toFixed(3); if (told < 0.3) continue;
      const dusk = g.createLinearGradient(0, b, 0, b - px * 2.4); dusk.addColorStop(0, "rgba(0,0,0,.82)"); dusk.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha *= (told - 0.3) / 0.7; g.fillStyle = dusk; g.fillRect(l, b - px * 2.4, w, px * 2.4);
      g.font = `600 ${px}px ${face}`; g.fillStyle = "#fff"; g.fillText(said, l + Math.min(px / 2, (w - g.measureText(said).width) / 2), b - px * 0.75);
    }
    g.globalAlpha = 1;
  }
  // Pointing at a photo or a thread picks it. Dragging sideways runs the sum back, and letting go finishes it.
  const find = (e) => {
    const b = box.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top; let best = null, near = 10;
    for (const [i, l, t, r, d] of seen) { const off = Math.max(l - px, px - r, t - py, py - d); if (off <= 0 || off < near) { best = i; near = Math.max(0, off); } }
    if (best == null && px > from && px < to) for (const i of each) { const off = Math.abs(y(height(lines[i], (px - from) / (to - from) * K)) - py); if (off < near) { best = i; near = off; } } hold(best);
  };
  const turn = (v) => { hand = true; goal = clamp(v / SIZE, 0, 1); wake(); }, finish = () => { if (hand) { hand = false; goal = 1; wake(); } };
  sum.oninput = () => turn(+sum.value); for (const e of ["pointerup", "pointercancel", "touchend", "blur"]) sum.addEventListener(e, finish);
  let down = null, moved = false;
  cv.onpointerdown = (e) => { down = e.clientX; moved = false; };
  cv.onpointermove = (e) => { if (down == null) { if (e.pointerType === "mouse") find(e); return; } if (!moved && Math.abs(e.clientX - down) > 5) { moved = true; hold(null); cv.setPointerCapture(e.pointerId); } if (moved) { sum.value = (e.clientX - box.getBoundingClientRect().left - from) / (to - from) * SIZE; turn(+sum.value); } };
  cv.onpointerup = (e) => { if (down != null && !moved) find(e); down = null; finish(); }; cv.onpointercancel = () => { down = null; finish(); }; cv.onpointerleave = (e) => { if (e.pointerType === "mouse" && down == null) hold(null); };
  new ResizeObserver(() => {
    const r = Math.min(devicePixelRatio || 1, 3), thumb = 11; W = box.clientWidth; H = box.clientHeight; small = W < 700 || H < 420; edge = -parseFloat(getComputedStyle(box).marginLeft); from = sum.offsetLeft + thumb; to = sum.offsetLeft + sum.offsetWidth - thumb; top = small ? 38 : 60; tall = (H - top - (small ? 62 : 74)) / (over + under);
    cv.width = W * r; cv.height = H * r; soft.width = W / 4; soft.height = H / 4; stood = []; wake();
  }).observe(box);
  whenSeen(box, () => { goal = 1; wake(); });
  return { show(a, cut) { min = cut; if (ask !== a) { if (ask) { front = 0; finish(); } else { aim = Array(K + 1).fill(a); settled = [a, cut]; lines.forEach((l, i) => l.forEach((_, k) => { l[k] = a.sums[i][k] - a.cutoff; })); rest[0][1] = a.cutoff; } ask = a; } wake(); }, hold(i) { held = i; wake(); } };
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
