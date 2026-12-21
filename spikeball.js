/* Spikeball against a bot, in 3D. The rules run in a flat world with a height for the ball; three.js draws it. */
(function () {
  'use strict';
  var U = window.U, $ = U.$, C = U.C;
  var K3 = window.K3, W = 900, H = 620, K = 1, stopLoop = null, unbind = null, S = null;
  var WIN = 7;

  function reset(keepScore) {
    K = 1;
    var prev = S || {};
    S = {
      net: { x: W / 2, y: H / 2, r: 46 * K },
      you: { x: W / 2, y: H / 2 + 185 * K, vx: 0, vy: 0, r: 15 * K, speed: 320 * K },
      bot: { x: W / 2, y: H / 2 - 185 * K, vx: 0, vy: 0, r: 15 * K, speed: 265 * K },
      ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
      rally: 0, phase: 'serve', server: prev.nextServer || 'you', hitter: null, receiver: null, sinceBounce: 0, wait: 0, botDelay: 0,
      score: keepScore ? prev.score : { you: 0, bot: 0 }, rings: [], trail: [], target: null, keys: {}, pointer: null, over: false, auto: prev.auto || false
    };
    hold();
  }
  function hold() { var p = S[S.server], b = S.ball; b.x = p.x; b.y = p.y; b.z = 40 * K; b.vx = b.vy = b.vz = 0; S.phase = 'serve'; S.wait = S.server === 'bot' ? 0.9 : 0; label(); }
  function other(w) { return w === 'you' ? 'bot' : 'you'; }
  function label(msg) {
    $('#sp-score').textContent = 'You ' + S.score.you + ', bot ' + S.score.bot;
    $('#sp-msg').textContent = msg || (S.over ? '' : S.phase === 'serve' ? (S.server === 'you' ? 'Your serve.' : 'Bot is serving.') : '');
    var b = $('#sp-serve'); b.textContent = S.over ? 'Play again' : 'Serve'; b.disabled = !S.over && !(S.phase === 'serve' && S.server === 'you');
  }
  var G = function () { return 1500 * K; };

  /* Send the ball from a player toward the net. `aim` is a unit-ish vector that nudges where on the net it lands. */
  function hit(who, aim) {
    var p = S[who], n = S.net, b = S.ball, d = Math.hypot(n.x - p.x, n.y - p.y) || 1;
    var wobble = d * (who === 'bot' ? 0.075 : 0.03), ang = Math.random() * 6.283, err = Math.random() * wobble;
    var tx = n.x + aim[0] * n.r * 0.55 + Math.cos(ang) * err, ty = n.y + aim[1] * n.r * 0.55 + Math.sin(ang) * err;
    var tf = Math.max(0.36, Math.min(0.62, d / (520 * K)));
    b.x = p.x; b.y = p.y; b.z = Math.max(b.z, 30 * K);
    b.vx = (tx - p.x) / tf; b.vy = (ty - p.y) / tf; b.vz = (0.5 * G() * tf * tf - b.z) / tf;
    S.rally = S.phase === 'serve' ? 0 : S.rally + 1; S.phase = 'toNet'; S.hitter = who; S.receiver = other(who); S.aim = aim; S.from = { x: p.x, y: p.y };
    S.rings.push({ x: p.x, y: p.y, t: 0, c: who === 'you' ? C.beige : C.dim });
    if (M && M[who]) M[who].swing();
    label(' ');
  }
  function point(to, why) {
    S.score[to]++; S.phase = 'point'; S.wait = 1.25; S.nextServer = to; S.server = to;
    if (S.score[to] >= WIN) { S.over = true; label(to === 'you' ? 'You win, ' + S.score.you + ' to ' + S.score.bot + '.' : 'The bot wins, ' + S.score.bot + ' to ' + S.score.you + '.'); }
    else label(why);
  }
  function landing() {           // where and when the ball next reaches the ground
    var b = S.ball, gg = G(), t = (b.vz + Math.sqrt(Math.max(0, b.vz * b.vz + 2 * gg * b.z))) / gg;
    return { x: b.x + b.vx * t, y: b.y + b.vy * t, t: t };
  }
  function steer(p, tx, ty, dt, slowAt) {
    var dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 1) { p.vx = p.vy = 0; return; }
    var sp = Math.min(p.speed, d / Math.max(dt, 0.001), slowAt ? p.speed * Math.min(1, d / slowAt + 0.25) : p.speed);
    p.vx = dx / d * sp; p.vy = dy / d * sp; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  function keepOut(p) {
    var n = S.net, dx = p.x - n.x, dy = p.y - n.y, d = Math.hypot(dx, dy) || 1, min = n.r + p.r + 8 * K;
    if (d < min) { p.x = n.x + dx / d * min; p.y = n.y + dy / d * min; }
    p.x = Math.max(p.r, Math.min(W - p.r, p.x)); p.y = Math.max(p.r, Math.min(H - p.r, p.y));
  }
  function botBrain(who, dt, human) {
    var p = S[who], foe = S[other(who)], n = S.net;
    if (S.phase === 'offNet' && S.receiver === who) {
      if (S.botDelay > 0) { S.botDelay -= dt; return; }
      var l = landing(), lead = Math.max(0, l.t - 0.1), b = S.ball; steer(p, b.x + b.vx * lead, b.y + b.vy * lead, dt);
    } else if (S.phase !== 'serve' || S.server !== who) {
      var dx = n.x - foe.x, dy = n.y - foe.y, d = Math.hypot(dx, dy) || 1;   // wait opposite the other player
      steer(p, n.x + dx / d * 165 * K, n.y + dy / d * 165 * K, dt, 60 * K);
    } else { p.vx = p.vy = 0; }
  }
  function botAim(who) {
    var p = S[who], n = S.net, dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy) || 1, side = Math.random() < 0.5 ? -1 : 1, amt = 0.3 + Math.random() * 0.75;
    return [-dy / d * side * amt, dx / d * side * amt];
  }

  function update(dt) {
    var b = S.ball, n = S.net, you = S.you, bot = S.bot;
    S.rings.forEach(function (r) { r.t += dt; }); S.rings = S.rings.filter(function (r) { return r.t < 0.5; });
    if (S.over) return;
    // you
    if (S.auto) botBrain('you', dt, true);
    else {
      var kx = (S.keys.d || S.keys.ArrowRight ? 1 : 0) - (S.keys.a || S.keys.ArrowLeft ? 1 : 0), ky = (S.keys.s || S.keys.ArrowDown ? 1 : 0) - (S.keys.w || S.keys.ArrowUp ? 1 : 0);
      if (kx || ky) { var kl = Math.hypot(kx, ky); you.vx = kx / kl * you.speed; you.vy = ky / kl * you.speed; you.x += you.vx * dt; you.y += you.vy * dt; S.pointer = null; }
      else if (S.pointer) steer(you, S.pointer.x, S.pointer.y, dt);
      else you.vx = you.vy = 0;
    }
    botBrain('bot', dt, false);
    keepOut(you); keepOut(bot);

    if (S.phase === 'serve') {
      var sv = S[S.server]; b.x = sv.x; b.y = sv.y; b.z = 40 * K;
      if (S.server === 'bot' || S.auto) { S.wait -= dt; if (S.wait <= 0) hit(S.server, S.server === 'bot' ? botAim('bot') : botAim('you')); }
      return;
    }
    if (S.phase === 'point') { S.wait -= dt; if (S.wait <= 0) { S.you.x = W / 2; S.you.y = H / 2 + 185 * K; S.bot.x = W / 2; S.bot.y = H / 2 - 185 * K; S.pointer = null; hold(); } return; }

    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vz -= G() * dt; S.sinceBounce += dt;
    S.trail.push([b.x, b.y, b.z]); if (S.trail.length > 9) S.trail.shift();

    if (S.phase === 'offNet') {
      var r = S[S.receiver], reach = r.r + 24 * K;
      if (S.sinceBounce > 0.3 && b.z < 78 * K && Math.hypot(r.x - b.x, r.y - b.y) < reach) {
        var sp = Math.hypot(r.vx, r.vy), aim = S.receiver === 'bot' || S.auto ? botAim(S.receiver) : (sp > 30 * K ? [r.vx / sp, r.vy / sp] : [0, 0]);
        r.x = b.x * 0.4 + r.x * 0.6; r.y = b.y * 0.4 + r.y * 0.6; hit(S.receiver, aim); return;
      }
    }
    if (b.z <= 0) {
      b.z = 0;
      var dn = Math.hypot(b.x - n.x, b.y - n.y);
      if (S.phase === 'toNet' && dn <= n.r) {
        var dx = b.x - S.from.x, dy = b.y - S.from.y, dl = Math.hypot(dx, dy) || 1, ex = (b.x - n.x) / n.r, ey = (b.y - n.y) / n.r;
        var vx = dx / dl + ex * 0.9 + S.aim[0] * 0.85, vy = dy / dl + ey * 0.9 + S.aim[1] * 0.85, vl = Math.hypot(vx, vy) || 1, speed = (205 + 60 * Math.hypot(ex, ey)) * K * Math.min(1.36, 1 + 0.04 * S.rally);   // rallies speed up until someone cracks
        b.vx = vx / vl * speed; b.vy = vy / vl * speed; b.vz = 640 * K; S.phase = 'offNet'; S.sinceBounce = 0; S.botDelay = 0.2; S.trail = [];
        S.rings.push({ x: b.x, y: b.y, t: 0, c: C.teal });
      } else if (S.phase === 'toNet') {
        point(S.receiver, S.hitter === 'you' ? 'You missed the net.' : 'The bot missed the net.');
      } else {
        point(S.hitter, S.receiver === 'you' ? 'It landed. Point to the bot.' : 'The bot could not reach it.');
      }
    }
  }

  /* ----- the 3D court: the rules above work in a flat 900 by 620 world, and height is the ball's z ----- */
  var view = null, M = null;
  function build() {
    view = K3.create($('#spike-holder'), { ratio: 0.66, fov: 38, shadow: 520, light: [-0.45, 1, 0.3], label: 'A Spikeball court in 3D. Reach the ball before it lands and you hit it back onto the net.' });
    var T = view.T, sc = view.scene, n = S.net; M = {};
    var tc = document.createElement('canvas'); tc.width = tc.height = 512; var tg = tc.getContext('2d');             // mown turf: soft stripes and a little grain
    for (var q = 0; q < 8; q++) { tg.fillStyle = q % 2 ? '#14261f' : '#172b23'; tg.fillRect(q * 64, 0, 64, 512); }
    for (q = 0; q < 5000; q++) { tg.fillStyle = 'rgba(' + (q % 2 ? '255,255,255' : '0,0,0') + ',.035)'; tg.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    var turf = new T.CanvasTexture(tc); turf.wrapS = turf.wrapT = T.RepeatWrapping; turf.repeat.set(5, 5);
    var ground = K3.mesh(new T.CircleGeometry(1500, 64), new T.MeshStandardMaterial({ map: turf, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.castShadow = false; sc.add(ground);
    sc.fog = new T.Fog(0x0d0d0d, 900, 1900);
    var line = new T.Mesh(new T.RingGeometry(173, 176, 96), new T.MeshBasicMaterial({ color: '#e8dcc6', transparent: true, opacity: 0.28, side: T.DoubleSide })); line.rotation.x = -Math.PI / 2; line.position.y = 0.4; sc.add(line);
    var rim = K3.mesh(new T.TorusGeometry(n.r, 2.8, 12, 64), K3.mat(C.teal, { roughness: 0.4 })); rim.rotation.x = Math.PI / 2; rim.position.y = 20; sc.add(rim);
    var c = document.createElement('canvas'); c.width = c.height = 256; var g = c.getContext('2d'); g.fillStyle = '#0c0c0b'; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(232,220,198,.38)'; g.lineWidth = 1.5;
    for (var i = 0; i <= 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    var net = new T.Mesh(new T.CircleGeometry(n.r - 1, 48), new T.MeshStandardMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: 0.92, side: T.DoubleSide, roughness: 0.9 })); net.rotation.x = -Math.PI / 2; net.position.y = 19; net.receiveShadow = true; sc.add(net);
    for (i = 0; i < 5; i++) { var a = i / 5 * 6.283 + 0.3, leg = K3.mesh(new T.CylinderGeometry(1.8, 1.8, 20, 8), K3.mat(C.dim)); leg.position.set(Math.cos(a) * n.r, 10, Math.sin(a) * n.r); sc.add(leg); }
    M.ball = K3.mesh(new T.SphereGeometry(9, 28, 18), K3.mat('#f0d26a', { roughness: 0.45 })); sc.add(M.ball);
    M.you = K3.person('#e8dcc6', '#3cc0b2', 64); M.bot = K3.person('#b3a48c', '#57514a', 64); sc.add(M.you); sc.add(M.bot);
    M.mark = new T.Mesh(new T.RingGeometry(10, 13, 40), new T.MeshBasicMaterial({ color: C.teal, side: T.DoubleSide, transparent: true })); M.mark.rotation.x = -Math.PI / 2; M.mark.position.y = 0.6; sc.add(M.mark);
    M.reach = new T.Mesh(new T.RingGeometry(37, 39.5, 48), new T.MeshBasicMaterial({ color: C.beige, side: T.DoubleSide, transparent: true, opacity: 0.4 })); M.reach.rotation.x = -Math.PI / 2; M.reach.position.y = 0.5; sc.add(M.reach);
    M.rings = []; for (i = 0; i < 6; i++) { var r = new T.Mesh(new T.RingGeometry(0.9, 1, 40), new T.MeshBasicMaterial({ color: C.teal, side: T.DoubleSide, transparent: true })); r.rotation.x = -Math.PI / 2; r.visible = false; sc.add(r); M.rings.push(r); }
    view.camera.position.set(0, 430, 560); view.camera.lookAt(0, 8, 34);
  }
  function wx(x) { return x - W / 2; } function wz(y) { return y - H / 2; }
  function draw(t) {
    var b = S.ball, i; t = t || 0;
    M.ball.position.set(wx(b.x), 9 + b.z * 0.9, wz(b.y)); M.ball.rotation.x += 0.2; M.ball.rotation.z += 0.13;
    ['you', 'bot'].forEach(function (k) {
      var p = S[k], m = M[k], sp = Math.hypot(p.vx, p.vy);
      m.position.x = wx(p.x); m.position.z = wz(p.y);
      var want = sp > 20 ? Math.atan2(p.vx, p.vy) : Math.atan2(S.net.x - p.x, S.net.y - p.y), turn = Math.atan2(Math.sin(want - m.rotation.y), Math.cos(want - m.rotation.y));
      m.rotation.y += turn * 0.25; m.step(t, Math.min(1, sp / 160), 0.016);
    });
    var show = S.phase === 'offNet';
    M.mark.visible = show; M.reach.visible = show;
    if (show) { var l = landing(), r = S[S.receiver]; M.mark.position.x = wx(l.x); M.mark.position.z = wz(l.y); M.mark.material.color.set(S.receiver === 'you' ? C.teal : '#5d564a'); M.reach.position.x = wx(r.x); M.reach.position.z = wz(r.y); M.reach.material.color.set(S.receiver === 'you' ? C.beige : '#8d8474'); }
    for (i = 0; i < M.rings.length; i++) {
      var rg = S.rings[i], mm = M.rings[i]; mm.visible = !!rg; if (!rg) continue;
      var k2 = 10 + rg.t * 80; mm.scale.set(k2, k2, 1); mm.position.set(wx(rg.x), rg.c === C.teal ? 20.5 : 0.7, wz(rg.y)); mm.material.opacity = 1 - rg.t / 0.5; mm.material.color.set(rg.c);
    }
  }

  function serve() { if (S.over) { S.over = false; S.nextServer = 'you'; S.score = { you: 0, bot: 0 }; reset(true); return; } if (S.phase === 'serve' && S.server === 'you') hit('you', [0, 0]); }
  function start() {
    W = 900; H = 620; S = null; reset(false); build();
    var cv = view.canvas;
    function pos(e) { var p = view.ground(e); return p ? { x: Math.max(0, Math.min(W, p.x + W / 2)), y: Math.max(0, Math.min(H, p.z + H / 2)) } : S.pointer; }
    function pm(e) { S.pointer = pos(e); }
    function pd(e) { S.pointer = pos(e); if (S.phase === 'serve' && S.server === 'you' && !S.over) serve(); }
    function kd(e) {
      if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === ' ') { e.preventDefault(); serve(); return; }
      if ('wasd'.indexOf(k) >= 0 || k.indexOf('Arrow') === 0) { S.keys[k] = true; e.preventDefault(); }
    }
    function ku(e) { var k = e.key.length === 1 ? e.key.toLowerCase() : e.key; S.keys[k] = false; }
    cv.addEventListener('pointermove', pm); cv.addEventListener('pointerdown', pd); window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    $('#sp-serve').onclick = serve;
    unbind = function () { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
    view.start(function (t, dt) { update(dt); draw(t); });
    stopLoop = function () { view.dispose(); view = null; };
  }
  (window.GAMES = window.GAMES || {}).spikeball = { start: start, stop: function () { if (stopLoop) stopLoop(); if (unbind) unbind(); stopLoop = unbind = null; } };
  /* For automated checks: run the rules with no drawing. */
  window.__spike = { sim: function (seconds, auto) { S.auto = !!auto; for (var i = 0; i < seconds * 60; i++) update(1 / 60); return { score: S.score, phase: S.phase, over: S.over, ball: [S.ball.x, S.ball.y, S.ball.z] }; }, state: function () { return S; } };
})();
