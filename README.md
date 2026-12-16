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
- `juego.html` – the **game**: learn to recognize a country's birds and remember their names (see below).
- `observaciones.html` – v1 observation map (Leaflet + OpenStreetMap) with clustered sightings, restyled with the new tokens.

## Design system
Tokens and components are in `css/`; the design system (tokens, components, brand book) is published as the **BirdLand** Claude Design System artifact. Summary in `DESIGN.md`.

## Species search
The search box in the top bar finds **species and places** as you type (`js/search.js`):
- Species from the saved data (every species of the saved countries in `data/regions/search.json`, the 758 Pichincha species and the featured birds in `data/cutouts.json`), by Spanish, English or scientific name, ignoring accents and case ("colibri" finds "Colibrí"). Names that start with the query rank first, then by number of observations. Each row shows a small photo or cutout, both names, the family and where it was seen.
- When fewer than 5 saved species match, it also asks iNaturalist's taxa search and lists up to 5 more under "More species · online".
- Countries, and provinces of the selected country, appear under "Places".
- Keyboard: `/` focuses, ↑ ↓ move, Enter opens, Esc closes. A species opens the species view (`#especie/<taxonId>`).

The species view now has a **Where it was seen** table: the places in the saved data that list the species, with their observation counts and a **Show on map** button (selects the place and filters its list to that species), plus a link to iNaturalist's observation map.

## Bird groups and families
The species panel has a **group bar** under its header (`js/groups.js`): a **Family** select with every family in the place (common name · scientific name · count) and chips for friendly **groups** such as Hummingbirds, Flowerpiercers, Tanagers, Falcons and caracaras, Hawks and eagles, Owls, Parrots, Toucans and barbets… 33 groups in all, biggest first. A group is a set of families or, when a familiar group is only part of a family, of genera (Flowerpiercers = *Diglossa*, Seedeaters = *Sporophila* + *Catamenia*), so a species can be in two groups (a flowerpiercer is also a tanager). One filter at a time; it applies before paging, in grid and list view. The **Practice** button opens the game with the same place and group.

The top-bar search also finds groups and families by Spanish, English or scientific name and by common aliases ("picaflor", "quinde", "rapaces"); choosing one filters the list (switching to Pichincha if the place on screen has no saved data). Groups need the saved dataset, because live iNaturalist lists don't include the family.

## Game (`juego.html`, `js/game.js`, `css/game.css`)
Pick a **country**, an **area**, a **group or family**, how many of the most common species to play with (25 / 50 / 100 / all), the number of **rounds** and a **difficulty**, then one of four modes:
- **Photo → name**: a cutout or photo; pick its name from four.
- **Name → photo**: a name; pick its photo from four.
- **Song → bird**: a recording from the saved data; pick the bird from four photos.
- **Type the name**: type it in Spanish, English or scientific; accents and case don't matter and one typo per ~8 letters still counts. Hints (`?`): the group, then the first letters.

Difficulty sets the wrong options: Easy = random, Normal = one from the same family, Hard = same genus, then family, then group (look-alikes). Distractors come from the whole area so small groups still have four options.

**Spaced repetition.** Every species has a review box (0–5) in the browser's `localStorage` (`bl_game_v1`). A right answer moves it up and schedules the next review (10 min, 1, 3, 7, 21 days); a miss sends it back to box 1. A game takes birds due for review first (weakest first), then new birds (most observed first), then the rest. Box 4+ = **mastered**. The side panel shows mastered / learning / due / not seen for the current choice, with a bar per group (click to play that group). The result screen lists every bird with a link to its species page and offers **Review misses**.

**Countries.** Countries with saved data (see *Countries by province / state* below) can be played as a whole or one **province / state** at a time, with groups and songs; Ecuador also uses Pichincha's richer photos and recordings and the cutouts. Any other country loads its 200 most observed bird species from iNaturalist (CC-licensed default photo only), so groups and the song mode are off there until it has a saved dataset.

Keyboard: `1`–`4` pick, `Enter` next, `Space` / `R` replay the song, `?` hint, `Esc` end the game. The setup is kept in the address (`juego.html?c=ECU&area=EC-P&grp=g:colibries&mode=song&n=50&r=10&lv=hard`), so a setup can be shared. Every photo, cutout and recording shows its author and license.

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
| Bird cutouts (`img/birds`) | transparent-background birds | – | Only the background is removed: the bird (BiRefNet) is never cut, and the perch, branches in front of it and the ground it stands on are kept whole (Depth Anything V2 depth map + alpha matting). From CC iNaturalist photos; each keeps the original license and attribution. ND photos excluded. See `tools/make_cutouts.py`. |
| Natural Earth | country (1:50m) and province/state (1:10m, simplified) borders | none | Public domain. Rebuild with `tools/build_geo.sh`. |
| d3 + topojson-client | map projection | – | ISC license, vendored in `js/vendor/`. |
| Google Fonts | IBM Plex Sans, IBM Plex Mono | – | SIL Open Font License. |
| Xeno-canto API v3 | extra recordings on the observations map (optional) | free personal key | NC licenses: fine for this non-commercial site with attribution. |
| OpenStreetMap tiles | observations map | none | Fine for light use. |

BirdLand is a non-commercial showcase, so NC licenses are fine as long as attribution is shown. If that ever changes, filter to CC0 / CC BY / CC BY-SA only and rebuild the cutouts.

## Adding more cutouts
See the header of `tools/make_cutouts.py`. Add the new entries to `data/cutouts.json` (id, names, image size, license, attribution).

## Countries by province / state (saved datasets)
Every South American country is saved per country and per province / state, so its list, filters, search and game work without live API calls:
- `data/regions/<A3>.json` – one country: each species with research-grade observations there (Spanish name as used in that country, English name, family, IUCN category, endemic / introduced, observation count, one CC-licensed photo, up to two CC-licensed recordings made in the country), plus the species and counts for each province / state (keyed by the map's ISO 3166-2 code). Loaded only when that country is selected.
- `data/regions/index.json` – which countries are saved, with species totals per country and province.
- `data/regions/search.json` – every saved species once, with the countries where it was seen, for the top-bar search and the **Where it was seen** table.

The inspector under the map has **Country** and **Province / state** selectors (saved countries first, with species counts). The species view shows the saved photo, names and recordings at once, then adds iNaturalist's photo gallery and the Wikipedia summary when online, and looks for recordings online if none were made in the country. Provinces that iNaturalist doesn't have (or two map shapes with the same ISO code) fall back to the live iNaturalist list.

**Add more countries.** Run `tools/build_region_datasets.js` in a browser console on any `api.inaturalist.org` page (it paces itself at about one request per second; roughly 1–2 minutes per small country and 10 for a big one), e.g. `buildRegions({ countries: ["MEX", "CRI"] })`, then `downloadRegions()` and `python3 tools/split_regions.py ~/Downloads/regions.json`. The split script merges with the countries already saved and rebuilds `index.json` and `search.json`.
