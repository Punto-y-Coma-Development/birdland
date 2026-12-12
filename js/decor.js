/* BirdLand decor: procedural 2D SVG nature objects (leaves, branches, trees,
 * treelines, flying birds) plus ambient animation (falling leaves, flocks).
 * Usage in HTML: <div class="decor" data-decor="branch" data-seed="3" data-side="left"></div>
 * All shapes take colors from CSS tokens, so the palette stays in one place.
 */
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Small seeded random so every render of the page draws the same shapes.
  function rng(seed = 1) {
    let s = seed >>> 0 || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const LEAF_COLORS = ["--green-300", "--green-400", "--green-500", "--green-600", "--moss-400"];

  // ---------- primitives ----------
  const LEAF_D = "M0 0 C9 -7 13 -20 0 -38 C-13 -20 -9 -7 0 0 Z"; // pointing up, stem at 0,0
  function leafSVG(color = "var(--green-400)", vein = "rgba(10,31,16,.25)") {
    return `<svg viewBox="-16 -40 32 42" aria-hidden="true"><path d="${LEAF_D}" fill="${color}"/><path d="M0 -2 L0 -33" stroke="${vein}" stroke-width="1.2" fill="none"/></svg>`;
  }

  function birdSilhouette(color = "var(--green-950)") {
    return `<svg class="bird-sil-svg" viewBox="0 0 60 30" aria-hidden="true">
      <path class="wing-l" d="M30 17 Q18 3 2 9 Q16 11 30 19Z" fill="${color}"/>
      <path class="wing-r" d="M30 17 Q42 3 58 9 Q44 11 30 19Z" fill="${color}"/>
      <ellipse cx="30" cy="18" rx="7" ry="3.2" fill="${color}"/>
      <path d="M36 17 l5 1 -5 1.4z" fill="${color}"/></svg>`;
  }

  // Branch: tapered bough with twigs and alternating leaves.
  function branchSVG({ seed = 1, w = 640, h = 300, leaves = 26, bark = "var(--bark-600)" } = {}) {
    const r = rng(seed);
    const p0 = [0, h * .62], c1 = [w * .35, h * (.45 + r() * .2)], c2 = [w * .7, h * (.3 + r() * .2)], p1 = [w, h * (.35 + r() * .2)];
    const bez = (t, a, b, c, d) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
    const pt = (t) => [bez(t, p0[0], c1[0], c2[0], p1[0]), bez(t, p0[1], c1[1], c2[1], p1[1])];
    // tapered body: offset the curve by a shrinking thickness
    const top = [], bot = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, [x, y] = pt(t), [x2, y2] = pt(Math.min(1, t + .01));
      const ang = Math.atan2(y2 - y, x2 - x) + Math.PI / 2, th = 14 * (1 - t) + 1.2;
      top.push([x + Math.cos(ang) * th, y + Math.sin(ang) * th]);
      bot.push([x - Math.cos(ang) * th, y - Math.sin(ang) * th]);
    }
    const body = "M" + top.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join(" L") + " L" + bot.reverse().map((p) => p.map((n) => n.toFixed(1)).join(" ")).join(" L") + "Z";
    let twigs = "", leafs = "";
    for (let i = 0; i < 5; i++) {
      const t = .25 + i * .15 + r() * .05, [x, y] = pt(t), dir = i % 2 ? -1 : 1, len = 50 + r() * 50;
      const ex = x + len * .9, ey = y + dir * len * .55;
      twigs += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${(x + len * .4).toFixed(1)} ${(y + dir * len * .1).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="${bark}" stroke-width="${(5 * (1 - t) + 1.5).toFixed(1)}" stroke-linecap="round" fill="none"/>`;
      for (let k = 0; k < 3; k++) leafs += leafUse(ex - k * 14, ey - dir * k * 6, (dir > 0 ? 120 : 60) + r() * 40 - 20, .9 + r() * .5, r);
    }
    for (let i = 0; i < leaves; i++) {
      const t = .12 + (i / leaves) * .88, [x, y] = pt(t), side = i % 2 ? 1 : -1;
      leafs += leafUse(x, y, (side > 0 ? 110 : 30) + r() * 40, .8 + r() * .7 * (1 - t * .4), r, i);
    }
    return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${body}" fill="${bark}"/>${twigs}${leafs}</svg>`;
  }
  function leafUse(x, y, deg, scale, r, i = 0) {
    const color = `var(${LEAF_COLORS[Math.floor(r() * LEAF_COLORS.length)]})`;
    const delay = (r() * -6).toFixed(2);
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${scale.toFixed(2)})"><g class="leaf-sway" style="animation-delay:${delay}s"><path d="${LEAF_D}" fill="${color}"/><path d="M0 -2 L0 -33" stroke="rgba(10,31,16,.22)" stroke-width="1" fill="none"/></g></g>`;
  }

  // Stylized tree: "round" (cloud forest broadleaf) or "pine" (Andean conifer / Polylepis-like stack).
  function treeSVG({ seed = 1, kind = "round", fill = "var(--green-600)", shade = "var(--green-800)", trunk = "var(--bark-600)" } = {}) {
    const r = rng(seed);
    if (kind === "pine") {
      let tiers = "";
      for (let i = 0; i < 4; i++) {
        const y = 40 + i * 38, half = 26 + i * 16;
        tiers += `<path d="M100 ${y - 34} L${100 + half} ${y + 30} Q100 ${y + 22} ${100 - half} ${y + 30}Z" fill="${i % 2 ? shade : fill}"/>`;
      }
      return `<svg viewBox="0 0 200 240" aria-hidden="true"><rect x="92" y="180" width="16" height="58" rx="5" fill="${trunk}"/>${tiers}</svg>`;
    }
    let blobs = "";
    const centers = [[100, 70, 52], [62, 100, 40], [140, 100, 42], [82, 130, 38], [122, 132, 36], [100, 108, 44]];
    centers.forEach(([x, y, rad], i) => {
      blobs += `<circle cx="${(x + r() * 10 - 5).toFixed(1)}" cy="${(y + r() * 8 - 4).toFixed(1)}" r="${(rad * (.9 + r() * .2)).toFixed(1)}" fill="${i % 3 === 1 ? shade : fill}"/>`;
    });
    blobs += `<circle cx="84" cy="62" r="16" fill="rgba(255,255,255,.12)"/>`;
    return `<svg viewBox="0 0 200 240" aria-hidden="true"><path d="M94 238 L97 150 Q84 136 74 140 Q90 128 99 140 L101 112 L104 140 Q114 126 128 134 Q112 138 104 152 L107 238Z" fill="${trunk}"/>${blobs}</svg>`;
  }

  // Treeline: a strip of overlapping round + pine trees, one flat color (for parallax layers).
  function treelineSVG({ seed = 1, w = 1440, h = 220, fill = "var(--green-800)", density = 1 } = {}) {
    const r = rng(seed);
    let shapes = `<rect x="0" y="${h - 40}" width="${w}" height="40" fill="${fill}"/>`;
    for (let x = -20; x < w + 40; x += (26 + r() * 40) / density) {
      const th = h * (.35 + r() * .55);
      if (r() < .35) {
        const half = 16 + r() * 16;
        shapes += `<path d="M${x.toFixed(0)} ${(h - th).toFixed(0)} L${(x + half).toFixed(0)} ${h} L${(x - half).toFixed(0)} ${h}Z" fill="${fill}"/>`;
      } else {
        const rad = 18 + r() * 26;
        shapes += `<rect x="${(x - 3).toFixed(0)}" y="${(h - th + rad).toFixed(0)}" width="6" height="${th}" fill="${fill}"/><circle cx="${x.toFixed(0)}" cy="${(h - th + rad).toFixed(0)}" r="${rad.toFixed(0)}" fill="${fill}"/><circle cx="${(x + rad * .6).toFixed(0)}" cy="${(h - th + rad * 1.5).toFixed(0)}" r="${(rad * .7).toFixed(0)}" fill="${fill}"/>`;
      }
    }
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${shapes}</svg>`;
  }

  // ---------- ambient spawners ----------
  function spawnLeaves(host, n = 10, seed = 7) {
    if (reduced) return;
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const el = document.createElement("div");
      el.className = "leaf-fall";
      el.style.cssText = `--x:${(r() * 100).toFixed(1)}%;--size:${(14 + r() * 18).toFixed(0)}px;--dur:${(11 + r() * 12).toFixed(1)}s;--delay:${(-r() * 20).toFixed(1)}s;--drift:${(r() * 200 - 60).toFixed(0)}px;--spin:${(r() * 720 - 360).toFixed(0)}deg`;
      el.innerHTML = leafSVG(`var(${LEAF_COLORS[i % LEAF_COLORS.length]})`);
      host.appendChild(el);
    }
  }
  function spawnFlock(host, { birds = 5, y = "18%", dur = 30, delay = 0, size = 34, color } = {}) {
    if (reduced) return;
    const f = document.createElement("div");
    f.className = "flock";
    f.style.cssText = `--y:${y};--dur:${dur}s;--delay:${delay}s`;
    for (let i = 0; i < birds; i++) {
      const b = document.createElement("div");
      b.className = "bird-sil";
      const s = size * (.7 + ((i * 37) % 10) / 20);
      b.style.cssText = `width:${s}px;left:${-i * 42 - (i % 2) * 18}px;top:${(i % 2 ? 1 : -1) * i * 9}px;animation-delay:${-i * .4}s`;
      b.innerHTML = birdSilhouette(color);
      f.appendChild(b);
    }
    host.appendChild(f);
  }

  // ---------- hydrate data-decor placeholders ----------
  function hydrate(root = document) {
    root.querySelectorAll("[data-decor]").forEach((el) => {
      const d = el.dataset, seed = +(d.seed || 1);
      switch (d.decor) {
        case "branch": el.innerHTML = branchSVG({ seed, leaves: +(d.leaves || 26) }); break;
        case "tree": el.innerHTML = treeSVG({ seed, kind: d.kind || "round", fill: d.fill, shade: d.shade }); break;
        case "treeline": el.innerHTML = treelineSVG({ seed, fill: d.fill || "var(--green-800)", h: +(d.h || 220), density: +(d.density || 1) }); break;
        case "leaf": el.innerHTML = leafSVG(d.fill); break;
        case "bird": el.innerHTML = `<div class="bird-sil">${birdSilhouette(d.fill)}</div>`; break;
        case "leaves": spawnLeaves(el, +(d.n || 10), seed); break;
        case "flock": spawnFlock(el, { birds: +(d.birds || 5), y: d.y || "18%", dur: +(d.dur || 30), delay: +(d.delay || 0), size: +(d.size || 34), color: d.fill }); break;
      }
    });
  }

  window.BirdDecor = { leafSVG, birdSilhouette, branchSVG, treeSVG, treelineSVG, spawnLeaves, spawnFlock, hydrate, css };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => hydrate());
  else hydrate();
})();
