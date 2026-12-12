# BirdLand

Explore the birds of the world on an interactive map, starting with Quito, Ecuador.
Plain HTML/CSS/JS, no build step, no backend.

## Run it
```
npx serve .        # or: python -m http.server 8000
```
Then open the address it prints. (Opening `index.html` from disk won't work: the browser blocks loading the map data files.)

## Live site
https://punto-y-coma-development.github.io/birdland/ – published by `.github/workflows/pages.yml` on every push to `main`. Keep asset and data paths relative (no leading `/`) so they work under the `/birdland/` subpath.

## Pages
- `index.html` – the explorer, laid out like a compact tool: top bar (breadcrumbs and the **species and place search**, `/` to focus it; see below), the **interactive map** (a flat Natural Earth projection that fills its panel; every country and every province/state; drag to pan, wheel or pinch to zoom, click to choose) with a place inspector, and a species panel with family filters, name filter, a **grid / list** switch and **pagination** (24 / 48 / 96 per page). Click a bird to open its **species view**, a centered window with photos, songs and a Wikipedia summary; it has its own link (`#especie/<taxonId>`), the browser's Back button closes it and ← / → step through the list. Credits are in the status bar.
- `observaciones.html` – v1 observation map (Leaflet + OpenStreetMap) with clustered sightings, restyled with the new tokens.

## Design system
Tokens and components are in `css/`; the design system (tokens, components, brand book) is published as the **BirdLand** Claude Design System artifact. Summary in `DESIGN.md`.

## Species search
The search box in the top bar finds **species and places** as you type (`js/search.js`):
- Species from the saved data (the 758 Pichincha species plus the featured Ecuador birds in `data/cutouts.json`), by Spanish, English or scientific name, ignoring accents and case ("colibri" finds "Colibrí"). Names that start with the query rank first, then by number of observations. Each row shows a small photo or cutout, both names, the family and where it was seen.
- When fewer than 5 saved species match, it also asks iNaturalist's taxa search and lists up to 5 more under "More species · online".
- Countries, and provinces of the selected country, appear under "Places".
- Keyboard: `/` focuses, ↑ ↓ move, Enter opens, Esc closes. A species opens the species view (`#especie/<taxonId>`).

The species view now has a **Where it was seen** table: the places in the saved data that list the species, with their observation counts and a **Show on map** button (selects the place and filters its list to that species), plus a link to iNaturalist's observation map.

## Pichincha (saved dataset)
Pichincha (Quito's province) is the first fully saved place. `data/places/ecu-pichincha.json` holds all **758 bird species** with research-grade iNaturalist observations in the province (iNaturalist place 10011, the official province boundary, not a rectangle), with:
- Spanish and English names, family, observation count in Pichincha, IUCN category (when not Least Concern) and endemic/introduced marks where iNaturalist lists them for Ecuador;
- up to 6 CC-licensed photos per species, with author and license;
- Wikipedia summaries in Spanish and English (CC BY-SA, linked);
- up to 3 CC-licensed recordings per species (592 species), preferring recordings made in Pichincha; others are marked "recorded outside the province".

The grid and the species view for Pichincha make **no live API calls**; only the photo and sound files load from iNaturalist's file servers. The grid is paginated (48 birds per page by default); family and name filters apply before paging. 181 species have transparent cutouts (163 of them seen in Pichincha).

Rebuild or add another place with `tools/build_place_dataset.js` (run in a browser console on api.inaturalist.org; instructions in the file), save the file in `data/places/`, and add it to `LOCAL` in `js/birds.js`.

## How the map finds birds
1. Click a country or province (Natural Earth borders). Places with a saved dataset (Pichincha) load from it.
2. The app looks up the matching iNaturalist place (by name, cached in the browser) and asks iNaturalist for the most observed bird species there.
3. If no place matches, it falls back to the shape's bounding box (marked "approximate area").
4. Birds with a transparent cutout in `data/cutouts.json` are shown cut out; others show their iNaturalist photo in an organic shape.
5. Without internet access to iNaturalist, Ecuador and Pichincha (Quito) still show the saved featured birds.

## Data sources and licensing
| Source | Use | Key | Notes |
|---|---|---|---|
| iNaturalist API v1 | species, places, photos, sounds, Wikipedia summaries | none | ~1 request/second; the app queues requests. Only CC-licensed media, always with author + license. |
| Bird cutouts (`img/birds`) | transparent-background birds | – | Bird cut with BiRefNet; the perch, branches and anything else in the bird's plane (or in front of it) are kept using a Depth Anything V2 depth map. From CC iNaturalist photos; each keeps the original license and attribution. ND photos excluded. See `tools/make_cutouts.py`. |
| Natural Earth | country (1:50m) and province/state (1:10m, simplified) borders | none | Public domain. Rebuild with `tools/build_geo.sh`. |
| d3 + topojson-client | map projection | – | ISC license, vendored in `js/vendor/`. |
| Google Fonts | IBM Plex Sans, IBM Plex Mono | – | SIL Open Font License. |
| Xeno-canto API v3 | extra recordings on the observations map (optional) | free personal key | NC licenses: fine for this non-commercial site with attribution. |
| OpenStreetMap tiles | observations map | none | Fine for light use. |

BirdLand is a non-commercial showcase, so NC licenses are fine as long as attribution is shown. If that ever changes, filter to CC0 / CC BY / CC BY-SA only and rebuild the cutouts.

## Adding more cutouts
See the header of `tools/make_cutouts.py`. Add the new entries to `data/cutouts.json` (id, names, image size, license, attribution).
