/* BirdLand interactive globe.
 * Canvas + d3-geo orthographic projection. Countries (Natural Earth 1:50m) are
 * always shown; when a country is selected its provinces/states (Natural Earth
 * 1:10m admin-1, simplified, one file per country) are loaded and drawn.
 * Drag to rotate, wheel/pinch to zoom, click to select.
 */
(() => {
  "use strict";
  const TAU = Math.PI * 2;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tok = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  class Globe {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.opts = opts;
      this.lang = opts.lang || "es";
      this.rot = [78.5, 1.5, 0];   // start over Ecuador
      this.k = 1;
      this.countries = [];
      this.provinces = [];          // features of selected country
      this.hover = null;
      this.selCountry = null;
      this.selProvince = null;
      this.markers = opts.markers || [];
      this.lastInteraction = 0;
      this.anim = null;
      this.visible = true;
      this.proj = d3.geoOrthographic().clipAngle(90).precision(.4);
      this.path = d3.geoPath(this.proj, this.ctx);
      this.grat = d3.geoGraticule10();
      this.colors = {
        ocean1: tok("--globe-ocean-1"), ocean2: tok("--globe-ocean-2"), land: tok("--globe-land"),
        landAlt: tok("--globe-land-alt"), stroke: tok("--globe-stroke"), hover: tok("--globe-hover"),
        active: tok("--globe-active"), glow: tok("--globe-glow"), province: tok("--green-300"), dim: tok("--green-700")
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
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = r.width; this.h = r.height; this.dpr = dpr;
      this.canvas.width = r.width * dpr; this.canvas.height = r.height * dpr;
      this.canvas.style.width = r.width + "px"; this.canvas.style.height = r.height + "px";
      this.base = Math.min(r.width, r.height) * .44;
      this.dirty = true;
    }

    // ---------- interaction ----------
    _bind() {
      const c = this.canvas, pts = new Map();
      let start = null, moved = false, pinch0 = null;
      c.addEventListener("pointerdown", (e) => {
        c.setPointerCapture(e.pointerId);
        pts.set(e.pointerId, [e.offsetX, e.offsetY]);
        start = { x: e.offsetX, y: e.offsetY, rot: this.rot.slice() }; moved = false;
        if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: this.k }; }
        this.anim = null; this.touch();
      });
      c.addEventListener("pointermove", (e) => {
        if (pts.has(e.pointerId)) {
          pts.set(e.pointerId, [e.offsetX, e.offsetY]);
          if (pts.size === 2 && pinch0) {
            const [a, b] = [...pts.values()];
            this.k = clamp(pinch0.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0.d, .8, 60);
            moved = true; this.dirty = true; return;
          }
          const dx = e.offsetX - start.x, dy = e.offsetY - start.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
          const s = 75 / (this.base * this.k) ;
          this.rot = [start.rot[0] + dx * s, clamp(start.rot[1] - dy * s, -85, 85), 0];
          this.dirty = true; this.touch(); this.setHover(null);
          c.classList.add("is-dragging");
        } else this.setHover(this.pick(e.offsetX, e.offsetY), e);
      });
      const up = (e) => {
        pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null;
        c.classList.remove("is-dragging");
        if (!moved && start && e.type === "pointerup") this.click(this.pick(e.offsetX, e.offsetY));
        start = pts.size ? { x: e.offsetX, y: e.offsetY, rot: this.rot.slice() } : null;
      };
      c.addEventListener("pointerup", up);
      c.addEventListener("pointercancel", up);
      c.addEventListener("pointerleave", () => this.setHover(null));
      c.addEventListener("wheel", (e) => {
        e.preventDefault();
        this.anim = null;
        this.k = clamp(this.k * Math.exp(-e.deltaY * .0015), .8, 60);
        this.dirty = true; this.touch();
      }, { passive: false });
      c.addEventListener("keydown", (e) => {
        const step = 10 / this.k, map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
        if (map[e.key]) { e.preventDefault(); this.rot = [this.rot[0] + map[e.key][0], clamp(this.rot[1] + map[e.key][1], -85, 85), 0]; this.dirty = true; this.touch(); }
        if (e.key === "+" || e.key === "=") { this.k = clamp(this.k * 1.25, .8, 60); this.dirty = true; }
        if (e.key === "-") { this.k = clamp(this.k / 1.25, .8, 60); this.dirty = true; }
      });
    }
    touch() { this.lastInteraction = performance.now(); }
    zoomBy(f) { this.anim = null; this.k = clamp(this.k * f, .8, 60); this.dirty = true; this.touch(); }

    pick(x, y) {
      this._setupProj();
      const ll = this.proj.invert([x, y]);
      if (!ll || d3.geoDistance(ll, [-this.rot[0], -this.rot[1]]) > Math.PI / 2 - .01) return null;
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
      if (fly) this.flyTo(f, .3);
      if (!silent) this.emit();
    }
    async selectProvinceByName(a3, test) {
      if (!this.selCountry || this.selCountry.properties.a3 !== a3) await this.selectCountry(a3, { silent: true, fly: false });
      const f = this.provinces.find(test);
      if (f) this.selectProvince(f);
    }
    reset() {
      this.selCountry = this.selProvince = null; this.provinces = [];
      this.animate([this.rot[0], 10, 0], 1); this.emit();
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
    flyTo(f, maxAngle = 1.2) {
      const c = d3.geoCentroid(f), b = f.bounds || d3.geoBounds(f);
      let a = Math.max(d3.geoDistance(c, b[0]), d3.geoDistance(c, b[1]), d3.geoDistance(c, [b[0][0], b[1][1]]), d3.geoDistance(c, [b[1][0], b[0][1]]));
      if (b[0][0] > b[1][0]) a = maxAngle; // crosses antimeridian
      a = clamp(a, .01, Math.max(maxAngle, .05));
      const k = clamp((Math.min(this.w, this.h) * (maxAngle < 1 ? .2 : .40)) / Math.sin(Math.min(a, 1.4)) / this.base, 1, 30);
      this.animate([-c[0], clamp(-c[1], -85, 85), 0], k);
    }
    animate(rot, k, dur = 1400) {
      if (reduced) dur = 0;
      const r0 = this.rot.slice(), k0 = this.k;
      let dl = ((rot[0] - r0[0] + 540) % 360) - 180; // shortest way round
      const t0 = performance.now();
      const ir = d3.interpolate(r0, [r0[0] + dl, rot[1], 0]);
      // zoom out a little mid-flight for a smooth "hop" on long moves
      const far = Math.abs(dl) > 30 || Math.abs(rot[1] - r0[1]) > 30;
      this.anim = (now) => {
        const t = dur ? Math.min(1, (now - t0) / dur) : 1, e = d3.easeCubicInOut(t);
        this.rot = ir(e);
        const kk = k0 + (k - k0) * e;
        this.k = far ? Math.max(.8, kk * (1 - .45 * Math.sin(Math.PI * e))) : kk;
        this.dirty = true;
        if (t >= 1) this.anim = null;
      };
      this.touch();
    }

    // ---------- rendering ----------
    _setupProj() {
      this.proj.rotate(this.rot).scale(this.base * this.k).translate([this.w / 2, this.h / 2]);
    }
    _loop(now) {
      requestAnimationFrame(this._loop);
      if (!this.visible || !this.countries.length) return;
      if (this.anim) this.anim(now);
      else if (!reduced && !this.selCountry && now - this.lastInteraction > 2500) { this.rot[0] += .06; this.dirty = true; }
      if (this.markers.length) this.dirty = true; // pulsing markers
      if (this.dirty) { this.draw(now); this.dirty = false; }
    }
    draw(now = 0) {
      const { ctx, path, colors: C } = this;
      this._setupProj();
      const cx = this.w / 2, cy = this.h / 2, R = this.base * this.k;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);

      // atmosphere glow
      const g = ctx.createRadialGradient(cx, cy, R * .9, cx, cy, R * 1.18);
      g.addColorStop(0, C.glow); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.18, 0, TAU); ctx.fill();

      // ocean
      const og = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R);
      og.addColorStop(0, C.ocean1); og.addColorStop(1, C.ocean2);
      ctx.beginPath(); path({ type: "Sphere" }); ctx.fillStyle = og; ctx.fill();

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
        ctx.strokeStyle = C.active; ctx.lineWidth = 2; ctx.shadowColor = C.active; ctx.shadowBlur = 10; ctx.stroke(); ctx.restore();
      }
      if (this.selProvince) {
        ctx.beginPath(); path(this.selProvince); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.stroke();
      }

      // 3D shading: dark limb + soft specular highlight
      const sh = ctx.createRadialGradient(cx - R * .3, cy - R * .35, R * .05, cx, cy, R);
      sh.addColorStop(0, "rgba(255,255,255,.16)"); sh.addColorStop(.45, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,12,5,.45)");
      ctx.beginPath(); path({ type: "Sphere" }); ctx.fillStyle = sh; ctx.fill();
      ctx.strokeStyle = "rgba(214,234,122,.35)"; ctx.lineWidth = 1; ctx.stroke();

      // markers (e.g. Quito)
      const center = [-this.rot[0], -this.rot[1]];
      this.markers.forEach((m) => {
        if (d3.geoDistance(m.ll, center) > Math.PI / 2) return;
        const [x, y] = this.proj(m.ll), t = (now / 1600) % 1;
        ctx.beginPath(); ctx.arc(x, y, 4 + t * 14, 0, TAU); ctx.strokeStyle = `rgba(242,181,68,${1 - t})`; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fillStyle = C.active; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
        if (this.k > 2.5) { ctx.font = "500 11px IBM Plex Sans, sans-serif"; ctx.fillStyle = "#fff"; ctx.fillText(m.label, x + 9, y + 4); }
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

  window.BirdGlobe = Globe;
})();
