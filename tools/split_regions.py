#!/usr/bin/env python3
"""Split the file saved by tools/build_region_datasets.js into the site's data files.

  python3 tools/split_regions.py ~/Downloads/regions.json [more.json ...]

Writes, merging with what is already there:
  data/regions/<A3>.json   one country: species (+ one photo, recordings) and per-province counts
  data/regions/index.json  saved countries, species totals per country and province
  data/regions/search.json every saved species once, for the top-bar search and "Where it was seen"
"""
import json, os, sys, glob

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "regions")
os.makedirs(ROOT, exist_ok=True)

def dump(path, obj):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

for src in sys.argv[1:]:
    with open(src, encoding="utf-8") as f:
        data = json.load(f)
    for a3, d in data.items():
        if not d or not d.get("species"):
            print("skip", a3); continue
        # Drop province entries iNaturalist had nothing for; keep names for the record.
        for k, p in d["prov"].items():
            p.pop("inatName", None)
        dump(os.path.join(ROOT, f"{a3}.json"), d)
        print(a3, d["total"], "species,", sum(1 for p in d["prov"].values() if p["sp"]), "/", len(d["prov"]), "provinces with data")

# Rebuild index + search from every country file on disk.
index, search, gen, fams = {}, {}, "", {}
for path in sorted(glob.glob(os.path.join(ROOT, "[A-Z][A-Z][A-Z].json"))):
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    a3 = d["country"]["a3"]
    gen = max(gen, d["generated"])
    index[a3] = {"es": d["country"].get("es"), "en": d["country"].get("en"), "total": d["total"], "inat": d["country"]["inat"], "generated": d["generated"],
                 "prov": {k: len(p["sp"]) for k, p in d["prov"].items() if p["sp"]}}
    for k, v in d["fams"].items():
        cur = fams.setdefault(k, list(v))
        cur[0], cur[1] = cur[0] or v[0], cur[1] or v[1]
    for s in d["species"]:
        e = search.get(s["id"])
        if not e:
            ph = s.get("ph")
            e = search[s["id"]] = {"id": s["id"], "sci": s["sci"], "es": s["es"], "en": s["en"], "fam": s["fam"],
                                   "th": ph["u"] if ph else None, "alt": [], "w": [], "_best": -1}
        if s["n"] > e["_best"]:
            if e["es"] and e["es"] != s["es"] and e["es"] not in e["alt"]:
                e["alt"].append(e["es"])
            e["es"], e["_best"] = s["es"] or e["es"], s["n"]
        elif s["es"] and s["es"] != e["es"] and s["es"] not in e["alt"]:
            e["alt"].append(s["es"])
        e["en"] = e["en"] or s["en"]
        e["w"].append([a3, s["n"]])

rows = []
for e in search.values():
    e["w"].sort(key=lambda x: -x[1])
    e["alt"] = [a for a in e["alt"] if a and a != e["es"]]
    row = [e["id"], e["sci"], e["es"], e["en"], e["fam"], e["th"], e["w"]]
    if e["alt"]:
        row.append(e["alt"])
    rows.append(row)
rows.sort(key=lambda r: -sum(n for _, n in r[6]))
dump(os.path.join(ROOT, "index.json"), {"generated": gen, "countries": index})
dump(os.path.join(ROOT, "search.json"), {"generated": gen, "fields": ["id", "sci", "es", "en", "fam", "thumb", "where", "altEs"],
                                              "countries": {a3: {"es": v["es"], "en": v["en"]} for a3, v in index.items()},
                                              "fams": fams, "species": rows})
print("index:", len(index), "countries; search:", len(rows), "species")
