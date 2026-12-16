/* Build saved bird datasets per country, with species counts per province/state
 * (data/regions/<A3>.json). The site then lists, filters, searches and plays the
 * game for those places with no live API calls.
 *
 * Why in the browser: iNaturalist's API is reachable from a normal browser (CORS ok)
 * and asks for about one request per second; the result is a set of static files.
 *
 * How:
 *   1. Open https://api.inaturalist.org/v1/places/7512 in a browser, open the console.
 *   2. Paste this whole file, then run for example:
 *        buildRegions({ countries: ["ECU", "PER"] })     // runs in the background
 *      Progress: window.__regions.log ; result: window.__regions.out (one object per country).
 *   3. When window.__regions.done is true, run downloadRegions() (or downloadSaved(name, ["MEX", ...]),
 *      which also reads countries kept in IndexedDB after a reload) and save the file,
 *      then split it into data/regions/<A3>.json with tools/split_regions.py.
 * Province shapes and ISO codes come from the site's data/admin1/<A3>.json (Natural Earth),
 * matched to iNaturalist "standard" places (admin_level 10) by name inside the country.
 *
 * Per species: Spanish names as used in that country, English name, family, IUCN category,
 * establishment (endemic / introduced) in the country, one CC-licensed photo, and up to two
 * CC-licensed recordings made in the country. Photos and text galleries load live on demand.
 */
const SITE = "https://punto-y-coma-development.github.io/birdland/";
const B = "https://api.inaturalist.org/v1";
window.__regions = window.__regions || { log: [], out: {}, done: false, requests: 0 };
let __last = 0;
// Sleep through a worker: a hidden tab throttles main-thread timers to about one per minute.
const __worker = new Worker(URL.createObjectURL(new Blob(["onmessage=(e)=>setTimeout(()=>postMessage(e.data.id),e.data.ms)"], { type: "text/javascript" })));
const __wait = new Map(); let __wid = 0;
__worker.onmessage = (e) => { __wait.get(e.data)(); __wait.delete(e.data); };
const __sleep = (ms) => new Promise((r) => { const id = ++__wid; __wait.set(id, r); __worker.postMessage({ id, ms }); });
async function __get(p) {
  for (let i = 0; i < 6; i++) {
    const w = Math.max(0, 1100 - (Date.now() - __last)); if (w) await __sleep(w); __last = Date.now();
    window.__regions.requests++;
    try { const r = await fetch(B + p); if (r.ok) return r.json(); if (r.status !== 429 && r.status < 500) throw new Error(r.status + " " + p); } catch (e) { if (String(e).match(/^Error: 4/)) throw e; }
    await __sleep(5000 * (i + 1));
  }
  throw new Error("failed " + p);
}
const __norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(province|provincia|department|departamento|state|estado|region|of|de|del|la|el)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
const __IUCN = { LC: "LC", NT: "NT", VU: "VU", EN: "EN", CR: "CR", EW: "EW", EX: "EX", "NEAR THREATENED": "NT", VULNERABLE: "VU", ENDANGERED: "EN", "CRITICALLY ENDANGERED": "CR", "LEAST CONCERN": "LC" };
const __cap = (x) => (x ? x[0].toUpperCase() + x.slice(1) : null);
const __photo = (p) => (p && p.license_code && p.url ? { id: p.id, u: p.url.replace(/\/(square|small|medium|large|original|thumb)\.(\w+).*$/, "/square.$2"), w: p.original_dimensions?.width, h: p.original_dimensions?.height, lic: p.license_code, by: p.attribution_name || (p.attribution || "").replace(/^\(c\)\s*/i, "").replace(/,.*$/, "") } : null);
const __enCache = (window.__enCache = window.__enCache || {}); // taxon id -> { en, famEn }

async function __counts(placeId) {
  const out = [];
  for (let page = 1; page < 20; page++) {
    const d = await __get(`/observations/species_counts?place_id=${placeId}&taxon_id=3&quality_grade=research&per_page=500&page=${page}`);
    out.push(...d.results.filter((r) => r.taxon.rank === "species"));
    if (page * 500 >= d.total_results || !d.results.length) break;
  }
  return out;
}

async function __country(a3) {
  const L = (...a) => window.__regions.log.push(`[${a3}] ` + a.join(" "));
  const topo = (window.__topo = window.__topo || (await fetch(`${SITE}data/countries.json`).then((r) => r.json())));
  const cp = Object.values(topo.objects)[0].geometries.map((g) => g.properties).find((p) => p.a3 === a3);
  // iNaturalist place ids where the map's English name differs from iNaturalist's; more can be
  // passed as buildRegions({ countries, places: { A3: id } }).
  const KNOWN = { ECU: 7512, USA: 1, CZE: 8264, CIV: 8004, COG: 7046, TUR: 7183, CHN: 6903, MAC: 10301, MNP: 8355, ...window.__regions.places };
  let cid = KNOWN[a3];
  if (!cid) { // same name only: the first country in the list can be a neighbour (Congo / DR Congo)
    const d = await __get(`/places/autocomplete?q=${encodeURIComponent(cp.en)}&per_page=20`);
    const hit = d.results.find((p) => p.admin_level === 0 && __norm(p.name.replace(/^the /i, "")) === __norm(cp.en.replace(/^the /i, "")));
    cid = hit && hit.id;
  }
  if (!cid) { L("no iNat place"); return null; }
  const counts = await __counts(cid);
  L("country", cid, counts.length, "species");
  // Provinces / states
  // buildRegions({ ..., noProv: true }) saves the country list only; provinces then load live.
  const adm = window.__regions.noProv ? null : await fetch(`${SITE}data/admin1/${a3}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const provs = adm ? Object.values(adm.objects)[0].geometries.map((g) => g.properties) : [];
  const prov = {};
  for (const p of provs) {
    const key = p.iso || p.name;
    const names = [...new Set([p.name, p.name_es, p.name_en].filter(Boolean))];
    let hit = null;
    for (const q of names) {
      const d = await __get(`/places/autocomplete?q=${encodeURIComponent(q)}&per_page=20`);
      const inC = d.results.filter((x) => (x.ancestor_place_ids || []).includes(cid) && x.id !== cid);
      // Same name only (no "first province in the list" guess): a wrong match would show the wrong birds.
      const lv = (x) => x.admin_level === 10 || x.admin_level === 20;
      hit = inC.find((x) => x.admin_level === 10 && names.some((n) => __norm(n) === __norm(x.name)))
        || inC.find((x) => lv(x) && names.some((n) => __norm(n) === __norm(x.name)))
        || inC.find((x) => x.admin_level === 10 && names.some((n) => __norm(n).length > 3 && (__norm(x.name).includes(__norm(n)) || __norm(n).includes(__norm(x.name)))));
      if (hit) break;
    }
    if (!hit) { prov[key] = { name: p.name, inat: null, sp: [] }; L("unmatched", key, p.name); continue; }
    const pc = await __counts(hit.id);
    prov[key] = { name: p.name, inat: hit.id, inatName: hit.name, sp: pc.map((c) => [c.taxon.id, c.count]) };
    L("prov", key, p.name, "->", hit.id, hit.name, pc.length);
  }
  // Species details (Spanish names preferred for this country; establishment there).
  const ids = [...new Set(counts.map((c) => c.taxon.id).concat(Object.values(prov).flatMap((p) => p.sp.map((s) => s[0]))))];
  const byCount = new Map(counts.map((c) => [c.taxon.id, c]));
  const det = {};
  for (let i = 0; i < ids.length; i += 30) (await __get(`/taxa/${ids.slice(i, i + 30).join(",")}?locale=es&preferred_place_id=${cid}`)).results.forEach((t) => (det[t.id] = t));
  const needEn = ids.filter((id) => !__enCache[id]);
  for (let i = 0; i < needEn.length; i += 30) (await __get(`/taxa/${needEn.slice(i, i + 30).join(",")}?locale=en`)).results.forEach((t) => (__enCache[t.id] = { en: t.preferred_common_name || null, famEn: __cap((t.ancestors || []).find((a) => a.rank === "family")?.preferred_common_name) }));
  L("taxa", ids.length);
  // Recordings made in the country, most voted first.
  const snd = {};
  for (let page = 1; page <= (window.__regions.noProv ? 5 : 20); page++) {
    const d = await __get(`/observations?place_id=${cid}&taxon_id=3&sounds=true&quality_grade=research&order_by=votes&per_page=200&page=${page}`);
    d.results.forEach((o) => (o.sounds || []).forEach((s) => {
      if (!s.license_code || !s.file_url || !o.taxon) return;
      const id = o.taxon.rank === "species" ? o.taxon.id : o.taxon.rank === "subspecies" ? o.taxon.ancestor_ids.slice(-2)[0] : null;
      if (!id || (snd[id] && snd[id].length >= 2)) return;
      (snd[id] ||= []).push({ u: s.file_url, lic: s.license_code, by: s.attribution, obs: o.uri, at: o.place_guess || null });
    }));
    if (page * 200 >= d.total_results) break;
  }
  L("sounds for", Object.keys(snd).length, "species");
  const fams = {};
  const species = ids.map((id) => {
    const t = det[id]; if (!t) return null;
    const c = byCount.get(id);
    const fam = (t.ancestors || []).find((a) => a.rank === "family");
    const e = __enCache[id] || {};
    if (fam && !fams[fam.name]) fams[fam.name] = [__cap(fam.preferred_common_name), e.famEn || null];
    const est = t.establishment_means && t.establishment_means.place && t.establishment_means.place.id === cid ? t.establishment_means.establishment_means : null;
    const ph = __photo(t.default_photo) || (t.taxon_photos || []).map((tp) => __photo(tp.photo)).find(Boolean) || null;
    const cs = t.conservation_status;
    return {
      id, sci: t.name, es: t.preferred_common_name || null, en: e.en || t.english_common_name || null,
      n: c ? c.count : 0, fam: fam ? fam.name : null,
      est: est && est !== "native" ? est : null,
      iucn: (cs && __IUCN[String(cs.status).toUpperCase()]) || null,
      ph, snd: snd[id] || []
    };
  }).filter(Boolean).sort((a, b) => b.n - a.n);
  return {
    country: { a3, inat: cid, en: cp.en, es: cp.es },
    source: "iNaturalist API v1 (research-grade observations). Photos and sounds: CC licenses as listed.",
    generated: new Date().toISOString().slice(0, 10),
    total: species.length, fams, species, prov
  };
}

function buildRegions({ countries, places = {}, noProv = false }) {
  const R = window.__regions; R.done = false; R.noProv = noProv; R.queue = countries; R.places = { ...R.places, ...places };
  (async () => {
    for (const a3 of countries) {
      if (R.out[a3]) continue;
      try { const d = await __country(a3); if (d) { R.out[a3] = d; await __idbPut(a3, JSON.stringify(d)); } } catch (e) { R.log.push(`[${a3}] ERROR ${e}`); }
    }
    R.done = true;
  })();
  return "started";
}

// Each finished country is also kept in this origin's IndexedDB ("bl" / "kv"), so a reload loses nothing.
function __idb(mode, fn) {
  return new Promise((res, rej) => {
    const o = indexedDB.open("bl", 1);
    o.onupgradeneeded = () => o.result.createObjectStore("kv");
    o.onsuccess = () => { const tx = o.result.transaction("kv", mode); const r = fn(tx.objectStore("kv")); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); };
    o.onerror = () => rej(o.error);
  });
}
const __idbPut = (k, v) => __idb("readwrite", (st) => st.put(v, k));
const __idbGet = (k) => __idb("readonly", (st) => st.get(k));
// Download a set of saved countries (from memory or IndexedDB) as one JSON file.
async function downloadSaved(name, keys) {
  const parts = [];
  for (const k of keys) { const v = window.__regions.out[k] ? JSON.stringify(window.__regions.out[k]) : await __idbGet(k); if (v) parts.push(JSON.stringify(k) + ":" + v); }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["{" + parts.join(",") + "}"], { type: "application/json" }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  return parts.length;
}

function downloadRegions(name = "regions.json", keys) {
  const o = keys ? Object.fromEntries(keys.map((k) => [k, window.__regions.out[k]])) : window.__regions.out;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(o)], { type: "application/json" }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
