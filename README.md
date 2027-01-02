# profile

My personal site. It opens on a white page with my name on it, and scrolling goes back through the milliseconds before that page appeared: into the screen's own pixels, across the chip, through the room as radio, down the street, along a fiber in an undersea cable and across the map to the Cloudflare data center that answered. Then it comes back the same way until the screen lights up. The clock shows the visitor's real timings. My work comes after it.

## What's here

- `public/index.html`: the page's text and styles.
- `public/main.js`: ties it together. Scroll position is time, and time drives the film, the clock and the captions.
- `public/film.js`: draws the film with WebGL2. Every scene is computed; there are no image files or libraries. `AT`, at the top, says when each scene begins, and the captions and clock follow it. `LANDS` says when the request reaches the data center.
- `public/scenes.js`: three of the film's scenes: the room, the street and the undersea cable. The room and the street share one city: it's the view from the room's window, and then the film flies over it.
- `public/trip.js`: works out what this visit was like, from the browser's timings and what Cloudflare reports.
- `public/places.js`: Cloudflare's cities, and the map drawing.
- `public/city.js`: reads a city's map and finds a way through its streets.
- `public/cables.js`: finds the way to a data center far away, over land and along undersea cables.
- `public/maps/`: the roads and water around each of the 314 cities, about 30 KB each. The page loads one, for the data center that answered.
- `public/cables.json`: 145 undersea cable systems and where they come ashore.
- `public/zones.js`: roughly where each time zone is, from the public-domain tz database.
- `public/demos.js`: the lights that chase the pointer, the CIBC loading screens (played at real speed), and the edges between sections.
- `public/soiree.js`: the two demos in the Soiree section, searching a gallery and scoring a shot. Their numbers and photos are in `public/soiree/`. In the search demo each photo is a thread through its scores at 33 embedding sizes, from 128 numbers to 3,072, and the slider picks the size. Heights are measured from Soiree's cutoff at each size, so that line stays where it is. Scores more than 0.05 below it are drawn closer together.
- `public/world.json`: land outlines and big lakes for the map.
- `public/preview.jpg`: the picture that shows when someone shares a link to the site.
- `public/favicon.svg`, `public/favicon.ico` and `public/apple-touch-icon.png`: the site's icon.
- `public/robots.txt` and `public/sitemap.xml`: for search engines. Cloudflare adds its own rules about AI crawlers above the ones in `robots.txt`.
- `public/soiree.webp`: a screenshot of Soiree's sample wedding.
- `worker/index.js`: a small Worker. It answers `/edge-info` with the visitor's network name and Cloudflare's connection figures, and serves everything else from `public/`.
- `tools/`: the scripts that make the map data and record the Soiree answers (see below). The site doesn't need them to run.
- `wrangler.jsonc`: the Worker's settings.
- `test/worker.test.mjs`: checks what `/edge-info` returns. Run it with `node test/worker.test.mjs`.
- `.agents/skills/`: skills for the coding agents that work on this site, linked from `.claude/skills/` for Claude Code. `apple-design` reviews and builds pages in the style of Apple's guidelines; its `SOURCE.md` says where it came from. They aren't part of the site.

## Run it locally

```
python -m http.server 8765 --directory public
```

Open it through a server, not as a file: browsers don't load JavaScript modules from `file://`. Away from Cloudflare, Toronto stands in for the data center, the page says so, and a menu near the end sends the film to any other city.

To see how the page handles other visits, use the browser's console. For example, a visitor in Tokyo whose page wasn't cached, then a jump to the server scene:

```
trace.pretend("NRT", 48, { cache: "MISS", origin: 120 })
trace.go(10.6)
```

## Map data

```
node tools/build-maps.mjs YYZ,LHR
node tools/build-lakes.mjs
node tools/build-cables.mjs
```

- **City maps:** the first script makes the files in `public/maps/` from OpenStreetMap, by way of OpenFreeMap's tiles. Without any codes it makes all of them, and downloads about 700 MB the first time. The tiles stay in `tools/tiles/`, outside git.
- **Lakes:** the second adds the world's big lakes to `public/world.json`, from the same tiles.
- **Undersea cables:** the third makes `public/cables.json` from the table inside it. The cables and the towns they land in are real, put together from public descriptions. Exact paths aren't published, so the script works out a plausible one through open water.

Street maps by [OpenFreeMap](https://openfreemap.org) © [OpenMapTiles](https://www.openmaptiles.org/), with data from [OpenStreetMap](https://www.openstreetmap.org/copyright). The files in `public/maps/` and the lakes in `public/world.json` are available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

## Soiree's answers

```
pip install pillow
GEMINI_API_KEY=... python tools/build-soiree.py
```

The two Soiree demos show real answers from the models Soiree uses, recorded once about 28 photos of a sample wedding. This script asks the models and writes `public/soiree/`: the photos, and `answers.json` with every score of a shot and of a search. Soiree asks for 768 numbers. Fewer are the first of Gemini's 3,072, rescaled to length 1, so the script asks once for 3,072 and works out the scores at every size. The page only reads those files, so visitors never call a model and the key stays off the site. Run it again when Soiree changes its models, its questions or its cutoff. The weights that turn the scores into one number are in `public/soiree.js`, copied from Soiree's `PhotoAssessment.java`.

The photos are by [Samuel Cruz](https://unsplash.com/@fotografosamuelcruz), under the [Unsplash License](https://unsplash.com/license).

## Deploy

```
npx wrangler deploy
```

## Things to set

- **The site's own server:** if the page is served from a server behind Cloudflare, set `SITE.server` at the top of `public/trip.js`, for example `{ city: "Ashburn, Virginia" }`. The captions then say Cloudflare asked that server. Leave it `null` when the Worker serves the page, because there is no separate server.
- **Where the trip on the globe starts:** near the visitor, from Cloudflare's estimate, or from the browser's time zone when there isn't one. Set `SITE.startNearVisitor` to `false` in `public/trip.js` to show only the data center instead. The film opens on the whole Earth, then comes down to a height that suits the length of the trip, so a request that stayed in one city still has a line to follow. That line runs along the city's real streets, or along real undersea cables when the data center is overseas, but the route itself is a guess.
- **Cache status:** shown only when the page's response carries `cf-cache-status`.
- **Cloudflare's timings:** the `Server-Timing` header is on when Real User Monitoring is on. Otherwise, a Cloudflare rule turns it on.

## When the film can't play

- **Reduced motion:** the same shot appears as eleven stills with their captions.
- **Slow machines:** the film draws fewer pixels first. If that isn't enough, or there's no graphics chip, the stills take over.
- **No WebGL2:** the film is left out and the rest of the page works as usual.
- **No JavaScript:** all of the work and contact text is still there.

## Privacy

The page reads only what Cloudflare reports about the visit: the data center, the key exchange, the cache status and, through the Worker, the network name and connection figures. The Worker never returns the visitor's IP address, city, region or postal code. To start the trip near the visitor, it passes on Cloudflare's coordinates for them, rounded to about 10 km. They're only drawn as a point on the globe: the page never writes them or a place name out, and the page's own code stores nothing and sends it nowhere else. The Worker's request logs are off. The typeface loads from Google Fonts, so Google sees that request.
