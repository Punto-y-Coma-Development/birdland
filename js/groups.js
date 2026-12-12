/* BirdLand bird groups: friendly names (flowerpiercers, falcons, owls…) built from
 * families and, where a familiar group is only part of a family, from genera
 * (flowerpiercers = Diglossa inside the tanagers). A species can be in more than one
 * group (a flowerpiercer is also a tanager). Used by the explorer's filter, the
 * search box and the game's setup.
 */
(() => {
  "use strict";
  // Order = how they appear when counts tie. fam = families, gen = genera,
  // alias = other names people search for (local names, the other language's synonyms).
  const GROUPS = [
    { id: "colibries", es: "Colibríes", en: "Hummingbirds", fam: ["Trochilidae"], alias: ["quindes", "chupaflores"] },
    { id: "pinchaflores", es: "Pinchaflores", en: "Flowerpiercers", gen: ["Diglossa"], alias: ["picaflores", "diglosas", "pickflowers"] },
    { id: "tangaras", es: "Tangaras", en: "Tanagers", fam: ["Thraupidae", "Mitrospingidae"] },
    { id: "semilleros", es: "Semilleros", en: "Seedeaters", gen: ["Sporophila", "Catamenia"] },
    { id: "eufonias", es: "Eufonias y jilgueros", en: "Euphonias and siskins", fam: ["Fringillidae"] },
    { id: "halcones", es: "Halcones y caracaras", en: "Falcons and caracaras", fam: ["Falconidae"], alias: ["cernicalos", "kestrels"] },
    { id: "gavilanes", es: "Gavilanes y águilas", en: "Hawks and eagles", fam: ["Accipitridae", "Pandionidae"], alias: ["aguilas", "rapaces", "raptors", "kites", "elanios"] },
    { id: "gallinazos", es: "Gallinazos y cóndores", en: "Vultures and condors", fam: ["Cathartidae"] },
    { id: "buhos", es: "Búhos y lechuzas", en: "Owls", fam: ["Strigidae", "Tytonidae"], alias: ["mochuelos", "tecolotes"] },
    { id: "nocturnas", es: "Chotacabras y nictibios", en: "Nightjars and potoos", fam: ["Caprimulgidae", "Nyctibiidae", "Steatornithidae"] },
    { id: "atrapamoscas", es: "Atrapamoscas", en: "Tyrant flycatchers", fam: ["Tyrannidae", "Onychorhynchidae", "Tityridae"] },
    { id: "horneros", es: "Horneros y trepatroncos", en: "Ovenbirds and woodcreepers", fam: ["Furnariidae"] },
    { id: "hormigueros", es: "Hormigueros y tapaculos", en: "Antbirds, antpittas and tapaculos", fam: ["Thamnophilidae", "Grallariidae", "Formicariidae", "Conopophagidae", "Rhinocryptidae"] },
    { id: "loros", es: "Loros y pericos", en: "Parrots and parakeets", fam: ["Psittacidae", "Psittaculidae"] },
    { id: "tucanes", es: "Tucanes y barbudos", en: "Toucans and barbets", fam: ["Ramphastidae", "Capitonidae", "Semnornithidae"] },
    { id: "carpinteros", es: "Carpinteros", en: "Woodpeckers", fam: ["Picidae"] },
    { id: "trogones", es: "Trogones, momotos y martines", en: "Trogons, motmots and kingfishers", fam: ["Trogonidae", "Momotidae", "Alcedinidae", "Galbulidae", "Bucconidae"] },
    { id: "palomas", es: "Palomas y tórtolas", en: "Pigeons and doves", fam: ["Columbidae"] },
    { id: "reinitas", es: "Reinitas", en: "New World warblers", fam: ["Parulidae"] },
    { id: "mirlos", es: "Mirlos y zorzales", en: "Thrushes and dippers", fam: ["Turdidae", "Mimidae", "Cinclidae"] },
    { id: "cucaracheros", es: "Cucaracheros y soterreyes", en: "Wrens and gnatcatchers", fam: ["Troglodytidae", "Polioptilidae"] },
    { id: "gorriones", es: "Gorriones y chingolos", en: "Sparrows and pipits", fam: ["Passerellidae", "Passeridae", "Estrildidae", "Motacillidae"] },
    { id: "golondrinas", es: "Golondrinas y vencejos", en: "Swallows and swifts", fam: ["Hirundinidae", "Apodidae"] },
    { id: "cotingas", es: "Cotingas y saltarines", en: "Cotingas and manakins", fam: ["Cotingidae", "Pipridae"] },
    { id: "oropendolas", es: "Oropéndolas y tordos", en: "Oropendolas and blackbirds", fam: ["Icteridae"] },
    { id: "cardenales", es: "Picogruesos y piranga", en: "Grosbeaks and tanager-cardinals", fam: ["Cardinalidae"] },
    { id: "vireos", es: "Vireos", en: "Vireos", fam: ["Vireonidae"] },
    { id: "cuclillos", es: "Cuclillos y garrapateros", en: "Cuckoos and anis", fam: ["Cuculidae"] },
    { id: "urracas", es: "Urracas", en: "Jays", fam: ["Corvidae"] },
    { id: "pavas", es: "Pavas, tinamúes y codornices", en: "Guans, tinamous and quails", fam: ["Cracidae", "Tinamidae", "Odontophoridae", "Phasianidae", "Numididae"] },
    { id: "garzas", es: "Garzas e ibis", en: "Herons and ibises", fam: ["Ardeidae", "Threskiornithidae"] },
    { id: "acuaticas", es: "Patos, gallaretas y zambullidores", en: "Ducks, coots and grebes", alias: ["acuaticas", "waterbirds", "fochas"], fam: ["Anatidae", "Rallidae", "Podicipedidae", "Phalacrocoracidae", "Aramidae", "Jacanidae", "Eurypygidae"] },
    { id: "playeras", es: "Playeros y gaviotas", en: "Shorebirds and gulls", fam: ["Scolopacidae", "Charadriidae", "Laridae", "Thinocoridae", "Fregatidae"] }
  ];
  const byId = new Map(GROUPS.map((g) => [g.id, g]));
  GROUPS.forEach((g) => { g.famSet = new Set(g.fam || []); g.genSet = new Set(g.gen || []); });

  const genus = (sci) => (sci || "").split(" ")[0];
  // Does species { fam, sci } belong to group g?
  const inGroup = (g, s) => !!g && (g.famSet.has(s.fam) || g.genSet.has(genus(s.sci)));
  const groupsOf = (s) => GROUPS.filter((g) => inGroup(g, s));
  const label = (g, lang) => (g ? g[lang] || g.es : "");
  const famLabel = (s, lang) => ((lang === "es" ? s.famEs : s.famEn) || s.fam || "").split(",")[0];

  // Groups present in a species list, biggest first: [{ g, n }]
  function count(list) {
    const out = GROUPS.map((g) => ({ g, n: list.filter((s) => inGroup(g, s)).length })).filter((x) => x.n);
    return out.sort((a, b) => b.n - a.n || GROUPS.indexOf(a.g) - GROUPS.indexOf(b.g));
  }
  // Families present in a species list, by common name: [{ fam, label, n }]
  function families(list, lang) {
    const m = new Map();
    list.forEach((s) => {
      if (!s.fam) return;
      const e = m.get(s.fam) || { fam: s.fam, label: famLabel(s, lang), n: 0 };
      e.n++; m.set(s.fam, e);
    });
    return [...m.values()].sort((a, b) => a.label.localeCompare(b.label, lang));
  }
  // One filter value: "g:<groupId>", "f:<Family>" or "" (all).
  function matcher(value) {
    if (!value) return () => true;
    const [kind, v] = [value.slice(0, 1), value.slice(2)];
    if (kind === "g") { const g = byId.get(v); return (s) => inGroup(g, s); }
    return (s) => s.fam === v;
  }
  function filterLabel(value, lang, list) {
    if (!value) return "";
    if (value.startsWith("g:")) return label(byId.get(value.slice(2)), lang);
    const s = (list || []).find((x) => x.fam === value.slice(2));
    return s ? famLabel(s, lang) : value.slice(2);
  }

  window.BirdGroups = { GROUPS, byId, genus, inGroup, groupsOf, label, famLabel, count, families, matcher, filterLabel };
})();
