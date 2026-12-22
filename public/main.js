// Ties the page together: scroll position is time, and time drives the film, the clock and the captions.

import { createFilm, LENGTH, clamp, seg, smooth } from "./film.js";
import { cities, byCode, nation, drawMap } from "./places.js";
import { trip, measure, readTimings, goTo, cacheFrom, clockAt, ms, ago, speed, placeName, country, postQuantum, askedOrigin, SITE } from "./trip.js";
import { createSound } from "./sound.js";
import { chase, wait, edges } from "./demos.js";

const $ = (id) => document.getElementById(id);
const root = document.documentElement, stage = $("stage"), film = $("film"), canvas = $("cv");
let calm = matchMedia("(prefers-reduced-motion: reduce)").matches; // stills in place of the film
const PLAY_SECONDS = 46;
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/* ---------- words ---------- */
const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const network = () => trip.network && trip.network.replace(/,?\s+(inc|llc|ltd|limited|corp|corporation|co|plc|gmbh|ag|sa|bv|s\.a|b\.v)\.?$/i, "").replace(/\.+$/, "");

function cacheStory() {
  // The Worker serves this page out of Cloudflare's own storage, unless SITE.server says there is a server behind it.
  const c = trip.cache, own = SITE.server, server = own ? "my own server" + (own.city ? ` in ${own.city}` : "") : "its storage", ask = own ? "asked" : "fetched it from", took = trip.origin != null ? ` That took ${ms(trip.origin)}.` : "";
  switch (c && c.state) {
    case "hit": return ["It already had a copy.", `The page came straight from Cloudflare's cache${c.age != null ? `, saved ${ago(c.age)} before you asked` : ""}.`];
    case "origin": return [own ? "It had to go and ask." : "It had to go and look.", `This page wasn't in the cache, so Cloudflare ${ask} ${server}.${took}`];
    case "filled": return ["You're the first in a while.", `This page wasn't in the cache, so Cloudflare ${ask} ${server} and kept a copy for the next visitor.${took}`];
    case "expired": return ["Its copy was out of date.", `So Cloudflare fetched a fresh one from ${server}.${took}`];
    case "reval": return ["It checked its copy first.", `Cloudflare checked with ${server} whether this page had changed. It hadn't.${took}`];
    case "pass": return [own ? "It passed your request on." : "It went and got the page.", `Cloudflare doesn't cache this page, so it ${ask} ${server}.${took}`];
  }
  return ["A server found this page.", ""];
}

// When each caption shows (from, to), and what it says at that point in the film.
const CAPTIONS = [
  [1.14, 1.8, () => ["You asked for this page.", "Look closely at the white. It's made of red, green and blue lights too small to tell apart."]],
  [2.02, 3.34, (u) => ["Your computer got to work.", u < 2.7
    ? trip.dns >= 1 ? `First it had to find my server's address. That took ${ms(trip.dns)}.` : "It already knew my server's address, so it skipped the lookup."
    : (trip.connect + trip.tls >= 1 ? `Then it opened an encrypted connection, in ${ms(trip.connect + trip.tls)}.` : "The encrypted connection was already open, so it reused it.") + (postQuantum() ? " The keys were agreed with post-quantum cryptography." : "")]],
  [3.62, 4.62, (u) => ["Then it became light.", u < 4.1
    ? "Infrared, in a core of glass thinner than a hair, covering about 200 km every millisecond."
    : (network() ? `It left over the network of ${network()}. ` : "") + "The flashes drawn here spell GET, the first word your browser says."]],
  [4.86, 5.46, () => [`${cities.length} cities could answer.`, "Each light is a city where Cloudflare has a data center."]],
  [5.52, 6.16, () => trip.sample ? [`${up(placeName())} stands in.`, "This copy of the page isn't being served by Cloudflare, so no data center answered. On the real site, the one that did lights up here."] : [`${up(placeName())} did.`, (trip.place ? `That's Cloudflare's ${trip.code} data center${country() ? `, in ${country()}` : ""}. ` : "It isn't on Cloudflare's public list yet, so it has no place on the map. ") + (trip.rtt != null ? `There and back takes ${ms(trip.rtt)}.` : "")]],
  [6.42, 7.5, (u) => { const [h, s] = cacheStory(); return [h, s && (u < 7.12 || !askedOrigin()) && u < 7.2 ? s : `The first byte came back ${ms(trip.wait)} after your browser asked${trip.proto ? `, over ${trip.proto}` : ""}.`]; }],
  [7.8, 8.42, () => ["The page came back.", "Same glass, other direction. These flashes spell Hi, I'm Daniel."]],
  [8.76, 9.22, () => ["And your screen lit up.", "Blue, then green, then red. Together they make white."]],
];
const CHAPTERS = [
  ["Your screen", 0.5, 1.8, "currentColor", 1.35], ["Your computer", 1.8, 3.5, "var(--red)", 2.5], ["The glass fiber", 3.5, 4.75, "var(--red)", 3.75], ["The data center", 4.75, 6.3, "var(--red)", 5.0],
  ["The server", 6.3, 7.64, "var(--green)", 6.55], ["The way back", 7.64, 8.7, "var(--sky)", 7.9], ["Your screen again", 8.7, 9.7, "currentColor", 8.92],
];

/* ---------- the parts of the page that show this visit's numbers ---------- */
function fill() {
  $("took").textContent = `This page took ${ms(trip.light)} to reach you.` + (root.classList.contains("live") ? " Scroll to go back through all of it, slowly." : "");
  $("total").firstElementChild.textContent = ms(trip.light);
  $("where").textContent = trip.sample ? `This copy isn't being served by Cloudflare, so ${placeName()} stands in for a real data center. The timings are real.` : `${up(placeName())} answered${country() ? `, in ${country()}` : ""}, and the first light reached your screen ${ms(trip.light)} after you asked.`;
  const color = { out: "var(--red)", wait: "var(--green)", back: "var(--blue)", light: "var(--ink)" }, T = Math.max(1, trip.light);
  $("wf").replaceChildren(...(trip.steps || []).map(([name, a, b, kind], n) => {
    const bar = el("b"); bar.style.cssText = `--c:${color[kind]};--n:${n};left:${(100 * clamp(a / T)).toFixed(2)}%;width:${(100 * clamp((b - a) / T)).toFixed(2)}%`;
    const track = el("s", {}, bar); track.setAttribute("aria-hidden", "true");
    return el("li", {}, el("span", { textContent: name }), track, el("em", { textContent: b - a < 1 ? "<1 ms" : ms(b - a) }));
  }));
  const cached = { hit: "Already saved nearby", origin: SITE.server ? "Fetched from my server" : "Fetched from storage", filled: "Fetched, then saved nearby", expired: "Saved copy refreshed", reval: "Saved copy checked", pass: "Not cached" };
  const rows = [["Data center" + (trip.sample ? " (stand-in)" : ""), trip.place ? `${trip.place.city}, ${nation(trip.place.cc)}` : trip.code], ["There and back" + (trip.sample ? " (stand-in)" : ""), ms(trip.rtt)]];
  if (trip.network) rows.push(["Your network", trip.network]);
  if (trip.proto) rows.push(["Protocol", trip.proto]);
  if (postQuantum()) rows.push(["Encryption", "Post-quantum keys"]);
  if (trip.cache) rows.push(["Cloudflare's cache", cached[trip.cache.state] + (trip.cache.state === "hit" && trip.cache.age != null ? `, ${ago(trip.cache.age)} old` : "")]);
  if (trip.rate) rows.push(["Speed Cloudflare saw", "about " + speed(trip.rate)]);
  if (trip.edge != null) rows.push(["Time inside Cloudflare", ms(trip.edge)]);
  if (trip.origin != null && askedOrigin()) rows.push([SITE.server ? "Time at my server" : "Time fetching the page", ms(trip.origin)]);
  if (trip.ready) rows.push(["Everything loaded", ms(trip.ready)]);
  $("facts").replaceChildren(...rows.map(([k, v]) => el("div", {}, el("dt", { textContent: k }), el("dd", { textContent: v }))));
  $("pick").hidden = !trip.sample;
  $("late").textContent = lateBy() === Math.round(trip.light) ? `${ms(trip.light)} later, like this page` : `${lateBy()} ms later`;
  $("pin").textContent = trip.place ? trip.place.city : "";
  const said = CAPTIONS.map(([a, b, f]) => [...new Set([...f(a), ...f(b)])].filter(Boolean).join(" "));
  $("steps").replaceChildren(...said.map((s) => el("li", { textContent: s })));
}
// The blue light trails by this page's own trip when that is short enough to watch, or by 100 ms.
const lateBy = () => (trip.light >= 60 && trip.light <= 1500 ? Math.round(trip.light) : 100);

/* ---------- the letters, handed to the film as a picture ---------- */
let page = { w: 1, h: 1, d: 1 };
function letters(node, which) {
  const cv = document.createElement("canvas"); cv.width = page.w; cv.height = page.h;
  const g = cv.getContext("2d", { willReadFrequently: true }), box = stage.getBoundingClientRect(), cs = getComputedStyle(node), d = page.d;
  g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
  const px = parseFloat(cs.fontSize) * d; g.font = `${cs.fontWeight} ${px}px ${cs.fontFamily}`;
  const up1 = g.measureText("H").fontBoundingBoxAscent, down = g.measureText("H").fontBoundingBoxDescent, r = document.createRange();
  let dot = null;
  for (const span of node.children) {
    const t = span.firstChild;
    for (let i = 0; i < t.length; i++) {
      r.setStart(t, i); r.setEnd(t, i + 1);
      const b = r.getBoundingClientRect(), x = (b.left - box.left) * d, y = (b.top - box.top) * d + (b.height * d - (up1 + down)) / 2 + up1;
      g.fillText(t.data[i], x, y);
      if (which === "name" && t.data[i] === "i" && !dot) dot = [Math.round(x + (g.measureText("i").width) / 2), Math.max(0, Math.floor(y - px)), Math.ceil(px)];
    }
  }
  if (dot) { // the dot of the i: the first solid run down the middle of the letter
    const col = g.getImageData(dot[0], dot[1], 1, Math.min(dot[2], cv.height - dot[1])).data; let a = 0;
    while (a * 4 < col.length && col[a * 4] < 128) a++;
    let b = a; while (b * 4 < col.length && col[b * 4] >= 128) b++;
    movie.setDot(dot[0], dot[1] + (a + b) / 2, Math.max(4, (b - a) / 2));
  }
  if (which === "time") edge = findEdge(g, cv, node.getBoundingClientRect(), box, d);
  movie.setText(which, cv);
}
// Where the way back lands: the edge of a digit nearest the middle, so there is lit and unlit screen on either side.
let edge = null;
function findEdge(g, cv, b, box, d) {
  const x0 = Math.max(0, Math.round((b.left - box.left) * d)), y0 = Math.max(0, Math.round((b.top - box.top) * d)), w = Math.min(cv.width - x0, Math.round(b.width * d)), h = Math.min(cv.height - y0, Math.round(b.height * d));
  if (w < 20 || h < 20) return null;
  const px = g.getImageData(x0, y0, w, h).data, ink = (x, y) => px[(y * w + x) * 4], gap = Math.max(4, Math.round(h * 0.03)), cx = w * 0.5, cy = h * 0.42;
  let best = null, far = Infinity;
  for (let y = gap; y < h - gap; y += 2) for (let x = gap; x < w - gap; x++) {
    if (ink(x, y) > 127 || ink(x - 1, y) <= 127 || ink(x - gap, y + gap) < 250 || ink(x + gap, y - gap) > 5) continue;
    const q = Math.hypot(x - cx, y - cy); if (q < far) { far = q; best = [x0 + x, y0 + y]; }
  }
  return best;
}
function fitTotal() {
  const n = $("total"), s = n.firstElementChild, TIGHT = 0.045, room = stage.clientWidth - 2 * parseFloat(getComputedStyle(n).paddingLeft);
  n.style.fontSize = "100px"; const w = s.getBoundingClientRect().width + 100 * TIGHT; // the last letter's tightening is not ink
  n.style.fontSize = Math.min((100 * room) / w, stage.clientHeight * 0.52) + "px";
}

/* ---------- the film ---------- */
let movie = null, sound = null;
let u = 0, target = 0, last = 0, rate = 0, playing = false, scale = 1, slow = 0, crawl = 0, awake = false, inView = true, lettersReady = false;
const loupe = { x: 0, y: 0, r: 0, on: 0, tx: 0, ty: 0, until: 0 };

const top0 = () => film.offsetTop, span = () => film.offsetHeight - stage.offsetHeight;
const scrollFor = (v) => top0() + (v / LENGTH) * span();
function readScroll() { target = clamp((scrollY - top0()) / span()) * LENGTH; }

function size(sharp) {
  const d = Math.min(devicePixelRatio || 1, 3), w = stage.clientWidth, h = stage.clientHeight;
  page = { w: Math.min(4096, Math.round(w * d)), h: Math.min(4096, Math.round(h * d)), d };
  const k = sharp ? d : Math.min(d, 1.5) * scale;
  movie.resize(w * k, h * k, page.w, page.h);
}
function relay() { // sizes or fonts changed
  if (!movie || calm) return;
  size(isSharp()); fitTotal(); letters($("name"), "name"); letters($("total"), "time"); lettersReady = true;
}
const isSharp = () => u < 0.36 || u > 9.72;

function overlays(now) {
  stage.classList.toggle("light", u < 1.12 || u > 9.24); // on the white page, words show as its negative
  const heroOut = seg(u, 0.12, 0.4), foot = $("foot");
  foot.style.opacity = 1 - heroOut; foot.style.transform = `translateY(${-24 * heroOut}px)`; foot.classList.toggle("away", heroOut >= 1);
  $("name").classList.toggle("away", u > 9.5); // the total takes its place
  const fin = seg(u, 9.62, 9.82); $("end").style.opacity = fin; $("end").classList.toggle("away", fin <= 0);
  // caption
  const c = CAPTIONS.find(([a, b]) => u >= a && u <= b), cap = $("cap");
  if (c) {
    const [h, s] = c[2](u);
    if ($("big").textContent !== h) $("big").textContent = h;
    if ($("sub").textContent !== s) $("sub").textContent = s;
  }
  cap.classList.toggle("on", !!c);
  // clock
  const clock = $("clock"), v = clockAt(u), text = v.toFixed(trip.light < 1000 ? 1 : 0); clock.classList.toggle("on", u > 0.62 && u < 9.4);
  if (clock.dataset.v !== text) { clock.dataset.v = text; clock.innerHTML = [...text].map((d) => `<i${d === "." ? ' class="pt"' : ""}>${d}</i>`).join("") + "<small>ms</small>"; }
  // timeline
  $("line").classList.toggle("on", u > 0.5 && u < 9.5);
  CHAPTERS.forEach(([, a, b], i) => { const n = $("line").children[i]; n.style.setProperty("--p", seg(u, a, b).toFixed(3)); if (u >= a && u < b) n.setAttribute("aria-current", "step"); else n.removeAttribute("aria-current"); });
  // the city's name beside its light
  const pin = $("pin"), show = trip.place && u > 5.56 && u < 6.06; pin.classList.toggle("on", !!show);
  if (show) { const p = movie.goalOnScreen(u), w = stage.clientWidth, h = stage.clientHeight; pin.style.transform = `translate(${Math.min(w - pin.offsetWidth - 16, p.x * w + 26).toFixed(1)}px,${(p.y * h - 16).toFixed(1)}px)`; }
}

function glass(now, dt) {
  // The loupe rests over the name, drifting, until a pointer takes hold of it.
  const w = stage.clientWidth, h = stage.clientHeight, d = page.d, atEnd = u > 9.7, box = (atEnd ? $("total") : $("name")).getBoundingClientRect(), s0 = stage.getBoundingClientRect();
  loupe.r = clamp(Math.min(w, h) * 0.16, 60, 150);
  if (now > loupe.until) {
    const s = now / 1000; loupe.tx = box.left - s0.left + box.width * (atEnd ? 0.42 : 0.5) + Math.min(box.width * 0.36, w * 0.36) * Math.sin(s * 0.33 + (atEnd ? 1 : 0.4)); loupe.ty = box.top - s0.top + box.height * 0.52 + box.height * 0.24 * Math.sin(s * 0.71);
    if (w <= 860 && !atEnd) loupe.tx = w * (0.55 + 0.28 * Math.sin(s * 0.41));
  }
  if (!loupe.born) { loupe.born = now + 1100; loupe.x = w + loupe.r * 1.3; loupe.y = h * 0.7; } // the name gets a moment to be read first
  const waiting = now < loupe.born && now > loupe.until;
  const k = waiting ? 0 : 1 - Math.exp(-dt * (now > loupe.until ? 2.2 : 16)); loupe.x += (loupe.tx - loupe.x) * k; loupe.y += (loupe.ty - loupe.y) * k;
  const on = Math.max(1 - seg(u, 0.05, 0.3), seg(u, 9.82, 9.95)); loupe.on += (on - loupe.on) * (1 - Math.exp(-dt * 9));
  const grow = smooth(clamp(loupe.on));
  return grow > 0.01 ? [loupe.x * d, loupe.y * d, loupe.r * d * grow, grow] : [0, 0, 1, 0];
}

function loop(now) {
  if (!awake) return;
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016), gap = last ? now - last : 16; last = now;
  if (playing) {
    const y = scrollY + (span() / PLAY_SECONDS) * dt * playPace(u);
    if (y >= scrollFor(LENGTH)) { scrollTo({ top: scrollFor(LENGTH), behavior: "instant" }); play(false); } else { playY = Math.max(playY, scrollY - 2) + (y - scrollY); scrollTo({ top: playY, behavior: "instant" }); }
  }
  readScroll();
  const before = u; u += (target - u) * (1 - Math.exp(-dt * (playing ? 14 : 7.5)));
  if (Math.abs(target - u) < 0.0004) u = target;
  rate += (Math.abs(u - before) / Math.max(dt, 0.001) - rate) * 0.18;
  // keep it smooth: draw fewer pixels on slower machines
  if (gap < 600) { // a longer pause is a sleeping tab, not a slow frame
    if (gap > 24 && !isSharp()) { slow += gap > 45 ? 2.5 : 1; if (slow > 14 && scale > 0.42) { scale *= gap > 45 ? 0.7 : 0.82; slow = 0; } } else if (gap < 18) slow = Math.max(0, slow - 0.5);
    crawl = gap > 90 ? crawl + 1 : Math.max(0, crawl - 1);
    if (crawl > 24 && (scale <= 0.42 || isSharp())) return giveUp();
  }
  size(isSharp());
  const drawn = lettersReady && movie.frame(u, now / 1000, { loupe: glass(now, dt), speed: rate, land: landing() });
  if (drawn && !root.classList.contains("drawn")) root.classList.add("drawn");
  overlays(now);
  if (sound) sound.update(u, rate, inView && u < 9.99);
  requestAnimationFrame(loop);
}
function landing() { if (edge) return edge; const b = $("total").getBoundingClientRect(), s = stage.getBoundingClientRect(); return [Math.round((b.left - s.left + b.width * 0.5) * page.d), Math.round((b.top - s.top + b.height * 0.42) * page.d)]; }

function wake() { const on = inView && !document.hidden && !calm && movie; if (on && !awake) { awake = true; last = 0; requestAnimationFrame(loop); } else if (!on) { awake = false; if (sound) sound.update(u, 0, false); } }

/* play: the page scrolls itself, at a pace that lingers where there is most to see */
let playY = 0;
const playPace = (v) => (v < 1.1 ? 1.5 : v < 1.8 ? 0.72 : v > 9.3 ? 1.1 : 1);
function play(on) {
  if (on && target >= LENGTH - 0.05) { scrollTo({ top: scrollFor(0), behavior: "instant" }); u = target = 0; }
  playing = on; playY = scrollY; $("play").textContent = on ? "Pause" : "Play the trip";
}
function go(v) { play(false); scrollTo({ top: scrollFor(v), behavior: "instant" }); }

function buildLine() {
  $("line").replaceChildren(...CHAPTERS.map(([name, a, b, c, at]) => { const n = el("button", { type: "button", title: name, onclick: () => go(at) }); n.setAttribute("aria-label", "Go to: " + name); n.style.setProperty("--w", (b - a).toFixed(2)); n.style.setProperty("--c", c); return n; }));
}

/* ---------- without the film: the total comes after the story, in the page's own flow ---------- */
function settle(mode) {
  root.classList.add(mode); $("end").classList.remove("away"); film.append($("end"));
  fitTotal(); if (document.fonts) document.fonts.ready.then(fitTotal); if (!settle.on) addEventListener("resize", settle.on = fitTotal);
}

// Even the smallest picture is too slow here: show the stills, and keep the reader where they were.
async function giveUp() {
  awake = false; calm = true; play(false); if (sound) sound.update(u, 0, false);
  await keepPlace(async () => { unfilm(); await storyboard(); });
}
// The film takes eleven screens; without it the page is shorter. Whoever was reading further down stays there.
async function keepPlace(change) {
  const inFilm = scrollY < top0() + span() + 2, below = scrollY - film.offsetHeight;
  await change();
  scrollTo({ top: inFilm ? 0 : film.offsetHeight + below, behavior: "instant" });
}
function unfilm() {
  root.classList.remove("live", "drawn"); stage.classList.remove("light");
  for (const n of [$("foot"), $("name"), $("end")]) { n.classList.remove("away"); n.style.opacity = ""; n.style.transform = ""; }
}

/* ---------- reduced motion: the same shot, as stills ---------- */
async function storyboard() {
  settle("stills"); fill();
  const w = Math.min(1100, stage.clientWidth), h = Math.round(w / 1.6), d = Math.min(1.5, devicePixelRatio || 1);
  page = { w: stage.clientWidth, h: stage.clientHeight, d: 1 }; letters($("name"), "name");
  while (!movie.ready() && !movie.gl.isContextLost()) await new Promise((r) => setTimeout(r, 60));
  movie.resize(w * d, h * d, page.w, page.h);
  const at = [1.52, 2.62, 4.55, 5.2, 5.86, 7.22, 8.45, 9.0];
  $("story").replaceChildren(...at.map((v, i) => {
    const cv = el("canvas", { width: movie.size[0], height: movie.size[1] }); cv.setAttribute("aria-hidden", "true");
    movie.frame(v, 3, { scrim: 0, land: [page.w / 2, page.h / 2] }); cv.getContext("2d").drawImage(canvas, 0, 0);
    const c = CAPTIONS[i], [head, line] = c[2]((c[0] + c[1]) / 2);
    return el("figure", {}, cv, el("figcaption", {}, el("b", { textContent: head }), el("span", { textContent: line })));
  }));
  $("steps").replaceChildren();
}

/* ---------- entrances ---------- */
function entrances() {
  const list = [...document.querySelectorAll(".rise,.cells,.wf")];
  if (calm || !("IntersectionObserver" in window)) return;
  root.classList.add("enter");
  const io = new IntersectionObserver((es) => {
    let i = 0;
    for (const e of es) if (e.isIntersecting) { e.target.style.setProperty("--i", i++); e.target.classList.add("in"); io.unobserve(e.target); }
  }, { rootMargin: "0px 0px -9% 0px" });
  // anything already above the fold line when the page opens (a deep link) shows at once
  list.forEach((n) => io.observe(n));
}

/* ---------- start ---------- */
// Resolves once the browser has shown the page (or soon after, in a tab that opened in the background).
const painted = () => new Promise((done) => {
  setTimeout(done, 1500);
  if (performance.getEntriesByName("first-contentful-paint").length) return done();
  try { new PerformanceObserver((l) => l.getEntriesByName("first-contentful-paint").length && done()).observe({ type: "paint", buffered: true }); } catch (e) { requestAnimationFrame(() => setTimeout(done, 0)); }
});
function setGoal() { if (movie) movie.setGoal(trip.place ? trip.place.la : null, trip.place ? trip.place.lo : null); }

async function start() {
  const COLORS = ["var(--red)", "var(--green)", "var(--blue)"];
  $("prs").replaceChildren(...Array.from({ length: 13 }, (_, i) => { const a = el("a"); a.style.cssText = `--c:${COLORS[i % 3]};--n:${i}`; return a; }));
  $("mail").replaceChildren(...[..."daniel@serpa.dev"].map((c) => el("i", { textContent: c })));
  // Lay the page out as it will be, let it appear, and only then start the film: starting it is the slow part.
  const hopeful = "WebGL2RenderingContext" in window && !calm;
  if (hopeful) {
    root.classList.add("live"); stage.classList.add("light"); buildLine();
    if (location.hash.length > 1) { const n = document.getElementById(location.hash.slice(1)); if (n && n !== film) n.scrollIntoView({ behavior: "instant" }); }
  }
  await painted();
  readTimings(); goTo("YYZ"); if (trip.rtt == null) trip.rtt = 12;
  entrances();
  chase($("pad"), lateBy); wait($("waits"), $("again")); edges();

  try { movie = createFilm(canvas); } catch (e) { movie = null; }
  if (movie && movie.soft) calm = true;
  if (hopeful && (!movie || calm)) keepPlace(() => { unfilm(); if (!movie) settle("plain"); });
  else if (!movie) settle("plain");
  fill(); if (!movie) fitTotal();
  if (movie && !calm) {
    movie.setCities(cities); setGoal(); readScroll(); u = target; relay();
    new ResizeObserver(relay).observe(stage);
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; wake(); }).observe(stage);
    document.addEventListener("visibilitychange", wake);
    const point = (e) => { const b = stage.getBoundingClientRect(); loupe.tx = e.clientX - b.left; loupe.ty = e.clientY - b.top; loupe.until = performance.now() + (e.pointerType === "touch" ? 900 : 6000); };
    stage.addEventListener("pointermove", point, { passive: true }); stage.addEventListener("pointerdown", point, { passive: true });
    for (const t of ["wheel", "touchstart"]) addEventListener(t, () => playing && play(false), { passive: true });
    addEventListener("keydown", (e) => { if (playing && ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Escape"].includes(e.key) && e.target !== $("play")) { if (e.key === " ") e.preventDefault(); play(false); } });
    $("play").onclick = () => play(!playing); $("rewatch").onclick = () => { scrollTo({ top: scrollFor(0), behavior: "instant" }); u = target = 0; play(true); };
    $("sound").onclick = async () => { try { if (!sound) sound = createSound(); const on = await sound.toggle(); $("sound").textContent = on ? "Sound: on" : "Sound: off"; $("sound").setAttribute("aria-pressed", String(on)); } catch (e) { $("sound").hidden = true; } };
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); awake = false; play(false); movie = null; keepPlace(() => { unfilm(); settle("plain"); fill(); }); });
    wake();
    if (document.fonts) { document.fonts.ready.then(relay); document.fonts.addEventListener("loadingdone", relay); }
    // the other scenes compile in the background, after the first screen is up
    setTimeout(() => movie && movie.warm(), 60);
  }

  const wanted = movie ? fetch("world.json").then((r) => r.json()).then((j) => drawMap(j, calm || innerWidth < 860 ? 2048 : 4096)).then((m) => movie && movie.setMap(m)).catch(() => {}) : null;
  await measure();
  if (document.readyState !== "complete") await new Promise((r) => addEventListener("load", () => setTimeout(r, 0), { once: true }));
  readTimings(); fill(); setGoal(); relay_(); if (!movie) fitTotal();
  $("sel").replaceChildren(...[...cities].sort((a, b) => a.city.localeCompare(b.city)).map((c) => el("option", { value: c.code, textContent: `${c.city}, ${nation(c.cc)}`, selected: c.code === trip.code })));
  $("sel").onchange = (e) => { goTo(e.target.value); fill(); setGoal(); if (root.classList.contains("live")) go(4.9); else if (calm && movie) storyboard(); };
  if (movie && calm) { movie.setCities(cities); setGoal(); movie.warm(); await wanted; await storyboard(); }
}
function relay_() { if (root.classList.contains("live")) relay(); }

// For looking at the page's states by hand, for example: trace.pretend("NRT", 48, { cache: "MISS", origin: 120 })
window.trace = {
  state: () => ({ ...trip, u, scale }),
  go: (v) => { go(v); u = target = v; },
  pretend(code, rtt, x = {}) { Object.assign(trip, { sample: false, rtt, kex: x.kex || null, network: x.network || null, rate: x.rate || null, edge: x.edge ?? null, origin: x.origin ?? null, cache: x.cache ? cacheFrom(x.cache, x.age ?? null, x.src || "load", 0) : null }, x.trip || {}); goTo(code); fill(); setGoal(); relay_(); },
};
start();
