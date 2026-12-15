/* BirdLand top-bar search: one box for species and places.
 * Species come from the saved datasets (Pichincha, the saved countries in
 * data/regions/search.json) plus the cutout manifest (adds Ecuador / Quito birds); when few saved species match, it also
 * asks iNaturalist's taxa autocomplete (marked "online"). Accent-insensitive,
 * matches Spanish, English and scientific names. Keyboard: / focus, ↑ ↓ move,
 * Enter open, Esc close.
 */
(() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[-'’]/g, " ").replace(/\s+/g, " ").trim();
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const square = (u) => (u || "").replace(/\/(square|small|medium|large|original|thumb)\.(\w+)(\?.*)?$/, "/square.$2");
  const MAX_SPECIES = 8, MAX_PLACES = 4, MAX_GROUPS = 3, MAX_LIVE = 5, LIVE_BELOW = 5;

  // Places in the saved data. "go" uses the same "<A3>:<province>" form as the quick-pick chips.
  const REGION = {
    pichincha: { es: "Pichincha", en: "Pichincha", go: "ECU:Pichincha" },
    quito: { es: "Quito (Pichincha)", en: "Quito (Pichincha)", go: "ECU:Pichincha" },
    ecuador: { es: "Ecuador", en: "Ecuador", go: "ECU" }
  };

  // Saved countries (data/regions/search.json): key "<A3>", label from that file.
  let countryNames = {};
  const regionOf = (key) => REGION[key] || (countryNames[key] && { es: countryNames[key].es || key, en: countryNames[key].en || key, go: key }) || { es: key, en: key, go: key };
  const ORDER = ["pichincha", "quito", "ecuador"];
  const rank = (k) => (ORDER.includes(k) ? ORDER.indexOf(k) : ORDER.length);

  // ---------- index ----------
  let index = null, building = null;
  function buildIndex() { return (building = building || build()); }
  async function build() {
    await BirdData.ready;
    const by = new Map();
    const add = (id, o) => { const cur = by.get(id) || { id, where: [] }; Object.keys(o).forEach((k) => { if (k !== "where" && cur[k] == null && o[k] != null) cur[k] = o[k]; }); cur.where.push(...(o.where || [])); by.set(id, cur); };
    const pich = await BirdData.localFor({ level: "province", country: { a3: "ECU" }, province: { iso: "EC-P" } });
    if (pich) pich.species.forEach((x) => add(x.id, {
      es: cap(x.es), en: x.en, sci: x.sci, fam: x.fam, famEs: x.famEs, famEn: x.famEn, n: x.n,
      thumb: x.ph && square(x.ph.u), est: x.est,
      where: [{ key: "pichincha", n: x.n }]
    }));
    const reg = await fetch("data/regions/search.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (reg) {
      countryNames = reg.countries || {};
      const fams = reg.fams || {};
      reg.species.forEach(([id, sci, es, en, fam, thumb, where, alt]) => add(id, {
        es: cap(es), en, sci, fam, famEs: (fams[fam] || [])[0], famEn: (fams[fam] || [])[1], n: where[0][1], thumb, alt,
        where: where.map(([key, n]) => ({ key, n }))
      }));
    }
    BirdData.manifest().forEach((s) => add(s.id, {
      es: cap(s.es), en: s.en, sci: s.sci, n: Math.max(...Object.values(s.regions)), cut: s.img,
      where: Object.entries(s.regions).filter(([k]) => k !== "pichincha" || !pich).map(([key, n]) => ({ key, n }))
    }));
    index = [...by.values()].map((s) => {
      s.cut = s.cut || (BirdData.cutouts().get(s.id) || {}).img;
      if (s.where.some((w) => w.key === "ECU")) s.where = s.where.filter((w) => w.key !== "ecuador");
      s.where.sort((a, b) => rank(a.key) - rank(b.key) || b.n - a.n);
      s.keys = [s.es, s.en, s.sci].map(norm);
      s.hay = s.keys.concat((s.alt || []).map(norm)).join(" | ");
      return s;
    });
    // Groups (js/groups.js) and families of the saved species, for "pinchaflores", "falcons", "Trochilidae"…
    const saved = index.filter((s) => s.fam);
    groupIndex = BirdGroups.count(saved).map(({ g, n }) => ({ value: "g:" + g.id, es: g.es, en: g.en, n, keys: [g.es, g.en, ...(g.alias || [])].map(norm) }))
      .concat(BirdGroups.families(saved, "es").filter((f) => !BirdGroups.GROUPS.some((g) => !g.gen && g.fam.length === 1 && g.fam[0] === f.fam)).map((f) => {
        const any = saved.find((s) => s.fam === f.fam);
        return { value: "f:" + f.fam, fam: f.fam, es: BirdGroups.famLabel(any, "es"), en: BirdGroups.famLabel(any, "en"), n: f.n, keys: [any.famEs, any.famEn, f.fam].map(norm) };
      }));
    return index;
  }
  let groupIndex = [];
  // Groups/families whose name has a word starting with the query (or the whole name does).
  function findGroups(q) {
    if (q.length < 3) return [];
    const hit = (k) => k.startsWith(q) || k.split(/[ ,]+/).some((w) => w.length > 2 && w.startsWith(q)) ? (k.startsWith(q) ? 2 : 1) : 0;
    return groupIndex.map((g) => { const v = Math.max(...g.keys.map(hit)); return [g, v ? v + (g.fam ? 0 : .5) : 0]; }).filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1] || b[0].n - a[0].n).slice(0, MAX_GROUPS).map(([g]) => g);
  }
  // Where a species is in the saved data: [{ key, label, go, n }]
  function whereFor(id, lang) {
    const s = index && index.find((x) => x.id === id);
    return s ? s.where.slice(0, 8).map((w) => ({ ...w, label: regionOf(w.key)[lang], go: regionOf(w.key).go })) : [];
  }

  // Score one entry: all query words must appear; better when a name starts with the query.
  function score(s, q, words) {
    if (!words.every((w) => s.hay.includes(w))) return 0;
    let best = 0;
    s.keys.forEach((k, i) => {
      if (!k) return;
      let v = k === q ? 100 : k.startsWith(q) ? 80 : (" " + k).includes(" " + q) ? 60 : words.every((w) => (" " + k).includes(" " + w)) ? 45 : k.includes(q) ? 30 : 10;
      if (i === 2) v -= 2; // a tie goes to the common name
      best = Math.max(best, v);
    });
    return best + Math.log10((s.n || 0) + 1) * 3;
  }

  // Highlight the first match of q inside text (accent-insensitive, same length after NFD folding).
  function mark(text, q) {
    if (!text || !q) return esc(text);
    const folded = text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    if (folded.length !== text.length) return esc(text);
    const i = folded.replace(/[-'’]/g, " ").indexOf(q);
    if (i < 0) return esc(text);
    return `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + q.length))}</mark>${esc(text.slice(i + q.length))}`;
  }

  // ---------- combobox ----------
  class SpeciesSearch {
    constructor(input, { lang, t, map, onSpecies, onPlace, onGroup }) {
      Object.assign(this, { input, lang, t, map, onSpecies, onPlace, onGroup });
      this.pop = document.createElement("div");
      this.pop.className = "search-pop"; this.pop.id = "searchPop"; this.pop.setAttribute("role", "listbox"); this.pop.hidden = true;
      input.closest(".topnav__search").append(this.pop);
      input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list");
      input.setAttribute("aria-controls", "searchPop"); input.setAttribute("aria-expanded", "false");
      this.opts = []; this.active = -1; this.live = []; this.liveQ = "";
      input.addEventListener("focus", () => { buildIndex(); if (input.value.trim()) this.update(); });
      input.addEventListener("input", () => this.update());
      input.addEventListener("keydown", (e) => this.key(e));
      input.addEventListener("blur", () => setTimeout(() => { if (!this.pop.contains(document.activeElement)) this.close(); }, 120));
      this.pop.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus in the input
      this.pop.addEventListener("click", (e) => { const o = e.target.closest("[data-i]"); if (o) this.choose(+o.dataset.i); });
      this.pop.addEventListener("mousemove", (e) => { const o = e.target.closest("[data-i]"); if (o && +o.dataset.i !== this.active) this.setActive(+o.dataset.i, false); });
    }
    async update() {
      const raw = this.input.value, q = norm(raw);
      if (!q) { this.close(); return; }
      await buildIndex();
      if (norm(this.input.value) !== q) return;
      const words = q.split(" ");
      const species = index.map((s) => [s, score(s, q, words)]).filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1]).slice(0, MAX_SPECIES).map(([s]) => s);
      const places = this.places(q);
      const groups = this.onGroup ? findGroups(q) : [];
      // Few saved matches: also ask iNaturalist (debounced; results arrive later).
      if (q.length >= 3 && species.length < LIVE_BELOW) this.fetchLive(q, species);
      else { this.live = []; this.liveQ = ""; this.liveState = null; }
      this.render(q, species, places, groups);
    }
    places(q) {
      if (!this.map || !this.map.countries.length) return [];
      const out = [];
      const test = (f) => { const n = norm(this.map.name(f)), en = norm(f.properties.en || f.properties.name_en); return n.startsWith(q) || en.startsWith(q) || n.includes(" " + q) ? (n.startsWith(q) ? 2 : 1) : 0; };
      this.map.provinces.forEach((f) => { const v = test(f); if (v) out.push({ v: v + 1, f, type: "province" }); });
      this.map.countries.forEach((f) => { const v = test(f); if (v) out.push({ v, f, type: "country" }); });
      return out.sort((a, b) => b.v - a.v).slice(0, MAX_PLACES);
    }
    fetchLive(q, species) {
      if (this.liveQ === q) return;
      this.liveQ = q; this.live = []; this.liveState = "loading";
      clearTimeout(this.liveTimer);
      this.liveTimer = setTimeout(async () => {
        try {
          const d = await BirdData.inat("/taxa/autocomplete", { q, taxon_id: 3, rank: "species", per_page: 10, is_active: "true" }, this.lang);
          if (this.liveQ !== q) return;
          const have = new Set(index.map((s) => s.id));
          this.live = d.results.filter((r) => !have.has(r.id)).slice(0, MAX_LIVE).map((r) => ({
            id: r.id, sci: r.name, name: cap(r.preferred_common_name) || r.name, thumb: r.default_photo && (r.default_photo.square_url || square(r.default_photo.url)),
            alt: r.english_common_name && r.english_common_name !== r.preferred_common_name ? r.english_common_name : null,
            n: r.observations_count, live: true
          }));
          this.liveState = "done";
        } catch { if (this.liveQ === q) this.liveState = "error"; }
        if (this.liveQ === q && norm(this.input.value) === q) this.update();
      }, 320);
    }
    name(s) { return (this.lang === "es" ? s.es || s.en : s.en || s.es) || s.sci; }
    other(s) { return this.lang === "es" ? s.en : s.es; }
    render(q, species, places, groups = []) {
      const t = this.t, rows = [];
      this.opts = [];
      // Places go first when one is named exactly like the query, or starts with it and no species name does.
      const pn = places.length ? norm(this.map.name(places[0].f)) : "";
      const placesFirst = places.length && (pn === q || (pn.startsWith(q) && !species.some((s) => s.keys.some((k) => k.startsWith(q)))));
      const placeRows = () => {
        if (!places.length) return;
        {
          rows.push(`<div class="search-pop__group"><span>${t("srchPlaces")}</span></div>`);
          places.forEach((p) => opt({ type: "place", f: p.f, place: p.type }, `<span class="search-opt__thumb search-opt__thumb--place" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.4-6-11a6 6 0 0 1 12 0c0 5.6-6 11-6 11z"/><circle cx="12" cy="10" r="2"/></svg></span>
            <span class="search-opt__text"><span class="search-opt__name">${mark(this.map.name(p.f), q)}</span>
            <span class="search-opt__sub">${p.type === "province" ? `${t("province")} · ${esc(this.map.name(this.map.selCountry))}` : t("country")}</span></span>`));
        }
      };
      const opt = (o, html) => { const i = this.opts.push(o) - 1; rows.push(`<div class="search-opt${o.live ? " search-opt--live" : ""}" role="option" id="sopt-${i}" data-i="${i}" aria-selected="false">${html}</div>`); };
      const thumb = (s) => s.cut ? `<span class="search-opt__thumb is-cut"><img src="${esc(s.cut)}" alt="" loading="lazy"></span>`
        : s.thumb ? `<span class="search-opt__thumb"><img src="${esc(s.thumb)}" alt="" loading="lazy"></span>` : `<span class="search-opt__thumb"></span>`;
      if (placesFirst) placeRows();
      if (groups.length) {
        rows.push(`<div class="search-pop__group"><span>${t("srchGroups")}</span><span class="mono">${t("srchSaved")}</span></div>`);
        groups.forEach((g) => opt({ type: "group", value: g.value }, `<span class="search-opt__thumb search-opt__thumb--place" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16l-6 8v6l-4-2v-4z"/></svg></span>
          <span class="search-opt__text"><span class="search-opt__name">${mark(g[this.lang], q)} <span class="search-opt__alt">· ${mark(g[this.lang === "es" ? "en" : "es"], q)}</span></span>
          <span class="search-opt__sub">${g.fam ? `${t("famLabel")} <i>${mark(g.fam, q)}</i>` : t("groupLabel")}</span></span>
          <span class="search-opt__meta mono" title="${esc(t("srchGroupN"))}"><b>${g.n}</b> spp.</span>`));
      }
      if (species.length) {
        rows.push(`<div class="search-pop__group"><span>${t("srchSpecies")}</span><span class="mono">${t("srchSaved")}</span></div>`);
        species.forEach((s) => {
          const fam = (this.lang === "es" ? s.famEs : s.famEn) || s.fam;
          const w = s.where[0], wl = w && regionOf(w.key)[this.lang];
          opt({ type: "species", id: s.id }, `${thumb(s)}
            <span class="search-opt__text">
              <span class="search-opt__name">${mark(this.name(s), q)}${this.other(s) ? ` <span class="search-opt__alt">· ${mark(this.other(s), q)}</span>` : ""}</span>
              <span class="search-opt__sub"><i>${mark(s.sci, q)}</i>${fam ? ` · ${esc((fam || "").split(",")[0])}` : ""}</span>
            </span>
            ${w ? `<span class="search-opt__meta mono" title="${esc(t("srchSeenIn"))} ${esc(wl)}">${esc(wl.split(" (")[0])} <b>${w.n.toLocaleString()}</b></span>` : ""}`);
        });
      }
      if (this.liveState) {
        rows.push(`<div class="search-pop__group"><span>${t("srchOnline")}</span><span class="mono">iNaturalist</span></div>`);
        if (this.liveState === "loading") rows.push(`<div class="search-pop__note">${t("srchLoading")}</div>`);
        else if (this.liveState === "error") rows.push(`<div class="search-pop__note">${t("srchOffline")}</div>`);
        else if (!this.live.length) rows.push(`<div class="search-pop__note">${t("srchNoMore")}</div>`);
        this.live.forEach((s) => opt({ type: "species", id: s.id, live: true }, `${thumb(s)}
          <span class="search-opt__text">
            <span class="search-opt__name">${mark(s.name, q)}${s.alt ? ` <span class="search-opt__alt">· ${mark(s.alt, q)}</span>` : ""}</span>
            <span class="search-opt__sub"><i>${mark(s.sci, q)}</i></span>
          </span>
          <span class="search-opt__meta mono" title="${esc(t("obsWorld"))}">${t("srchWorld")} <b>${(s.n || 0).toLocaleString()}</b></span>`));
      }
      if (!placesFirst) placeRows();
      if (!this.opts.length && !this.liveState) rows.push(`<div class="search-pop__note">${t("srchNone")}</div>`);
      rows.push(`<div class="search-pop__foot mono"><span><kbd>↑</kbd><kbd>↓</kbd> ${t("srchMove")}</span><span><kbd>↵</kbd> ${t("srchOpen")}</span><span><kbd>esc</kbd> ${t("srchClose")}</span></div>`);
      this.pop.innerHTML = rows.join("");
      this.pop.hidden = false; this.input.setAttribute("aria-expanded", "true");
      this.setActive(this.opts.length ? Math.min(Math.max(this.active, 0), this.opts.length - 1) : -1, false);
    }
    setActive(i, scroll = true) {
      this.active = i;
      this.pop.querySelectorAll("[data-i]").forEach((el) => el.setAttribute("aria-selected", String(+el.dataset.i === i)));
      const el = i >= 0 && this.pop.querySelector(`#sopt-${i}`);
      if (el) { this.input.setAttribute("aria-activedescendant", el.id); if (scroll) el.scrollIntoView({ block: "nearest" }); }
      else this.input.removeAttribute("aria-activedescendant");
    }
    key(e) {
      if (e.key === "Escape") { if (!this.pop.hidden) { e.stopPropagation(); this.close(); } else this.input.blur(); return; }
      if (this.pop.hidden) { if (e.key === "ArrowDown" && this.input.value.trim()) { e.preventDefault(); this.update(); } return; }
      const n = this.opts.length;
      if (e.key === "ArrowDown" && n) { e.preventDefault(); this.setActive((this.active + 1) % n); }
      else if (e.key === "ArrowUp" && n) { e.preventDefault(); this.setActive((this.active - 1 + n) % n); }
      else if (e.key === "Enter" && this.active >= 0) { e.preventDefault(); this.choose(this.active); }
    }
    choose(i) {
      const o = this.opts[i]; if (!o) return;
      this.close(); this.input.value = ""; this.active = -1;
      if (o.type === "species") this.onSpecies(o.id);
      else if (o.type === "group") this.onGroup(o.value);
      else this.onPlace(o.f, o.place);
      this.input.blur();
    }
    close() { this.pop.hidden = true; this.input.setAttribute("aria-expanded", "false"); this.input.removeAttribute("aria-activedescendant"); }
  }

  window.BirdSearch = { SpeciesSearch, buildIndex, whereFor, norm };
})();
