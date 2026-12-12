/* BirdLand birds: region -> species list (iNaturalist), masonry grid with
 * transparent cutouts, and the species detail drawer (photos, sounds, text).
 * Data: iNaturalist API v1 (no key, ~1 request/second). Cutouts: data/cutouts.json.
 */
(() => {
  "use strict";
  const INAT = "https://api.inaturalist.org/v1";
  const AVES = 3;
  const PER_PAGE = 30;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stripTags = (h) => new DOMParser().parseFromString(h || "", "text/html").body.textContent;
  const licLabel = (c) => (c ? c.toUpperCase().replace("CC-", "CC ") : "©");
  const licUrl = (c) => !c ? "#" : c === "cc0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : `https://creativecommons.org/licenses/${c.replace(/^cc-/, "")}/4.0/`;
  const photoSize = (url, size) => (url || "").replace(/\/(square|small|medium|large|original|thumb)\.(\w+)(\?.*)?$/, `/${size}.$2`);

  // ---------- polite request queue (iNaturalist asks ~1 req/s) ----------
  const cache = new Map();
  let last = 0, chain = Promise.resolve();
  function getJSON(url) {
    if (cache.has(url)) return cache.get(url);
    const p = (chain = chain.then(async () => {
      const wait = Math.max(0, 1000 - (Date.now() - last));
      if (wait) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }));
    chain = p.catch(() => {});
    p.catch(() => cache.delete(url));
    cache.set(url, p);
    return p;
  }
  const inat = (path, params, lang) => getJSON(`${INAT}${path}?${new URLSearchParams({ locale: lang, ...params })}`);

  // ---------- cutouts manifest ----------
  let cutouts = new Map(), manifest = [];
  const ready = fetch("data/cutouts.json").then((r) => r.json()).then((d) => {
    manifest = d.species; manifest.forEach((s) => cutouts.set(s.id, s));
  }).catch(() => {});

  // ---------- region -> iNaturalist place ----------
  // Guess: iNat "standard" places use admin_level 0 for countries and 10 for states/provinces.
  const PLACE_CACHE_KEY = "bl_places_v1";
  const placeCache = JSON.parse(localStorage.getItem(PLACE_CACHE_KEY) || "{}");
  const KNOWN = { "country:ECU": 7512 };
  const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  async function placeFor(sel, lang) {
    if (sel.level === "world") return { params: {} };
    const key = sel.level === "country" ? `country:${sel.country.a3}` : `prov:${sel.country.a3}:${sel.province.iso || sel.province.local}`;
    let id = KNOWN[key] || placeCache[key];
    if (id === undefined) {
      try {
        if (sel.level === "country") {
          const d = await inat("/places/autocomplete", { q: sel.country.en, per_page: 20 }, lang);
          const hit = d.results.find((p) => p.admin_level === 0 && norm(p.name) === norm(sel.country.en)) || d.results.find((p) => p.admin_level === 0);
          id = hit ? hit.id : null;
        } else {
          const countryPlace = await placeFor({ level: "country", country: sel.country }, lang);
          const cid = countryPlace.params.place_id;
          const names = [sel.province.local, sel.province.en].filter(Boolean);
          for (const q of names) {
            const d = await inat("/places/autocomplete", { q, per_page: 20 }, lang);
            const inCountry = d.results.filter((p) => !cid || (p.ancestor_place_ids || []).includes(cid));
            const hit = inCountry.find((p) => p.admin_level === 10 && norm(p.name) === norm(q)) || inCountry.find((p) => p.admin_level === 10) || inCountry.find((p) => norm(p.name) === norm(q));
            if (hit) { id = hit.id; break; }
          }
          id = id || null;
        }
      } catch { id = undefined; }
      if (id !== undefined) { placeCache[key] = id; localStorage.setItem(PLACE_CACHE_KEY, JSON.stringify(placeCache)); }
    }
    if (id) return { params: { place_id: id } };
    // Fallback: bounding box of the shape (approximate; can include neighbours).
    const f = (sel.province || sel.country).feature, [[w, s], [e, n]] = d3.geoBounds(f);
    return { params: { swlat: s.toFixed(3), swlng: w.toFixed(3), nelat: n.toFixed(3), nelng: e.toFixed(3) }, approx: true };
  }

  // Offline / first-paint list from the curated cutouts (Quito -> Pichincha, Ecuador).
  function curatedFor(sel) {
    let key = null;
    if (sel.level === "country" && sel.country.a3 === "ECU") key = "ecuador";
    if (sel.level === "province" && sel.country.a3 === "ECU" && /pichincha/i.test(sel.province.local)) key = "quito";
    if (!key) return [];
    return manifest.filter((s) => s.regions[key]).sort((a, b) => b.regions[key] - a.regions[key])
      .map((s) => ({ count: s.regions[key], taxon: { id: s.id, name: s.sci, preferred_common_name: null, _es: s.es, _en: s.en } }));
  }

  // ---------- masonry grid ----------
  class BirdGrid {
    constructor(el, { lang = "es", t, onOpen, onStatus } = {}) {
      this.el = el; this.lang = lang; this.t = t; this.onOpen = onOpen; this.onStatus = onStatus || (() => {});
      this.items = []; this.page = 1; this.total = 0; this.sel = null; this.query = "";
      this.io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-visible"); this.io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
      new ResizeObserver(() => this.layout()).observe(el);
      el.addEventListener("click", (e) => { const c = e.target.closest("[data-taxon]"); if (c) this.onOpen(+c.dataset.taxon); });
    }
    async load(sel, append = false) {
      await ready;
      this.sel = sel;
      const token = (this.token = Symbol());
      if (!append) {
        this.page = 1; this.items = []; this.total = 0;
        const cur = curatedFor(sel);
        if (cur.length) { this.items = cur; this.total = cur.length; this.render(); }
        else this.skeleton();
      }
      this.onStatus({ loading: true });
      try {
        const place = await placeFor(sel, this.lang);
        const data = await inat("/observations/species_counts", { ...place.params, taxon_id: AVES, quality_grade: "research", per_page: PER_PAGE, page: this.page }, this.lang);
        if (token !== this.token) return;
        this.total = data.total_results;
        this.items = append ? this.items.concat(data.results) : data.results;
        this.render();
        this.onStatus({ loading: false, total: this.total, approx: place.approx, more: this.items.length < this.total });
      } catch (e) {
        console.warn(e);
        if (token !== this.token) return;
        if (!this.items.length) this.el.innerHTML = "";
        this.onStatus({ loading: false, error: true, total: this.items.length, offline: this.items.length > 0 });
      }
    }
    more() { this.page++; return this.load(this.sel, true); }
    filter(q) { this.query = q.trim().toLowerCase(); this.render(); }
    skeleton() {
      this.el.innerHTML = Array.from({ length: 10 }, (_, i) => `<div class="skeleton" style="--rows:${24 + ((i * 7) % 4) * 8};--cols:${i % 5 === 0 ? 2 : 1}"></div>`).join("");
    }
    name(tx) { return (this.lang === "es" ? tx._es : tx._en) || tx.preferred_common_name || (cutouts.get(tx.id) || {})[this.lang] || tx.name; }
    render() {
      const q = this.query;
      const list = this.items.filter(({ taxon }) => !q || norm(this.name(taxon)).includes(norm(q)) || taxon.name.toLowerCase().includes(q));
      if (!list.length) { this.el.innerHTML = `<p class="muted">${this.t("noResults")}</p>`; return; }
      this.el.innerHTML = list.map(({ taxon, count }, i) => this.card(taxon, count, i)).join("");
      this.el.querySelectorAll("[data-reveal]").forEach((c) => this.io.observe(c));
      this.layout();
    }
    card(tx, count, i) {
      const cut = cutouts.get(tx.id);
      const ph = tx.default_photo;
      let img, w, h, credit, isPhoto = false;
      if (cut) { img = cut.img; w = cut.w; h = cut.h; credit = cut.attribution; }
      else if (ph) {
        img = ph.medium_url || photoSize(ph.url, "medium");
        w = (ph.original_dimensions || {}).width || 4; h = (ph.original_dimensions || {}).height || 3;
        credit = ph.attribution; isPhoto = true;
      } else { img = ""; w = 4; h = 3; isPhoto = true; }
      // Size rhythm: some cards span two columns; heights follow each bird's own shape.
      const wide = (i % 7 === 0) || (w / h > 1.6 && i % 3 === 0);
      const mood = 1 + ((tx.id * 7 + i) % 6);
      const name = this.name(tx);
      return `<button class="bird-card mood-${mood}${isPhoto ? " bird-card--photo" : ""}" data-taxon="${tx.id}" data-ar="${(w / h).toFixed(3)}" data-reveal="grow" style="--i:${i % 6};--cols:${wide ? 2 : 1}">
        <span class="bird-card__media">${img ? `<img src="${esc(img)}" alt="${esc(name)}" loading="lazy" decoding="async">` : ""}</span>
        <span class="bird-card__body"><span class="bird-card__name">${esc(name)}</span><span class="bird-card__sci">${esc(tx.name)}</span>
        <span class="bird-card__meta"><span class="chip">${count} ${this.t("obs")}</span>${cut ? "" : `<span class="chip">${this.t("photo")}</span>`}</span></span>
        ${credit ? `<span class="bird-card__credit">${esc(credit)}</span>` : ""}
      </button>`;
    }
    layout() {
      const cols = getComputedStyle(this.el).gridTemplateColumns.split(" ").filter(Boolean);
      if (!cols.length) return;
      const colW = parseFloat(cols[0]), gap = parseFloat(getComputedStyle(this.el).rowGap) || 16, row = 8;
      this.el.querySelectorAll(".bird-card").forEach((c, i) => {
        const span = Math.min(+getComputedStyle(c).getPropertyValue("--cols") || 1, cols.length);
        const w = colW * span + gap * (span - 1) - 32;
        let ar = +c.dataset.ar || 1.3;
        ar = Math.max(.65, Math.min(ar, 2.2));
        const vary = [1, 1.15, .92, 1.3][(i * 5) % 4];                // extra height rhythm
        const h = (w / ar) * vary + 110;                               // media + text
        c.style.setProperty("--rows", Math.ceil((h + gap) / (row + gap)));
      });
    }
  }

  // ---------- species detail drawer ----------
  function openDetail({ id, lang, t, regionParams }) {
    const drawer = $("#detail"), body = $("#detailBody");
    drawer.classList.add("is-open"); drawer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    body.innerHTML = `<div class="skeleton" style="height:260px;margin-top:3rem"></div>`;
    const cut = cutouts.get(id);
    inat(`/taxa/${id}`, {}, lang).then(({ results: [tx] }) => {
      const name = tx.preferred_common_name || (cut && cut[lang]) || tx.name;
      const photos = (tx.taxon_photos || []).map((p) => p.photo).filter((p) => p.license_code).slice(0, 9);
      const cs = tx.conservation_status;
      const hero = cut ? `<img src="${esc(cut.img)}" alt="${esc(name)}">`
        : photos[0] ? `<img class="is-photo" src="${esc(photos[0].large_url || photoSize(photos[0].url, "large"))}" alt="${esc(name)}">` : "";
      body.innerHTML = `
        <span class="eyebrow">${esc((tx.ancestors || []).filter((a) => a.rank === "family").map((a) => a.name).join("") || "Aves")}</span>
        <h2 id="detailTitle" style="margin-top:.5rem">${esc(name)}</h2>
        <p class="sci">${esc(tx.name)}</p>
        <div class="row">${cs ? `<span class="chip chip--danger">${t("status")}: ${esc(cs.status_name || cs.status)}</span>` : ""}<span class="chip chip--leaf">${(tx.observations_count || 0).toLocaleString()} ${t("obsWorld")}</span></div>
        <div class="drawer__hero">${hero}</div>
        ${cut ? `<p class="credit">${t("cutoutCredit")} ${esc(cut.attribution)} · <a href="${licUrl(cut.license)}" target="_blank" rel="noopener">${licLabel(cut.license)}</a> · <a href="${esc(cut.source)}" target="_blank" rel="noopener">iNaturalist</a></p>` : ""}
        ${tx.wikipedia_summary ? `<h3>${t("about")}</h3><p>${esc(stripTags(tx.wikipedia_summary))}</p>` : ""}
        <h3>${t("sounds")}</h3><div id="soundList"><div class="skeleton" style="height:60px"></div></div>
        <h3>${t("photos")}</h3>
        <div class="gallery">${photos.map((p) => `<figure><img src="${esc(p.medium_url || photoSize(p.url, "medium"))}" data-full="${esc(p.original_url || p.large_url || photoSize(p.url, "original"))}" data-cap="${esc(p.attribution)} · ${licLabel(p.license_code)}" loading="lazy" alt="${esc(name)}" onerror="this.closest('figure').remove()"><figcaption>${esc(p.attribution)} · <a href="${licUrl(p.license_code)}" target="_blank" rel="noopener">${licLabel(p.license_code)}</a></figcaption></figure>`).join("")}</div>
        <h3>${t("links")}</h3>
        <p class="row"><a class="btn btn--sm btn--ghost" href="https://www.inaturalist.org/taxa/${tx.id}" target="_blank" rel="noopener">iNaturalist</a>
          ${tx.wikipedia_url ? `<a class="btn btn--sm btn--ghost" href="${esc(tx.wikipedia_url)}" target="_blank" rel="noopener">Wikipedia</a>` : ""}
          <a class="btn btn--sm btn--ghost" href="https://xeno-canto.org/explore?query=${encodeURIComponent(tx.name)}" target="_blank" rel="noopener">Xeno-canto</a>
          <a class="btn btn--sm btn--ghost" href="https://ebird.org/search?q=${encodeURIComponent(tx.name)}" target="_blank" rel="noopener">eBird</a></p>`;
      loadSounds(tx, lang, t, regionParams);
    }).catch(() => { body.innerHTML = `<p style="margin-top:3rem">${t("error")}</p>`; });
  }
  async function loadSounds(tx, lang, t, regionParams) {
    const el = $("#soundList");
    const fetchS = async (params) => {
      const d = await inat("/observations", { ...params, taxon_id: tx.id, sounds: "true", per_page: 20, order_by: "votes" }, lang);
      const out = [];
      d.results.forEach((o) => (o.sounds || []).forEach((s) => { if (s.license_code && s.file_url) out.push(`<div class="sound"><audio controls preload="none" src="${esc(s.file_url)}"></audio><small>${esc(s.attribution)} · <a href="${licUrl(s.license_code)}" target="_blank" rel="noopener">${licLabel(s.license_code)}</a> · ${esc(o.place_guess || "")} · <a href="${esc(o.uri)}" target="_blank" rel="noopener">iNat</a></small></div>`); }));
      return out.slice(0, 5);
    };
    try {
      let s = regionParams && Object.keys(regionParams).length ? await fetchS(regionParams) : [];
      if (!s.length) s = await fetchS({});
      if (el.isConnected) el.innerHTML = s.length ? s.join("") : `<p class="muted">${t("noSounds")}</p>`;
    } catch { if (el.isConnected) el.innerHTML = `<p class="muted">${t("error")}</p>`; }
  }

  window.BirdData = { BirdGrid, openDetail, placeFor, inat, ready, cutouts: () => cutouts, manifest: () => manifest };
})();
