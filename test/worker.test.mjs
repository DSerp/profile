// Checks the Worker's /edge-info answer: run with `node test/worker.test.mjs`.
import assert from "node:assert/strict";
import worker from "../worker/index.js";

// A request.cf shaped like Cloudflare's, including the fields that must never come back.
const cf = {
  colo: "YYZ", asOrganization: "Rogers Communications Canada Inc.", asn: 812,
  clientTcpRtt: 11, edgeL4: { deliveryRate: 3456789 },
  tlsClientKeyExchangeGroup: "X25519MLKEM768", tlsVersion: "TLSv1.3", httpProtocol: "HTTP/2",
  city: "Toronto", country: "CA", region: "Ontario", postalCode: "M5V", latitude: "43.65107", longitude: "-79.34702",
  timezone: "America/Toronto", metroCode: "1", tlsClientRandom: "abc",
};

let r = await worker.fetch({ url: "https://example.com/edge-info", cf }, {});
assert.equal(r.status, 200);
assert.equal(r.headers.get("cache-control"), "no-store");
assert.match(r.headers.get("content-type"), /json/);
assert.equal(r.headers.get("access-control-allow-origin"), null);
const body = await r.json();
assert.deepEqual(Object.keys(body).sort(), ["colo", "http", "kex", "near", "network", "rate", "rtt", "tls", "v"]);
assert.equal(body.network, "Rogers Communications Canada Inc.");
assert.equal(body.rtt, 11);
assert.equal(body.rate, 3456789);
assert.equal(body.kex, "X25519MLKEM768");
assert.deepEqual(body.near, [43.7, -79.3]); // rounded to a tenth of a degree
const raw = JSON.stringify(body);
for (const bad of ["Toronto", "Ontario", "M5V", "43.65", "79.34", "America", "abc", "812"]) assert.ok(!raw.includes(bad), "leaked " + bad);

// QUIC visit: RTT comes from clientQuicRtt.
r = await worker.fetch({ url: "https://example.com/edge-info", cf: { clientQuicRtt: 42 } }, {});
assert.equal((await r.json()).rtt, 42);

// No cf object at all (local dev): every field null, still valid JSON.
r = await worker.fetch({ url: "https://example.com/edge-info" }, {});
const empty = await r.json();
assert.equal(empty.v, 1);
assert.equal(empty.network, null);
assert.equal(empty.near, null);

// Coordinates that are missing, blank or impossible give no point at all, rather than one at 0, 0.
for (const bad of [{ latitude: "", longitude: "" }, { latitude: "43.6" }, { latitude: "91", longitude: "10" }, { latitude: "x", longitude: "10" }, { latitude: null, longitude: null }]) {
  r = await worker.fetch({ url: "https://example.com/edge-info", cf: bad }, {});
  assert.equal((await r.json()).near, null, JSON.stringify(bad));
}

// Junk in strings is cleaned and capped.
r = await worker.fetch({ url: "https://example.com/edge-info", cf: { asOrganization: "  Evil\u0000\u001b[31m Net " + "x".repeat(200) } }, {});
const junk = await r.json();
assert.ok(!/[\u0000-\u001f]/.test(junk.network));
assert.ok(junk.network.length <= 80);

// Other paths go to the static files.
let passed = null;
r = await worker.fetch({ url: "https://example.com/index.html", cf }, { ASSETS: { fetch: (q) => { passed = q.url; return new Response("page"); } } });
assert.equal(passed, "https://example.com/index.html");
assert.equal(await r.text(), "page");

console.log("worker: all checks passed");
