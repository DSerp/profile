// What this one visit was really like: the browser's own timings, plus what Cloudflare reports.
//
// Everything read here is about this visit, and this code stores nothing and sends nothing.
//   From Cloudflare's trace: only the data center code (colo=) and key exchange (kex=) lines.
//     The IP address and location in it are ignored.
//   From this page's own headers: the cache status and age.
//   From the Worker (worker/index.js): the network name and Cloudflare's connection figures.
//   Roughly where the visit came from, only to choose where the trip on the film's globe starts: Cloudflare's
//   estimate through the Worker, or else the browser's time zone. It is drawn, never written out.

import { byCode, nationOf } from "./places.js";
import { zonePlace } from "./zones.js";
import { AT, LANDS } from "./film.js";

/* ---------- set by the site owner ---------- */
export const SITE = {
  // Where the site's own server is, if Cloudflare has to ask one for the page. For example:
  // { city: "Ashburn, Virginia" }. Leave null when the Worker serves the page.
  server: null,
  // The Worker answers here.
  edge: "/edge-info",
  // Starts the trip on the globe near the visitor. false shows only the data center.
  startNearVisitor: true,
};
// Where the trip on the globe starts. Keep this out of the page's text: a point on a globe is fine, a written location isn't.
let start;
export function startingPoint() {
  if (!SITE.startNearVisitor) return null;
  if (trip.near) return trip.near;
  if (start === undefined) try { start = zonePlace(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch (e) { start = null; }
  return start;
}

const SAMPLE_CITY = "YYZ", SAMPLE_RTT = 12;

export const trip = {
  sample: true, code: null, place: null,
  asked: 0, firstByte: 0, lastByte: 0, light: 0, // moments, in ms after the visitor asked for the page
  dns: null, connect: null, tls: null, wait: null, ready: null, proto: "", steps: null,
  rtt: null, rttFrom: null, rate: null, kex: null, network: null, cache: null, edge: null, origin: null, near: null,
};

/* ---------- words for numbers ---------- */
export const ms = (x) => (x == null || isNaN(x) ? "unknown" : x < 1 ? "under 1 ms" : Math.round(x).toLocaleString("en") + " ms");
export const ago = (s) => {
  const [n, unit] = s < 90 ? [Math.max(1, Math.round(s)), "second"] : s < 5400 ? [Math.round(s / 60), "minute"] : s < 129600 ? [Math.round(s / 3600), "hour"] : [Math.round(s / 86400), "day"];
  return n + " " + unit + (n === 1 ? "" : "s");
};
export const speed = (bytes) => { const m = (bytes * 8) / 1e6; return m < 1 ? Math.max(1, Math.round(m * 1000)) + " kbit/s" : (m >= 10 ? Math.round(m).toLocaleString("en") : m.toFixed(1)) + " Mbit/s"; };
export const placeName = () => (trip.place ? trip.place.city : "data center " + trip.code);
export const country = () => (trip.place ? nationOf(trip.place) : "");
// Only this exact group is the hybrid post-quantum key exchange Cloudflare documents.
export const postQuantum = () => trip.kex === "X25519MLKEM768";
// True when Cloudflare had to fetch the page before it could answer.
export const askedOrigin = () => !!trip.cache && trip.cache.state !== "hit" && trip.cache.state !== "kept";

export function cacheFrom(status, age, src, since) {
  const st = String(status || "").trim().toUpperCase();
  const plain = { DYNAMIC: "pass", BYPASS: "pass", MISS: "origin", EXPIRED: "expired", REVALIDATED: "reval" }[st];
  if (plain) return { st, src, state: plain };
  if (st === "HIT" || st === "STALE" || st === "UPDATING") {
    if (src === "load") return { st, src, state: "hit", age: null };
    // A second request can only vouch for this visit if its copy is older than the visit itself.
    // A younger copy means this visit is the one that put it there. With no age, all it shows is that there's a copy now.
    if (age == null) return { st, src, state: "kept" };
    return age >= since + 1 ? { st, src, state: "hit", age: age - since } : { st, src, state: "filled" };
  }
  return null;
}

/* ---------- the browser's own record ---------- */
export function readTimings() {
  const n = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  if (!n) return;
  const start = n.activationStart || 0, at = (x) => Math.max(0, x - start), tls = n.secureConnectionStart > 0 ? n.secureConnectionStart : 0;
  trip.dns = Math.max(0, n.domainLookupEnd - n.domainLookupStart);
  trip.connect = Math.max(0, (tls || n.connectEnd) - n.connectStart);
  trip.tls = tls ? Math.max(0, n.connectEnd - tls) : 0;
  trip.wait = Math.max(0, n.responseStart - n.requestStart);
  trip.asked = at(n.requestStart); trip.firstByte = at(n.responseStart); trip.lastByte = at(n.responseEnd || n.responseStart);
  const done = n.loadEventEnd || n.domContentLoadedEventEnd;
  trip.ready = done > 0 ? at(done) : null;
  // The first pixels to light up. A page opened in a background tab paints late or never, so use "ready" there.
  const paint = performance.getEntriesByType("paint").find((p) => p.name === "first-contentful-paint");
  const fallback = n.domContentLoadedEventEnd > 0 ? at(n.domContentLoadedEventEnd) : performance.now() - start;
  trip.light = Math.max(1, trip.lastByte, paint && !hiddenAtStart ? at(paint.startTime) : fallback);
  const p = n.nextHopProtocol || "";
  trip.proto = p === "h3" ? "HTTP/3" : p === "h2" ? "HTTP/2" : p.toUpperCase();
  trip.steps = [
    ["Look up this site's address", at(n.domainLookupStart), at(n.domainLookupEnd), "out"],
    ["Open a connection", at(n.connectStart), at(tls || n.connectEnd), "out"],
    ["Agree on encryption keys", at(tls || n.connectEnd), at(n.connectEnd), "out"],
    ["Ask for the page and wait", at(n.requestStart), at(n.responseStart), "wait"],
    ["Download the page", at(n.responseStart), at(n.responseEnd), "back"],
    ["Draw it on your screen", at(n.responseEnd), trip.light, "light"],
  ];
  // Cloudflare's Server-Timing entries, when the site has them turned on. Shown as given.
  // Its docs name them cdn-cache, edge and origin, but it sends cfCacheStatus, cfEdge and cfOrigin.
  for (const s of n.serverTiming || []) {
    const d = s.description || "", name = { cfCacheStatus: "cdn-cache", cfEdge: "edge", cfOrigin: "origin" }[s.name] || s.name;
    if (name === "cfL4") {
      const r = /(?:^|[?&])rtt=(\d+)/.exec(d), q = /(?:^|[?&])delivery_rate=(\d+)/.exec(d);
      if (r && +r[1] > 0 && trip.rttFrom !== "worker") { trip.rtt = +r[1] / 1000; trip.rttFrom = "header"; }
      if (q && +q[1] > 0 && trip.rate == null) trip.rate = +q[1];
    } else if (name === "cdn-cache" && d && !trip.cache) trip.cache = cacheFrom(d, null, "load", 0);
    else if (name === "edge" && s.duration > 0) trip.edge = s.duration;
    else if (name === "origin" && s.duration > 0) trip.origin = s.duration;
  }
}
const hiddenAtStart = document.visibilityState === "hidden";

/* ---------- Cloudflare's side ---------- */
let colo = null; // the data center that really answered; null when the page isn't behind Cloudflare
async function get(url, options) {
  const c = new AbortController(), timer = setTimeout(() => c.abort(), 2500);
  try { return await fetch(url, Object.assign({ cache: "no-store", signal: c.signal }, options || {})); } finally { clearTimeout(timer); }
}
function edgeInfo(o) {
  if (!o || typeof o !== "object" || o.v !== 1) return;
  const s = (x, n) => (typeof x === "string" && x.trim() ? x.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n) : null);
  const f = (x) => (typeof x === "number" && isFinite(x) && x > 0 ? x : null);
  trip.network = s(o.network, 80); trip.kex = s(o.kex, 40) || trip.kex; trip.rate = f(o.rate) || trip.rate;
  const r = f(o.rtt); if (r && r < 5000) { trip.rtt = r; trip.rttFrom = "worker"; }
  const c = s(o.colo, 8); if (c && /^[A-Z]{3}$/.test(c)) colo = c;
  const [la, lo] = Array.isArray(o.near) ? o.near : []; // for the globe only
  if (typeof la === "number" && typeof lo === "number" && Math.abs(la) <= 90 && Math.abs(lo) <= 180) trip.near = { la, lo };
}
async function probe() {
  if (SITE.edge) try { const r = await get(SITE.edge); if (r.ok && /json/i.test(r.headers.get("content-type") || "")) edgeInfo(await r.json()); } catch (e) {}
  try {
    const r = await get("/cdn-cgi/trace");
    if (r.ok) {
      const t = await r.text(), at = /^colo=([A-Z]{3})\s*$/m.exec(t), kex = /^kex=([A-Za-z0-9_-]{1,40})\s*$/m.exec(t);
      if (at) {
        colo = colo || at[1];
        if (kex && !trip.kex) trip.kex = kex[1];
        if (!trip.rttFrom) { let best = 1e9; for (let i = 0; i < 3; i++) { const a = performance.now(); await (await get("/cdn-cgi/trace")).text(); best = Math.min(best, performance.now() - a); } trip.rtt = best; trip.rttFrom = "timed"; }
      }
    }
  } catch (e) {}
  try {
    const url = location.href.split("#")[0]; let best = 1e9;
    for (let i = 0; i < 3; i++) {
      const a = performance.now(), r = await get(url, { method: "HEAD" }), d = performance.now() - a;
      if (!i) {
        const st = r.headers.get("cf-cache-status"), n = parseInt(r.headers.get("age") || "", 10), age = isNaN(n) ? null : n, since = performance.now() / 1000;
        if (st) {
          if (!trip.cache) trip.cache = cacheFrom(st, age, "check", since);
          else if (trip.cache.state === "hit" && trip.cache.age == null && /^(HIT|STALE|UPDATING)$/i.test(st) && age != null && age >= since + 1) trip.cache.age = age - since;
        }
      }
      const m = /-([A-Z]{3})$/.exec(r.headers.get("cf-ray") || ""); if (!m) break;
      colo = colo || m[1];
      best = Math.min(best, d); if (trip.rttFrom) break;
    }
    if (colo && !trip.rttFrom && best < 1e9) { trip.rtt = best; trip.rttFrom = "timed"; }
  } catch (e) {}
}

export function goTo(code) { trip.code = code; trip.place = byCode.get(code) || null; }

export async function measure() {
  readTimings();
  await probe();
  readTimings();
  trip.sample = !colo;
  if (trip.sample && trip.rtt == null) trip.rtt = SAMPLE_RTT;
  if (colo) goTo(colo); else if (!trip.code) goTo(SAMPLE_CITY);
}

/* ---------- the clock: how many ms into the visit each part of the film is ---------- */
export function clockAt(u) {
  const T = trip.light, half = Math.min((trip.rtt || 0) / 2, Math.max(0, trip.firstByte - trip.asked) / 2);
  const marks = [[AT.chip, 0], [AT.room, trip.asked], [AT.globe + LANDS, trip.asked + half], [AT.hall + 1.36, Math.max(trip.asked + half, trip.firstByte - half)], [AT.roomBack, trip.firstByte], [AT.screen + 0.15, trip.lastByte], [AT.screen + 0.9, T]];
  let v = 0;
  for (let i = 0; i < marks.length; i++) {
    const [a, x] = marks[i];
    if (u >= a) { v = x; continue; }
    const [b, y] = i ? marks[i - 1] : [a, x];
    v = a === b ? 0 : y + (x - y) * ((u - b) / (a - b));
    break;
  }
  return Math.min(T, Math.max(0, v));
}
