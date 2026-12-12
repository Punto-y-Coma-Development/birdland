#!/usr/bin/env bash
# Rebuild data/countries.json and data/admin1/*.json from Natural Earth (public domain).
# Needs: node + npx (mapshaper is fetched on the fly), curl.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
curl -sSLo "$tmp/c.geojson" "$NE/ne_50m_admin_0_countries.geojson"
curl -sSLo "$tmp/a.geojson" "$NE/ne_10m_admin_1_states_provinces.geojson"
npx -y mapshaper "$tmp/c.geojson" -filter-fields ADM0_A3,ISO_A2,NAME_EN,NAME_ES,CONTINENT \
  -rename-fields a3=ADM0_A3,iso2=ISO_A2,en=NAME_EN,es=NAME_ES,cont=CONTINENT \
  -simplify 35% keep-shapes -o data/countries.json format=topojson quantization=1e5
mkdir -p data/admin1
npx -y mapshaper "$tmp/a.geojson" -filter-fields adm0_a3,name,name_en,name_es,iso_3166_2,wikidataid,type_en \
  -rename-fields a3=adm0_a3,iso=iso_3166_2,wd=wikidataid,type=type_en \
  -simplify 8% keep-shapes -split a3 -o data/admin1/ format=topojson singles quantization=1e5
rm -rf "$tmp"
