// Answers /edge-info with a few facts Cloudflare knows about this one request,
// so the trip page can show them to the visitor they describe.
//
// It returns an allowlist only. It never returns the IP address, city, region or
// postal code that Cloudflare also knows. The one hint of place is `near`, rounded
// to about 10 km. The page draws it as a point on the globe and never writes it out.
// Nothing is logged or stored, and the answer is never cached, so one visitor's network name can't
// be served to someone else. Every other path is served from the static files.

const ROUTE = "/edge-info";

const text = (x, max) =>
  typeof x === "string" && x.trim() ? x.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : null;
const num = (x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
// Cloudflare sends coordinates as text, and leaves them out when it can't tell.
const degree = (x, max) => {
  const n = typeof x === "number" ? x : typeof x === "string" && x.trim() ? Number(x) : NaN;
  return Math.abs(n) <= max ? Math.round(n * 10) / 10 : null;
};
const near = (cf) => {
  const la = degree(cf.latitude, 90), lo = degree(cf.longitude, 180);
  return la === null || lo === null ? null : [la, lo];
};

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
    near: near(cf), // roughly where the visit came from, as [latitude, longitude]; for the globe only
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
