/* BirdLand game: learn to recognize birds and remember their names, by country.
 *
 * Modes: photo -> name (4 options), name -> photo (4 options), song -> bird (4 options)
 * and type the name. Each species has a review box (spaced repetition, Leitner style)
 * kept in the browser's localStorage, so a session mixes birds due for review, birds you
 * missed and new birds, most common first.
 *
 * Data: countries with saved data (data/regions/<A3>.json, plus Pichincha's richer file and
 * the cutouts for Ecuador) work offline-first, by whole country or one province/state, with
 * groups, families and songs. Any other country loads its most observed birds from
 * iNaturalist (photos only; no groups or songs yet).
 */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[-'’.]/g, " ").replace(/\s+/g, " ").trim();
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const licLabel = (c) => (c ? c.toUpperCase().replace("CC-", "CC ") : "©");
  const licUrl = (c) => !c ? "#" : c === "cc0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : `https://creativecommons.org/licenses/${c.replace(/^cc-/, "")}/4.0/`;
  const photoSize = (url, size) => (url || "").replace(/\/(square|small|medium|large|original|thumb)\.(\w+)(\?.*)?$/, `/${size}.$2`);

  // ---------- i18n ----------
  const T = {
    es: {
      navGlobe: "Explorador", navGame: "Juego", navObs: "Observaciones", gameTitle: "Juego · aprende a reconocer aves",
      footerShort: "Sin fines comerciales · cada foto y sonido muestra su autor y licencia",
      setup: "Partida", country: "País", area: "Zona", group: "Grupo o familia", mode: "Modo", poolSize: "Especies", rounds: "Rondas", level: "Dificultad",
      start: "Empezar", progress: "Tu progreso", reset: "Borrar progreso", resetAsk: "¿Borrar todo tu progreso del juego en este navegador?",
      hudRound: "Ronda", hudScore: "Puntos", hudStreak: "Racha", hudAcc: "Aciertos", quit: "Terminar",
      saved: "datos guardados", online: "en línea · solo fotos", otherCountries: "Otros países (iNaturalist, en línea)", savedCountries: "Datos guardados · grupos y cantos", areaAll: "Todo",
      areaEcu: "Todo Ecuador", areaPich: "Pichincha · Quito", areaTop: "Aves más observadas",
      allGroups: "Todas las aves", groups: "Grupos", families: "Familias",
      top: "más comunes", all: "Todas",
      lvEasy: "Fácil", lvNormal: "Normal", lvHard: "Difícil",
      lvEasyHint: "Las opciones son aves al azar.", lvNormalHint: "Una opción es de la misma familia.", lvHardHint: "Opciones del mismo género o familia: aves parecidas.",
      mPhoto: "Foto → nombre", mPhotoD: "Mira el ave y elige su nombre.",
      mName: "Nombre → foto", mNameD: "Lee el nombre y elige la foto.",
      mSong: "Canto → ave", mSongD: "Escucha el canto y elige el ave.",
      mType: "Escribe el nombre", mTypeD: "Mira el ave y escribe su nombre (español, inglés o científico).",
      needSongs: "Necesita cantos: solo con datos guardados.",
      inPlay: "especies en juego", withSong: "con canto", tooFew: "Hacen falta al menos 4 especies. Elige otro grupo o más especies.",
      loading: "Cargando aves…", loadErr: "No se pudieron cargar las aves de este país. Revisa la conexión e intenta de nuevo.",
      introTitle: "Aprende las aves de un país", introLead: "Elige país, grupo y modo a la izquierda y pulsa Empezar. Cada partida mezcla aves que toca repasar, aves que fallaste y aves nuevas, de las más comunes a las más raras.",
      introKeys: "Teclado", kChoose: "elegir opción", kNext: "siguiente", kPlay: "repetir canto", kHint: "pista", kQuit: "terminar",
      whichBird: "¿Qué ave es?", whichPhoto: "¿Cuál es", whichSong: "¿De qué ave es este canto?", typeIt: "Escribe su nombre",
      play: "Escuchar", replay: "Repetir", check: "Comprobar", hint: "Pista", skip: "No lo sé",
      right: "¡Correcto!", wrong: "No era esa.", itWas: "Es", almost: "Casi: se escribe", next: "Siguiente", seeSheet: "Ver ficha",
      family: "Familia", recording: "Grabación", photoBy: "Foto", cutBy: "Recorte de foto",
      sumTitle: "Resultado", sumScore: "Puntos", sumAcc: "Aciertos", sumStreak: "Mejor racha", sumNew: "Nuevas dominadas",
      again: "Otra partida", review: "Repasar fallos", change: "Cambiar ajustes", sumList: "Aves de esta partida",
      pMastered: "Dominadas", pLearning: "Aprendiendo", pDue: "Para repasar ahora", pNew: "Sin ver", pByGroup: "Por grupo", pBest: "Mejor racha", pPlayed: "Partidas",
      pNote: "Una especie está dominada tras 4 aciertos seguidos en días distintos. Se guarda solo en este navegador.",
      mysteryBird: "Ave misteriosa", of: "de", spp: "spp."
    },
    en: {
      navGlobe: "Explorer", navGame: "Game", navObs: "Observations", gameTitle: "Game · learn to recognize birds",
      footerShort: "Non-commercial · every photo and sound shows its author and license",
      setup: "Setup", country: "Country", area: "Area", group: "Group or family", mode: "Mode", poolSize: "Species", rounds: "Rounds", level: "Difficulty",
      start: "Start", progress: "Your progress", reset: "Clear progress", resetAsk: "Clear all your game progress in this browser?",
      hudRound: "Round", hudScore: "Score", hudStreak: "Streak", hudAcc: "Correct", quit: "End",
      saved: "saved data", online: "online · photos only", otherCountries: "Other countries (iNaturalist, online)", savedCountries: "Saved data · groups and songs", areaAll: "All of",
      areaEcu: "All of Ecuador", areaPich: "Pichincha · Quito", areaTop: "Most observed birds",
      allGroups: "All birds", groups: "Groups", families: "Families",
      top: "most common", all: "All",
      lvEasy: "Easy", lvNormal: "Normal", lvHard: "Hard",
      lvEasyHint: "Options are random birds.", lvNormalHint: "One option is from the same family.", lvHardHint: "Options from the same genus or family: look-alike birds.",
      mPhoto: "Photo → name", mPhotoD: "Look at the bird and pick its name.",
      mName: "Name → photo", mNameD: "Read the name and pick the photo.",
      mSong: "Song → bird", mSongD: "Listen to the song and pick the bird.",
      mType: "Type the name", mTypeD: "Look at the bird and type its name (English, Spanish or scientific).",
      needSongs: "Needs songs: saved data only.",
      inPlay: "species in play", withSong: "with a song", tooFew: "At least 4 species are needed. Pick another group or more species.",
      loading: "Loading birds…", loadErr: "Couldn't load this country's birds. Check the connection and try again.",
      introTitle: "Learn a country's birds", introLead: "Pick a country, group and mode on the left and press Start. Each game mixes birds due for review, birds you missed and new birds, from the most common to the rarest.",
      introKeys: "Keyboard", kChoose: "pick an option", kNext: "next", kPlay: "replay song", kHint: "hint", kQuit: "end",
      whichBird: "Which bird is this?", whichPhoto: "Which one is", whichSong: "Whose song is this?", typeIt: "Type its name",
      play: "Listen", replay: "Replay", check: "Check", hint: "Hint", skip: "I don't know",
      right: "Correct!", wrong: "Not that one.", itWas: "It's", almost: "Almost: it's spelled", next: "Next", seeSheet: "Species page",
      family: "Family", recording: "Recording", photoBy: "Photo", cutBy: "Cut out from photo",
      sumTitle: "Result", sumScore: "Score", sumAcc: "Correct", sumStreak: "Best streak", sumNew: "Newly mastered",
      again: "Play again", review: "Review misses", change: "Change setup", sumList: "Birds in this game",
      pMastered: "Mastered", pLearning: "Learning", pDue: "Due for review", pNew: "Not seen", pByGroup: "By group", pBest: "Best streak", pPlayed: "Games",
      pNote: "A species is mastered after 4 correct answers in a row on different days. Saved only in this browser.",
      mysteryBird: "Mystery bird", of: "of", spp: "spp."
    }
  };
  const lang = localStorage.getItem("bl_lang") || ((navigator.language || "es").startsWith("en") ? "en" : "es");
  const t = (k) => T[lang][k] ?? T.es[k] ?? k;
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.title = `BirdLand · ${t("gameTitle")}`;
  $("#langBtn").textContent = lang === "es" ? "EN" : "ES";
  $("#langBtn").onclick = () => { localStorage.setItem("bl_lang", lang === "es" ? "en" : "es"); location.reload(); };

  // ---------- progress store (spaced repetition) ----------
  // Leitner boxes 0..5. A right answer moves a species up one box and schedules it later;
  // a wrong one sends it back to box 1, due again in a minute. Box >= 4 = mastered.
  const KEY = "bl_game_v1";
  const MIN = 60e3, DAY = 864e5;
  const WAIT = [0, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 21 * DAY];
  const MASTERED = 4;
  const store = (() => {
    let d;
    try { d = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { d = {}; }
    d.sp = d.sp || {}; d.best = d.best || 0; d.games = d.games || 0;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or blocked */ } };
    return {
      get: (id) => d.sp[id],
      record(id, ok, now = Date.now()) {
        const r = d.sp[id] || { b: 0, seen: 0, ok: 0 };
        const before = r.b;
        r.seen++; r.last = now;
        if (ok) {
          r.ok++;
          // Only one step up per review window: answering again before it is due doesn't count twice.
          if (!r.due || r.due <= now || r.b === 0) r.b = Math.min(5, r.b + 1);
          r.due = now + WAIT[r.b];
        } else { r.b = 1; r.due = now + MIN; }
        d.sp[id] = r; save();
        return { before, after: r.b };
      },
      endGame(streak) { d.games++; d.best = Math.max(d.best, streak); save(); },
      stats: () => ({ best: d.best, games: d.games }),
      reset() { d = { sp: {}, best: 0, games: 0 }; save(); }
    };
  })();

  // ---------- data ----------
  const json = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  let ecuador = null;
  // Ecuador: Pichincha's 758 saved species + the featured cutouts seen elsewhere in Ecuador.
  function loadEcuador() {
    return (ecuador = ecuador || Promise.all([json("data/places/ecu-pichincha.json"), json("data/cutouts.json").catch(() => ({ species: [] }))]).then(([pich, cut]) => {
      const cuts = new Map(cut.species.map((c) => [c.id, c]));
      const mk = (o, c) => {
        const imgs = [];
        if (c) imgs.push({ u: c.img, cut: true, by: c.attribution, lic: c.license, src: c.source });
        (o.photos || (o.ph ? [o.ph] : [])).forEach((p) => imgs.push({ u: photoSize(p.u, "large"), thumb: photoSize(p.u, "medium"), by: `© ${p.by}`, lic: p.lic, src: `https://www.inaturalist.org/photos/${p.id}` }));
        return { ...o, imgs, snd: o.snd || [] };
      };
      const pList = pich.species.map((x) => mk({
        id: x.id, sci: x.sci, es: cap(x.es), en: x.en, fam: x.fam, famEs: x.famEs, famEn: x.famEn, n: x.n,
        photos: x.photos, ph: x.ph, snd: x.snd, alt: cuts.get(x.id) && cuts.get(x.id).es
      }, cuts.get(x.id)));
      const have = new Set(pList.map((x) => x.id));
      const extra = cut.species.filter((c) => !have.has(c.id) && c.regions.ecuador).map((c) => mk({ id: c.id, sci: c.sci, es: cap(c.es), en: c.en, n: c.regions.ecuador }, c));
      return {
        pichincha: pList.filter((x) => x.imgs.length),
        ecuador: pList.concat(extra).filter((x) => x.imgs.length).sort((a, b) => b.n - a.n)
      };
    }));
  }
  // Countries with saved data: whole country + each province/state.
  let savedIdx = {};
  const loadIdx = json("data/regions/index.json").then((d) => (savedIdx = d.countries || {})).catch(() => {});
  const isSaved = (a3) => a3 === "ECU" || !!savedIdx[a3];
  const savedCache = new Map();
  function loadSaved(a3) {
    if (!savedIdx[a3]) return loadEcuador().then((e) => ({ all: e.ecuador, prov: { "EC-P": e.pichincha }, names: { "EC-P": t("areaPich") } }));
    if (!savedCache.has(a3)) savedCache.set(a3, Promise.all([
      json(`data/regions/${a3}.json`),
      json("data/cutouts.json").catch(() => ({ species: [] })),
      a3 === "ECU" ? json("data/places/ecu-pichincha.json").catch(() => null) : null
    ]).then(([d, cut, pich]) => {
      const cuts = new Map(cut.species.map((c) => [c.id, c]));
      const rich = new Map(pich ? pich.species.map((x) => [x.id, x]) : []);
      const byId = new Map();
      d.species.forEach((x) => {
        const c = cuts.get(x.id), r = rich.get(x.id), f = d.fams[x.fam] || [];
        const imgs = [];
        if (c) imgs.push({ u: c.img, cut: true, by: c.attribution, lic: c.license, src: c.source });
        ((r && r.photos && r.photos.length ? r.photos : null) || (x.ph ? [x.ph] : [])).forEach((p) => imgs.push({ u: photoSize(p.u, "large"), thumb: photoSize(p.u, "medium"), by: `© ${p.by}`, lic: p.lic, src: `https://www.inaturalist.org/photos/${p.id}` }));
        const snd = x.snd.concat(r ? r.snd.filter((a) => !x.snd.some((b) => b.u === a.u)) : []).slice(0, 3);
        byId.set(x.id, { id: x.id, sci: x.sci, es: cap(x.es), en: x.en, fam: x.fam, famEs: f[0], famEn: f[1], n: x.n, imgs, snd, alt: c && c.es });
      });
      const ok = (s) => s && s.imgs.length;
      const all = [...byId.values()].filter(ok).sort((a, b) => b.n - a.n);
      const prov = {}, names = {};
      Object.entries(d.prov).forEach(([k, p]) => {
        const list = p.sp.map(([id, n]) => byId.get(id) && { ...byId.get(id), n }).filter(ok);
        if (list.length >= 4) { prov[k] = list; names[k] = p.name; }
      });
      return { all, prov, names };
    }).catch((e) => { savedCache.delete(a3); throw e; }));
    return savedCache.get(a3);
  }
  let saved = null; // the chosen saved country, once loaded
  // Any other country: its most observed birds on iNaturalist (CC-licensed default photo only).
  const INAT = "https://api.inaturalist.org/v1";
  const inat = (path, params) => json(`${INAT}${path}?${new URLSearchParams({ locale: lang, ...params })}`);
  const onlineCache = new Map();
  function loadOnline(c) {
    if (!onlineCache.has(c.a3)) onlineCache.set(c.a3, (async () => {
      const places = await inat("/places/autocomplete", { q: c.en, per_page: 20 });
      const p = places.results.find((x) => x.admin_level === 0 && norm(x.name) === norm(c.en)) || places.results.find((x) => x.admin_level === 0);
      if (!p) throw new Error("no place");
      const d = await inat("/observations/species_counts", { place_id: p.id, taxon_id: 3, quality_grade: "research", per_page: 200 });
      return d.results.filter((r) => r.taxon.default_photo && r.taxon.default_photo.license_code && r.taxon.rank === "species").map(({ count, taxon: tx }) => {
        const ph = tx.default_photo;
        const name = cap(tx.preferred_common_name) || tx.name;
        return {
          id: tx.id, sci: tx.name, es: lang === "es" ? name : null, en: lang === "en" ? name : tx.english_common_name || null, n: count, online: true,
          imgs: [{ u: ph.medium_url ? photoSize(ph.medium_url, "large") : photoSize(ph.url, "large"), thumb: ph.medium_url || photoSize(ph.url, "medium"), by: ph.attribution, lic: ph.license_code, src: `https://www.inaturalist.org/photos/${ph.id}` }],
          snd: []
        };
      });
    })().catch((e) => { onlineCache.delete(c.a3); throw e; }));
    return onlineCache.get(c.a3);
  }
  let countries = [];
  const loadCountries = json("data/countries.json").then((topo) => {
    countries = Object.values(topo.objects)[0].geometries.map((g) => g.properties).filter((p) => p.a3 && p.a3 !== "ATA")
      .sort((a, b) => (a[lang] || a.en).localeCompare(b[lang] || b.en, lang));
  }).catch(() => { countries = [{ a3: "ECU", en: "Ecuador", es: "Ecuador" }]; });

  const nameOf = (s) => (lang === "es" ? s.es || s.en : s.en || s.es) || s.sci;
  const otherName = (s) => (lang === "es" ? s.en : s.es);

  // ---------- setup ----------
  const MODES = [
    { id: "photo", k: "mPhoto", icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="m21 17-5-5-9 7"/>' },
    { id: "name", k: "mName", icon: '<path d="M4 7h10M4 12h16M4 17h7"/>' },
    { id: "song", k: "mSong", icon: '<path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>' },
    { id: "type", k: "mType", icon: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>' }
  ];
  const POOLS = [25, 50, 100, 0];   // 0 = all
  const ROUNDS = [10, 20, 30];
  const LEVELS = ["easy", "normal", "hard"];
  const params = new URLSearchParams(location.search);
  const cfg = {
    c: params.get("c") || localStorage.getItem("bl_game_c") || "ECU",
    area: ({ ecuador: "all", pichincha: "EC-P" })[params.get("area")] || params.get("area") || "all",
    grp: params.get("grp") || "",
    mode: MODES.some((m) => m.id === params.get("mode")) ? params.get("mode") : "photo",
    pool: params.has("n") && POOLS.includes(+params.get("n")) ? +params.get("n") : 50,
    rounds: ROUNDS.includes(+params.get("r")) ? +params.get("r") : 10,
    level: LEVELS.includes(params.get("lv")) ? params.get("lv") : "normal"
  };
  if (params.get("grp") && !params.get("n")) cfg.pool = 0; // a group from the explorer: play the whole group

  const segBtns = (el, values, cur, label) => {
    el.innerHTML = values.map((v) => `<button type="button" data-v="${v}" aria-pressed="${String(v === cur)}">${label(v)}</button>`).join("");
  };
  let base = [];       // species of the chosen country/area
  let loadingErr = false;
  async function loadBase() {
    loadingErr = false;
    $("#poolInfo").textContent = t("loading");
    try {
      saved = null;
      if (isSaved(cfg.c)) {
        saved = await loadSaved(cfg.c);
        if (cfg.area !== "all" && !saved.prov[cfg.area]) cfg.area = "all";
        base = cfg.area === "all" ? saved.all : saved.prov[cfg.area];
      }
      else base = await loadOnline(countries.find((x) => x.a3 === cfg.c) || { a3: cfg.c, en: cfg.c });
    } catch (e) { console.warn(e); base = []; loadingErr = true; }
  }
  // The pool: area -> group/family -> most common N -> (songs only, in song mode).
  function pool() {
    let list = base;
    if (cfg.grp && !base[0]?.online) list = list.filter(BirdGroups.matcher(cfg.grp));
    if (cfg.pool) list = list.slice(0, cfg.pool);
    if (cfg.mode === "song") list = list.filter((s) => s.snd.length);
    return list;
  }
  function renderSetup() {
    const online = !isSaved(cfg.c);
    const cname = (c) => c[lang] || c.en;
    const savedList = countries.filter((c) => isSaved(c.a3)), otherList = countries.filter((c) => !isSaved(c.a3));
    $("#gCountry").innerHTML = `<optgroup label="${esc(t("savedCountries"))}">${savedList.map((c) => `<option value="${c.a3}">${esc(cname(c))}</option>`).join("")}</optgroup>
      <optgroup label="${esc(t("otherCountries"))}">${otherList.map((c) => `<option value="${c.a3}">${esc(cname(c))}</option>`).join("")}</optgroup>`;
    $("#gCountry").value = cfg.c;
    const cn = cname(countries.find((c) => c.a3 === cfg.c) || { en: cfg.c });
    $("#gArea").innerHTML = online ? `<option value="top">${t("areaTop")}</option>`
      : `<option value="all">${esc(t("areaAll"))} ${esc(cn)} (${saved ? saved.all.length : 0})</option>` + (saved ? Object.keys(saved.prov)
        .sort((a, b) => String(saved.names[a] || a).localeCompare(String(saved.names[b] || b), lang))
        .map((k) => `<option value="${esc(k)}">${esc(saved.names[k])} (${saved.prov[k].length})</option>`).join("") : "");
    $("#gArea").value = online ? "top" : cfg.area;
    $("#gArea").disabled = online;
    // Group select: friendly groups first, then every family (saved data only).
    const withFam = base.filter((s) => s.fam);
    const groups = BirdGroups.count(withFam), fams = BirdGroups.families(withFam, lang);
    $("#gGroup").innerHTML = `<option value="">${t("allGroups")} (${base.length})</option>` + (online ? "" :
      `<optgroup label="${t("groups")}">${groups.map(({ g, n }) => `<option value="g:${g.id}">${esc(BirdGroups.label(g, lang))} (${n})</option>`).join("")}</optgroup>
       <optgroup label="${t("families")}">${fams.map((f) => `<option value="f:${esc(f.fam)}">${esc(f.label)} · ${esc(f.fam)} (${f.n})</option>`).join("")}</optgroup>`);
    if (online || ![...$("#gGroup").options].some((o) => o.value === cfg.grp)) cfg.grp = "";
    $("#gGroup").value = cfg.grp; $("#gGroup").disabled = online;
    if (online && cfg.mode === "song") cfg.mode = "photo";
    $("#gMode").innerHTML = MODES.map((m) => {
      const dis = m.id === "song" && online;
      return `<button type="button" role="radio" class="mode-card" data-mode="${m.id}" aria-checked="${String(m.id === cfg.mode)}"${dis ? ` disabled title="${t("needSongs")}"` : ""}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${m.icon}</svg>
        <span class="mode-card__name">${t(m.k)}</span><span class="mode-card__desc">${dis ? t("needSongs") : t(m.k + "D")}</span></button>`;
    }).join("");
    segBtns($("#gPool"), POOLS, cfg.pool, (v) => (v ? `${v}` : t("all")));
    $("#gPool").title = t("top");
    segBtns($("#gRounds"), ROUNDS, cfg.rounds, (v) => `${v}`);
    segBtns($("#gLevel"), LEVELS, cfg.level, (v) => t("lv" + cap(v)));
    $("#levelHint").textContent = t("lv" + cap(cfg.level) + "Hint");
    updateInfo();
  }
  function updateInfo() {
    const p = pool();
    const songs = p.filter((s) => s.snd.length).length;
    $("#poolInfo").textContent = loadingErr ? "" : `${p.length} ${t("inPlay")}${isSaved(cfg.c) && cfg.mode !== "song" ? ` · ${songs} ${t("withSong")}` : ""}`;
    $("#startBtn").disabled = p.length < 4;
    if (!game) intro();
    renderProgress();
    const q = new URLSearchParams({ c: cfg.c, ...(isSaved(cfg.c) && cfg.area !== "all" ? { area: cfg.area } : {}), ...(cfg.grp ? { grp: cfg.grp } : {}), mode: cfg.mode, n: cfg.pool, r: cfg.rounds, lv: cfg.level });
    history.replaceState(null, "", `${location.pathname}?${q}`);
  }
  $("#gCountry").onchange = async (e) => { cfg.c = e.target.value; cfg.grp = ""; localStorage.setItem("bl_game_c", cfg.c); stopGame(); await loadBase(); renderSetup(); };
  $("#gArea").onchange = async (e) => { cfg.area = e.target.value; await loadBase(); renderSetup(); };
  $("#gGroup").onchange = (e) => { cfg.grp = e.target.value; updateInfo(); };
  $("#gMode").onclick = (e) => { const b = e.target.closest("[data-mode]"); if (!b || b.disabled) return; cfg.mode = b.dataset.mode; renderSetup(); };
  $("#gMode").onkeydown = (e) => { // radiogroup arrows
    if (!/Arrow(Up|Down|Left|Right)/.test(e.key)) return;
    e.preventDefault();
    const btns = [...$("#gMode").querySelectorAll("[data-mode]:not(:disabled)")], i = btns.findIndex((b) => b.dataset.mode === cfg.mode);
    const n = btns[(i + (/Down|Right/.test(e.key) ? 1 : -1) + btns.length) % btns.length];
    cfg.mode = n.dataset.mode; renderSetup(); $(`[data-mode="${cfg.mode}"]`).focus();
  };
  const seg = (id, key, conv) => ($(id).onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; cfg[key] = conv(b.dataset.v); renderSetup(); });
  seg("#gPool", "pool", Number); seg("#gRounds", "rounds", Number); seg("#gLevel", "level", String);
  $("#setup").onsubmit = (e) => { e.preventDefault(); startGame(); };
  $("#resetBtn").onclick = () => { if (confirm(t("resetAsk"))) { store.reset(); renderProgress(); } };

  // ---------- progress view ----------
  function tally(list, now = Date.now()) {
    const o = { mastered: 0, learning: 0, due: 0, fresh: 0, total: list.length };
    list.forEach((s) => {
      const r = store.get(s.id);
      if (!r) o.fresh++;
      else { if (r.b >= MASTERED) o.mastered++; else o.learning++; if (r.due <= now) o.due++; }
    });
    return o;
  }
  const bar = (o) => `<span class="prog-bar" role="img" aria-label="${o.mastered} ${t("pMastered")}, ${o.learning} ${t("pLearning")}, ${o.fresh} ${t("pNew")}">
      <span class="prog-bar__m" style="width:${(100 * o.mastered / (o.total || 1)).toFixed(1)}%"></span><span class="prog-bar__l" style="width:${(100 * o.learning / (o.total || 1)).toFixed(1)}%"></span></span>`;
  function renderProgress() {
    let list = base;
    if (cfg.grp && !base[0]?.online) list = list.filter(BirdGroups.matcher(cfg.grp));
    const o = tally(list), st = store.stats();
    const scope = cfg.grp ? BirdGroups.filterLabel(cfg.grp, lang, base) : saved && cfg.area !== "all" ? saved.names[cfg.area] : (countries.find((c) => c.a3 === cfg.c) || {})[lang] || cfg.c;
    const groups = base[0]?.online || cfg.grp ? [] : BirdGroups.count(base.filter((s) => s.fam)).slice(0, 12);
    $("#progress").innerHTML = `
      <p class="prog-scope"><b>${esc(scope)}</b> <span class="mono subtle">${o.mastered}/${o.total}</span></p>
      ${bar(o)}
      <dl class="kv prog-kv">
        <dt><i class="dot dot--m"></i>${t("pMastered")}</dt><dd>${o.mastered}</dd>
        <dt><i class="dot dot--l"></i>${t("pLearning")}</dt><dd>${o.learning}</dd>
        <dt><i class="dot dot--d"></i>${t("pDue")}</dt><dd>${o.due}</dd>
        <dt><i class="dot"></i>${t("pNew")}</dt><dd>${o.fresh}</dd>
        <dt>${t("pBest")} · ${t("pPlayed")}</dt><dd>${st.best} · ${st.games}</dd>
      </dl>
      ${groups.length ? `<h4 class="label prog-sub">${t("pByGroup")}</h4><ul class="prog-groups">${groups.map(({ g }) => {
        const go = tally(base.filter((s) => BirdGroups.inGroup(g, s)));
        return `<li><button type="button" data-pgrp="g:${g.id}" title="${esc(BirdGroups.label(g, lang))}"><span class="prog-groups__name">${esc(BirdGroups.label(g, lang))}</span>${bar(go)}<span class="mono">${go.mastered}/${go.total}</span></button></li>`;
      }).join("")}</ul>` : ""}
      <p class="subtle prog-note">${t("pNote")}</p>`;
  }
  $("#progress").onclick = (e) => { const b = e.target.closest("[data-pgrp]"); if (!b) return; cfg.grp = b.dataset.pgrp; $("#gGroup").value = cfg.grp; updateInfo(); };

  // ---------- game ----------
  let game = null;
  // Session: birds due for review first (weakest first), then new birds (most common
  // first), then the rest by due date. Shuffled so the order isn't predictable.
  function sessionFrom(list, n, now = Date.now()) {
    const due = [], fresh = [], later = [];
    list.forEach((s) => { const r = store.get(s.id); (!r ? fresh : r.due <= now ? due : later).push(s); });
    due.sort((a, b) => store.get(a.id).b - store.get(b.id).b || store.get(a.id).due - store.get(b.id).due);
    later.sort((a, b) => store.get(a.id).due - store.get(b.id).due);
    const nDue = Math.min(due.length, Math.ceil(n * .6));
    const out = due.slice(0, nDue).concat(fresh.slice(0, n - nDue));
    out.push(...due.slice(nDue, nDue + n - out.length));
    out.push(...later.slice(0, n - out.length));
    return shuffle(out.slice(0, n));
  }
  // Wrong options. Easy: random. Normal: one from the same family. Hard: same genus, then family, then group.
  function distractors(ans, list, level) {
    const others = list.filter((s) => s.id !== ans.id && norm(nameOf(s)) !== norm(nameOf(ans)));
    const genus = BirdGroups.genus(ans.sci), gs = ans.fam ? BirdGroups.groupsOf(ans) : [];
    const tiers = level === "easy" ? [] : level === "normal" ? [others.filter((s) => s.fam && s.fam === ans.fam)]
      : [others.filter((s) => BirdGroups.genus(s.sci) === genus), others.filter((s) => s.fam && s.fam === ans.fam), others.filter((s) => gs.some((g) => BirdGroups.inGroup(g, s)))];
    const out = [];
    const take = (arr, max) => shuffle(arr.slice()).forEach((s) => { if (out.length < max && !out.includes(s)) out.push(s); });
    tiers.forEach((tier) => take(tier, level === "normal" ? 1 : 3));
    take(others, 3);
    return out;
  }
  function startGame(ids) {
    const list = pool();
    if (list.length < 4) return;
    // Distractors come from the whole area (so a small group still has look-alikes), songs only in song mode.
    const optPool = cfg.mode === "song" ? base.filter((s) => s.snd.length) : base;
    const birds = ids ? ids.map((id) => list.find((s) => s.id === id) || base.find((s) => s.id === id)).filter(Boolean) : sessionFrom(list, cfg.rounds);
    game = {
      mode: cfg.mode, level: cfg.level, i: -1, score: 0, streak: 0, bestStreak: 0, right: 0, done: 0, results: [], newMastered: 0,
      rounds: birds.map((ans) => {
        const opts = cfg.mode === "type" ? [] : shuffle([ans, ...distractors(ans, optPool, cfg.level)]);
        return { ans, opts, img: pick(ans.imgs), snd: ans.snd.length ? pick(ans.snd) : null };
      })
    };
    $("#hud").hidden = false; $("#quitBtn").hidden = false;
    $("#stageTitle").textContent = t(MODES.find((m) => m.id === cfg.mode).k);
    document.body.classList.add("is-playing");
    nextRound();
  }
  function stopGame() { game = null; $("#hud").hidden = true; $("#quitBtn").hidden = true; document.body.classList.remove("is-playing"); $("#meter").style.width = "0"; }
  function hud() {
    const g = game;
    $("#hudRound").textContent = `${Math.min(g.i + 1, g.rounds.length)}/${g.rounds.length}`;
    $("#hudScore").textContent = g.score;
    $("#hudStreak").textContent = g.streak;
    $("#hudAcc").textContent = g.done ? `${Math.round(100 * g.right / g.done)}%` : "—";
    $("#meter").style.width = `${(100 * g.done / g.rounds.length).toFixed(1)}%`;
  }
  const credit = (img) => `<p class="credit game-credit">${img.cut ? t("cutBy") : t("photoBy")}: ${esc(img.by)} · <a href="${licUrl(img.lic)}" target="_blank" rel="noopener">${licLabel(img.lic)}</a> · <a href="${esc(img.src)}" target="_blank" rel="noopener">iNaturalist</a></p>`;
  const sndCredit = (s) => `<p class="credit game-credit">${t("recording")}: ${esc(s.by)} · <a href="${licUrl(s.lic)}" target="_blank" rel="noopener">${licLabel(s.lic)}</a>${s.at ? " · " + esc(s.at) : ""}${s.obs ? ` · <a href="${esc(s.obs)}" target="_blank" rel="noopener">iNaturalist</a>` : ""}</p>`;
  const figure = (img, alt, cls = "") => `<figure class="game-fig${img.cut ? " is-cut" : ""} ${cls}"><img src="${esc(img.u)}" alt="${esc(alt)}" decoding="async"></figure>`;
  const thumbImg = (s) => { const i = s.imgs.find((x) => x.cut) || s.imgs[0]; return { ...i, u: i.cut ? i.u : i.thumb || i.u }; };
  const keyHint = (n) => `<kbd>${n}</kbd>`;

  function nextRound() {
    const g = game;
    g.i++;
    if (g.i >= g.rounds.length) return summary();
    const r = g.rounds[g.i];
    r.answered = false; r.hints = 0;
    hud();
    const st = $("#stage");
    if (g.mode === "photo" || g.mode === "type") {
      st.innerHTML = `<div class="q q--photo">
        <div class="q__prompt">${figure(r.img, t("mysteryBird"))}${credit(r.img)}</div>
        <div class="q__side">
          <p class="q__ask">${g.mode === "type" ? t("typeIt") : t("whichBird")}</p>
          ${g.mode === "type" ? typeBox() : `<div class="opts opts--names">${r.opts.map((s, i) => `<button type="button" class="opt" data-i="${i}">${keyHint(i + 1)}<span class="opt__name">${esc(nameOf(s))}</span></button>`).join("")}</div>`}
          <div class="q__feedback" id="feedback" hidden></div>
        </div></div>`;
    } else if (g.mode === "name") {
      st.innerHTML = `<div class="q q--name">
        <p class="q__ask">${t("whichPhoto")} <b class="q__target">${esc(nameOf(r.ans))}</b>?${otherName(r.ans) ? ` <span class="subtle">· ${esc(otherName(r.ans))}</span>` : ""}</p>
        <div class="opts opts--photos">${r.opts.map((s, i) => { const im = thumbImg(s); return `<button type="button" class="opt opt--photo" data-i="${i}" aria-label="${i + 1}">
          ${figure(im, `${t("mysteryBird")} ${i + 1}`)}${keyHint(i + 1)}<span class="opt__credit">${esc(im.by)} · ${licLabel(im.lic)}</span><span class="opt__name" hidden>${esc(nameOf(s))}</span></button>`; }).join("")}</div>
        <div class="q__feedback" id="feedback" hidden></div></div>`;
    } else { // song
      st.innerHTML = `<div class="q q--song">
        <div class="q__prompt">
          <div class="song-player"><button type="button" class="btn song-player__btn" id="playBtn" aria-label="${t("play")}">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>
            <canvas class="song-player__wave" id="wave" width="480" height="64" aria-hidden="true"></canvas>
            <audio id="songAudio" preload="auto" src="${esc(r.snd.u)}"></audio></div>
          ${sndCredit(r.snd)}
          <p class="q__ask">${t("whichSong")}</p>
        </div>
        <div class="opts opts--photos opts--song">${r.opts.map((s, i) => { const im = thumbImg(s); return `<button type="button" class="opt opt--photo" data-i="${i}">
          ${figure(im, nameOf(s))}${keyHint(i + 1)}<span class="opt__name">${esc(nameOf(s))}</span><span class="opt__credit">${esc(im.by)} · ${licLabel(im.lic)}</span></button>`; }).join("")}</div>
        <div class="q__feedback" id="feedback" hidden></div></div>`;
      setupSong();
    }
    st.querySelectorAll(".opt").forEach((b) => (b.onclick = () => answer(+b.dataset.i)));
    if (g.mode === "type") { const inp = $("#typeInput"); inp.focus(); $("#typeForm").onsubmit = (e) => { e.preventDefault(); answerTyped(inp.value); }; $("#hintBtn").onclick = hint; $("#skipBtn").onclick = () => answerTyped(null); }
    else { const first = st.querySelector(".opt"); if (first) first.focus({ preventScroll: true }); }
    // warm the next prompt image
    const nx = g.rounds[g.i + 1]; if (nx) { const im = new Image(); im.src = (g.mode === "name" ? thumbImg(nx.ans) : nx.img).u; }
  }
  const typeBox = () => `<form class="type-box" id="typeForm">
      <label class="field"><input id="typeInput" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${t("typeIt")}" placeholder="${t("typeIt")}…" /></label>
      <div class="row"><button type="submit" class="btn btn--sm">${t("check")} <kbd>↵</kbd></button>
      <button type="button" class="btn btn--sm btn--secondary" id="hintBtn">${t("hint")} <kbd>?</kbd></button>
      <button type="button" class="btn btn--sm btn--ghost" id="skipBtn">${t("skip")}</button></div>
      <p class="type-box__hint mono" id="hintText" aria-live="polite"></p></form>`;
  // Hint 1: the group/family. Hint 2: first letter of each word + its length.
  function hint() {
    const r = game.rounds[game.i]; if (r.answered) return;
    r.hints = Math.min(2, r.hints + 1);
    const s = r.ans, gr = s.fam ? BirdGroups.groupsOf(s)[0] : null;
    const fam = gr ? BirdGroups.label(gr, lang) : s.fam ? BirdGroups.famLabel(s, lang) : `${s.sci.split(" ")[0]}…`;
    const pattern = nameOf(s).split(" ").map((w) => w[0] + w.slice(1).replace(/[^\s-]/g, "_")).join("  ");
    $("#hintText").innerHTML = `${esc(fam)}${r.hints > 1 ? `<br>${esc(pattern)}` : ""}`;
    $("#typeInput").focus();
  }

  // ---------- song player: play/pause + a simple level meter drawn while it plays ----------
  function setupSong() {
    const a = $("#songAudio"), btn = $("#playBtn"), cv = $("#wave"), cx = cv.getContext("2d");
    let ctx, an, raf;
    const draw = () => {
      const w = cv.width, h = cv.height, bars = 48;
      cx.clearRect(0, 0, w, h);
      const data = an ? new Uint8Array(an.frequencyBinCount) : null;
      if (an) an.getByteFrequencyData(data);
      const css = getComputedStyle(cv);
      cx.fillStyle = css.color;
      for (let i = 0; i < bars; i++) {
        const v = data ? data[Math.floor(i * data.length / bars / 1.6)] / 255 : .08 + .06 * Math.abs(Math.sin(i * 1.7));
        const bh = Math.max(2, v * h);
        cx.fillRect(i * (w / bars) + 1, (h - bh) / 2, w / bars - 3, bh);
      }
      if (!a.paused) raf = requestAnimationFrame(draw);
    };
    const toggle = () => {
      if (a.paused) {
        try {
          if (!ctx && window.AudioContext) { ctx = new AudioContext(); an = ctx.createAnalyser(); an.fftSize = 256; ctx.createMediaElementSource(a).connect(an); an.connect(ctx.destination); }
          if (ctx && ctx.state === "suspended") ctx.resume();
        } catch { an = null; } // cross-origin audio without CORS: play without the meter
        a.play().catch(() => {});
      } else a.pause();
    };
    a.crossOrigin = "anonymous";
    a.onplay = () => { btn.classList.add("is-playing"); btn.setAttribute("aria-label", t("replay")); draw(); };
    a.onpause = a.onended = () => { btn.classList.remove("is-playing"); cancelAnimationFrame(raf); draw(); };
    a.onerror = () => { if (a.crossOrigin) { a.removeAttribute("crossorigin"); an = null; ctx = null; a.load(); } };
    btn.onclick = toggle;
    game.toggleSong = () => { if (a.ended || !a.paused) { a.currentTime = 0; } toggle(); };
    draw();
  }

  // ---------- answers ----------
  function score(ok, hints = 0) {
    const g = game;
    g.done++;
    if (ok) { g.right++; g.streak++; g.bestStreak = Math.max(g.bestStreak, g.streak); g.score += Math.max(2, 10 - hints * 3) + Math.min(g.streak - 1, 5); }
    else g.streak = 0;
  }
  function answer(i) {
    const g = game, r = g.rounds[g.i];
    if (!g || r.answered) return;
    r.answered = true;
    const chosen = r.opts[i], ok = chosen === r.ans;
    score(ok); log(r, ok);
    $("#stage").querySelectorAll(".opt").forEach((b, j) => {
      b.disabled = true;
      if (r.opts[j] === r.ans) b.classList.add("is-right");
      else if (j === i) b.classList.add("is-wrong");
      const nm = b.querySelector(".opt__name"); if (nm) nm.hidden = false; // name -> photo: reveal every name
    });
    feedback(ok, r);
  }
  // Typed names: accent/case-insensitive; one typo per ~8 letters still counts (and shows the spelling).
  function lev(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function answerTyped(v) {
    const g = game, r = g.rounds[g.i];
    if (r.answered) return;
    const q = norm(v);
    if (v !== null && !q) return;
    const names = [r.ans.es, r.ans.en, r.ans.sci, r.ans.alt].filter(Boolean).map(norm);
    let ok = false, near = false;
    if (q) {
      if (names.includes(q)) ok = true;
      else if (names.some((n) => lev(q, n) <= Math.floor(n.length / 8))) ok = near = true;
    }
    r.answered = true;
    score(ok, r.hints); log(r, ok);
    $("#typeInput").disabled = true;
    $("#typeForm").querySelectorAll("button").forEach((b) => (b.disabled = true));
    $("#typeForm .field").classList.add(ok ? "is-right" : "is-wrong");
    feedback(ok, r, near);
  }
  function log(r, ok) {
    const res = store.record(r.ans.id, ok);
    if (res.before < MASTERED && res.after >= MASTERED) game.newMastered++;
    game.results.push({ s: r.ans, ok });
  }
  function feedback(ok, r, near) {
    hud();
    const s = r.ans, fam = s.fam ? BirdGroups.famLabel(s, lang) : "";
    const el = $("#feedback");
    const showPhoto = game.mode === "song" || game.mode === "name";
    el.innerHTML = `
      <div class="fb ${ok ? "fb--ok" : "fb--no"}">
        ${showPhoto ? `<span class="fb__thumb${thumbImg(s).cut ? " is-cut" : ""}"><img src="${esc(thumbImg(s).u)}" alt=""></span>` : ""}
        <div class="fb__text">
          <p class="fb__verdict">${ok ? t("right") : t("wrong")}${ok && game.streak > 1 ? ` <span class="mono">×${game.streak}</span>` : ""}</p>
          <p class="fb__name">${near ? `${t("almost")} ` : ok ? "" : `${t("itWas")} `}<b>${esc(nameOf(s))}</b>${otherName(s) ? ` · ${esc(otherName(s))}` : ""}</p>
          <p class="sci">${esc(s.sci)}${fam ? ` · ${t("family")}: ${esc(fam)}` : ""}</p>
        </div>
        <div class="fb__act">
          <a class="btn btn--sm btn--ghost" href="index.html#especie/${s.id}" target="_blank" rel="noopener">${t("seeSheet")} ↗</a>
          <button type="button" class="btn btn--sm" id="nextBtn">${t("next")} <kbd>↵</kbd></button>
        </div>
      </div>`;
    el.hidden = false;
    $("#nextBtn").onclick = nextRound;
    $("#nextBtn").focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest" });
  }

  function summary() {
    const g = game;
    store.endGame(g.bestStreak);
    hud();
    const miss = g.results.filter((x) => !x.ok).map((x) => x.s.id);
    $("#stage").innerHTML = `<div class="summary">
      <h3 class="summary__title">${t("sumTitle")}</h3>
      <dl class="summary__stats">
        <div><dt>${t("sumScore")}</dt><dd>${g.score}</dd></div>
        <div><dt>${t("sumAcc")}</dt><dd>${g.right}/${g.done}</dd></div>
        <div><dt>${t("sumStreak")}</dt><dd>${g.bestStreak}</dd></div>
        <div><dt>${t("sumNew")}</dt><dd>${g.newMastered}</dd></div>
      </dl>
      <div class="row summary__act">
        <button type="button" class="btn" id="againBtn">${t("again")} <kbd>↵</kbd></button>
        ${miss.length ? `<button type="button" class="btn btn--secondary" id="reviewBtn">${t("review")} (${miss.length})</button>` : ""}
        <button type="button" class="btn btn--ghost" id="changeBtn">${t("change")}</button>
      </div>
      <h4 class="label">${t("sumList")}</h4>
      <ul class="summary__list">${g.results.map(({ s, ok }) => { const im = thumbImg(s); return `<li class="${ok ? "is-ok" : "is-no"}">
        <span class="summary__mark" aria-label="${ok ? t("right") : t("wrong")}">${ok ? "✓" : "✗"}</span>
        <span class="fb__thumb${im.cut ? " is-cut" : ""}"><img src="${esc(im.u)}" alt="" loading="lazy"></span>
        <span class="summary__name"><b>${esc(nameOf(s))}</b><span class="sci">${esc(s.sci)}</span></span>
        <a class="btn btn--sm btn--ghost" href="index.html#especie/${s.id}" target="_blank" rel="noopener">${t("seeSheet")} ↗</a></li>`; }).join("")}</ul>
    </div>`;
    $("#againBtn").onclick = () => startGame();
    if ($("#reviewBtn")) $("#reviewBtn").onclick = () => startGame(miss);
    $("#changeBtn").onclick = () => { stopGame(); intro(); $("#gCountry").focus(); };
    $("#againBtn").focus({ preventScroll: true });
    game.over = true;
    renderProgress();
  }

  function intro() {
    $("#stageTitle").textContent = t("introTitle");
    const p = pool(), sample = shuffle(p.filter((s) => s.imgs.some((i) => i.cut)).slice(0, 40)).slice(0, 5);
    $("#stage").innerHTML = `<div class="game-intro">
      <div class="game-intro__flock">${sample.map((s, i) => `<img src="${esc(s.imgs.find((x) => x.cut).u)}" alt="" style="--i:${i}">`).join("")}</div>
      <h3>${t("introTitle")}</h3>
      <p class="muted">${loadingErr ? t("loadErr") : p.length < 4 && base.length ? t("tooFew") : t("introLead")}</p>
      <dl class="game-intro__keys"><dt>${t("introKeys")}</dt>
        <dd><kbd>1</kbd>–<kbd>4</kbd> ${t("kChoose")}</dd><dd><kbd>↵</kbd> ${t("kNext")}</dd>
        <dd><kbd>␣</kbd> ${t("kPlay")}</dd><dd><kbd>?</kbd> ${t("kHint")}</dd><dd><kbd>esc</kbd> ${t("kQuit")}</dd></dl>
    </div>`;
  }

  // ---------- keyboard ----------
  addEventListener("keydown", (e) => {
    const typing = /input|textarea|select/i.test(document.activeElement.tagName);
    if (!game) return;
    if (e.key === "Escape") { e.preventDefault(); if (game.over) { stopGame(); intro(); } else summary(); return; }
    if (game.over) { if (e.key === "Enter" && document.activeElement.id === "againBtn") return; return; }
    const r = game.rounds[game.i]; if (!r) return;
    if (game.mode === "type" && !r.answered && typing) { if (e.key === "?") { e.preventDefault(); hint(); } return; }
    if (!r.answered && /^[1-4]$/.test(e.key) && game.mode !== "type") { e.preventDefault(); answer(+e.key - 1); return; }
    if (e.key === "Enter" && r.answered && document.activeElement.tagName !== "A") { e.preventDefault(); nextRound(); return; }
    if ((e.key === " " || e.key === "r") && game.mode === "song" && game.toggleSong && !typing && !/button/i.test(document.activeElement.tagName)) { e.preventDefault(); game.toggleSong(); }
    if (e.key === " " && game.mode === "song" && document.activeElement.classList.contains("opt")) { e.preventDefault(); game.toggleSong(); }
  });
  $("#quitBtn").onclick = () => { if (game && !game.over) summary(); else { stopGame(); intro(); } };

  // ---------- start ----------
  (async () => {
    await Promise.all([loadCountries, loadIdx]);
    if (!countries.some((c) => c.a3 === cfg.c)) cfg.c = "ECU";
    await loadBase();
    renderSetup();
  })();
})();
