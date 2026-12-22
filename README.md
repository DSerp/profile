# profile

My personal site. It opens on a white page with my name on it, and scrolling goes back through the milliseconds before that page appeared: into the screen's own pixels, across the chip, through the room as radio, down the street, along a strand of glass and over the Earth to the Cloudflare data center that answered. Then it comes back the same way until the screen lights up. The clock shows the visitor's real timings. My work comes after it.

## What's here

- `public/index.html`: the page's text and styles.
- `public/main.js`: ties it together. Scroll position is time, and time drives the film, the clock and the captions.
- `public/film.js`: draws the film with WebGL2. Every scene is computed; there are no image files or libraries. `AT`, at the top, says when each scene begins, and the captions, clock and sound follow it.
- `public/scenes.js`: three of the film's scenes (the room, the street and the strand of glass) and the dot letters that travel through the glass.
- `public/trip.js`: works out what this visit was like, from the browser's timings and what Cloudflare reports.
- `public/places.js`: Cloudflare's cities, and the map drawing.
- `public/zones.js`: roughly where each time zone is, from the public-domain tz database.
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
trace.go(10.7)
```

## Deploy

```
npx wrangler deploy
```

## Things to set

- **The site's own server:** if the page is served from a server behind Cloudflare, set `SITE.server` at the top of `public/trip.js`, for example `{ city: "Ashburn, Virginia" }`. The captions then say Cloudflare asked that server. Leave it `null` when the Worker serves the page, because there is no separate server.
- **Where the globe opens:** near the visitor, from Cloudflare's estimate, or from the browser's time zone when there isn't one. Set `SITE.startNearVisitor` to `false` in `public/trip.js` to open it over the data center instead.
- **Cache status:** shown only when the page's response carries `cf-cache-status`.
- **Cloudflare's timings:** the `Server-Timing` header is on when Real User Monitoring is on. Otherwise, a Cloudflare rule turns it on.

## When the film can't play

- **Reduced motion:** the same shot appears as eleven stills with their captions.
- **Slow machines:** the film draws fewer pixels first. If that isn't enough, or there's no graphics chip, the stills take over.
- **No WebGL2:** the film is left out and the rest of the page works as usual.
- **No JavaScript:** all of the work and contact text is still there.

## Privacy

The page reads only what Cloudflare reports about the visit: the data center, the key exchange, the cache status and, through the Worker, the network name and connection figures. The Worker never returns the visitor's IP address, city, region or postal code. To start the globe near the visitor, it passes on Cloudflare's coordinates for them, rounded to about 10 km. They're only drawn as a point on the globe: the page never writes them or a place name out, and nothing is stored or sent anywhere else. The Worker's request logs are off. The typeface loads from Google Fonts, so Google sees that request.
