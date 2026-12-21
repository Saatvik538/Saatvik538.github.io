(function () {
  'use strict';
  var S = 56, BEST = (window.SITE && window.SITE.cubeBest) || 26.243;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var el = function (id) { return document.getElementById(id); };
  var cubeEl = el('cube'), clock = el('clock'), verdict = el('verdict');
  el('best').textContent = BEST.toFixed(3);

  // Axes follow the screen: x right, y down, z toward you.
  var COLORS = { 'y-1': '#f2efe6', 'y1': '#f2c230', 'z1': '#2f9e5b', 'z-1': '#2f6fd0', 'x1': '#d0392f', 'x-1': '#ef8a2c' };
  var FACES = [['z', 1, 'translateZ(28px)'], ['z', -1, 'rotateY(180deg) translateZ(28px)'], ['x', 1, 'rotateY(90deg) translateZ(28px)'],
               ['x', -1, 'rotateY(-90deg) translateZ(28px)'], ['y', -1, 'rotateX(90deg) translateZ(28px)'], ['y', 1, 'rotateX(-90deg) translateZ(28px)']];
  var I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  var ROT = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]];
  var MOVES = { U: [1, -1, -1], D: [1, 1, 1], R: [0, 1, 1], L: [0, -1, -1], F: [2, 1, 1], B: [2, -1, -1] };

  function T(m) { return [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]]; }
  function mul(a, b) { return a.map(function (r) { return [0, 1, 2].map(function (j) { return r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]; }); }); }
  function apply(m, v) { return m.map(function (r) { return r[0] * v[0] + r[1] * v[1] + r[2] * v[2]; }); }

  var cubies = [];
  [-1, 0, 1].forEach(function (x) { [-1, 0, 1].forEach(function (y) { [-1, 0, 1].forEach(function (z) {
    if (!x && !y && !z) return;
    var d = document.createElement('div'); d.className = 'cubie';
    var home = { x: x, y: y, z: z };
    FACES.forEach(function (f) {
      var s = document.createElement('i'); s.style.transform = f[2];
      if (home[f[0]] === f[1]) s.style.background = COLORS[f[0] + f[1]];
      d.appendChild(s);
    });
    cubeEl.appendChild(d);
    cubies.push({ el: d, home: [x, y, z], pos: [x, y, z], m: I });
  }); }); });

  function paint(c, spin) {
    var m = c.m, p = c.pos;
    c.el.style.transform = (spin || '') + 'translate3d(' + p[0] * S + 'px,' + p[1] * S + 'px,' + p[2] * S + 'px) matrix3d(' +
      [m[0][0], m[1][0], m[2][0], 0, m[0][1], m[1][1], m[2][1], 0, m[0][2], m[1][2], m[2][2], 0, 0, 0, 0, 1].join(',') + ')';
  }
  function paintAll() { cubies.forEach(function (c) { paint(c); }); }

  function commit(axis, layer, dir) {
    var r = dir > 0 ? ROT[axis] : T(ROT[axis]);
    cubies.forEach(function (c) { if (c.pos[axis] === layer) { c.pos = apply(r, c.pos); c.m = mul(r, c.m); } });
  }
  function solved() {
    return cubies.every(function (c) {
      if (c.pos[0] !== c.home[0] || c.pos[1] !== c.home[1] || c.pos[2] !== c.home[2]) return false;
      return [0, 1, 2].every(function (a) { if (!c.home[a]) return true; var e = [0, 0, 0]; e[a] = 1; var v = apply(c.m, e); return v[a] === 1; });
    });
  }

  var queue = [], busy = false, armed = false, running = false, t0 = 0, raf = 0;
  function turn(name, prime) { queue.push([name, prime]); if (!busy) next(); }
  function next() {
    var q = queue.shift(); if (!q) { busy = false; return; }
    busy = true;
    var mv = MOVES[q[0]], axis = mv[0], layer = mv[1], dir = q[1] ? -mv[2] : mv[2];
    if (armed && !running) { running = true; armed = false; t0 = performance.now(); tick(); verdict.textContent = ''; }
    var group = cubies.filter(function (c) { return c.pos[axis] === layer; });
    var vec = [0, 0, 0]; vec[axis] = 1;
    var start = performance.now(), ms = reduce ? 0 : 130;
    (function frame(t) {
      var k = ms ? Math.min(1, (t - start) / ms) : 1;
      if (k < 1) {
        var spin = 'rotate3d(' + vec.join(',') + ',' + (dir * 90 * k) + 'deg) ';
        group.forEach(function (c) { paint(c, spin); });
        requestAnimationFrame(frame);
      } else {
        commit(axis, layer, dir); group.forEach(function (c) { paint(c); });
        if (running && solved()) finish();
        next();
      }
    })(start);
  }
  function tick() { clock.textContent = ((performance.now() - t0) / 1000).toFixed(3); if (running) raf = requestAnimationFrame(tick); }
  function finish() {
    running = false; cancelAnimationFrame(raf);
    var s = (performance.now() - t0) / 1000; clock.textContent = s.toFixed(3);
    verdict.textContent = s < BEST ? 'You beat me by ' + (BEST - s).toFixed(3) + ' seconds. Email me, I want a rematch.' : 'Solved. I am still ' + (s - BEST).toFixed(3) + ' seconds ahead.';
  }
  function reset() {
    queue = []; running = false; armed = false; cancelAnimationFrame(raf);
    cubies.forEach(function (c) { c.pos = c.home.slice(); c.m = I; });
    paintAll(); clock.textContent = '0.000'; verdict.textContent = '';
  }
  function scramble() {
    reset();
    var names = Object.keys(MOVES), last = '';
    for (var i = 0; i < 22; i++) {
      var n; do { n = names[Math.floor(Math.random() * 6)]; } while (n === last); last = n;
      var mv = MOVES[n]; commit(mv[0], mv[1], Math.random() < 0.5 ? mv[2] : -mv[2]);
    }
    if (solved()) return scramble();
    paintAll(); armed = true; verdict.textContent = 'Scrambled. The clock starts on your first turn.';
  }

  // Buttons
  var pad = el('pad');
  ['U', 'D', 'L', 'R', 'F', 'B'].forEach(function (n) { [false, true].forEach(function (p) {
    var b = document.createElement('button'); b.className = 'btn'; b.textContent = n + (p ? '\u2032' : '');
    b.setAttribute('aria-label', 'Turn ' + n + (p ? ' counterclockwise' : ' clockwise'));
    b.style.gridRow = p ? 2 : 1; b.addEventListener('click', function () { turn(n, p); }); pad.appendChild(b);
  }); });
  el('scramble').addEventListener('click', scramble);
  el('reset').addEventListener('click', reset);
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !(armed || running) || document.getElementById('g-cube').hidden || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    var k = e.key.toUpperCase(); if (MOVES[k]) { e.preventDefault(); turn(k, e.shiftKey); }
  });

  // Drag to look around
  var rx = -26, ry = -36, drag = null, scene = el('scene');
  function view() { cubeEl.style.transform = 'rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)'; }
  scene.addEventListener('pointerdown', function (e) { drag = [e.clientX, e.clientY]; scene.setPointerCapture(e.pointerId); });
  scene.addEventListener('pointermove', function (e) { if (!drag) return; ry += (e.clientX - drag[0]) * 0.5; rx = Math.max(-80, Math.min(80, rx - (e.clientY - drag[1]) * 0.5)); drag = [e.clientX, e.clientY]; view(); });
  scene.addEventListener('pointerup', function () { drag = null; }); scene.addEventListener('pointercancel', function () { drag = null; });

  view(); paintAll();
  // Small hook so the page can be checked automatically.
  (window.GAMES = window.GAMES || {}).cube = { start: function () {}, stop: function () { if (running || armed) reset(); } };
  window.__cube = { turn: function (n, p) { var mv = MOVES[n]; commit(mv[0], mv[1], p ? -mv[2] : mv[2]); paintAll(); }, solved: solved };
})();
