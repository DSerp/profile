// Answers /edge-info with a few facts Cloudflare knows about this one request,
// so the trip page can show them to the visitor they describe.
//
// It returns an allowlist only. It never returns the IP address, city, region,
// postal code or coordinates that Cloudflare also knows. Nothing is logged or
// stored, and the answer is never cached, so one visitor's network name can't
// be served to someone else. Every other path is served from the static files.

const ROUTE = "/edge-info";

const text = (x, max) =>
  typeof x === "string" && x.trim() ? x.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : null;
const num = (x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);

export function edgeInfo(cf) {
  cf = cf || {};
  return {
    v: 1,
    colo: text(cf.colo, 8), // the data center that answered, for example "YYZ"
    network: text(cf.asOrganization, 80), // the network the visit came from, for example "Rogers Communications Canada Inc."
    rtt: num(cf.clientTcpRtt ?? cf.clientQuicRtt), // Cloudflare's own round-trip measurement, in ms
    rate: num(cf.edgeL4?.deliveryRate), // Cloudflare's delivery-rate estimate, in bytes per second
    kex: text(cf.tlsClientKeyExchangeGroup, 40), // "X25519MLKEM768" means a post-quantum key exchange
    tls: text(cf.tlsVersion, 16),
    http: text(cf.httpProtocol, 16),
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== ROUTE) {
      return env && env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
    }
    return new Response(JSON.stringify(edgeInfo(request.cf)), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex",
      },
    });
  },
};
