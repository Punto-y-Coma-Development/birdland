/* Build a saved bird dataset for one iNaturalist place (e.g. data/places/ecu-pichincha.json).
 *
 * Why in the browser: iNaturalist's API is reachable from a normal browser (CORS ok),
 * and the result is a static file, so the site needs no live API calls for that place.
 *
 * How:
 *   1. Open https://api.inaturalist.org/v1/places/autocomplete?q=Pichincha in a browser
 *      and note the place id (admin_level 10 = province). Pichincha = 10011, Ecuador = 7512.
 *   2. Open the browser console on that page, paste this whole file, then run:
 *        await buildPlaceDataset({ placeId: 10011, name: "Pichincha", country: "ECU", countryPlaceId: 7512, file: "ecu-pichincha.json" })
 *   3. Save the downloaded file to data/places/ and add it to LOCAL in js/birds.js.
 * It makes about 60 + (species without a local recording) requests, one per ~1.1 s (iNaturalist asks for ~1/s).
 *
 * Content: research-grade species counts; Spanish + English names; family; IUCN status; establishment
 * (endemic/introduced) when iNaturalist lists it for the country; up to 6 CC-licensed photos;
 * Wikipedia summaries (es + en, CC BY-SA); up to 3 CC-licensed recordings, preferring ones made in the place.
 * Media with no CC license ("all rights reserved") is skipped.
 */
async function buildPlaceDataset({ placeId, name, country, countryPlaceId, file, globalSounds = true }) {
  const B = "https://api.inaturalist.org/v1";
  let last = 0;
  const get = async (p) => {
    const w = Math.max(0, 1100 - (Date.now() - last)); if (w) await new Promise((r) => setTimeout(r, w)); last = Date.now();
    for (let i = 0; i < 4; i++) {
      const r = await fetch(B + p); if (r.ok) return r.json();
      await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
    }
    throw new Error("failed " + p);
  };
  const log = (...a) => console.log("[dataset]", ...a);
  const counts = [];
  for (let page = 1; ; page++) {
    const d = await get(`/observations/species_counts?place_id=${placeId}&taxon_id=3&quality_grade=research&per_page=500&page=${page}&locale=es`);
    counts.push(...d.results); if (counts.length >= d.total_results || !d.results.length) break;
  }
  log("species", counts.length);
  const ids = counts.map((c) => c.taxon.id), es = {}, en = {};
  for (let i = 0; i < ids.length; i += 30) (await get(`/taxa/${ids.slice(i, i + 30).join(",")}?locale=es&preferred_place_id=${placeId}`)).results.forEach((t) => (es[t.id] = t));
  for (let i = 0; i < ids.length; i += 30) (await get(`/taxa/${ids.slice(i, i + 30).join(",")}?locale=en`)).results.forEach((t) => (en[t.id] = { s: t.wikipedia_summary, u: t.wikipedia_url, n: t.preferred_common_name, fam: (t.ancestors || []).find((a) => a.rank === "family")?.preferred_common_name }));
  log("taxa ok");
  const local = {};
  for (let page = 1; page <= 50; page++) {
    const d = await get(`/observations?place_id=${placeId}&taxon_id=3&sounds=true&per_page=200&page=${page}&order_by=votes&quality_grade=research`);
    d.results.forEach((o) => (o.sounds || []).forEach((s) => {
      if (!s.license_code || !s.file_url || !o.taxon) return;
      const id = o.taxon.rank === "species" ? o.taxon.id : o.taxon.rank === "subspecies" ? o.taxon.ancestor_ids.slice(-2)[0] : null;
      if (id) (local[id] ||= []).push({ u: s.file_url, lic: s.license_code, by: s.attribution, obs: o.uri, at: o.place_guess, here: 1 });
    }));
    if (page * 200 >= d.total_results) break;
  }
  const other = {};
  if (globalSounds) for (const id of ids.filter((id) => !local[id])) {
    try {
      const d = await get(`/observations?taxon_id=${id}&sounds=true&per_page=10&order_by=votes&quality_grade=research`);
      other[id] = [];
      d.results.forEach((o) => (o.sounds || []).forEach((s) => { if (s.license_code && s.file_url && o.taxon && o.taxon.id === id) other[id].push({ u: s.file_url, lic: s.license_code, by: s.attribution, obs: o.uri, at: o.place_guess }); }));
    } catch (e) { log("sound fail", id); }
  }
  log("sounds ok");
  const txt = (h) => (h ? new DOMParser().parseFromString(h, "text/html").body.textContent.replace(/'{2,}/g, "").replace(/\s+/g, " ").trim() : null);
  const P = (p) => (p && p.license_code ? { id: p.id, u: (p.url || "").replace(/\/(square|small|medium|large|original|thumb)\.(\w+).*$/, "/square.$2"), w: p.original_dimensions?.width, h: p.original_dimensions?.height, lic: p.license_code, by: p.attribution_name || p.attribution } : null);
  const cap = (x) => (x ? x[0].toUpperCase() + x.slice(1) : null);
  // IUCN category only (iNaturalist also lists CITES appendices and local wording).
  const IUCN = { LC: "LC", NT: "NT", VU: "VU", EN: "EN", CR: "CR", "NEAR THREATENED": "NT", VULNERABLE: "VU", ENDANGERED: "EN", "EN PELIGRO": "EN", "CRITICALLY ENDANGERED": "CR", "EN PELIGRO CRÍTICO": "CR" };
  const iucn = (cs) => (cs && IUCN[String(cs.status).toUpperCase()]) || null;
  const species = counts.map((c) => {
    const t = es[c.taxon.id] || c.taxon, e = en[c.taxon.id] || {};
    const fam = (t.ancestors || []).find((a) => a.rank === "family");
    const ec = (t.listed_taxa || []).find((l) => l.place && l.place.id === countryPlaceId);
    const photos = (t.taxon_photos || []).map((tp) => P(tp.photo)).filter(Boolean).slice(0, 6);
    return {
      id: t.id, sci: t.name, es: t.preferred_common_name || null, en: t.english_common_name || e.n || null, n: c.count,
      fam: fam ? fam.name : null, famEs: cap(fam?.preferred_common_name), famEn: cap(e.fam),
      est: ec && ec.establishment_means !== "native" ? ec.establishment_means : null,
      iucn: iucn(t.conservation_status),
      ph: P(c.taxon.default_photo) || photos[0] || null, photos,
      wiki: { es: txt(t.wikipedia_summary), en: txt(e.s), esUrl: t.wikipedia_url || null, enUrl: e.u || null },
      snd: (local[t.id] || []).slice(0, 3).concat(other[t.id] || []).slice(0, 3)
    };
  });
  const data = {
    place: { inat: placeId, name, country, countryInat: countryPlaceId },
    source: "iNaturalist API v1 (research-grade observations). Photos and sounds: CC licenses as listed; text: Wikipedia, CC BY-SA.",
    generated: new Date().toISOString().slice(0, 10), total: species.length, species
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = file; document.body.appendChild(a); a.click();
  return { species: species.length, withSounds: species.filter((s) => s.snd.length).length };
}
