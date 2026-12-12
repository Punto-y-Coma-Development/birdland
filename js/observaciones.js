/* BirdLand – first version.
 * Data: iNaturalist API v1 (no key, CORS enabled). Optional: Xeno-canto API v3 (needs a free key).
 * Only Creative Commons licensed photos/sounds are shown in the gallery and players, always with attribution.
 */
(() => {
  "use strict";

  const INAT = "https://api.inaturalist.org/v1";
  const AVES = 3; // iNaturalist taxon id for birds
  const PER_PAGE = 60;

  // ---------- i18n ----------
  const T = {
    es: {
      region: "Región", search: "Buscar especie…", settings: "Ajustes", searchArea: "Buscar en esta zona",
      species: "Especies", more: "Cargar más", credits: "Datos e imágenes:", map: "Mapa",
      licNote: "Cada foto y sonido muestra su autor y licencia.", save: "Guardar", xcGet: "Obtener una clave",
      xcHelp: "Opcional: añade tu clave de API de Xeno-canto para escuchar más grabaciones. Se guarda solo en este navegador.",
      loading: "Cargando…", obs: "observaciones", speciesFound: "especies", error: "No se pudo cargar. Intenta de nuevo.",
      photos: "Fotos", sounds: "Cantos y llamados", about: "Sobre esta especie", noSounds: "No hay grabaciones con licencia abierta en esta zona.",
      noSoundsAnywhere: "No encontramos grabaciones con licencia abierta.", worldwideSounds: "Grabaciones de otras zonas",
      showOnMap: "Ver en el mapa", showAll: "Ver todas las aves", seenHere: "observaciones en esta zona",
      links: "Más información", xcSounds: "Grabaciones de Xeno-canto", xcFail: "Xeno-canto no respondió (¿clave válida?).",
      by: "por", license: "Licencia", status: "Estado de conservación", noResults: "Sin resultados en esta zona."
    },
    en: {
      region: "Region", search: "Search species…", settings: "Settings", searchArea: "Search this area",
      species: "Species", more: "Load more", credits: "Data & images:", map: "Map",
      licNote: "Every photo and sound shows its author and license.", save: "Save", xcGet: "Get a key",
      xcHelp: "Optional: add your Xeno-canto API key to hear more recordings. It is stored only in this browser.",
      loading: "Loading…", obs: "observations", speciesFound: "species", error: "Could not load. Please try again.",
      photos: "Photos", sounds: "Songs and calls", about: "About this species", noSounds: "No openly licensed recordings in this area.",
      noSoundsAnywhere: "No openly licensed recordings found.", worldwideSounds: "Recordings from other areas",
      showOnMap: "Show on map", showAll: "Show all birds", seenHere: "observations in this area",
      links: "Learn more", xcSounds: "Xeno-canto recordings", xcFail: "Xeno-canto did not respond (valid key?).",
      by: "by", license: "License", status: "Conservation status", noResults: "No results in this area."
    }
  };
  let lang = localStorage.getItem("bl_lang") || (navigator.language || "es").slice(0, 2);
  if (!T[lang]) lang = "es";
  const t = (k) => T[lang][k] || k;

  function applyI18n() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder)));
    document.querySelectorAll("[data-i18n-title]").forEach((el) => (el.title = t(el.dataset.i18nTitle)));
    $("#langBtn").textContent = lang === "es" ? "EN" : "ES";
    fillRegionSelect();
  }

  // ---------- helpers ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stripTags = (h) => new DOMParser().parseFromString(h || "", "text/html").body.textContent;
  const photoSize = (url, size) => (url || "").replace(/\/(square|small|medium|large|original|thumb)\.(\w+)(\?.*)?$/, `/${size}.$2`);
  const licenseLabel = (code) => (code ? code.toUpperCase() : "©");
  const licenseUrl = (code) => {
    if (!code) return null;
    if (code === "cc0") return "https://creativecommons.org/publicdomain/zero/1.0/";
    return `https://creativecommons.org/licenses/${code.replace(/^cc-/, "")}/4.0/`;
  };

  // Polite request queue: iNaturalist asks for ~1 request/second.
  const cache = new Map();
  let lastReq = 0;
  let chain = Promise.resolve();
  function getJSON(url) {
    if (cache.has(url)) return cache.get(url);
    const p = (chain = chain.then(async () => {
      const wait = Math.max(0, 1000 - (Date.now() - lastReq));
      if (wait) await new Promise((r) => setTimeout(r, wait));
      lastReq = Date.now();
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }));
    chain = p.catch(() => {});
    p.catch(() => cache.delete(url));
    cache.set(url, p);
    return p;
  }
  function inat(path, params) {
    const q = new URLSearchParams({ locale: lang, ...params });
    return getJSON(`${INAT}${path}?${q}`);
  }
  function setStatus(msg) { $("#status").textContent = msg || ""; $("#status").classList.toggle("show", !!msg); }

  // ---------- state ----------
  const regions = window.BIRDLAND_REGIONS;
  let region = regions.find((r) => r.id === (localStorage.getItem("bl_region") || "quito")) || regions[0];
  let bbox = region.bbox.slice(); // current search box
  let speciesPage = 1;
  let speciesTotal = 0;
  let speciesItems = [];
  let selectedTaxon = null;

  // ---------- map ----------
  const map = L.map("map", { zoomControl: true, worldCopyJump: true });
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  const cluster = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 45 });
  map.addLayer(cluster);

  const fitRegion = () => map.fitBounds([[region.bbox[0], region.bbox[1]], [region.bbox[2], region.bbox[3]]]);
  let ignoreMove = false;
  map.on("moveend", () => {
    if (ignoreMove) { ignoreMove = false; return; }
    $("#searchAreaBtn").classList.remove("hidden");
  });
  $("#searchAreaBtn").onclick = () => {
    const b = map.getBounds();
    bbox = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((n) => +n.toFixed(4));
    $("#searchAreaBtn").classList.add("hidden");
    reloadAll();
  };
  const boxParams = () => ({ swlat: bbox[0], swlng: bbox[1], nelat: bbox[2], nelng: bbox[3] });

  async function loadMarkers() {
    cluster.clearLayers();
    const params = {
      ...boxParams(), taxon_id: selectedTaxon ? selectedTaxon.id : AVES, quality_grade: "research",
      photos: "true", per_page: 200, order_by: "votes"
    };
    try {
      const data = await inat("/observations", params);
      data.results.forEach((o) => {
        if (!o.geojson || !o.taxon) return;
        const [lng, lat] = o.geojson.coordinates;
        const ph = o.photos && o.photos[0];
        const name = o.taxon.preferred_common_name || o.taxon.name;
        const m = L.marker([lat, lng]);
        m.bindPopup(
          `<div class="pop">${ph ? `<img src="${esc(photoSize(ph.url, "small"))}" alt="">` : ""}
           <b>${esc(name)}</b><br><i>${esc(o.taxon.name)}</i><br>
           <small>${esc(o.observed_on || "")} · ${esc(ph ? ph.attribution : "")}</small><br>
           <a href="#" data-taxon="${o.taxon.id}">${t("about")} →</a></div>`
        );
        cluster.addLayer(m);
      });
    } catch (e) { console.warn(e); }
  }
  map.on("popupopen", (e) => {
    const a = e.popup.getElement().querySelector("[data-taxon]");
    if (a) a.onclick = (ev) => { ev.preventDefault(); openSpecies(+a.dataset.taxon); };
  });

  // ---------- species list ----------
  async function loadSpecies(append = false) {
    if (!append) { speciesPage = 1; speciesItems = []; $("#speciesGrid").innerHTML = ""; }
    setStatus(t("loading"));
    try {
      const data = await inat("/observations/species_counts", {
        ...boxParams(), taxon_id: AVES, quality_grade: "research", per_page: PER_PAGE, page: speciesPage
      });
      speciesTotal = data.total_results;
      speciesItems = speciesItems.concat(data.results);
      renderSpecies();
      setStatus("");
    } catch (e) {
      console.warn(e); setStatus(t("error"));
    }
  }
  function renderSpecies() {
    const q = $("#searchBox").value.trim().toLowerCase();
    const items = speciesItems.filter(({ taxon }) =>
      !q || (taxon.preferred_common_name || "").toLowerCase().includes(q) || taxon.name.toLowerCase().includes(q));
    $("#speciesCount").textContent = `${speciesTotal} ${t("speciesFound")}`;
    $("#speciesGrid").innerHTML = items.length ? items.map(({ taxon, count }) => {
      const ph = taxon.default_photo;
      return `<button class="card" data-taxon="${taxon.id}">
        <div class="thumb" style="background-image:url('${esc(ph ? ph.medium_url : "")}')"></div>
        <div class="card-txt"><b>${esc(taxon.preferred_common_name || taxon.name)}</b>
        <i>${esc(taxon.name)}</i><small>${count} ${t("obs")}</small></div></button>`;
    }).join("") : `<p class="muted">${t("noResults")}</p>`;
    $("#moreBtn").classList.toggle("hidden", speciesItems.length >= speciesTotal);
  }
  $("#speciesGrid").onclick = (e) => {
    const c = e.target.closest("[data-taxon]");
    if (c) openSpecies(+c.dataset.taxon);
  };
  $("#moreBtn").onclick = () => { speciesPage++; loadSpecies(true); };
  $("#searchBox").oninput = renderSpecies;

  // ---------- species detail ----------
  async function openSpecies(id) {
    $("#detail").classList.remove("hidden");
    $("#detailBody").innerHTML = `<p class="muted">${t("loading")}</p>`;
    try {
      const { results: [taxon] } = await inat(`/taxa/${id}`, {});
      const photos = (taxon.taxon_photos || []).map((tp) => tp.photo).filter((p) => p.license_code).slice(0, 8);
      const name = taxon.preferred_common_name || taxon.name;
      const cs = taxon.conservation_status;
      $("#detailBody").innerHTML = `
        <h2>${esc(name)}</h2>
        <p class="sci"><i>${esc(taxon.name)}</i> · ${esc((taxon.ancestors || []).filter((a) => a.rank === "family").map((a) => a.name).join(""))}</p>
        ${cs ? `<p class="badge">${t("status")}: ${esc(cs.status_name || cs.status)} (${esc(cs.authority || "")})</p>` : ""}
        <div class="actions">
          <button id="showOnMap">${t("showOnMap")}</button>
          ${selectedTaxon ? `<button id="showAll" class="ghost">${t("showAll")}</button>` : ""}
        </div>
        <h3>${t("photos")}</h3>
        <div class="gallery">${photos.map((p) => `
          <figure><img src="${esc(p.medium_url || photoSize(p.url, "medium"))}" data-full="${esc(p.original_url || p.large_url || photoSize(p.url, "original"))}" onerror="this.closest('figure').remove()"
            data-cap="${esc(p.attribution)} · ${esc(licenseLabel(p.license_code))}" loading="lazy" alt="${esc(name)}">
          <figcaption>${esc(p.attribution)} · <a href="${licenseUrl(p.license_code)}" target="_blank" rel="noopener">${esc(licenseLabel(p.license_code))}</a></figcaption></figure>`).join("")}
        </div>
        <h3>${t("sounds")}</h3>
        <div id="soundList" class="sounds"><p class="muted">${t("loading")}</p></div>
        <div id="xcList" class="sounds"></div>
        ${taxon.wikipedia_summary ? `<h3>${t("about")}</h3><p class="wiki">${esc(stripTags(taxon.wikipedia_summary))}</p>` : ""}
        <h3>${t("links")}</h3>
        <p class="links">
          <a href="https://www.inaturalist.org/taxa/${taxon.id}" target="_blank" rel="noopener">iNaturalist</a>
          ${taxon.wikipedia_url ? ` · <a href="${esc(taxon.wikipedia_url)}" target="_blank" rel="noopener">Wikipedia</a>` : ""}
          · <a href="https://xeno-canto.org/explore?query=${encodeURIComponent(taxon.name)}" target="_blank" rel="noopener">Xeno-canto</a>
          · <a href="https://ebird.org/search?q=${encodeURIComponent(taxon.name)}" target="_blank" rel="noopener">eBird</a>
        </p>`;
      $("#showOnMap").onclick = () => { selectedTaxon = taxon; $("#detail").classList.add("hidden"); fitBox(); loadMarkers(); };
      const sa = $("#showAll"); if (sa) sa.onclick = () => { selectedTaxon = null; $("#detail").classList.add("hidden"); loadMarkers(); };
      loadSounds(taxon);
      loadXenoCanto(taxon);
    } catch (e) {
      console.warn(e);
      $("#detailBody").innerHTML = `<p>${t("error")}</p>`;
    }
  }
  function fitBox() { ignoreMove = true; map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]]); }

  function soundHtml(s, o) {
    return `<div class="sound">
      <audio controls preload="none" src="${esc(s.file_url)}"></audio>
      <small>${esc(s.attribution)} · <a href="${licenseUrl(s.license_code)}" target="_blank" rel="noopener">${esc(licenseLabel(s.license_code))}</a>
      · ${esc(o.place_guess || "")} ${o.observed_on ? "· " + esc(o.observed_on) : ""}
      · <a href="${esc(o.uri)}" target="_blank" rel="noopener">iNat</a></small></div>`;
  }
  async function fetchSounds(taxonId, box) {
    const data = await inat("/observations", {
      ...(box || {}), taxon_id: taxonId, sounds: "true", per_page: 30, order_by: "votes"
    });
    const out = [];
    data.results.forEach((o) => (o.sounds || []).forEach((s) => { if (s.license_code && s.file_url) out.push(soundHtml(s, o)); }));
    return out.slice(0, 6);
  }
  async function loadSounds(taxon) {
    const el = $("#soundList");
    try {
      let local = await fetchSounds(taxon.id, boxParams());
      if (local.length) { el.innerHTML = local.join(""); return; }
      const world = await fetchSounds(taxon.id, null);
      el.innerHTML = `<p class="muted">${t("noSounds")}</p>` +
        (world.length ? `<p><b>${t("worldwideSounds")}</b></p>${world.join("")}` : `<p class="muted">${t("noSoundsAnywhere")}</p>`);
    } catch (e) { el.innerHTML = `<p class="muted">${t("error")}</p>`; }
  }

  // Optional Xeno-canto (API v3 requires a personal key).
  async function loadXenoCanto(taxon) {
    const key = localStorage.getItem("bl_xc_key");
    const el = $("#xcList");
    if (!key || taxon.rank !== "species") return;
    el.innerHTML = `<p class="muted">Xeno-canto: ${t("loading")}</p>`;
    try {
      const [gen, sp] = taxon.name.split(" ");
      const query = `gen:${gen} sp:${sp} cnt:ecuador`;
      const res = await fetch(`https://xeno-canto.org/api/3/recordings?query=${encodeURIComponent(query)}&key=${encodeURIComponent(key)}`);
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      const recs = (data.recordings || []).sort((a, b) => (a.q || "Z").localeCompare(b.q || "Z")).slice(0, 6);
      el.innerHTML = recs.length ? `<p><b>${t("xcSounds")}</b></p>` + recs.map((r) => `
        <div class="sound"><audio controls preload="none" src="${esc(r.file)}"></audio>
        <small>${esc(r.type)} · ${esc(r.rec)} · ${esc(r.loc)} · <a href="https:${esc(r.lic)}" target="_blank" rel="noopener">${t("license")}</a>
        · <a href="https://xeno-canto.org/${esc(r.id)}" target="_blank" rel="noopener">XC${esc(r.id)}</a></small></div>`).join("") : "";
    } catch (e) { console.warn(e); el.innerHTML = `<p class="muted">${t("xcFail")}</p>`; }
  }

  // ---------- lightbox ----------
  $("#detailBody").addEventListener("click", (e) => {
    const img = e.target.closest("img[data-full]");
    if (!img) return;
    $("#lightboxImg").src = img.dataset.full;
    $("#lightboxCaption").textContent = img.dataset.cap;
    $("#lightbox").classList.remove("hidden");
  });
  $("#lightbox").onclick = () => $("#lightbox").classList.add("hidden");
  $("#closeDetail").onclick = () => $("#detail").classList.add("hidden");
  $("#detail").onclick = (e) => { if (e.target.id === "detail") $("#detail").classList.add("hidden"); };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") ["#lightbox", "#detail", "#settings"].forEach((s) => $(s).classList.add("hidden"));
  });

  // ---------- settings / language / region ----------
  $("#settingsBtn").onclick = () => { $("#xcKey").value = localStorage.getItem("bl_xc_key") || ""; $("#settings").classList.remove("hidden"); };
  $("#closeSettings").onclick = () => $("#settings").classList.add("hidden");
  $("#saveSettings").onclick = () => {
    const v = $("#xcKey").value.trim();
    v ? localStorage.setItem("bl_xc_key", v) : localStorage.removeItem("bl_xc_key");
    $("#settings").classList.add("hidden");
  };
  $("#langBtn").onclick = () => {
    lang = lang === "es" ? "en" : "es"; localStorage.setItem("bl_lang", lang);
    applyI18n(); reloadAll();
  };
  function fillRegionSelect() {
    $("#regionSelect").innerHTML = regions.map((r) => `<option value="${r.id}" ${r.id === region.id ? "selected" : ""}>${esc(r.name[lang])}</option>`).join("");
  }
  $("#regionSelect").onchange = (e) => {
    region = regions.find((r) => r.id === e.target.value);
    localStorage.setItem("bl_region", region.id);
    bbox = region.bbox.slice(); selectedTaxon = null;
    ignoreMove = true; fitRegion(); $("#searchAreaBtn").classList.add("hidden");
    reloadAll();
  };

  function reloadAll() { loadSpecies(); loadMarkers(); }

  // ---------- start ----------
  applyI18n();
  ignoreMove = true;
  fitRegion();
  reloadAll();
})();
