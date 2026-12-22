# profile

My personal site. It opens on a white page with my name on it, and scrolling goes back through the milliseconds before that page appeared: into the screen's own pixels, across the chip, down the fiber, around the Earth to the Cloudflare data center that answered, and back until the screen lights up. The clock shows the visitor's real timings. My work comes after it, measured on the same clock.

## What's here

- `public/index.html`: the page's text and styles.
- `public/main.js`: ties it together. Scroll position is time, and time drives the film, the clock and the captions.
- `public/film.js`: draws the film with WebGL2. Every scene is computed; there are no textures or libraries.
- `public/trip.js`: works out what this visit was like, from the browser's timings and what Cloudflare reports.
- `public/places.js`: Cloudflare's cities, and the map drawing.
- `public/demos.js`: the lights that chase the pointer, the 40-second wait, and the pixel edges between sections.
- `public/sound.js`: the optional sound, made in the browser. It's off until someone turns it on.
- `public/world.json`: land outlines for the map.
- `public/soiree.webp`: a screenshot of Soiree's sample wedding.
- `worker/index.js`: a small Worker. It answers `/edge-info` with the visitor's network name and Cloudflare's connection figures, and serves everything else from `public/`.
- `wrangler.jsonc`: the Worker's settings.
- `test/worker.test.mjs`: checks what `/edge-info` returns. Run it with `node test/worker.test.mjs`.

## Run it locally

```
python -m http.server 8765 --directory public
```

Open it through a server, not as a file: browsers don't load JavaScript modules from `file://`. Away from Cloudflare, Toronto stands in for the data center, the page says so, and a menu near the end sends the film to any other city.

To see how the page handles other visits, use the browser's console. For example, a visitor in Tokyo whose page wasn't cached, then a jump to the server scene:

```
trace.pretend("NRT", 48, { cache: "MISS", origin: 120 })
trace.go(6.7)
```

## Deploy

```
npx wrangler deploy
```

## Things to set

- **The site's own server:** if the page is served from a server behind Cloudflare, set `SITE.server` at the top of `public/trip.js`, for example `{ city: "Ashburn, Virginia" }`. The captions then say Cloudflare asked that server. Leave it `null` when the Worker serves the page, because there is no separate server.
- **Cache status:** shown only when the page's response carries `cf-cache-status`.
- **Cloudflare's timings:** the `Server-Timing` header is on when Real User Monitoring is on. Otherwise, a Cloudflare rule turns it on.

## When the film can't play

- **Reduced motion:** the same shot appears as eight stills with their captions.
- **Slow machines:** the film draws fewer pixels first. If that isn't enough, or there's no graphics chip, the stills take over.
- **No WebGL2:** the film is left out and the rest of the page works as usual.
- **No JavaScript:** all of the work and contact text is still there.

## Privacy

The page reads only what Cloudflare reports about the visit: the data center, the key exchange, the cache status and, through the Worker, the network name and connection figures. It never reads the visitor's IP address or location, and nothing is stored or sent. The Worker's request logs are off. The typeface loads from Google Fonts, so Google sees that request.
