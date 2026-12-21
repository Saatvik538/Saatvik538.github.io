/* Small helpers shared by every page. */
window.U = (function () {
  'use strict';
  var css = getComputedStyle(document.documentElement);
  function v(n, d) { return css.getPropertyValue(n).trim() || d; }
  return {
    reduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    C: { beige: v('--beige', '#e8dcc6'), dim: v('--dim', '#a89c88'), line: v('--line', '#2a2824'), teal: v('--teal', '#3cc0b2'), black: v('--black', '#0d0d0d'), panel: v('--panel', '#161614') },
    $: function (s, r) { return (r || document).querySelector(s); },
    /* Size a canvas for sharp drawing; returns its 2D context in CSS pixels. */
    fit: function (cv) {
      if (!cv.dataset.ratio) cv.dataset.ratio = cv.height / cv.width;
      var w = cv.getBoundingClientRect().width || cv.width, h = w * parseFloat(cv.dataset.ratio), d = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      var g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
      return { g: g, w: w, h: h };
    },
    /* Calls draw(seconds, dt) every frame until the returned function is called. */
    loop: function (draw) {
      var id, on = true, t0 = performance.now(), last = t0;
      (function tick(t) { if (!on) return; var dt = Math.min(0.034, (t - last) / 1000); last = t; draw((t - t0) / 1000, dt); id = requestAnimationFrame(tick); })(t0);
      return function () { on = false; cancelAnimationFrame(id); };
    }
  };
})();
