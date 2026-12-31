// The two demos in the Soiree section: searching a gallery, and scoring a shot.
// Every number comes from soiree/answers.json, which tools/build-soiree.py recorded from the models Soiree uses.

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

/* ---------- search: every photo stands at its similarity to the words, and the cutoff decides which ones show ---------- */
function search({ photos, search: { minSimilarity, belowBest, queries } }) {
  const plot = $("plot"), line = $("cutoff"), all = queries.flatMap((q) => q.similarities);
  const lo = Math.floor((Math.min(...all) - 0.005) * 50) / 50, hi = Math.ceil((Math.max(...all) + 0.005) * 50) / 50;
  const tiles = photos.map((p) => { const n = el("div", { className: "tile" }, pic(p)); plot.append(n); return n; });
  const say = $("say"), hint = say.textContent;
  let query = queries[0], begun = false, W = 0, H = 0, edge = 0, cell = 0, held = null;
  // Soiree's cutoff, as PhotoEmbeddingRepository.java draws it: a little below the closest match, and never under the least
  const cutoff = (q) => Math.max(minSimilarity, Math.max(...q.similarities) - belowBest);
  const x = (s) => edge + ((s - lo) / (hi - lo)) * (W - 2 * edge);

  // Where each photo goes: across by its similarity, exactly, and up until it's clear of its neighbours.
  function stack(s, cell) {
    const put = [], order = s.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
    for (const [v, i] of order) {
      let row = 0; const at = x(v);
      while (put.some((q) => q.row === row && Math.abs(q.at - at) < cell)) row++;
      put.push({ i, at, row });
    }
    return put;
  }
  // The photos are as big as this search leaves room for.
  function pile(s) {
    for (cell = Math.min(120, W / 5); ; cell -= 2) { const put = stack(s, cell); if (cell <= 12 || (Math.max(...put.map((p) => p.row)) + 1) * cell <= H) return put; }
  }
  function size() {
    W = plot.clientWidth; H = plot.clientHeight;
    edge = W > 700 ? 48 : 20; $("axis").style.setProperty("--edge", edge + "px");
    $("ticks").replaceChildren(...Array.from({ length: Math.round((hi - lo) / 0.05) + 1 }, (_, i) => Math.ceil(lo * 20 - 1e-6) / 20 + i / 20).filter((v) => v <= hi + 1e-6).map((v) => { const n = el("span", { textContent: v.toFixed(2) }); n.style.left = x(v) + "px"; return n; }));
    draw();
  }
  function draw() {
    const s = query.similarities, min = +line.value, shown = s.map((v, i) => [v, i]).filter(([v]) => v >= min).sort((a, b) => b[0] - a[0]);
    const put = pile(s);
    if (begun) for (const { i, at, row } of put) tiles[i].style.transform = `translate(${(at - cell / 2).toFixed(1)}px,${(-row * cell).toFixed(1)}px)`;
    else { // before the first search: just a gallery, in the order it was shot
      const across = W > 700 ? 14 : 7; cell = W / across;
      tiles.forEach((t, i) => { t.style.transform = `translate(${(i % across) * cell}px,${(Math.floor(i / across) - Math.ceil(tiles.length / across) + 1) * cell}px)`; });
    }
    plot.style.setProperty("--cell", cell + "px");
    tiles.forEach((t, i) => t.classList.toggle("lit", !begun || s[i] >= min));
    plot.style.setProperty("--x", x(min) + "px"); plot.classList.toggle("on", begun);
    $("cut-at").textContent = min.toFixed(4);
    $("found").textContent = shown.length ? `${shown.length} of ${photos.length} photos match` : "No photos match";
    $("results").replaceChildren(...shown.slice(0, 6).map(([v, i], n) => { const li = el("li", {}, pic(photos[i], photos[i].alt), el("span", { textContent: v.toFixed(4) })); li.style.gridColumn = n + 1; return li; }));
  }
  const cut = (at) => { line.value = at.toFixed(4); begun = true; draw(); }; // four decimals, like the similarities
  const point = (i) => { held = i; tiles.forEach((t, k) => t.classList.toggle("held", k === i)); say.textContent = i == null ? hint : `${query.similarities[i].toFixed(4)}  ${photos[i].alt}`; };
  const under = (e) => { const t = e.target.closest(".tile"), i = t ? tiles.indexOf(t) : null; if (i !== held) point(i); };
  plot.addEventListener("pointermove", under); plot.addEventListener("pointerdown", under); plot.addEventListener("pointerleave", () => point(null));

  $("asks").append(...queries.map((q, i) => {
    const box = el("input", { type: "radio", name: "ask", checked: !i, onchange: () => { query = q; point(null); cut(cutoff(q)); } });
    return el("label", { className: "ask" }, box, el("span", { textContent: q.text }));
  }));
  // Any step, so the line can stand exactly on a search's cutoff. The keys are handled here because Firefox would move it by 1, the whole axis.
  Object.assign(line, { min: lo, max: hi, step: "any", value: cutoff(query).toFixed(4) }); line.oninput = () => cut(+line.value);
  line.onkeydown = (e) => { const by = { ArrowLeft: -0.01, ArrowDown: -0.01, ArrowRight: 0.01, ArrowUp: 0.01, PageDown: -0.05, PageUp: 0.05 }[e.key]; if (by && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); cut(+line.value + by); } };
  new ResizeObserver(size).observe(plot); size();
  whenSeen(plot, () => setTimeout(() => { if (!begun) { begun = true; draw(); } }, 700));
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
  const rows = Object.fromEntries(Object.keys(WEIGHTS).map((k) => {
    const bars = [0, 1, 2, 3, 4].map(() => el("i")), out = el("output"), means = el("p", { className: "small" });
    $("rubrics").append(el("div", { className: "rubric " + k }, el("h4", { textContent: k[0].toUpperCase() + k.slice(1) }), el("div", { className: "levels", ariaHidden: "true" }, ...bars), out, means));
    return [k, { bars, out, means }];
  }));

  function draw() {
    const b = +blurry.value, l = +dark.value, a = spoiled[name][b][l], p = byName(name), q = quality(a);
    // the same blur and dimming the recorded copies had: the radius is a share of the photo's longest side
    img.style.filter = `blur(${(blur[b] * Math.max(img.clientWidth, img.clientHeight)).toFixed(2)}px) brightness(${light[l]})`;
    for (const [k, { bars, out, means }] of Object.entries(rows)) {
      const { score, levels } = a[k]; bars.forEach((n, i) => n.style.setProperty("--p", levels[i]));
      out.textContent = score.toFixed(1); means.textContent = rubrics[k][levels.indexOf(Math.max(...levels))];
      $("sum-" + k).style.width = (100 * WEIGHTS[k] * (score / 4) * (1 - a.junk)).toFixed(2) + "%";
    }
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
