/* BirdLand interactive map.
 * Canvas + d3-geo Natural Earth projection (flat, rectangular), filling its
 * container and resizing with it. Countries (Natural Earth 1:50m) are always
 * shown; when a country is selected its provinces/states (Natural Earth 1:10m
 * admin-1, simplified, one file per country) are loaded and drawn.
 * Drag to pan (wraps east-west), wheel/pinch to zoom at the pointer, click to select.
 */
(() => {
  "use strict";
  const TAU = Math.PI * 2;
  const K_MIN = 1, K_MAX = 80;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tok = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  class BirdMap {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.opts = opts;
      this.lang = opts.lang || "es";
      this.lon = 78.5;  // projection rotation (degrees); start over the Americas
      this.cy = 0;      // vertical pan: projected position at the view centre, linear, ±90 = poles
      this.k = 1;       // zoom; 1 = the world covers the container
      this.countries = [];
      this.provinces = [];
      this.hover = null;
      this.selCountry = null;
      this.selProvince = null;
      this.markers = opts.markers || [];
      this.anim = null;
      this.visible = true;
      this.proj = d3.geoNaturalEarth1().precision(.3);
      this.path = d3.geoPath(this.proj, this.ctx);
      this.grat = d3.geoGraticule10();
      this.colors = {
        ocean1: tok("--globe-ocean-1"), ocean2: tok("--globe-ocean-2"), land: tok("--globe-land"),
        landAlt: tok("--globe-land-alt"), stroke: tok("--globe-stroke"), hover: tok("--globe-hover"),
        active: tok("--globe-active"), province: tok("--green-300"), dim: tok("--green-700")
      };
      this._bind();
      this.resize();
      new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
      new IntersectionObserver(([e]) => (this.visible = e.isIntersecting)).observe(canvas);
      this._loop = this._loop.bind(this);
      requestAnimationFrame(this._loop);
    }

    async load() {
      const topo = await fetch("data/countries.json").then((r) => r.json());
      this.countries = topojson.feature(topo, topo.objects.countries50).features;
      this.countries.forEach((f) => (f.bounds = d3.geoBounds(f)));
      this.dirty = true;
    }
    name(f) {
      const p = f.properties;
      if (!("name" in p)) return (this.lang === "es" ? p.es : p.en) || p.en; // country
      return (this.lang === "es" ? p.name_es : p.name_en) || p.name || p.name_en;
    }
    setLang(l) { this.lang = l; }

    // ---------- sizing ----------
    resize() {
      const r = this.canvas.parentElement.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = r.width; this.h = r.height; this.dpr = dpr;
      this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
      this.canvas.style.width = r.width + "px"; this.canvas.style.height = r.height + "px";
      // Base scale "covers" the container: the world is at least as tall as the
      // view and at least as wide, so there are never empty bands at k = 1.
      const unit = d3.geoNaturalEarth1().scale(1).translate([0, 0]).rotate([0, 0]);
      const [[x0, y0], [x1, y1]] = d3.geoPath(unit).bounds({ type: "Sphere" });
      this.unitW = x1 - x0; this.unitH = y1 - y0;
      this.base = Math.max(this.h / this.unitH, this.w / this.unitW);
      this._clamp();
      this.dirty = true;
    }

    // ---------- interaction ----------
    _bind() {
      const c = this.canvas, pts = new Map();
      let start = null, moved = false, pinch0 = null;
      c.addEventListener("pointerdown", (e) => {
        c.setPointerCapture(e.pointerId);
        pts.set(e.pointerId, [e.offsetX, e.offsetY]);
        start = { x: e.offsetX, y: e.offsetY, lon: this.lon, cy: this.cy }; moved = false;
        if (pts.size === 2) {
          const [a, b] = [...pts.values()];
          pinch0 = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: this.k, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
        }
        this.anim = null;
      });
      c.addEventListener("pointermove", (e) => {
        if (pts.has(e.pointerId)) {
          pts.set(e.pointerId, [e.offsetX, e.offsetY]);
          if (pts.size === 2 && pinch0) {
            const [a, b] = [...pts.values()];
            this.zoomAt(pinch0.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0.d, pinch0.at);
            moved = true; return;
          }
          const dx = e.offsetX - start.x, dy = e.offsetY - start.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
          if (!moved) return;
          const S = this.base * this.k, deg = 180 / Math.PI;
          this.lon = start.lon + (dx / (S * this.unitW / TAU)) * deg;
          this.cy = start.cy + (dy / (S * this.unitH / Math.PI)) * deg;
          this._clamp(); this.dirty = true; this.setHover(null);
          c.classList.add("is-dragging");
        } else this.setHover(this.pick(e.offsetX, e.offsetY), e);
      });
      const up = (e) => {
        pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null;
        c.classList.remove("is-dragging");
        if (!moved && start && e.type === "pointerup") this.click(this.pick(e.offsetX, e.offsetY));
        start = pts.size ? { x: e.offsetX, y: e.offsetY, lon: this.lon, cy: this.cy } : null;
      };
      c.addEventListener("pointerup", up);
      c.addEventListener("pointercancel", up);
      c.addEventListener("pointerleave", () => this.setHover(null));
      c.addEventListener("wheel", (e) => {
        e.preventDefault();
        this.anim = null;
        this.zoomAt(this.k * Math.exp(-e.deltaY * .0015), [e.offsetX, e.offsetY]);
      }, { passive: false });
      c.addEventListener("keydown", (e) => {
        const step = 12 / this.k, map = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
        if (map[e.key]) { e.preventDefault(); this.anim = null; this.lon += map[e.key][0]; this.cy += map[e.key][1]; this._clamp(); this.dirty = true; }
        if (e.key === "+" || e.key === "=") this.zoomBy(1.25);
        if (e.key === "-") this.zoomBy(1 / 1.25);
      });
    }
    zoomBy(f) { this.anim = null; this.zoomAt(this.k * f, [this.w / 2, this.h / 2]); }
    // Zoom keeping the point under the pointer still.
    zoomAt(k, [x, y]) {
      this._setupProj();
      const ll = this.proj.invert([x, y]);
      this.k = clamp(k, K_MIN, K_MAX);
      if (ll && isFinite(ll[0])) {
        for (let i = 0; i < 2; i++) { // two passes: Natural Earth x depends on latitude
          this._setupProj();
          const p = this.proj(ll), S = this.base * this.k, deg = 180 / Math.PI;
          this.lon += ((x - p[0]) / (S * this.unitW / TAU)) * deg;
          this.cy += ((y - p[1]) / (S * this.unitH / Math.PI)) * deg;
          this._clamp();
        }
      }
      this.dirty = true;
    }

    pick(x, y) {
      this._setupProj();
      const ll = this.proj.invert([x, y]);
      if (!ll || !isFinite(ll[0]) || Math.abs(ll[1]) > 90) return null;
      const hit = (list) => list.find((f) => inBounds(ll, f.bounds) && d3.geoContains(f, ll));
      if (this.selCountry && this.provinces.length) {
        const p = hit(this.provinces);
        if (p) return { type: "province", f: p };
      }
      const c = hit(this.countries);
      return c ? { type: "country", f: c } : null;
    }
    setHover(h, e) {
      const same = (h && h.f) === (this.hover && this.hover.f);
      this.hover = h;
      if (!same) this.dirty = true;
      this.canvas.style.cursor = h ? "pointer" : "grab";
      if (this.opts.onHover) this.opts.onHover(h ? { name: this.name(h.f), type: h.type, x: e && e.offsetX, y: e && e.offsetY } : null);
    }
    click(h) {
      if (!h) return;
      if (h.type === "province") this.selectProvince(h.f);
      else this.selectCountry(h.f.properties.a3);
    }

    // ---------- selection ----------
    async selectCountry(a3, { fly = true, silent = false } = {}) {
      const f = this.countries.find((c) => c.properties.a3 === a3);
      if (!f) return;
      this.selCountry = f; this.selProvince = null; this.provinces = []; this.dirty = true;
      if (fly) this.flyTo(f);
      if (!silent) this.emit();
      try {
        const topo = await fetch(`data/admin1/${a3}.json`).then((r) => { if (!r.ok) throw 0; return r.json(); });
        if (this.selCountry !== f) return;
        this.provinces = topojson.feature(topo, topo.objects[a3]).features;
        this.provinces.forEach((p) => (p.bounds = d3.geoBounds(p)));
        this.dirty = true;
        if (this.opts.onProvinces) this.opts.onProvinces(this.provinces);
      } catch { /* country without admin-1 data */ if (this.opts.onProvinces) this.opts.onProvinces([]); }
    }
    selectProvince(f, { fly = true, silent = false } = {}) {
      this.selProvince = f; this.dirty = true;
      if (fly) this.flyTo(f, .35);
      if (!silent) this.emit();
    }
    async selectProvinceByName(a3, test) {
      if (!this.selCountry || this.selCountry.properties.a3 !== a3) await this.selectCountry(a3, { silent: true, fly: false });
      const f = this.provinces.find(test);
      if (f) this.selectProvince(f);
    }
    reset() {
      this.selCountry = this.selProvince = null; this.provinces = [];
      this.animate(this.lon, 0, 1); this.emit();
    }
    emit() {
      if (!this.opts.onSelect) return;
      const c = this.selCountry, p = this.selProvince;
      this.opts.onSelect({
        level: p ? "province" : c ? "country" : "world",
        country: c && { a3: c.properties.a3, iso2: c.properties.iso2, name: this.name(c), en: c.properties.en, feature: c },
        province: p && { name: this.name(p), local: p.properties.name, en: p.properties.name_en, iso: p.properties.iso, wd: p.properties.wd, feature: p }
      });
    }

    // ---------- camera ----------
    // Centre the shape and zoom so it fills about `fill` of the view.
    flyTo(f, fill = .7) {
      const [cx] = d3.geoCentroid(f);
      const probe = d3.geoNaturalEarth1().scale(1).translate([0, 0]).rotate([-cx, 0]);
      const [[x0, y0], [x1, y1]] = d3.geoPath(probe).bounds(f);
      const bw = Math.max(x1 - x0, 1e-4), bh = Math.max(y1 - y0, 1e-4);
      const k = clamp(Math.min((this.w * fill) / bw, (this.h * fill) / bh) / this.base, K_MIN, K_MAX * .5);
      // centre the projected box (cy is a linear vertical position, ±90 = poles)
      this.animate(-cx, -((y0 + y1) / 2) * 90 / (this.unitH / 2), k);
    }
    animate(lon, lat, k, dur = 1200) {
      if (reduced) dur = 0;
      const l0 = this.lon, c0 = this.cy, k0 = this.k;
      const dl = ((lon - l0 + 540) % 360) - 180; // shortest way round
      const far = Math.abs(dl) > 40 || Math.abs(lat - c0) > 30;
      const t0 = performance.now();
      this.anim = (now) => {
        const t = dur ? Math.min(1, (now - t0) / dur) : 1, e = d3.easeCubicInOut(t);
        // zoom out a little mid-flight on long moves
        const kk = Math.exp(Math.log(k0) + (Math.log(k) - Math.log(k0)) * e);
        this.k = far ? Math.max(K_MIN, kk * (1 - .5 * Math.sin(Math.PI * e))) : kk;
        this.lon = l0 + dl * e; this.cy = c0 + (lat - c0) * e;
        this._clamp(); this.dirty = true;
        if (t >= 1) this.anim = null;
      };
    }
    // Keep the map covering the view vertically (no empty band above/below).
    _clamp() {
      this.lon = ((this.lon + 540) % 360) - 180;
      if (!this.w) return;
      const S = this.base * this.k;
      const halfView = (this.h / 2) / (S * this.unitH / 2) * 90; // view half-height in "latitude" units (linearised)
      const lim = Math.max(0, 90 - halfView);
      this.cy = clamp(this.cy, -lim, lim);
    }

    // ---------- rendering ----------
    _setupProj() {
      const S = this.base * this.k;
      // cy is a linearised latitude: translate so that it sits in the middle of the view
      const ty = this.h / 2 + (this.cy / 90) * (S * this.unitH / 2);
      this.proj.rotate([this.lon, 0]).scale(S).translate([this.w / 2, ty]);
    }
    _loop(now) {
      requestAnimationFrame(this._loop);
      if (!this.visible || !this.countries.length || !this.w) return;
      if (this.anim) this.anim(now);
      if (this.markers.length && !reduced) this.dirty = true; // pulsing markers
      if (this.dirty) { this.draw(now); this.dirty = false; }
    }
    draw(now = 0) {
      const { ctx, path, colors: C } = this;
      this._setupProj();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);

      // ocean: the whole canvas, darker towards the poles
      const og = ctx.createLinearGradient(0, 0, 0, this.h);
      og.addColorStop(0, C.ocean2); og.addColorStop(.5, C.ocean1); og.addColorStop(1, C.ocean2);
      ctx.fillStyle = og; ctx.fillRect(0, 0, this.w, this.h);

      // graticule
      ctx.beginPath(); path(this.grat); ctx.strokeStyle = "rgba(214,234,122,.08)"; ctx.lineWidth = .6; ctx.stroke();

      // countries
      const sel = this.selCountry, hov = this.hover && this.hover.f;
      ctx.lineWidth = .6; ctx.strokeStyle = C.stroke;
      this.countries.forEach((f, i) => {
        ctx.beginPath(); path(f);
        ctx.fillStyle = f === hov && !(sel && f === sel && this.provinces.length) ? C.hover
          : sel && f !== sel ? C.dim : (i % 2 ? C.land : C.landAlt);
        ctx.fill(); ctx.stroke();
      });

      // provinces of selected country
      if (sel && this.provinces.length) {
        this.provinces.forEach((f, i) => {
          ctx.beginPath(); path(f);
          ctx.fillStyle = f === this.selProvince ? C.active : f === hov ? C.hover : i % 2 ? C.province : C.land;
          ctx.fill();
        });
        ctx.beginPath(); this.provinces.forEach((f) => path(f));
        ctx.strokeStyle = "rgba(10,31,16,.6)"; ctx.lineWidth = .7; ctx.stroke();
      }
      if (sel) {
        ctx.save(); ctx.beginPath(); path(sel);
        ctx.strokeStyle = C.active; ctx.lineWidth = 2; ctx.shadowColor = C.active; ctx.shadowBlur = 8; ctx.stroke(); ctx.restore();
      }
      if (this.selProvince) {
        ctx.beginPath(); path(this.selProvince); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.stroke();
      }

      // markers (e.g. Quito)
      this.markers.forEach((m) => {
        const p = this.proj(m.ll); if (!p) return;
        const [x, y] = p, t = reduced ? 0 : (now / 1600) % 1;
        if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) return;
        if (!reduced) { ctx.beginPath(); ctx.arc(x, y, 4 + t * 14, 0, TAU); ctx.strokeStyle = `rgba(242,181,68,${1 - t})`; ctx.lineWidth = 2; ctx.stroke(); }
        ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fillStyle = C.active; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
        if (this.k > 3) { ctx.font = "500 11px IBM Plex Sans, sans-serif"; ctx.fillStyle = "#fff"; ctx.fillText(m.label, x + 9, y + 4); }
      });
    }
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function inBounds([x, y], b) {
    if (!b) return true;
    const [[x0, y0], [x1, y1]] = b;
    if (y < y0 - .5 || y > y1 + .5) return false;
    return x0 <= x1 ? x >= x0 - .5 && x <= x1 + .5 : x >= x0 - .5 || x <= x1 + .5;
  }

  window.BirdMap = BirdMap;
})();
