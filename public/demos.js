// The two demonstrations in the work section: delay you can feel, and a wait you have to sit through. Also the page's own colour.

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Three lights follow the pointer. Red has no delay, green is 10 ms behind, blue is `late()` ms behind.
   Light adds up, so where all three meet they are white. */
export function chase(pad, late) {
  const cv = pad.querySelector("canvas"), g = cv.getContext("2d"), CELL = 18;
  let W = 0, H = 0, cols = 0, rows = 0, glow = null, seen = false, running = false, last = 0;
  let trail = [], heldUntil = 0, px = 0, py = 0;
  const size = () => {
    const d = Math.min(2, devicePixelRatio || 1); W = pad.clientWidth; H = pad.clientHeight;
    cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
    cols = Math.ceil(W / CELL); rows = Math.ceil(H / CELL); R = Math.max(58, Math.min(118, W * 0.13)); glow = new Float32Array(cols * rows * 3);
    if (!trail.length) { px = W * 0.5; py = H * 0.4; }
  };
  const add = (x, y, t) => { trail.push([x, y, t]); while (trail.length > 2 && t - trail[1][2] > 2600) trail.shift(); };
  const move = (e) => {
    const r = pad.getBoundingClientRect();
    for (const p of e.getCoalescedEvents ? [...e.getCoalescedEvents(), e] : [e]) add(p.clientX - r.left, p.clientY - r.top, Math.min(performance.now(), p.timeStamp || performance.now()));
    heldUntil = performance.now() + 1600;
  };
  pad.addEventListener("pointermove", move); pad.addEventListener("pointerdown", move);

  // where the pointer was at time t
  function at(t) {
    for (let i = trail.length - 1; i > 0; i--) {
      const a = trail[i - 1], b = trail[i];
      if (t >= b[2]) return b;
      if (t >= a[2]) { const k = (t - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
    }
    return trail[0] || [px, py];
  }
  let R = 58;
  function light(ch, p) {
    const x0 = Math.max(0, Math.floor((p[0] - R) / CELL)), x1 = Math.min(cols - 1, Math.floor((p[0] + R) / CELL)), y0 = Math.max(0, Math.floor((p[1] - R) / CELL)), y1 = Math.min(rows - 1, Math.floor((p[1] + R) / CELL));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d = Math.hypot((x + 0.5) * CELL - p[0], (y + 0.5) * CELL - p[1]) / R; if (d >= 1) continue;
      const i = (y * cols + x) * 3 + ch; glow[i] = Math.max(glow[i], 1 - d * d * d);
    }
  }
  function draw(now) {
    const dt = Math.min(50, now - last || 16); last = now;
    // until someone moves over it, the lights swing on their own (and hold still now and then, to meet)
    if (now > heldUntil) {
      const s = now / 1000, sway = still ? 0 : Math.max(0, Math.min(1, 1.6 * Math.sin(s * 0.9) + 0.9));
      const k = 1 - Math.exp(-dt / 90), tx = W * (0.5 + 0.36 * Math.sin(s * 1.7) * sway), ty = H * (0.42 + 0.24 * Math.sin(s * 2.6 + 1) * sway);
      const l = trail[trail.length - 1] || [px, py]; add(l[0] + (tx - l[0]) * k, l[1] + (ty - l[1]) * k, now);
    }
    const fade = Math.exp(-dt / 70); for (let i = 0; i < glow.length; i++) glow[i] *= fade;
    light(0, at(now)); light(1, at(now - 10)); light(2, at(now - late()));
    g.fillStyle = "#060607"; g.fillRect(0, 0, W, H);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 3, r = glow[i], gr = glow[i + 1], b = glow[i + 2];
      g.fillStyle = r + gr + b < 0.02 ? "#111216" : `rgb(${20 + 235 * r},${20 + 235 * gr},${24 + 231 * b})`;
      g.fillRect(x * CELL + 1.5, y * CELL + 1.5, CELL - 3, CELL - 3);
    }
  }
  const loop = (now) => { if (!seen || document.hidden) { running = false; return; } draw(now); requestAnimationFrame(loop); };
  const wake = () => { if (seen && !running && !document.hidden) { running = true; last = 0; requestAnimationFrame(loop); } };
  new ResizeObserver(size).observe(pad);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(pad);
  document.addEventListener("visibilitychange", wake);
}

/* Colour for the loupe to look at: the colours of the sections' edges, in low hills of squares. Each colour needs its own mix of the
   screen's red, green and blue lights. One canvas pixel is one square, and the page's styles make it bigger. */
export function hues(cv) {
  const ROWS = 8, LAYERS = ["#1733f0", "#5b7bff", "#00d45a", "#ffd60a", "#ff8a00", "#ff2b12"], g = cv.getContext("2d");
  const draw = () => {
    const cols = Math.round((cv.clientWidth * ROWS) / cv.clientHeight); if (!cols || cv.width === cols && cv.height === ROWS) return;
    cv.width = cols; cv.height = ROWS;
    for (let x = 0; x < cols; x++) {
      let top = 0, from = 0;
      LAYERS.forEach((color, i) => {
        top += (ROWS / LAYERS.length) * Math.max(0.12, 0.66 + 0.72 * Math.sin(x * (0.098 + 0.023 * ((i * 3) % 5)) + i * 2.1 + 0.6));
        const to = Math.min(ROWS, Math.round(top)); g.fillStyle = color; g.fillRect(x, ROWS - to, 1, to - from); from = to;
      });
    }
  };
  draw(); new ResizeObserver(draw).observe(cv);
}

/* The old page load and the new one, side by side. They run at real speed. */
export function wait(root, again) {
  const [oldScreen, newScreen] = root.querySelectorAll(".scr"), oldOut = root.querySelector("#t-old"), newOut = root.querySelector("#t-new");
  const OLD = [25, 25, 25, 25], NEW = [1, 2.1, 3.4, 5];
  let start = 0, running = false, begun = false;
  const show = (screen, times, out, s) => {
    [...screen.children].forEach((d, i) => d.classList.toggle("lit", s >= times[i]));
    const end = times[times.length - 1]; out.textContent = (s >= end ? end : s).toFixed(s >= end ? 0 : 1) + " s";
  };
  function tick() {
    const s = (performance.now() - start) / 1000;
    show(oldScreen, OLD, oldOut, s); show(newScreen, NEW, newOut, s);
    if (s < OLD[3]) requestAnimationFrame(tick); else running = false;
  }
  const go = () => { start = performance.now(); if (!running) { running = true; requestAnimationFrame(tick); } };
  show(oldScreen, OLD, oldOut, 0); show(newScreen, NEW, newOut, 0);
  again.addEventListener("click", go);
  new IntersectionObserver((e) => { if (!begun && e[0].isIntersecting) { begun = true; go(); } }, { threshold: 0.45 }).observe(root);
}

/* Where a coloured section meets the white page, it rises into place in columns. Red gets there first, then green, then blue,
   then the section's own colour, and they finish as one straight edge. The scroll position drives it. */
export function edges() {
  const list = [];
  for (const field of document.querySelectorAll(".field")) for (const top of field.matches("footer") ? [true] : [true, false]) {
    const cv = document.createElement("canvas"); cv.className = "edge " + (top ? "up" : "down"); cv.setAttribute("aria-hidden", "true"); field.append(cv);
    list.push({ field, cv, top, seen: false, was: -1, color: getComputedStyle(field).backgroundColor });
  }
  const LIGHTS = ["#ff2b12", "#00d45a", "#2a4dff"], WAVE = 0.55, LAG = 0.11;
  function draw(e, p, id) {
    const W = e.field.clientWidth, room = parseFloat(getComputedStyle(e.field).marginTop) || 160, d = Math.min(2, devicePixelRatio || 1), H = Math.round(room * 0.84 * d) / d, n = Math.max(12, Math.round(W / Math.max(22, Math.min(44, W / 34))));
    if (e.cv.width !== Math.round(W * d) || e.cv.height !== Math.round(H * d)) { e.cv.width = Math.round(W * d); e.cv.height = Math.round(H * d); e.cv.style.height = H + "px"; }
    const g = e.cv.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.cv.width, e.cv.height); if (p <= 0) return;
    const w = e.cv.width, h = e.cv.height, t = p * (1 + WAVE + LAG * 3);
    for (let i = 0; i < n; i++) {
      const x = Math.round((i / n) * w), xe = Math.round(((i + 1) / n) * w), k = i / (n - 1);
      const late = 0.5 + 0.5 * Math.sin(k * 5.2 + id * 1.7 + 0.6) * (0.75 + 0.25 * Math.sin(k * 11 + id)); // one slow swell across the page
      for (let j = 0; j < 4; j++) {
        const q = Math.max(0, Math.min(1, t - late * WAVE - j * LAG)), rise = Math.round(h * q * q * (3 - 2 * q)); if (!rise) continue;
        g.fillStyle = j < 3 ? LIGHTS[j] : e.color; g.fillRect(x, e.top ? h - rise : 0, xe - x, rise);
      }
    }
  }
  let due = false;
  const update = () => {
    due = false;
    list.forEach((e, id) => {
      if (!e.seen) return;
      const b = e.field.getBoundingClientRect(), y = e.top ? b.top : b.bottom, v = innerHeight;
      // going down, a section's top edge fills in and its bottom edge drains away
      const p = still ? 1 : e.top ? Math.max(0, Math.min(1, (v * 1.02 - y) / (v * 0.62))) : 1 - 0.9 * Math.max(0, Math.min(1, (v * 0.94 - y) / (v * 0.8)));
      const key = p.toFixed(3) + "/" + b.width; if (key !== e.was) { e.was = key; draw(e, p, id); }
    });
  };
  const ask = () => { if (!due) { due = true; requestAnimationFrame(update); } };
  const io = new IntersectionObserver((es) => { for (const x of es) list.find((e) => e.cv === x.target).seen = x.isIntersecting; ask(); }, { rootMargin: "30% 0px" });
  list.forEach((e, id) => { draw(e, 0, id); io.observe(e.cv); });
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask);
}
