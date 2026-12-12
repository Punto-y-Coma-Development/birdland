/* BirdLand scroll motion: reveal-on-scroll, split headline words, parallax layers,
 * scroll progress fallback. Honors prefers-reduced-motion.
 *   data-reveal[="left|right|zoom|grow"]  fade/slide in when visible (stagger with style="--i:n")
 *   data-split                            animate a heading word by word
 *   data-parallax="0.3"                   move at 30% of scroll speed (negative = opposite)
 *   data-parallax-x="0.1"                 horizontal drift while scrolling
 *   data-parallax-rotate="8"              rotate up to N degrees through the viewport
 */
(() => {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function split(el) {
    if (el.dataset.splitDone) return;
    el.dataset.splitDone = 1;
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
            const outer = document.createElement("span"); outer.className = "split-word";
            const inner = document.createElement("span"); inner.textContent = w; inner.style.setProperty("--i", i++);
            outer.appendChild(inner); frag.appendChild(outer);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
  }

  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -10% 0px", threshold: .08 });

  function observe(root = document) {
    root.querySelectorAll("[data-split]").forEach((el) => { split(el); io.observe(el); });
    root.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
  }

  // Parallax with one rAF-throttled scroll listener.
  let layers = [];
  function collect() { layers = [...document.querySelectorAll("[data-parallax],[data-parallax-x],[data-parallax-rotate]")]; }
  let ticking = false;
  function update() {
    ticking = false;
    const vh = innerHeight, sy = scrollY;
    document.documentElement.style.setProperty("--progress", (sy / Math.max(1, document.documentElement.scrollHeight - vh)).toFixed(4));
    if (reduced) return;
    layers.forEach((el) => {
      const host = el.closest("[data-parallax-host]") || el.parentElement;
      const r = host.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      const p = (vh - r.top) / (vh + r.height);           // 0 entering .. 1 leaving
      const y = (+el.dataset.parallax || 0) * (sy - (host.offsetTop || 0)) ;
      const x = (+el.dataset.parallaxX || 0) * (p - .5) * 400;
      const rot = (+el.dataset.parallaxRotate || 0) * (p - .5) * 2;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
    });
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };

  function init() {
    observe(); collect(); update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
  }
  window.BirdMotion = { observe, collect, update, split };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
