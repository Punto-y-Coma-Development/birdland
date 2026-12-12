/* BirdLand birds: region -> species list (iNaturalist), masonry grid with
 * transparent cutouts, and the species view (photos, sounds, text).
 * Data: iNaturalist API v1 (no key, ~1 request/second). Cutouts: data/cutouts.json.
 */
(() => {
  "use strict";
  const INAT = "https://api.inaturalist.org/v1";
  const AVES = 3;
  const PAGE_SIZES = [24, 48, 96];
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
  const KNOWN = { "country:ECU": 7512, "prov:ECU:EC-P": 10011 };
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

  // ---------- saved (checked-in) datasets ----------
  // Built from iNaturalist with tools/build_place_dataset.js; the grid and species view
  // work from these files with no live API calls. Key: "<A3>:<ISO 3166-2>".
  const LOCAL = { "ECU:EC-P": "data/places/ecu-pichincha.json" };
  const localCache = new Map();
  function localFor(sel) {
    if (!sel || sel.level !== "province") return Promise.resolve(null);
    const url = LOCAL[`${sel.country.a3}:${sel.province.iso}`];
    if (!url) return Promise.resolve(null);
    if (!localCache.has(url)) localCache.set(url, fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d) d.byId = new Map(d.species.map((x) => [x.id, x]));
      return d;
    }).catch(() => null));
    return localCache.get(url);
  }
  let currentLocal = null; // dataset of the selected place, if any
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const photoCredit = (p) => `© ${p.by} · ${licLabel(p.lic)}`;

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
    constructor(el, { lang = "es", t, onOpen, onStatus, onFamilies, onPage } = {}) {
      this.el = el; this.lang = lang; this.t = t; this.onOpen = onOpen; this.onStatus = onStatus || (() => {}); this.onFamilies = onFamilies || (() => {});
      this.onPage = onPage || (() => {});
      this.items = []; this.page = 1; this.total = 0; this.sel = null; this.query = "";
      const saved = +localStorage.getItem("bl_page_size");
      this.size = PAGE_SIZES.includes(saved) ? saved : 48;
      this.io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-visible"); this.io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
      new ResizeObserver(() => this.layout()).observe(el);
      el.addEventListener("click", (e) => { const c = e.target.closest("[data-taxon]"); if (c) this.onOpen(+c.dataset.taxon); });
    }
    // Load a place (page 1) or, with keepPage, re-fetch the current page.
    async load(sel, { keepPage = false } = {}) {
      await ready;
      this.sel = sel;
      const token = (this.token = Symbol());
      if (!keepPage) {
        this.page = 1;
        this.local = currentLocal = await localFor(sel);
        if (token !== this.token) return;
        this.family = null;
        this.onFamilies(this.local ? this.families() : []);
        if (this.local) {
          this.items = this.local.species.map((x) => ({ count: x.n, taxon: { id: x.id, name: x.sci, _es: cap(x.es), _en: x.en }, local: x }));
          this.total = this.items.length;
          this.render();
          return;
        }
        this.items = []; this.total = 0;
        const cur = curatedFor(sel);
        if (cur.length) { this.items = cur.slice(0, this.size); this.total = cur.length; this.render(); }
        else { this.skeleton(); this.emitPage(0); }
      } else if (this.local) { this.render(); return; }
      else this.skeleton();
      this.onStatus({ loading: true });
      try {
        const place = await placeFor(sel, this.lang);
        const data = await inat("/observations/species_counts", { ...place.params, taxon_id: AVES, quality_grade: "research", per_page: this.size, page: this.page }, this.lang);
        if (token !== this.token) return;
        this.total = data.total_results;
        this.items = data.results;
        this.approx = place.approx;
        this.render();
        this.onStatus({ loading: false, total: this.total, approx: place.approx });
      } catch (e) {
        console.warn(e);
        if (token !== this.token) return;
        if (!this.items.length) this.el.innerHTML = "";
        this.onStatus({ loading: false, error: true, total: this.items.length, offline: this.items.length > 0 });
        this.emitPage(this.items.length);
      }
    }
    pages(matched) { return Math.max(1, Math.ceil(matched / this.size)); }
    emitPage(matched) {
      const pages = this.pages(matched), from = matched ? (this.page - 1) * this.size + 1 : 0;
      this.onPage({ page: this.page, pages, size: this.size, sizes: PAGE_SIZES, from, to: Math.min(this.page * this.size, matched), total: matched });
    }
    goTo(n) {
      const matched = this.local ? this.matched().length : this.total;
      n = Math.max(1, Math.min(this.pages(matched), n));
      if (n === this.page) return;
      this.page = n;
      return this.load(this.sel, { keepPage: true });
    }
    setSize(size) {
      if (!PAGE_SIZES.includes(size) || size === this.size) return;
      const first = (this.page - 1) * this.size; // keep the first visible bird on screen
      this.size = size; localStorage.setItem("bl_page_size", size);
      this.page = Math.floor(first / size) + 1;
      return this.load(this.sel, { keepPage: true });
    }
    filter(q) { this.query = q.trim().toLowerCase(); if (this.local) this.page = 1; this.render(); }
    setFamily(f) { this.family = f || null; this.page = 1; this.render(); }
    // Families of the saved dataset, biggest first: [{ fam, label, n }]
    families() {
      const m = new Map();
      this.local.species.forEach((x) => {
        if (!x.fam) return;
        const e = m.get(x.fam) || { fam: x.fam, label: ((this.lang === "es" ? x.famEs : x.famEn) || x.fam).split(",")[0], n: 0 };
        e.n++; m.set(x.fam, e);
      });
      return [...m.values()].sort((a, b) => b.n - a.n);
    }
    skeleton() {
      this.el.innerHTML = Array.from({ length: Math.min(this.size, 12) }, (_, i) => `<div class="skeleton" style="--rows:${24 + ((i * 7) % 4) * 8};--cols:${i % 5 === 0 ? 2 : 1}"></div>`).join("");
    }
    name(tx) { return (this.lang === "es" ? tx._es : tx._en) || tx.preferred_common_name || (cutouts.get(tx.id) || {})[this.lang] || tx.name; }
    // Items passing the name filter and the family chip.
    matched() {
      const q = this.query;
      let list = this.items.filter(({ taxon }) => !q || norm(this.name(taxon)).includes(norm(q)) || taxon.name.toLowerCase().includes(q));
      if (this.local && this.family) list = list.filter((it) => it.local.fam === this.family);
      return list;
    }
    render() {
      let list = this.matched();
      const matched = list.length;
      if (this.local) {
        // Saved dataset: everything is in memory, so filter first, then paginate.
        this.page = Math.min(this.page, this.pages(matched));
        list = list.slice((this.page - 1) * this.size, this.page * this.size);
        const d = this.local;
        this.onStatus({ loading: false, total: matched, of: d.total, saved: d.generated, filtered: matched !== d.total });
        this.emitPage(matched);
      } else {
        // Live iNaturalist: the API pages; the name filter narrows the page on screen.
        this.emitPage(this.total);
      }
      if (!list.length) { this.el.innerHTML = `<p class="muted">${this.t("noResults")}</p>`; return; }
      this.el.innerHTML = list.map((it, i) => this.card(it.taxon, it.count, i, it.local)).join("");
      this.el.querySelectorAll("[data-reveal]").forEach((c) => this.io.observe(c));
      this.layout();
    }
    card(tx, count, i, loc) {
      const cut = cutouts.get(tx.id);
      const ph = tx.default_photo;
      let img, w, h, credit, isPhoto = false;
      if (cut) { img = cut.img; w = cut.w; h = cut.h; credit = cut.attribution; }
      else if (loc && loc.ph) {
        img = photoSize(loc.ph.u, "medium"); w = loc.ph.w || 4; h = loc.ph.h || 3;
        credit = photoCredit(loc.ph); isPhoto = true;
      }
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
        <span class="bird-card__meta"><span class="chip">${count.toLocaleString()} ${this.t("obs")}</span>${loc && loc.est === "endemic" ? `<span class="chip chip--leaf">${this.t("endemic")}</span>` : ""}${loc && loc.snd && loc.snd.length ? `<span class="chip" title="${this.t("hasSong")}">♪</span>` : ""}${cut ? "" : `<span class="chip">${this.t("photo")}</span>`}</span></span>
        ${credit ? `<span class="bird-card__credit">${esc(credit)}</span>` : ""}
      </button>`;
    }
    layout() {
      const cols = getComputedStyle(this.el).gridTemplateColumns.split(" ").filter(Boolean);
      if (!cols.length) return;
      if (this.el.classList.contains("is-list")) return;
      const colW = parseFloat(cols[0]), gap = parseFloat(getComputedStyle(this.el).rowGap) || 8, row = 4;
      this.el.querySelectorAll(".bird-card").forEach((c, i) => {
        const span = Math.min(+getComputedStyle(c).getPropertyValue("--cols") || 1, cols.length);
        const w = colW * span + gap * (span - 1) - 12;
        let ar = +c.dataset.ar || 1.3;
        ar = Math.max(.65, Math.min(ar, 2.2));
        const vary = [1, 1.15, .92, 1.3][(i * 5) % 4];                // extra height rhythm
        const media = Math.min((w / ar) * vary, w * 1.15, 300);        // keep tall birds from dominating
        const h = media + 62;                                          // media + compact text block
        c.style.setProperty("--rows", Math.ceil((h + gap) / (row + gap)));
      });
    }
  }

  // ---------- species view (centered modal) ----------
  // Two columns on wide screens: media (hero, photos) | facts (name, text, sounds, links).
  const speciesLayout = (o) => `
    <article class="species">
      <div class="species__media">
        <div class="species__hero">${o.hero}</div>
        ${o.heroCredit || ""}
        ${o.gallery ? `<h3>${o.t("photos")}</h3><div class="gallery">${o.gallery}</div>` : ""}
      </div>
      <div class="species__info">
        <span class="eyebrow">${esc(o.fam || "Aves")}</span>
        <h2 id="detailTitle">${esc(o.name)}</h2>
        <p class="sci">${o.sci}</p>
        <div class="row">${o.chips}</div>
        ${o.where || ""}
        ${o.about || ""}
        <h3>${o.t("sounds")}</h3><div id="soundList">${o.sounds}</div>
        <h3>${o.t("links")}</h3>
        <p class="row">${o.links}</p>
      </div>
    </article>`;
  const linkBtns = (id, sci, wikiUrl) => `<a class="btn btn--sm btn--ghost" href="https://www.inaturalist.org/taxa/${id}" target="_blank" rel="noopener">iNaturalist</a>
    ${wikiUrl ? `<a class="btn btn--sm btn--ghost" href="${esc(wikiUrl)}" target="_blank" rel="noopener">Wikipedia</a>` : ""}
    <a class="btn btn--sm btn--ghost" href="https://xeno-canto.org/explore?query=${encodeURIComponent(sci)}" target="_blank" rel="noopener">Xeno-canto</a>
    <a class="btn btn--sm btn--ghost" href="https://ebird.org/search?q=${encodeURIComponent(sci)}" target="_blank" rel="noopener">eBird</a>`;
  const cutCredit = (cut, t) => `<p class="credit">${t("cutoutCredit")} ${esc(cut.attribution)} · <a href="${licUrl(cut.license)}" target="_blank" rel="noopener">${licLabel(cut.license)}</a> · <a href="${esc(cut.source)}" target="_blank" rel="noopener">iNaturalist</a></p>`;

  // "Where it was seen": places in the saved data that list this species, each with a
  // button that shows the place on the map; plus iNaturalist's own observation map.
  async function whereHtml(id, sci, lang, t) {
    let rows = [];
    try { await BirdSearch.buildIndex(); rows = BirdSearch.whereFor(id, lang); } catch { /* search not loaded */ }
    const inatMap = `<a href="https://www.inaturalist.org/observations?taxon_id=${id}&amp;quality_grade=research&amp;view=map" target="_blank" rel="noopener">${t("whereInat")}</a>`;
    return `<h3>${t("whereTitle")}</h3>${rows.length ? `<table class="where"><tbody>${rows.map((w) => `<tr>
        <th scope="row">${esc(w.label)}</th><td class="mono">${w.n.toLocaleString()} ${t("obs")}</td>
        <td><button type="button" class="btn btn--sm btn--ghost" data-where="${esc(w.go)}" data-sci="${esc(sci)}">${t("whereShow")}</button></td></tr>`).join("")}</tbody></table>
      <p class="credit">${t("whereNote")} · ${inatMap}</p>`
      : `<p class="muted">${t("whereNone")} ${inatMap}.</p>`}`;
  }
  // A saved dataset that has this species (the selected place's first).
  async function localWith(id) {
    if (currentLocal && currentLocal.byId.has(id)) return currentLocal;
    for (const key of Object.keys(LOCAL)) {
      const [a3, iso] = key.split(":");
      const d = await localFor({ level: "province", country: { a3 }, province: { iso } });
      if (d && d.byId.has(id)) return d;
    }
    return null;
  }

  let openToken = null;
  async function openDetail({ id, lang, t, regionParams }) {
    const token = (openToken = Symbol());
    const stale = () => token !== openToken; // a newer species was opened meanwhile
    const body = $("#detailBody");
    body.innerHTML = `<div class="species"><div class="skeleton" style="height:320px"></div><div class="skeleton" style="height:320px"></div></div>`;
    body.scrollTop = 0;
    await ready;
    const cut = cutouts.get(id);
    const ds = await localWith(id);
    if (ds) {
      const where = await whereHtml(id, ds.byId.get(id).sci, lang, t);
      return stale() ? null : renderLocal(ds.byId.get(id), cut, { body, lang, t, ds, where });
    }
    return inat(`/taxa/${id}`, {}, lang).then(async ({ results: [tx] }) => {
      const where = await whereHtml(tx.id, tx.name, lang, t);
      if (stale()) return null;
      const name = tx.preferred_common_name || (cut && cut[lang]) || tx.name;
      const photos = (tx.taxon_photos || []).map((p) => p.photo).filter((p) => p.license_code).slice(0, 9);
      const cs = tx.conservation_status;
      const hero = cut ? `<img src="${esc(cut.img)}" alt="${esc(name)}">`
        : photos[0] ? `<img class="is-photo" src="${esc(photos[0].large_url || photoSize(photos[0].url, "large"))}" alt="${esc(name)}">` : "";
      body.innerHTML = speciesLayout({
        t, name, hero,
        fam: (tx.ancestors || []).filter((a) => a.rank === "family").map((a) => a.name).join(""),
        sci: esc(tx.name),
        chips: `${cs ? `<span class="chip chip--danger">${t("status")}: ${esc(cs.status_name || cs.status)}</span>` : ""}<span class="chip chip--leaf">${(tx.observations_count || 0).toLocaleString()} ${t("obsWorld")}</span>`,
        where,
        heroCredit: cut ? cutCredit(cut, t) : photos[0] ? `<p class="credit">${esc(photos[0].attribution)} · ${licLabel(photos[0].license_code)}</p>` : "",
        about: tx.wikipedia_summary ? `<h3>${t("about")}</h3><p>${esc(stripTags(tx.wikipedia_summary))}</p>` : "",
        sounds: `<div class="skeleton" style="height:60px"></div>`,
        gallery: photos.map((p) => `<figure><img src="${esc(p.medium_url || photoSize(p.url, "medium"))}" data-full="${esc(p.original_url || p.large_url || photoSize(p.url, "original"))}" data-cap="${esc(p.attribution)} · ${licLabel(p.license_code)}" loading="lazy" alt="${esc(name)}" onerror="this.closest('figure').remove()"><figcaption>${esc(p.attribution)} · <a href="${licUrl(p.license_code)}" target="_blank" rel="noopener">${licLabel(p.license_code)}</a></figcaption></figure>`).join(""),
        links: linkBtns(tx.id, tx.name, tx.wikipedia_url)
      });
      loadSounds(tx, lang, t, regionParams);
      return name;
    }).catch(() => { if (!stale()) body.innerHTML = `<p class="species__error">${t("error")}</p>`; });
  }
  // From the saved dataset: no API calls (photos and sounds load from iNaturalist's file servers).
  function renderLocal(x, cut, { body, lang, t, ds, where }) {
    const name = (lang === "es" ? cap(x.es) || x.en : x.en || cap(x.es)) || x.sci;
    const about = lang === "es" ? (x.wiki.es || x.wiki.en) : (x.wiki.en || x.wiki.es);
    const aboutLang = lang === "es" && !x.wiki.es && x.wiki.en ? " (en inglés)" : lang === "en" && !x.wiki.en && x.wiki.es ? " (in Spanish)" : "";
    const wikiUrl = lang === "es" ? (x.wiki.esUrl || x.wiki.enUrl) : (x.wiki.enUrl || x.wiki.esUrl);
    const photos = x.photos.length ? x.photos : x.ph ? [x.ph] : [];
    const big = (p, s) => photoSize(p.u, s);
    const IUCN = { LC: t("iucnLC"), NT: t("iucnNT"), VU: t("iucnVU"), EN: t("iucnEN"), CR: t("iucnCR") };
    const sounds = x.snd.map((s) => `<div class="sound"><audio controls preload="none" src="${esc(s.u)}"></audio><small>${esc(s.by)} · <a href="${licUrl(s.lic)}" target="_blank" rel="noopener">${licLabel(s.lic)}</a>${s.at ? " · " + esc(s.at) : ""}${s.here ? "" : ` · <em>${t("soundElsewhere")}</em>`} · <a href="${esc(s.obs)}" target="_blank" rel="noopener">iNat</a></small></div>`).join("");
    body.innerHTML = speciesLayout({
      t, name,
      fam: (lang === "es" ? x.famEs : x.famEn) || x.fam,
      sci: `${esc(x.sci)}${lang === "es" && x.en ? ` · ${esc(x.en)}` : lang === "en" && x.es ? ` · ${esc(cap(x.es))}` : ""}`,
      chips: `<span class="chip chip--leaf">${x.n.toLocaleString()} ${t("obsHere")} ${esc(ds.place.name)}</span>
        ${x.est === "endemic" ? `<span class="chip chip--leaf">${t("endemic")}</span>` : x.est === "introduced" ? `<span class="chip">${t("introduced")}</span>` : ""}
        ${x.iucn && x.iucn !== "LC" ? `<span class="chip chip--danger">${t("status")}: ${esc(IUCN[x.iucn] || x.iucn)}</span>` : ""}`,
      where,
      hero: cut ? `<img src="${esc(cut.img)}" alt="${esc(name)}">`
        : photos[0] ? `<img class="is-photo" src="${esc(big(photos[0], "large"))}" alt="${esc(name)}">` : "",
      heroCredit: cut ? cutCredit(cut, t)
        : photos[0] ? `<p class="credit">${esc(photoCredit(photos[0]))} · <a href="https://www.inaturalist.org/photos/${photos[0].id}" target="_blank" rel="noopener">iNaturalist</a></p>` : "",
      about: about ? `<h3>${t("about")}${aboutLang}</h3><p>${esc(about)}</p>${wikiUrl ? `<p class="credit">${t("wikiCredit")} <a href="${esc(wikiUrl)}" target="_blank" rel="noopener">Wikipedia</a> · CC BY-SA</p>` : ""}` : "",
      sounds: sounds || `<p class="muted">${t("noSounds")}</p>`,
      gallery: photos.map((p) => `<figure><img src="${esc(big(p, "medium"))}" data-full="${esc(big(p, "original"))}" data-cap="${esc(photoCredit(p))}" loading="lazy" alt="${esc(name)}" onerror="this.closest('figure').remove()"><figcaption>${esc(p.by)} · <a href="${licUrl(p.lic)}" target="_blank" rel="noopener">${licLabel(p.lic)}</a></figcaption></figure>`).join(""),
      links: linkBtns(x.id, x.sci, wikiUrl)
    });
    return name;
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

  window.BirdData = { BirdGrid, openDetail, placeFor, localFor, inat, ready, cutouts: () => cutouts, manifest: () => manifest };
})();
