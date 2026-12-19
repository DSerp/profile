# profile

My personal site. The home page is a short film of the visitor's own request: it leaves their computer, goes through their router and the fiber, reaches the Cloudflare data center that served the page, and comes back. The timings on screen are the visitor's real ones.

## What's here

- `public/index.html`: the page, with all its code inline.
- `public/world.json`: land outlines for the map.
- `worker/index.js`: a small Worker. It answers `/edge-info` with the visitor's network name and Cloudflare's connection figures, and serves everything else from `public/`.
- `wrangler.jsonc`: the Worker's settings.
- `test/worker.test.mjs`: checks what `/edge-info` returns. Run it with `node test/worker.test.mjs`.

## Run it locally

```
python -m http.server 8765 --directory public
```

Away from Cloudflare, the page shows a sample data center and says so.

## Deploy

```
npx wrangler deploy
```

## Things to set

- **Name:** the header shows a sample name (`<p class="who">` in `public/index.html`). When you put yours in, also delete `' Sample name.'` at the end of the fine print in `fill()`.
- **The site's own server:** if the page is served from a server behind Cloudflare, set `SITE.server` at the top of the script, for example `{city:'Ashburn, Virginia',lat:39.04,lon:-77.49}`. The map then draws the extra hop when Cloudflare has to ask that server. Leave it `null` when the Worker serves the page, because there is no separate server.
- **Cache status:** shown only when the page's response carries `cf-cache-status`. Cloudflare doesn't cache HTML by default, so a Cache Rule is needed before a visit can come from the cache.
- **Cloudflare's timings:** the `Server-Timing` header is on when Real User Monitoring is on. Otherwise, a Cloudflare rule turns it on.

## Privacy

The page reads only what Cloudflare reports about the visit: the data center, the key exchange, the cache status and, through the Worker, the network name and connection figures. It never reads the visitor's IP address or location, and nothing is stored or sent. The Worker's request logs are off.
