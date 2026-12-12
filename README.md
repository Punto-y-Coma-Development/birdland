# BirdLand – first version (Ecuador / Quito)

Interactive map to explore bird species, with high‑resolution photos and songs.
Plain HTML/CSS/JS, no build step, no backend.

## Run it
Open `index.html` in a browser, or serve the folder (better):

```
npx serve .        # or: python -m http.server 8000
```

## What it does
- Map (Leaflet + OpenStreetMap) with clustered bird observations for the chosen region.
- Region selector: Quito (default), Mindo, Papallacta/Antisana, mainland Ecuador, Galápagos.
  Pan/zoom and press **Buscar en esta zona** to search any area.
- Species list (most observed first) with search by common or scientific name.
- Species page: Creative Commons photo gallery (click for full resolution), songs and calls
  recorded near the area (falls back to other areas), Wikipedia summary, links to iNaturalist,
  Wikipedia, Xeno‑canto, eBird. "Ver en el mapa" shows only that species on the map.
- Spanish / English toggle (common names come from iNaturalist in that language).
- Optional: paste a Xeno‑canto API key in ⚙️ Settings to add Xeno‑canto recordings.

## Data sources and licensing
| Source | Use | Key | Notes |
|---|---|---|---|
| iNaturalist API v1 | species, observations, photos, sounds, Wikipedia summaries | none | ~1 request/second; the app queues requests. Only CC‑licensed photos/sounds are shown in galleries/players, each with author + license. |
| Xeno‑canto API v3 | extra recordings (optional) | free personal key | Most recordings are CC BY‑NC‑SA / BY‑NC‑ND: fine for a non‑commercial site with attribution. Browser (CORS) access not yet verified. |
| OpenStreetMap tiles | base map | none | Fine for light use; switch to a tile provider for heavy traffic. |

BirdLand is a non‑commercial showcase, so NC (non‑commercial) licenses are fine as long as attribution is shown. If that ever changes, filter to CC0 / CC BY / CC BY‑SA only.

## Adding a region
Edit `regions.js` and add `{ id, name: {es, en}, bbox: [south, west, north, east] }`.
