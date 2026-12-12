# BirdLand

Explore the birds of the world on an interactive globe, starting with Quito, Ecuador.
Plain HTML/CSS/JS, no build step, no backend.

## Run it
```
npx serve .        # or: python -m http.server 8000
```
Then open the address it prints. (Opening `index.html` from disk won't work: the browser blocks loading the map data files.)

## Pages
- `index.html` – home: animated forest hero, Quito intro, **interactive globe** (every country and every province/state; drag, zoom, click) and a **masonry grid** of the birds of the selected place. Click a bird for photos, songs and a Wikipedia summary.
- `design-system.html` – the BirdLand design system showcase (colors, type, spacing, motion, components, decorative objects, scroll animations). Docs in `DESIGN.md`.
- `observaciones.html` – v1 observation map (Leaflet + OpenStreetMap) with clustered sightings, restyled with the new tokens.

## How the globe finds birds
1. Click a country or province (Natural Earth borders).
2. The app looks up the matching iNaturalist place (by name, cached in the browser) and asks iNaturalist for the most observed bird species there.
3. If no place matches, it falls back to the shape's bounding box (marked "approximate area").
4. Birds with a transparent cutout in `data/cutouts.json` are shown cut out; others show their iNaturalist photo in an organic shape.
5. Without internet access to iNaturalist, Ecuador and Pichincha (Quito) still show the saved featured birds.

## Data sources and licensing
| Source | Use | Key | Notes |
|---|---|---|---|
| iNaturalist API v1 | species, places, photos, sounds, Wikipedia summaries | none | ~1 request/second; the app queues requests. Only CC-licensed media, always with author + license. |
| Bird cutouts (`img/birds`) | transparent-background birds | – | Made with rembg (`isnet-general-use`) from CC iNaturalist photos; each keeps the original license and attribution. ND photos excluded. See `tools/make_cutouts.py`. |
| Natural Earth | country (1:50m) and province/state (1:10m, simplified) borders | none | Public domain. Rebuild with `tools/build_geo.sh`. |
| d3 + topojson-client | globe projection | – | ISC license, vendored in `js/vendor/`. |
| Google Fonts | Fraunces, DM Sans | – | SIL Open Font License. |
| Xeno-canto API v3 | extra recordings on the observations map (optional) | free personal key | NC licenses: fine for this non-commercial site with attribution. |
| OpenStreetMap tiles | observations map | none | Fine for light use. |

BirdLand is a non-commercial showcase, so NC licenses are fine as long as attribution is shown. If that ever changes, filter to CC0 / CC BY / CC BY-SA only and rebuild the cutouts.

## Adding more cutouts
See the header of `tools/make_cutouts.py`. Add the new entries to `data/cutouts.json` (id, names, image size, license, attribution).
