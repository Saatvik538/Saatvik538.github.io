/* Fathom: open-ended trivia where rarer answers score more.
   Grading runs in three steps, all in the browser:
     1. the answer bank (trivia-bank.json), where every accepted answer already has a tier;
     2. a list of known words and names, so a real but wrong answer is never "corrected" into a right one;
     3. a small trained model (trivia-model.json) that decides whether an unknown answer is a
        misspelling or variant of a bank answer, and if so which one. */
(function () {
  'use strict';
  var U = window.U, $ = U.$;
  var bank = null, model = null, vocab = null, vocabSet = null, loading = null, used = {};
  var TIME = 25, ROUNDS = 7;
  var TIER_CLASS = ['t0', 't1', 't2', 't3', 't4', 't5'];

  /* ----- text handling: must stay identical to the Python used for training ----- */
  function norm(s) {
    s = String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    s = s.replace(/&/g, ' and ').replace(/[’'`.]/g, '').replace(/[^a-z0-9+# ]/g, ' ').replace(/\s+/g, ' ').trim();
    return s.replace(/^the /, '').replace(/\bsaint\b/g, 'st');
  }
  /* Edit distance that counts a swap of two neighbouring letters as one edit. */
  function osa(a, b) {
    var n = a.length, m = b.length, i, j;
    if (!n) return m; if (!m) return n;
    var p2 = null, p1 = new Array(m + 1), cur;
    for (j = 0; j <= m; j++) p1[j] = j;
    for (i = 1; i <= n; i++) {
      cur = new Array(m + 1); cur[0] = i;
      for (j = 1; j <= m; j++) {
        var cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        var v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + cost);
        if (i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) v = Math.min(v, p2[j - 2] + 1);
        cur[j] = v;
      }
      p2 = p1; p1 = cur;
    }
    return p1[m];
  }
  function bigrams(s) { var o = {}, i, k; for (i = 0; i < s.length - 1; i++) { k = s.substr(i, 2); o[k] = (o[k] || 0) + 1; } return o; }
  function features(a, b) {
    var A = a.replace(/ /g, ''), B = b.replace(/ /g, ''), la = A.length, lb = B.length, mx = Math.max(la, lb, 1), mn = Math.min(la, lb);
    var d = osa(A, B), sim = 1 - d / mx, x = bigrams(A), y = bigrams(B), tot = Math.max(0, la - 1) + Math.max(0, lb - 1), both = 0, k;
    for (k in x) if (y[k]) both += Math.min(x[k], y[k]);
    var dice = tot ? 2 * both / tot : 0, p = 0, s = 0;
    while (p < mn && A[p] === B[p]) p++;
    while (s < mn - p && A[la - 1 - s] === B[lb - 1 - s]) s++;
    var ta = a.split(' '), tb = b.split(' '), sh = ta.length <= tb.length ? ta : tb, lg = ta.length <= tb.length ? tb : ta;
    var tok = (ta.length !== tb.length && sh.every(function (t) { return lg.indexOf(t) >= 0; }) && sh.some(function (t) { return t.length >= 4; })) ? 1 : 0;
    var ml = Math.min(mn, 12) / 12, ana = (d > 0 && A.split('').sort().join('') === B.split('').sort().join('')) ? 1 : 0;
    return [sim, dice, p / mx, s / mx, mn / mx, ml, A[0] === B[0] ? 1 : 0, ana, d === 1 ? 1 : 0, d === 2 ? 1 : 0, tok, sim * ml];
  }
  function prob(a, b) { var f = features(a, b), z = model.b, i; for (i = 0; i < f.length; i++) z += model.w[i] * f[i]; return 1 / (1 + Math.exp(-z)); }

  /* Returns { index } of the matched answer, with fuzzy: true when the model made the match, or null. */
  function grade(text, q) {
    var n = norm(text); if (!n) return null;
    if (bank.alias[n]) n = bank.alias[n];
    var i = q.n.indexOf(n); if (i >= 0) return { index: i };
    if (vocabSet.has(n)) return null;                               // a real thing, just not an answer here
    var best = -1, bp = 0, p;
    for (i = 0; i < q.n.length; i++) { p = prob(n, q.n[i]); if (p > bp) { bp = p; best = i; } }
    if (bp < model.thr) return null;
    var X = n.replace(/ /g, ''), B = q.n[best].replace(/ /g, ''), simIn = 1 - osa(X, B) / Math.max(X.length, B.length), slack = Math.ceil((1 - simIn) * Math.max(X.length, B.length)) + 1;
    for (i = 0; i < vocab.length; i++) {                             // is it closer to some other real word or name?
      var v = vocab[i]; if (Math.abs(v.length - X.length) > slack || q.set.has(v)) continue;
      if (1 - osa(X, v) / Math.max(X.length, v.length) > simIn) return null;   // strictly closer to something else
    }
    return { index: best, fuzzy: true };
  }
  function tierOf(q, index) { var c = 0, t; for (t = 0; t < q.t.length; t++) { c += q.t[t]; if (index < c) return t; } return q.t.length - 1; }

  function load() {
    if (loading) return loading;
    loading = Promise.all([fetch('trivia-bank.json').then(function (r) { return r.json(); }), fetch('trivia-model.json').then(function (r) { return r.json(); })]).then(function (res) {
      bank = res[0]; model = res[1];
      var all = {};
      bank.q.forEach(function (q) { q.n = q.a.map(norm); q.set = new Set(q.n.map(function (s) { return s.replace(/ /g, ''); })); q.n.forEach(function (s) { all[s] = 1; }); });
      bank.known.split(' ').forEach(function (w) { all[w] = 1; });
      vocabSet = new Set(Object.keys(all)); vocab = Object.keys(all).map(function (s) { return s.replace(/ /g, ''); });
    });
    return loading;
  }


  /* ----- the dive, in 3D: six rings going down, and a small submersible that sinks to the tier you reach ----- */
  var K3 = window.K3, D3 = null, GAP = 64, TIER_COL = ['#a89c88', '#d8b56a', '#8fe3d9', '#3cc0b2', '#5a9cf0', '#f3ead8'];
  function tag(T, name, pts, color) {
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 96;
    g.font = '600 46px "Instrument Sans", system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(name, 6, 50);
    var w = g.measureText(name).width; g.font = '500 38px "Instrument Sans", system-ui, sans-serif'; g.fillStyle = 'rgba(168,156,136,.95)'; g.fillText(String(pts), 6 + w + 18, 52);
    var sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); sp.center.set(0, 0.5); sp.scale.set(92, 17.25, 1); return sp;
  }
  function build3() {
    var holder = el('f-3d'); if (!holder || !K3 || D3) return;
    var wide = window.matchMedia('(max-width: 760px)').matches, V;       // one column on a phone: a wide strip instead of a tall one
    try { V = K3.create(holder, { ratio: wide ? 0.5 : 1.55, fov: 42, shadow: 160, ambient: 0.85, sun: 0.7, light: [-0.3, 1, 0.5], far: 2400, touch: 'auto', label: 'A small submersible in deep water. It sinks to the tier each answer reaches.' }); } catch (err) { holder.hidden = true; el('gauge').classList.remove('sr'); return; }
    var T = V.T, sc = V.scene, i;
    sc.fog = new T.Fog(0x0b1413, 150, 520);
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 4; c.height = 256; var gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#1d5f5a'); gr.addColorStop(0.28, '#103532'); gr.addColorStop(0.7, '#0c1716'); gr.addColorStop(1, '#0d0d0d'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    var back = new T.Mesh(new T.PlaneGeometry(1800, GAP * 8.4), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), fog: false })); back.position.set(0, -GAP * 3.6, -260); sc.add(back);
    var top = new T.Mesh(new T.PlaneGeometry(900, 700), new T.MeshBasicMaterial({ color: '#7fe0d5', transparent: true, opacity: 0.3, side: T.DoubleSide, fog: false, depthWrite: false })); top.rotation.x = Math.PI / 2; top.position.y = 6; sc.add(top);
    var rings = [], line = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, GAP * 6.4, 6), new T.MeshBasicMaterial({ color: '#3a362f' })); line.position.set(-34, -GAP * 3.2, 0); sc.add(line);
    for (i = 0; i < 6; i++) {
      var ring = new T.Mesh(new T.TorusGeometry(34, 1.3, 10, 72), new T.MeshBasicMaterial({ color: TIER_COL[i], transparent: true, opacity: 0.5 })); ring.rotation.x = Math.PI / 2; ring.position.y = -GAP * (i + 1); sc.add(ring); rings.push(ring);
      var lab = tag(T, bank ? bank.tiers[i] : '', bank ? bank.points[i] : '', TIER_COL[i]); lab.position.set(wide ? 44 : -36, -GAP * (i + 1) + (wide ? 0 : 21), wide ? 0 : 34); if (!wide) lab.scale.set(74, 13.9, 1); sc.add(lab);
    }
    var bed = K3.mesh(new T.CircleGeometry(520, 40), K3.mat('#14110e', { roughness: 1 })); bed.rotation.x = -Math.PI / 2; bed.position.y = -GAP * 6.55; sc.add(bed);
    for (i = 0; i < 9; i++) { var rk = K3.mesh(new T.DodecahedronGeometry(7 + (i * 5) % 11, 0), K3.mat('#262019', { roughness: 1, flatShading: true })); rk.position.set(Math.cos(i * 2.4) * (46 + i * 9), -GAP * 6.5, Math.sin(i * 2.4) * (30 + i * 5) - 20); rk.rotation.set(i, i * 2, 0); sc.add(rk); }
    var pearl = new T.Mesh(new T.IcosahedronGeometry(2.6, 1), new T.MeshBasicMaterial({ color: '#f3ead8' })); pearl.position.set(0, -GAP * 6.32, 0); sc.add(pearl); var glow = new T.PointLight(0xf3ead8, 1.1, 110); pearl.add(glow);
    /* the submersible */
    var sub = new T.Group(), hull = K3.mat('#e8dcc6', { roughness: 0.35, metalness: 0.25 }), trim = K3.mat('#3cc0b2', { roughness: 0.4 });
    var body = K3.mesh(new T.CapsuleGeometry(6.2, 13, 10, 24), hull); body.rotation.z = Math.PI / 2; sub.add(body);
    var dome = new T.Mesh(new T.SphereGeometry(4.6, 24, 16), new T.MeshStandardMaterial({ color: '#8fe3d9', roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.8, emissive: '#1d5f5a' })); dome.position.set(7.5, 1.6, 0); sub.add(dome);
    var tower = K3.mesh(new T.CylinderGeometry(2.4, 3, 4.5, 16), trim); tower.position.set(-1, 7.2, 0); sub.add(tower);
    var skidL = K3.mesh(new T.CapsuleGeometry(0.8, 15, 4, 8), trim); skidL.rotation.z = Math.PI / 2; skidL.position.set(0, -7.4, 4); sub.add(skidL); var skidR = skidL.clone(); skidR.position.z = -4; sub.add(skidR);
    var fin = K3.mesh(new T.BoxGeometry(5, 9, 0.8), trim); fin.position.set(-12.5, 0, 0); sub.add(fin); var fin2 = K3.mesh(new T.BoxGeometry(5, 0.8, 9), trim); fin2.position.set(-12.5, 0, 0); sub.add(fin2);
    var prop = new T.Group(); prop.position.set(-15.4, 0, 0); prop.add(K3.mesh(new T.BoxGeometry(0.7, 8.5, 1.6), hull)); prop.add(K3.mesh(new T.BoxGeometry(0.7, 1.6, 8.5), hull)); sub.add(prop);
    var lamp = new T.PointLight(0x7fe0d5, 1.3, 120); lamp.position.set(15, 0, 0); sub.add(lamp);
    sub.position.y = -30; sc.add(sub);
    /* drifting specks and the bubbles the submersible leaves behind */
    var N = 420, pos = new Float32Array(N * 3), H = GAP * 6.8; for (i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 360; pos[i * 3 + 1] = -Math.random() * H; pos[i * 3 + 2] = (Math.random() - 0.5) * 220 - 30; }
    var pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pos, 3));
    var specks = new T.Points(pg, new T.PointsMaterial({ color: '#e8dcc6', size: 1.5, transparent: true, opacity: 0.55, sizeAttenuation: true })); sc.add(specks);
    var bubbles = []; for (i = 0; i < 14; i++) { var b = new T.Mesh(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ color: '#bfeee9', transparent: true, opacity: 0 })); b.userData.life = 0; sc.add(b); bubbles.push(b); }
    D3 = { V: V, sub: sub, rings: rings, target: -1, wide: wide };
    var camY = -30, nextB = 0, bi = 0;
    V.start(function (t, dt) {
      var ty = D3.target < 0 ? -30 : -GAP * (D3.target + 1), vy = (ty - sub.position.y) * (1 - Math.exp(-dt * 2.3)), speed = Math.abs(vy) / Math.max(dt, 0.001);
      sub.position.y += vy; sub.position.x = Math.sin(t * 0.6) * 3; sub.position.y += Math.sin(t * 1.7) * 0.03;
      sub.rotation.z += ((vy < -0.02 ? -0.42 : vy > 0.02 ? 0.3 : Math.sin(t * 1.1) * 0.04) - sub.rotation.z) * Math.min(1, dt * 4); sub.rotation.y = 0.35 + Math.sin(t * 0.4) * 0.12;
      prop.rotation.x += dt * (6 + speed * 0.5);
      camY += (sub.position.y - camY) * Math.min(1, dt * 3.2);
      var cy = Math.min(camY, D3.wide ? -30 : -44);                 // stay under the surface
      if (D3.wide) { V.camera.position.set(30, cy + 16, 150); V.camera.lookAt(30, cy - 6, 0); } else { V.camera.position.set(4, cy + 30, 205); V.camera.lookAt(4, cy - 26, 0); }
      for (var k = 0; k < 6; k++) { var on = k === D3.target; rings[k].material.opacity += ((on ? 1 : 0.42) - rings[k].material.opacity) * Math.min(1, dt * 5); var sc2 = on ? 1 + Math.sin(t * 4) * 0.03 : 1; rings[k].scale.set(sc2, sc2, 1); }
      for (k = 0; k < N; k++) { pos[k * 3 + 1] += dt * (2 + (k % 5)); if (pos[k * 3 + 1] > 4) pos[k * 3 + 1] -= H; } pg.attributes.position.needsUpdate = true;
      nextB -= dt * (1 + speed * 0.12); if (nextB < 0) { nextB = 0.5; var nb = bubbles[bi++ % bubbles.length]; nb.position.set(sub.position.x - 14, sub.position.y + 2, (Math.random() - 0.5) * 6); nb.userData.life = 1; nb.scale.setScalar(0.6 + Math.random() * 0.9); }
      bubbles.forEach(function (b2) { if (b2.userData.life > 0) { b2.userData.life -= dt * 0.55; b2.position.y += dt * 26; b2.position.x += Math.sin(t * 5 + b2.position.y) * dt * 4; b2.material.opacity = Math.max(0, b2.userData.life) * 0.7; } });
      pearl.scale.setScalar(1 + Math.sin(t * 3) * 0.2);
    });
  }
  function dive(tier) { if (D3) D3.target = tier; }

  /* ----- the game ----- */
  var st = null, tick = null;
  function el(id) { return document.getElementById(id); }
  function view(name) { ['f-intro', 'f-play', 'f-end'].forEach(function (v) { el(v).hidden = v !== name; }); }
  function gauge(active) {
    var ol = el('gauge'); ol.innerHTML = '';
    bank.tiers.forEach(function (name, i) {
      var li = document.createElement('li'); li.className = TIER_CLASS[i] + (i === active ? ' on' : '');
      var b = document.createElement('b'); b.textContent = name; var s = document.createElement('span'); s.textContent = bank.points[i];
      li.appendChild(b); li.appendChild(s); ol.appendChild(li);
    });
    dive(active);
  }
  function pick() {
    var i, tries = 0;
    do { i = Math.floor(Math.random() * bank.q.length); } while (used[i] && ++tries < 50);
    used[i] = 1; return bank.q[i];
  }
  function begin() { st = { round: 0, total: 0, log: [] }; view('f-play'); next(); }
  function next() {
    if (st.round >= ROUNDS) return finish();
    st.q = pick(); st.round++; st.done = false; st.left = TIME;
    el('f-count').textContent = 'Prompt ' + st.round + ' of ' + ROUNDS; el('f-topic').textContent = st.q.c; el('f-total').textContent = st.total + ' points';
    el('f-prompt').textContent = st.q.p; el('f-result').hidden = true; el('f-form').hidden = false;
    var inp = el('f-input'); inp.value = ''; inp.disabled = false; inp.focus({ preventScroll: true });
    gauge(-1); air(1);
    clearInterval(tick); var t0 = performance.now();
    tick = setInterval(function () { st.left = TIME - (performance.now() - t0) / 1000; air(Math.max(0, st.left / TIME)); if (st.left <= 0) answer(null); }, 100);
  }
  function air(f) { var b = el('f-air'); b.style.transform = 'scaleX(' + f + ')'; b.classList.toggle('low', f < 0.25); }
  function answer(text) {
    if (st.done) return; st.done = true; clearInterval(tick);
    var q = st.q, res = text == null ? null : grade(text, q), tier = res ? tierOf(q, res.index) : -1, pts = res ? bank.points[tier] : 0;
    st.total += pts; st.log.push({ p: q.p, said: text, got: res ? q.a[res.index] : null, tier: tier, pts: pts });
    el('f-form').hidden = true; el('f-input').disabled = true;
    var t = el('f-tier'); t.className = 'tier ' + (tier >= 0 ? TIER_CLASS[tier] : 'miss');
    t.textContent = tier >= 0 ? bank.tiers[tier] + ', ' + pts + ' points' : (text == null ? 'Out of air. No points.' : 'Not in the bank. No points.');
    el('f-read').textContent = res && res.fuzzy ? 'Read "' + text.trim() + '" as ' + q.a[res.index] + '.' : (res ? q.a[res.index] : (text ? 'You said "' + text.trim() + '".' : ''));
    el('f-common').textContent = q.a.slice(0, Math.min(3, q.t[0])).join(', '); el('f-krill').textContent = q.a[q.a.length - 1];
    el('f-spread').textContent = q.a.length + ' accepted answers: ' + bank.tiers.map(function (n, i) { return q.t[i] ? q.t[i] + ' ' + n : null; }).filter(Boolean).join(', ') + '.';
    el('f-total').textContent = st.total + ' points'; el('f-next').textContent = st.round >= ROUNDS ? 'See how deep you got' : 'Next prompt';
    el('f-result').hidden = false; gauge(tier); el('f-next').focus({ preventScroll: true });
  }
  function finish() {
    var s = st.total, band = s >= 450 ? 5 : s >= 351 ? 4 : s >= 251 ? 3 : s >= 151 ? 2 : 0;
    el('f-rank').textContent = bank.tiers[band]; el('f-rank').className = 'g-title ' + TIER_CLASS[band];
    el('f-sum').textContent = s + ' points out of 700. That is ' + (s * 10).toLocaleString() + ' metres down.';
    var ol = el('f-recap'); ol.innerHTML = '';
    st.log.forEach(function (r) {
      var li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = r.p; b.textContent = r.tier >= 0 ? r.got + ' · ' + bank.tiers[r.tier] + ' · ' + r.pts : (r.said ? r.said.trim() + ' · no points' : 'No answer');
      b.className = r.tier >= 0 ? TIER_CLASS[r.tier] : 'miss'; li.appendChild(a); li.appendChild(b); ol.appendChild(li);
    });
    gauge(band); view('f-end'); el('f-again').focus({ preventScroll: true });
  }

  function start() {
    var btn = el('f-start');
    load().then(function () { btn.disabled = false; btn.textContent = 'Start a dive'; build3(); gauge(-1); }).catch(function () { btn.textContent = 'Questions could not load. Reload the page.'; });
  }
  document.addEventListener('DOMContentLoaded', function () {
    el('f-start').addEventListener('click', begin); el('f-again').addEventListener('click', begin); el('f-next').addEventListener('click', next);
    el('f-form').addEventListener('submit', function (e) { e.preventDefault(); var v = el('f-input').value; if (v.trim()) answer(v); });
  });
  (window.GAMES = window.GAMES || {}).fathom = { start: start, stop: function () { clearInterval(tick); if (D3) { D3.V.dispose(); D3 = null; } if (st && !el('f-play').hidden) { st = null; view('f-intro'); } } };
  window.__fathom = { load: load, grade: function (text, i) { return grade(text, bank.q[i]); }, features: features, prob: prob, norm: norm, bank: function () { return bank; } };
})();
