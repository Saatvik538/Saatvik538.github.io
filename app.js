/* Home page: pop-up notes, the travel globe, the film reel and the opening runner. */
(function () {
  'use strict';
  var SITE = window.SITE || {}, U = window.U, $ = U.$, C = U.C, reduce = U.reduce;

  /* ---------- Pop-up notes ---------- */
  var dlg = $('#note'), title = $('#noteTitle'), link = $('#noteLink');
  var stopCurrent = null, lastOpener = null;
  var starters = { travel: startGlobe, film: startReel };

  function openNote(key, opener) {
    var pane = $('.pane[data-pane="' + key + '"]');
    if (!pane) return;
    document.querySelectorAll('.pane').forEach(function (p) { p.classList.toggle('on', p === pane); });
    title.textContent = pane.dataset.title;
    if (pane.dataset.link) { link.href = pane.dataset.link; link.textContent = pane.dataset.linkText; link.hidden = false; }
    else link.hidden = true;
    lastOpener = opener;
    dlg.showModal();
    dlg.scrollTop = 0;
    if (starters[key]) stopCurrent = starters[key]();
  }
  dlg.addEventListener('close', function () {
    if (stopCurrent) { stopCurrent(); stopCurrent = null; }
    if (lastOpener) lastOpener.focus();
  });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  document.querySelectorAll('.op').forEach(function (b) {
    b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', function () { openNote(b.dataset.note, b); });
  });

  /* ---------- Traveling: a dot globe with a labelled pin for every place ---------- */
  function startGlobe() {
    var cv = $('#globe'), f = U.fit(cv), g = f.g, W = f.w, H = f.h, D = Math.PI / 180;
    var R = Math.min(W, H) * 0.42, lon = -78, lat = 22, drag = null, target = null, idle = performance.now(), chosen = -1;
    function v3(la, lo) { var a = lo * D, b = la * D; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)]; }
    var pts = (window.GLOBE_DOTS || []).map(function (d) { return v3(d[1], d[0]); });
    var pins = (SITE.places || []).map(function (p, i) { return { name: p[0], lon: p[1], lat: p[2], v: v3(p[2], p[1]), home: i === 0 }; });
    $('#nCountries').textContent = SITE.countries; $('#nStates').textContent = SITE.states;

    var list = $('#places'); list.innerHTML = '';
    pins.forEach(function (p, i) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.textContent = p.name; b.addEventListener('click', function () { fly(i); });
      li.appendChild(b); list.appendChild(li);
    });
    function fly(i) {
      chosen = i; target = [pins[i].lat * 0.6, pins[i].lon]; idle = performance.now() + 6000;
      list.querySelectorAll('button').forEach(function (b, j) { b.classList.toggle('on', j === i); });
      if (reduce) { lat = target[0]; lon = target[1]; target = null; draw(); }
    }
    function proj(v) {
      var a = -lon * D, b = lat * D, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      var x = v[0] * ca + v[2] * sa, z = -v[0] * sa + v[2] * ca, y = v[1] * cb - z * sb; z = v[1] * sb + z * cb;
      return [W / 2 + x * R, H / 2 - y * R, z];
    }
    function wrap(a) { return ((a + 540) % 360) - 180; }
    function draw() {
      if (target) {
        var dl = wrap(target[1] - lon), db = target[0] - lat; lon += dl * 0.09; lat += db * 0.09;
        if (Math.abs(dl) < 0.05 && Math.abs(db) < 0.05) target = null;
      } else if (!drag && !reduce && performance.now() - idle > 2500) lon += 0.08;
      lon = wrap(lon);
      g.clearRect(0, 0, W, H);
      g.strokeStyle = C.dim; g.lineWidth = 1; g.beginPath(); g.arc(W / 2, H / 2, R, 0, 7); g.stroke();
      g.fillStyle = C.beige;
      for (var i = 0; i < pts.length; i++) { var p = proj(pts[i]); if (p[2] <= 0) continue; g.globalAlpha = 0.14 + 0.4 * p[2]; g.beginPath(); g.arc(p[0], p[1], 1.2, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      // pins first, then labels for the ones facing us, skipping any that would overlap
      var shown = [];
      pins.forEach(function (pn, i) {
        var p = proj(pn.v); pn.s = p; if (p[2] <= 0.05) return;
        g.globalAlpha = Math.min(1, 0.35 + p[2]); g.fillStyle = C.teal;
        g.beginPath(); g.arc(p[0], p[1], pn.home || i === chosen ? 5.5 : 3.6, 0, 7); g.fill();
        if (pn.home || i === chosen) { g.strokeStyle = C.teal; g.beginPath(); g.arc(p[0], p[1], 10, 0, 7); g.stroke(); }
      });
      g.globalAlpha = 1; g.font = '500 12px ' + getComputedStyle(document.body).fontFamily; g.textBaseline = 'middle';
      var order = pins.map(function (_, i) { return i; }).sort(function (a, b) {
        return (b === chosen) - (a === chosen) || pins[b].home - pins[a].home || pins[b].s[2] - pins[a].s[2];
      });
      order.forEach(function (i) {
        var pn = pins[i], p = pn.s; if (p[2] <= 0.25) return;
        var w = g.measureText(pn.name).width, right = p[0] < W / 2 + R * 0.55;
        var x = right ? p[0] + 9 : p[0] - 9 - w, box = [x - 3, p[1] - 9, w + 6, 18];
        for (var k = 0; k < shown.length; k++) { var s = shown[k]; if (box[0] < s[0] + s[2] && s[0] < box[0] + box[2] && box[1] < s[1] + s[3] && s[1] < box[1] + box[3]) return; }
        shown.push(box);
        g.fillStyle = 'rgba(22,22,20,.82)'; g.fillRect(box[0], box[1], box[2], box[3]);
        g.fillStyle = i === chosen || pn.home ? C.teal : C.beige; g.fillText(pn.name, x, p[1] + 1);
      });
    }
    function down(e) { drag = { x: e.clientX, y: e.clientY }; target = null; cv.setPointerCapture(e.pointerId); }
    function move(e) { if (!drag) return; var k = 90 / (R * 1.57); lon -= (e.clientX - drag.x) * k; lat = Math.max(-60, Math.min(60, lat + (e.clientY - drag.y) * k)); drag.x = e.clientX; drag.y = e.clientY; idle = performance.now(); if (reduce) draw(); }
    function up() { drag = null; }
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.style.cursor = 'grab';
    var stop = reduce ? (draw(), function () {}) : U.loop(draw);
    return function () { stop(); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
  }

  /* ---------- Movies: four favourites roll in like film ---------- */
  function startReel() {
    var reel = $('#reel'), list = $('#films');
    reel.innerHTML = ''; list.innerHTML = '';
    (SITE.films || []).forEach(function (name) {
      var s = document.createElement('span'); s.textContent = name; reel.appendChild(s);
      var li = document.createElement('li'); li.textContent = name; list.appendChild(li);
    });
    reel.classList.remove('roll');
    requestAnimationFrame(function () { requestAnimationFrame(function () { reel.classList.add('roll'); }); });
    var id = reduce ? 0 : setInterval(function () { reel.scrollBy({ left: reel.scrollLeft + reel.clientWidth >= reel.scrollWidth - 4 ? -reel.scrollWidth : reel.clientWidth * 0.5, behavior: 'smooth' }); }, 2600);
    return function () { clearInterval(id); reel.scrollLeft = 0; };
  }

  /* ---------- Opening: a string, a runner, and the button he fills ---------- */
  /* ---------- The opening runner ----------
     A string comes in from the right. He runs along it, lowers himself onto a rope beside the letter,
     climbs down hand over hand, and hops onto the "More about me" button, which fills in.
     Everything is a function of the time since the start, so any moment can be drawn on its own. */
  (function intro() {
    var btn = $('#moreBtn'), cv = $('#hopper'), str = $('#string'), rope = $('#rope'), letter = $('#letter');
    function skip() { btn.classList.add('filled'); }
    var seen = false; try { seen = sessionStorage.getItem('intro') === '1'; } catch (e) {}
    if (reduce || !letter || !cv.getContext || location.hash || seen) { skip(); return; }

    var TH = 10, SH = 10, UA = 9, FA = 9, TORSO = 15, ROPE = 8, HOLD = 0.72, REACH = 23, CYCLE = 2 * REACH / (2 * HOLD);
    function lerp(a, b, k) { return a + (b - a) * k; }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
    function pt(a, len, ang) { return [a[0] + len * Math.sin(ang), a[1] + len * Math.cos(ang)]; }       // angle 0 points straight down
    /* The middle joint of a two-part limb from a to b; side picks which way it bends. */
    function bend(a, b, l1, l2, side) {
      var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01) || 0.01, k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
      return [a[0] + dx / d * k - dy / d * h * side, a[1] + dy / d * k + dx / d * h * side];
    }
    /* A pose from joint angles, standing on y = 0 and facing right. */
    function body(o) {
      var hip = [0, 0], sh = pt(hip, -TORSO, -o.lean), P = { hip: hip, sh: sh, head: pt(sh, -8, -o.lean - 0.1), legs: [], arms: [] }, low = -1e9, i;
      for (i = 0; i < 2; i++) {
        var kn = pt(hip, TH, o.legs[i][0]), ft = pt(kn, SH, o.legs[i][0] - o.legs[i][1]); P.legs.push({ kn: kn, ft: ft, toe: o.legs[i][0] - o.legs[i][1] + 1.45 }); low = Math.max(low, ft[1]);
        var el = pt(sh, UA, o.arms[i][0]); P.arms.push({ el: el, ha: pt(el, FA, o.arms[i][0] + o.arms[i][1]) });
      }
      return shift(P, 0, -low - (o.lift || 0));
    }
    function shift(P, dx, dy) {
      function m(p) { p[0] += dx; p[1] += dy; }
      m(P.hip); m(P.sh); m(P.head); P.legs.forEach(function (l) { m(l.kn); m(l.ft); }); P.arms.forEach(function (a) { m(a.el); m(a.ha); }); return P;
    }
    function mix(A, B, k) {
      function m(a, b) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }
      return { hip: m(A.hip, B.hip), sh: m(A.sh, B.sh), head: m(A.head, B.head),
        legs: A.legs.map(function (l, i) { return { kn: m(l.kn, B.legs[i].kn), ft: m(l.ft, B.legs[i].ft), toe: lerp(l.toe, B.legs[i].toe, k) }; }),
        arms: A.arms.map(function (a, i) { return { el: m(a.el, B.arms[i].el), ha: m(a.ha, B.arms[i].ha) }; }) };
    }
    function running(ph) {
      var legs = [], arms = [], i, p;
      for (i = 0; i < 2; i++) { p = ph + i * Math.PI; legs.push([0.12 + 0.9 * Math.sin(p), 0.15 + 1.4 * Math.max(0, Math.cos(p))]); arms.push([-0.95 * Math.sin(p), 1.45]); }
      return body({ lean: 0.24, legs: legs, arms: arms, lift: 3.2 * Math.max(0, (Math.abs(Math.sin(ph)) - 0.55) / 0.45) });
    }
    var STAND = body({ lean: 0.03, legs: [[0.06, 0.1], [-0.04, 0.06]], arms: [[0.12, 0.2], [-0.1, 0.2]] });
    var TUCK = body({ lean: 0.3, legs: [[1.15, 1.5], [0.9, 1.3]], arms: [[2.5, 0.3], [2.9, 0.2]] });
    var CROUCH = body({ lean: 0.5, legs: [[1.05, 2.05], [0.95, 1.95]], arms: [[0.5, 0.5], [0.3, 0.5]] });
    var CHEER = body({ lean: -0.04, legs: [[0.14, 0.08], [-0.12, 0.08]], arms: [[2.55, 0.2], [-2.55, -0.2]] });
    /* On the rope, s local units below the start. The shoulder is the origin and the rope hangs at x = ROPE.
       A hand grips, stays put on the rope while the body sinks past it, then lets go and reaches down for the next grip. */
    function climbing(s) {
      var sway = Math.sin(s / CYCLE * 2 * Math.PI) * 0.8, sh = [sway, 0], hip = [-2.5 - sway, TORSO - 0.5], P = { hip: hip, sh: sh, head: [sway + 2.2, -8], legs: [], arms: [] }, i;
      for (i = 0; i < 2; i++) {
        var u = (s / CYCLE + i * 0.5) % 1, y, x = ROPE, v;
        if (u < HOLD) y = 9 - REACH * (u / HOLD); else { v = ease((u - HOLD) / (1 - HOLD)); y = 9 - REACH * (1 - v); x = ROPE - 3.2 * Math.sin(Math.PI * v); }
        var ha = [x, y]; P.arms.push({ el: bend(sh, ha, UA, FA, 1), ha: ha });
        var w = ((s / CYCLE + i * 0.5 + 0.5) % 1) * 2 * Math.PI, ft = [ROPE - 0.5 + (i ? 0.8 : -0.8), hip[1] + 12.5 + 2.6 * Math.sin(w)];
        P.legs.push({ kn: bend(hip, ft, TH, SH, -1), ft: ft, toe: 0.9 });
      }
      return P;
    }

    var g = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2), OX = 60, OY = 80, sc = 1.4;
    cv.width = 120 * dpr; cv.height = 130 * dpr;
    function draw(P, face) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, 120, 130); g.translate(OX, OY); g.scale(face * sc, sc); g.lineCap = 'round'; g.lineJoin = 'round';
      function limb(a, b, c2, color, w) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c2[0], c2[1]); g.stroke(); }
      function leg(l, color) { limb(P.hip, l.kn, l.ft, color, 3.1); var t = pt(l.ft, 3.4, l.toe); g.beginPath(); g.moveTo(l.ft[0], l.ft[1]); g.lineTo(t[0], t[1]); g.stroke(); }
      leg(P.legs[0], C.dim); limb(P.sh, P.arms[0].el, P.arms[0].ha, C.dim, 2.6);
      g.strokeStyle = C.beige; g.lineWidth = 4.2; g.beginPath(); g.moveTo(P.hip[0], P.hip[1]); g.lineTo(P.sh[0], P.sh[1]); g.stroke();
      leg(P.legs[1], C.beige); limb(P.sh, P.arms[1].el, P.arms[1].ha, C.beige, 2.6);
      g.fillStyle = C.beige; g.beginPath(); g.arc(P.head[0], P.head[1], 4.7, 0, 7); g.fill();
    }
    function place(x, y) { cv.style.transform = 'translate(' + (x - OX) + 'px,' + (y - OY) + 'px)'; }

    var L = null;       // the layout, measured once the page has loaded
    function measure() {
      var lr = letter.getBoundingClientRect(), br = btn.getBoundingClientRect(), sx = window.scrollX, sy = window.scrollY, W = document.documentElement.clientWidth;
      sc = W < 620 ? 1.1 : 1.4;
      var x = Math.max(9, lr.left + sx - 26), y0 = lr.top + sy - 14, bx = br.left + sx + Math.min(46, br.width * 0.3), by = br.top + sy + 1;
      var hang = y0 + 11 * sc, end = by - 31 * sc, drop = Math.max(0, (end - hang) / sc);            // shoulder height on the rope, top and bottom
      L = { W: W, x: x, y0: y0, bx: bx, by: by, hang: hang, drop: drop, stopX: x + ROPE * sc, ropeLen: by + 8 - y0 };
      L.tRun = Math.max(900, Math.min(1800, (W + 30 - L.stopX) / 0.56)); L.tClimb = Math.max(500, Math.min(4500, drop * sc / 0.2));
      L.a = 250; L.b = L.a + L.tRun; L.c = L.b + 460; L.d = L.c + L.tClimb; L.e = L.d + 430; L.f = L.e + 950; L.end = L.f + 450;
      str.style.left = x + 'px'; str.style.top = y0 + 'px'; rope.style.left = (x - 0.75) + 'px'; rope.style.top = y0 + 'px'; rope.style.height = L.ropeLen + 'px';
    }
    var pressed = false;
    function render(t) {
      var k, P, strK = ease(t / 650), ropeK = ease((t - (L.b - 520)) / 520), fade = 1 - ease((t - L.e) / 500);
      str.style.transform = 'scaleX(' + strK + ')'; str.style.opacity = fade; rope.style.transform = 'scaleY(' + ropeK + ')'; rope.style.opacity = fade;
      cv.style.opacity = t < L.a ? 0 : 1 - ease((t - L.f) / 450);
      if (t < L.b) {                                             // run in from the right, slowing into the stop
        k = Math.max(0, (t - L.a) / L.tRun); var e = 1 - Math.pow(1 - k, 1.6), x = lerp(L.W + 30, L.stopX, e), dist = (L.W + 30 - x) / sc;
        P = running(dist / 7.4); if (k > 0.9) P = mix(P, STAND, ease((k - 0.9) / 0.1));
        draw(P, -1); place(x, L.y0);
      } else if (t < L.c) {                                      // step off the string and take hold of the rope
        k = ease((t - L.b) / (L.c - L.b));
        draw(mix(STAND, shift(climbing(0), 0, (L.hang - L.y0) / sc), k), -1); place(L.stopX, L.y0);
      } else if (t < L.d) {                                      // hand over hand to the bottom
        k = (t - L.c) / L.tClimb; var s = L.drop * (0.75 * k + 0.25 * ease(k));
        draw(climbing(s), -1); place(L.stopX, L.hang + s * sc);
      } else if (t < L.e) {                                      // let go and hop across onto the button
        k = (t - L.d) / (L.e - L.d); var from = [L.stopX, L.hang + L.drop * sc], feet = 28;
        var px = lerp(from[0], L.bx, k), py = lerp(from[1] + feet * sc, L.by, k) - 13 * sc * 4 * k * (1 - k);
        /* he faces the rope until he lets go, then turns toward the button */
        if (k < 0.3) draw(mix(shift(climbing(L.drop), 0, -feet), TUCK, ease(k / 0.3)), -1); else draw(mix(TUCK, CROUCH, ease((k - 0.6) / 0.4)), 1);
        place(px, py);
      } else {                                                   // land, press, and celebrate
        if (!pressed) { pressed = true; btn.classList.add('pressed', 'filled'); setTimeout(function () { btn.classList.remove('pressed'); }, 170); }
        k = (t - L.e) / (L.f - L.e); var hop = k > 0.25 && k < 0.6 ? Math.sin((k - 0.25) / 0.35 * Math.PI) * 7 * sc : 0;
        draw(k < 0.25 ? mix(CROUCH, CHEER, ease(k / 0.25)) : CHEER, 1); place(L.bx, L.by - hop);
      }
    }
    function begin() {
      measure(); str.style.opacity = 1; rope.style.opacity = 1;
      try { sessionStorage.setItem('intro', '1'); } catch (e) {}
      var t0 = performance.now();
      (function frame(now) { var t = now - t0; if (window.__intro.frozen) return; render(Math.min(t, L.end)); if (t < L.end) requestAnimationFrame(frame); else cv.style.opacity = 0; })(t0);
    }
    window.__intro = { frozen: false, at: function (t) { if (!L) measure(); render(t); return L; } };       // lets a test draw any moment
    function go() { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(begin, 200); }); else setTimeout(begin, 300); }
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
  })();
})();
