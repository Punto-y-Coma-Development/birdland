/* BirdLand home page: wires the map, the bird grid, i18n and counters. */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- i18n ----------
  const T = {
    es: {
      navGlobe: "Explorador", navBirds: "Aves", navObs: "Observaciones",
      selected: "Selección", quick: "Accesos rápidos", footerShort: "Sin fines comerciales · cada foto y sonido muestra su autor y licencia",
      heroEyebrow: "Quito · Ecuador · El mundo",
      heroTitle: 'Cada rincón del planeta <em class="text-accent">canta</em> distinto.',
      heroLead: "Gira el globo, toca un país o una provincia y descubre sus aves con fotos en alta resolución y sus cantos.",
      heroCta: "Explorar el globo", heroCta2: "Aves de Quito",
      heroCredit: "Colibrí aliazul (<i>Pterophanes cyanopterus</i>) · foto © Giovanni Bermúdez Bohórquez, CC BY, recortada",
      introEyebrow: "Empezamos en casa", introTitle: "Quito, una ciudad entre colibríes",
      introLead: "En el Distrito Metropolitano de Quito se han registrado cientos de especies de aves, desde el gorrión chingolo del parque hasta el colibrí picoespada del bosque nublado.",
      stat1: "Especies en Pichincha", stat2: "Especies en Ecuador", stat3: "Provincias y estados en el mapa",
      globeEyebrow: "Mapa", globeTitle: "Elige un lugar, descubre sus aves",
      globeHint: "Arrastra para mover · rueda o pellizco para acercar · clic para elegir",
      placeSearch: "Buscar especie o lugar…",
      srchSpecies: "Especies", srchSaved: "datos guardados", srchOnline: "Más especies · en línea", srchPlaces: "Lugares",
      srchLoading: "Buscando en iNaturalist…", srchOffline: "Sin conexión con iNaturalist.", srchNoMore: "No hay más coincidencias.",
      srchNone: "Ninguna especie ni lugar coincide.", srchMove: "moverse", srchOpen: "abrir", srchClose: "cerrar",
      srchSeenIn: "Observaciones en", srchWorld: "mundo",
      whereTitle: "Dónde se ha visto", whereShow: "Ver en el mapa", whereInat: "mapa de observaciones en iNaturalist",
      whereNote: "Según los datos guardados de BirdLand", whereNone: "Aún no está en los datos guardados de BirdLand. Mira el", seeBirds: "Ver aves de", world: "Mundo",
      birdsEyebrow: "Aves observadas", birdsOf: "Aves de", birdsWorld: "Aves del mundo", filter: "Filtrar por nombre…",
      speciesLabel: "Especie", prevSpecies: "Especie anterior", nextSpecies: "Especie siguiente", copyLink: "Copiar enlace", copied: "Enlace copiado",
      pgFirst: "Primera página", pgPrev: "Página anterior", pgNext: "Página siguiente", pgLast: "Última página", pgPage: "Página", pgSize: "Por página",
      loading: "Cargando aves…", speciesN: "especies", approx: "(zona aproximada)", offline: "Sin conexión con iNaturalist: mostramos las aves destacadas guardadas.",
      error: "No se pudo cargar. Intenta de nuevo.", noResults: "No hay aves con ese nombre aquí.",
      obs: "obs.", obsWorld: "observaciones en el mundo", photo: "foto", status: "Estado", about: "Sobre esta especie", sounds: "Cantos y llamados",
      noSounds: "No hay grabaciones con licencia abierta.", photos: "Fotos", links: "Más información", cutoutCredit: "Recorte de foto:",
      pickAll: "Todo el país", pickSaved: "Con datos guardados", pickOther: "Otros países · en línea", pickNone: "—", provinces: "provincias / estados", noProvinces: "Sin divisiones en los datos", country: "País", province: "Provincia / estado",
      footerLead: "Un proyecto sin fines comerciales para descubrir aves. Cada foto y sonido muestra su autor y licencia.",
      credits: "Créditos", cData: "Especies, fotos y cantos:", cCut: "Recortes sin fondo: hechos con rembg a partir de fotos CC de iNaturalist; conservan la licencia y autoría original.",
      cMap: "Fronteras de países y provincias:", cFont: "Tipografías:",
      savedData: "datos guardados de iNaturalist", of: "de", allFamilies: "Todas", famLabel: "Familia", famAll: "Todas las familias", groupLabel: "Grupos de aves",
      practice: "Practicar", practiceTip: "Jugar a reconocer estas aves", navGame: "Juego", srchGroups: "Grupos y familias", srchGroupN: "especies en los datos guardados", endemic: "Endémica", introduced: "Introducida", hasSong: "Tiene canto",
      obsHere: "obs. en", soundElsewhere: "grabado fuera de la provincia", wikiCredit: "Texto:",
      iucnLC: "Preocupación menor", iucnNT: "Casi amenazada", iucnVU: "Vulnerable", iucnEN: "En peligro", iucnCR: "En peligro crítico"
    },
    en: {
      navGlobe: "Explorer", navBirds: "Birds", navObs: "Observations",
      selected: "Selection", quick: "Quick picks", footerShort: "Non-commercial · every photo and sound shows its author and license",
      heroEyebrow: "Quito · Ecuador · The world",
      heroTitle: 'Every corner of the planet <em class="text-accent">sings</em> differently.',
      heroLead: "Spin the globe, tap a country or a province and meet its birds with high-resolution photos and their songs.",
      heroCta: "Explore the globe", heroCta2: "Birds of Quito",
      heroCredit: "Great Sapphirewing (<i>Pterophanes cyanopterus</i>) · photo © Giovanni Bermúdez Bohórquez, CC BY, cut out",
      introEyebrow: "Starting at home", introTitle: "Quito, a city among hummingbirds",
      introLead: "Hundreds of bird species have been recorded in Quito's Metropolitan District, from the park's Rufous-collared Sparrow to the cloud forest's Sword-billed Hummingbird.",
      stat1: "Species in Pichincha", stat2: "Species in Ecuador", stat3: "Provinces and states on the map",
      globeEyebrow: "Map", globeTitle: "Pick a place, meet its birds",
      globeHint: "Drag to pan · scroll or pinch to zoom · click to choose",
      placeSearch: "Search a species or place…",
      srchSpecies: "Species", srchSaved: "saved data", srchOnline: "More species · online", srchPlaces: "Places",
      srchLoading: "Searching iNaturalist…", srchOffline: "Can't reach iNaturalist.", srchNoMore: "No more matches.",
      srchNone: "No species or place matches.", srchMove: "move", srchOpen: "open", srchClose: "close",
      srchSeenIn: "Observations in", srchWorld: "world",
      whereTitle: "Where it was seen", whereShow: "Show on map", whereInat: "iNaturalist observation map",
      whereNote: "From BirdLand's saved data", whereNone: "Not in BirdLand's saved data yet. See the", seeBirds: "See birds of", world: "World",
      birdsEyebrow: "Observed birds", birdsOf: "Birds of", birdsWorld: "Birds of the world", filter: "Filter by name…",
      speciesLabel: "Species", prevSpecies: "Previous species", nextSpecies: "Next species", copyLink: "Copy link", copied: "Link copied",
      pgFirst: "First page", pgPrev: "Previous page", pgNext: "Next page", pgLast: "Last page", pgPage: "Page", pgSize: "Per page",
      loading: "Loading birds…", speciesN: "species", approx: "(approximate area)", offline: "Can't reach iNaturalist: showing the saved featured birds.",
      error: "Could not load. Please try again.", noResults: "No birds with that name here.",
      obs: "obs.", obsWorld: "observations worldwide", photo: "photo", status: "Status", about: "About this species", sounds: "Songs and calls",
      noSounds: "No openly licensed recordings.", photos: "Photos", links: "Learn more", cutoutCredit: "Cut out from photo:",
      pickAll: "Whole country", pickSaved: "With saved data", pickOther: "Other countries · online", pickNone: "—", provinces: "provinces / states", noProvinces: "No subdivisions in the data", country: "Country", province: "Province / state",
      footerLead: "A non-commercial project to discover birds. Every photo and sound shows its author and license.",
      credits: "Credits", cData: "Species, photos and sounds:", cCut: "Background-free cutouts: made with rembg from CC iNaturalist photos; they keep the original license and author.",
      cMap: "Country and province borders:", cFont: "Fonts:",
      savedData: "saved iNaturalist data", of: "of", allFamilies: "All", famLabel: "Family", famAll: "All families", groupLabel: "Bird groups",
      practice: "Practice", practiceTip: "Play to learn these birds", navGame: "Game", srchGroups: "Groups and families", srchGroupN: "species in the saved data", endemic: "Endemic", introduced: "Introduced", hasSong: "Has a song",
      obsHere: "obs. in", soundElsewhere: "recorded outside the province", wikiCredit: "Text:",
      iucnLC: "Least concern", iucnNT: "Near threatened", iucnVU: "Vulnerable", iucnEN: "Endangered", iucnCR: "Critically endangered"
    }
  };
  let lang = localStorage.getItem("bl_lang") || ((navigator.language || "es").startsWith("en") ? "en" : "es");
  const t = (k) => T[lang][k] ?? T.es[k] ?? k;
  function applyI18n() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => { if (!el.dataset.splitDone) el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => { if (!el.dataset.splitDone) el.innerHTML = t(el.dataset.i18nHtml); });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder)));
    document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute("aria-label", el.title); });
    $("#langBtn").textContent = lang === "es" ? "EN" : "ES";
  }
  $("#langBtn").onclick = () => { localStorage.setItem("bl_lang", lang === "es" ? "en" : "es"); location.reload(); };
  applyI18n();
  BirdMotion.observe(); // split headings after their text is localized

  // ---------- grid ----------
  let selection = null, regionParams = {};
  const grid = new BirdData.BirdGrid($("#birdGrid"), {
    lang, t,
    onOpen: (id) => openSpecies(id),
    onStatus: (s) => {
      const st = $("#birdsStatus");
      if (s.loading) st.textContent = t("loading");
      else if (s.error) st.textContent = s.offline ? t("offline") : t("error");
      else if (s.saved) {
        const date = new Date(s.saved + "T12:00:00").toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" });
        st.textContent = `${s.filtered ? `${s.total.toLocaleString()} ${t("of")} ` : ""}${s.of.toLocaleString()} ${t("speciesN")} · ${t("savedData")} (${date})`;
      }
      else st.textContent = `${(s.total || 0).toLocaleString()} ${t("speciesN")} ${s.approx ? t("approx") : ""}`;
    },
    onPage: (p) => renderPager(p),
    onFamilies: (list, current) => renderGroupBar(list, current)
  });

  // ---------- group / family filter (js/groups.js) ----------
  // Friendly groups as chips (Hummingbirds, Flowerpiercers, Falcons…) plus every family
  // in a select. One filter at a time: picking a group clears the family and vice versa.
  function renderGroupBar(list, current = "") {
    const el = $("#familyChips");
    el.hidden = !list.length;
    if (!list.length) return;
    const groups = BirdGroups.count(list), fams = BirdGroups.families(list, lang);
    el.innerHTML = `
      <label class="field field--sm group-bar__fam">
        <span class="label">${t("famLabel")}</span>
        <select id="famSelect" aria-label="${t("famLabel")}">
          <option value="">${t("famAll")} (${fams.length})</option>
          ${fams.map((f) => `<option value="f:${esc(f.fam)}">${esc(f.label)} · ${esc(f.fam)} (${f.n})</option>`).join("")}
        </select>
      </label>
      <span class="group-bar__chips" role="toolbar" aria-label="${t("groupLabel")}">
        <button class="chip" data-grp="">${t("allFamilies")} <small>${list.length}</small></button>
        ${groups.map(({ g, n }) => `<button class="chip" data-grp="g:${g.id}">${esc(BirdGroups.label(g, lang))} <small>${n}</small></button>`).join("")}
      </span>
      <a id="practiceLink" class="btn btn--sm btn--secondary group-bar__play" href="juego.html" title="${t("practiceTip")}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>${t("practice")}</a>`;
    markGroup(current);
  }
  function markGroup(v) {
    const chip = v.startsWith("f:") ? null : v;
    $("#familyChips").querySelectorAll("[data-grp]").forEach((c) => { const on = c.dataset.grp === chip; c.classList.toggle("is-active", on); c.setAttribute("aria-pressed", String(on)); });
    const sel = $("#famSelect"); if (sel) sel.value = v.startsWith("f:") ? v : "";
    const a = $("#practiceLink");
    if (a) a.href = `juego.html?c=ECU&area=pichincha${v ? `&grp=${encodeURIComponent(v)}` : ""}`;
  }
  function setGroup(v) {
    grid.setGroup(v); markGroup(v); toTop();
    const on = $("#familyChips").querySelector(".chip.is-active");
    if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  $("#familyChips").addEventListener("click", (e) => { const b = e.target.closest("[data-grp]"); if (b) setGroup(b.dataset.grp); });
  $("#familyChips").addEventListener("change", (e) => { if (e.target.id === "famSelect") setGroup(e.target.value); });

  // ---------- pagination ----------
  // Page numbers with ellipses: 1 … 4 5 [6] 7 8 … 16
  function pageList(cur, n) {
    const out = [], add = (x) => out.push(x);
    const lo = Math.max(2, cur - 2), hi = Math.min(n - 1, cur + 2);
    add(1); if (lo > 2) add("…");
    for (let i = lo; i <= hi; i++) add(i);
    if (hi < n - 1) add("…"); if (n > 1) add(n);
    return out;
  }
  const ICON = {
    first: '<path d="m17 18-6-6 6-6M7 6v12"/>', prev: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>', last: '<path d="m7 18 6-6-6-6M17 6v12"/>'
  };
  const KEY = { first: "pgFirst", prev: "pgPrev", next: "pgNext", last: "pgLast" };
  const iconBtn = (go, icon, dis) => `<button type="button" class="pager__btn pager__btn--icon" data-page="${go}" aria-label="${t(KEY[icon])}" title="${t(KEY[icon])}"${dis ? " disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[icon]}</svg></button>`;
  function renderPager(p) {
    const el = $("#pager");
    el.hidden = !p.total;
    if (!p.total) return;
    const first = p.page === 1, last = p.page === p.pages;
    el.innerHTML = `
      <span class="pager__range mono">${p.from.toLocaleString()}–${p.to.toLocaleString()} ${t("of")} ${p.total.toLocaleString()}</span>
      <span class="pager__pages">
        ${iconBtn(1, "first", first)}${iconBtn(p.page - 1, "prev", first)}
        ${pageList(p.page, p.pages).map((n) => n === "…" ? `<span class="pager__gap" aria-hidden="true">…</span>`
          : `<button type="button" class="pager__btn" data-page="${n}"${n === p.page ? ' aria-current="page"' : ""} aria-label="${t("pgPage")} ${n}">${n}</button>`).join("")}
        ${iconBtn(p.page + 1, "next", last)}${iconBtn(p.pages, "last", last)}
      </span>
      <label class="pager__size"><span>${t("pgSize")}</span>
        <select id="pageSize">${p.sizes.map((s) => `<option value="${s}"${s === p.size ? " selected" : ""}>${s}</option>`).join("")}</select>
      </label>`;
  }
  const toTop = () => { const sc = $(".birds-pane__scroll"); sc.scrollTop = 0; if (matchMedia("(max-width: 760px)").matches) $("#aves").scrollIntoView({ block: "start" }); };
  $("#pager").addEventListener("click", (e) => {
    const b = e.target.closest("[data-page]"); if (!b || b.disabled) return;
    grid.goTo(+b.dataset.page); toTop();
  });
  $("#pager").addEventListener("change", (e) => { if (e.target.id === "pageSize") { grid.setSize(+e.target.value); toTop(); } });
  $("#birdFilter").oninput = (e) => grid.filter(e.target.value);

  // ---------- map ----------
  const tip = $("#mapTip");
  const globe = new BirdMap($("#map"), {
    lang,
    markers: [{ ll: [-78.4678, -0.1807], label: "Quito" }],
    onHover: (h) => {
      if (!h) { tip.classList.remove("is-visible"); return; }
      tip.textContent = h.name; tip.style.left = h.x + "px"; tip.style.top = h.y + "px"; tip.classList.add("is-visible");
    },
    onSelect: (sel) => onSelect(sel),
    onProvinces: (list) => fillPlaceList(list)
  });

  function placeLabel(sel) {
    return sel.level === "province" ? sel.province.name : sel.level === "country" ? sel.country.name : t("world");
  }
  let loadTimer;
  async function onSelect(sel) {
    selection = sel;
    if (sel.level === "world") fillProvPick([]);
    syncPick();
    // breadcrumb
    const parts = [{ label: t("world"), go: "world" }];
    if (sel.country) parts.push({ label: sel.country.name, go: sel.country.a3 });
    if (sel.province) parts.push({ label: sel.province.name });
    $("#crumbs").innerHTML = parts.map((p, i) => i === parts.length - 1
      ? `<span aria-current="location" class="crumb-current">${esc(p.label)}</span>`
      : `<button data-go="${esc(p.go)}">${esc(p.label)}</button><span class="sep">›</span>`).join("");
    const name = placeLabel(sel);
    $("#placeName").textContent = name;
    $("#placeName").classList.remove("pop"); void $("#placeName").offsetWidth; $("#placeName").classList.add("pop");
    $("#placeMeta").textContent = sel.level === "province" ? `${t("province")} · ${sel.country.name}` : sel.level === "country" ? t("country") : "";
    $("#birdsTitle").textContent = sel.level === "world" ? t("birdsWorld") : `${t("birdsOf")} ${name}`;
    $("#birdFilter").value = ""; grid.query = "";
    clearTimeout(loadTimer);
    loadTimer = setTimeout(async () => {
      regionParams = (await BirdData.placeFor(sel, lang)).params;
      await grid.load(sel);
      if (pendingFilter) { $("#birdFilter").value = pendingFilter; grid.filter(pendingFilter); pendingFilter = null; }
      firstLoad();
    }, 250);
  }
  // ---------- country / province pickers (saved countries first) ----------
  let regIdx = {};
  const pickC = $("#pickCountry"), pickP = $("#pickProv");
  BirdData.regionIndex().then((idx) => { regIdx = idx; fillCountryPick(); });
  function fillCountryPick() {
    if (!globe.countries.length) return;
    const all = globe.countries.filter((f) => f.properties.a3 && f.properties.a3 !== "ATA")
      .map((f) => ({ a3: f.properties.a3, name: globe.name(f) || f.properties.en || f.properties.a3 })).sort((a, b) => a.name.localeCompare(b.name, lang));
    const saved = all.filter((c) => regIdx[c.a3]), other = all.filter((c) => !regIdx[c.a3]);
    const o = (c) => `<option value="${c.a3}">${esc(c.name)}${regIdx[c.a3] ? ` · ${regIdx[c.a3].total.toLocaleString()} spp.` : ""}</option>`;
    pickC.innerHTML = `<option value="">${t("world")}</option>`
      + (saved.length ? `<optgroup label="${esc(t("pickSaved"))}">${saved.map(o).join("")}</optgroup>` : "")
      + `<optgroup label="${esc(saved.length ? t("pickOther") : t("country"))}">${other.map(o).join("")}</optgroup>`;
    syncPick();
  }
  const pkey = (f) => `${f.properties.iso || ""}|${f.properties.name}`; // ISO codes repeat now and then
  function fillProvPick(provs) {
    const a3 = globe.selCountry && globe.selCountry.properties.a3, counts = (regIdx[a3] || {}).prov || {};
    const list = provs.map((f) => ({ f, key: pkey(f), iso: f.properties.iso, name: globe.name(f) || f.properties.name || "" })).filter((p) => p.name.trim()).sort((a, b) => a.name.localeCompare(b.name, lang));
    pickP.innerHTML = !a3 ? `<option value="">${t("pickNone")}</option>`
      : `<option value="">${t("pickAll")}</option>` + list.map((p) => `<option value="${esc(p.key)}">${esc(p.name)}${counts[p.iso] ? ` · ${counts[p.iso]} spp.` : ""}</option>`).join("");
    pickP.disabled = !a3 || !list.length;
    syncPick();
  }
  function syncPick() {
    const c = globe.selCountry, p = globe.selProvince;
    pickC.value = c ? c.properties.a3 : "";
    pickP.value = p ? pkey(p) : "";
  }
  pickC.onchange = () => (pickC.value ? globe.selectCountry(pickC.value) : globe.reset());
  pickP.onchange = () => {
    if (!pickP.value) return globe.selectCountry(globe.selCountry.properties.a3);
    const f = globe.provinces.find((x) => pkey(x) === pickP.value);
    if (f) globe.selectProvince(f);
  };
  function fillPlaceList(provs) {
    fillProvPick(provs);
    if (globe.selCountry) $("#placeMeta").textContent = selection && selection.level === "province" ? $("#placeMeta").textContent
      : `${t("country")} · ${provs.length ? provs.length + " " + t("provinces") : t("noProvinces")}`;
  }
  // Top-bar search: species (saved data + iNaturalist) and places on the map.
  new BirdSearch.SpeciesSearch($("#placeSearch"), {
    lang, t, map: globe,
    onSpecies: (id) => openSpecies(id),
    onPlace: (f, type) => (type === "province" ? globe.selectProvince(f) : globe.selectCountry(f.properties.a3)),
    // A group or family: filter the list (groups need a saved dataset, so go to Pichincha if needed).
    onGroup: (v) => {
      if (grid.local) return setGroup(v);
      grid.pendingGroup = v;
      globe.selectProvinceByName("ECU", (f) => f.properties.name === "Pichincha");
    }
  });
  let pendingFilter = null; // species name to filter the grid by once a place loads
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]"); if (!b) return;
    const [a3, prov] = b.dataset.go.split(":");
    if (a3 === "world") globe.reset();
    else if (prov) globe.selectProvinceByName(a3, (f) => f.properties.name === prov || f.properties.name_es === prov);
    else globe.selectCountry(a3);
  });
  $("#zoomIn").onclick = () => globe.zoomBy(1.4);
  $("#zoomOut").onclick = () => globe.zoomBy(1 / 1.4);
  $("#globeReset").onclick = () => globe.reset();

  globe.load().then(async () => {
    fillCountryPick();
    // Start on Quito's province, Pichincha.
    await globe.selectCountry("ECU", { silent: true });
    const p = globe.provinces.find((f) => f.properties.name === "Pichincha");
    if (p) globe.selectProvince(p); else globe.emit();
  });

  // ---------- species view: centered modal, deep link #especie/<id> ----------
  // Opening pushes a history entry, so the browser's Back button closes it and
  // the link can be shared. Prev/next walk the filtered list without new entries.
  const ROUTE = /^#especie\/(\d+)$/;
  const baseTitle = document.title;
  let firstLoad, pushed = false, lastFocus = null;
  const ready = new Promise((r) => (firstLoad = r));
  function openSpecies(id) {
    lastFocus = document.activeElement;
    if (location.hash !== `#especie/${id}`) { pushed = true; location.hash = `especie/${id}`; }
    else showSpecies(id);
  }
  async function showSpecies(id) {
    const m = $("#detail");
    if (!m.classList.contains("is-open")) {
      m.classList.add("is-open"); m.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      $("#closeDetail").focus({ preventScroll: true });
    }
    const ids = grid.matched().map((it) => it.taxon.id), i = ids.indexOf(id);
    $("#detailPos").textContent = i >= 0 ? `${(i + 1).toLocaleString()} / ${ids.length.toLocaleString()}` : "";
    $("#prevDetail").disabled = i <= 0; $("#nextDetail").disabled = i < 0 || i >= ids.length - 1;
    $("#detail").dataset.id = id;
    const name = await BirdData.openDetail({ id, lang, t, regionParams });
    if (name && +$("#detail").dataset.id === id) document.title = `${name} · BirdLand`;
  }
  function hideSpecies() {
    const m = $("#detail");
    if (!m.classList.contains("is-open")) return;
    m.classList.remove("is-open"); m.setAttribute("aria-hidden", "true");
    document.body.style.overflow = ""; document.title = baseTitle;
    m.querySelectorAll("audio").forEach((a) => a.pause());
    if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
  }
  function closeSpecies() {
    if (pushed) { pushed = false; history.back(); }
    else { history.replaceState(null, "", location.pathname + location.search); hideSpecies(); }
  }
  function step(d) {
    const ids = grid.matched().map((it) => it.taxon.id), i = ids.indexOf(+$("#detail").dataset.id);
    const next = ids[i + d]; if (next === undefined) return;
    // keep the grid page in step with the species on screen
    const page = Math.floor((i + d) / grid.size) + 1;
    if (grid.local && page !== grid.page) grid.goTo(page);
    location.replace(`#especie/${next}`);
  }
  const route = () => { const m = location.hash.match(ROUTE); if (m) showSpecies(+m[1]); else { pushed = false; hideSpecies(); } };
  addEventListener("hashchange", route);
  ready.then(route); // a shared link opens once the place's list is loaded
  $("#closeDetail").onclick = closeSpecies;
  $("#prevDetail").onclick = () => step(-1);
  $("#nextDetail").onclick = () => step(1);
  $("#copyDetail").onclick = async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(location.href); } catch { return; }
    b.classList.add("is-done"); b.title = t("copied");
    setTimeout(() => { b.classList.remove("is-done"); b.title = t("copyLink"); }, 1400);
  };
  $("#detail").onclick = (e) => { if (e.target.id === "detail") closeSpecies(); };
  $("#detailBody").addEventListener("click", (e) => {
    const img = e.target.closest("img[data-full]"); if (!img) return;
    $("#lightboxImg").src = img.dataset.full; $("#lightboxCap").textContent = img.dataset.cap; $("#lightbox").hidden = false;
  });
  // "Show on map" in the species view: go to the place and filter its list to this species.
  $("#detailBody").addEventListener("click", (e) => {
    const b = e.target.closest("[data-where]"); if (!b) return;
    pendingFilter = b.dataset.sci;
    closeSpecies();
    const [a3, prov] = b.dataset.where.split(":");
    if (prov) globe.selectProvinceByName(a3, (f) => f.properties.name === prov || f.properties.name_es === prov);
    else globe.selectCountry(a3);
  });
  $("#lightbox").onclick = () => ($("#lightbox").hidden = true);
  addEventListener("keydown", (e) => {
    const open = $("#detail").classList.contains("is-open");
    if (e.key === "Escape") { if (!$("#lightbox").hidden) $("#lightbox").hidden = true; else if (open) closeSpecies(); }
    if (open && $("#lightbox").hidden && !/input|select|textarea/i.test(document.activeElement.tagName)) {
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    }
  });

  // ---------- counters (live from iNaturalist, animated on scroll) ----------
  function countUp(el, to) {
    const t0 = performance.now(), dur = 1600;
    const step = (now) => { const p = Math.min(1, (now - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString(); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  const counted = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return; counted.unobserve(e.target);
    const el = e.target;
    if (el.dataset.count) return countUp(el, +el.dataset.count);
    if (el.id === "statQuito") { // Pichincha: from the saved dataset, no API call
      return fetch("data/places/ecu-pichincha.json").then((r) => r.json()).then((d) => countUp(el, d.total)).catch(() => (el.textContent = "—"));
    }
    const params = { place_id: 7512 };
    BirdData.inat("/observations/species_counts", { ...params, taxon_id: 3, quality_grade: "research", per_page: 1 }, lang)
      .then((d) => countUp(el, d.total_results)).catch(() => (el.textContent = "—"));
  }), { threshold: .6 });
  document.querySelectorAll("[data-count], #statQuito, #statEcuador").forEach((el) => counted.observe(el));

  // ---------- grid / list view ----------
  const setView = (v) => {
    $("#birdGrid").classList.toggle("is-list", v === "list");
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
    localStorage.setItem("bl_view", v);
    if (v !== "list") grid.layout();
  };
  document.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => setView(b.dataset.view)));
  setView(localStorage.getItem("bl_view") || "grid");

  // ---------- keyboard: "/" jumps to the place search ----------
  addEventListener("keydown", (e) => {
    if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); $("#placeSearch").focus(); }
  });
})();
