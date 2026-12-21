/* Pickleball in 3D: one paddle each, first to five. The rally is worked out on a flat court and drawn with depth. */
(function () {
  'use strict';
  var U = window.U, $ = U.$, C = U.C, K3 = window.K3, view = null, cleanup = null, W = 720, H = 520;
  function start() {
    var score = $('#score'), serve = $('#serve'), T, M = {};
    var you = 0, bot = 0, live = false, px = W / 2, bx = W / 2, ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 }, PW = W * 0.2, keys = {}, lastPx = W / 2, lastBx = W / 2;
    view = K3.create($('#court-holder'), { ratio: 0.68, fov: 40, shadow: 460, light: [-0.4, 1, 0.35], label: 'A pickleball court in 3D. Move your paddle to return the ball.' });
    T = view.T; var sc = view.scene;
    var floor = K3.mesh(new T.CircleGeometry(1600, 48), K3.mat('#10211d', { roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1; floor.castShadow = false; sc.add(floor);
    sc.fog = new T.Fog(0x0d0d0d, 800, 1700);
    var court = K3.mesh(new T.BoxGeometry(W, 2, H), K3.mat('#1f5e56', { roughness: 0.9 })); court.castShadow = false; sc.add(court);
    var kitchen = K3.mesh(new T.BoxGeometry(W, 2.2, H * 0.28), K3.mat('#2b7d73', { roughness: 0.9 })); kitchen.castShadow = false; sc.add(kitchen);
    function stripe(w, d, x, z) { var m = new T.Mesh(new T.BoxGeometry(w, 0.6, d), new T.MeshBasicMaterial({ color: '#e8dcc6' })); m.position.set(x, 1.5, z); sc.add(m); }
    stripe(W, 4, 0, -H / 2); stripe(W, 4, 0, H / 2); stripe(4, H, -W / 2, 0); stripe(4, H, W / 2, 0); stripe(W, 3, 0, -H * 0.14); stripe(W, 3, 0, H * 0.14);
    stripe(3, H * 0.36, 0, -H * 0.32); stripe(3, H * 0.36, 0, H * 0.32);
    var c = document.createElement('canvas'); c.width = 256; c.height = 32; var g = c.getContext('2d'); g.strokeStyle = 'rgba(232,220,198,.75)'; g.lineWidth = 1;
    for (var i = 0; i <= 256; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 32); g.stroke(); } for (i = 0; i <= 32; i += 8) { g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    var tex = new T.CanvasTexture(c); tex.wrapS = T.RepeatWrapping; tex.repeat.set(3, 1);
    var net = new T.Mesh(new T.PlaneGeometry(W + 30, 34), new T.MeshBasicMaterial({ map: tex, transparent: true, side: T.DoubleSide })); net.position.set(0, 18, 0); sc.add(net);
    var tape = K3.mesh(new T.BoxGeometry(W + 30, 3, 2), K3.mat('#e8dcc6')); tape.position.set(0, 36, 0); sc.add(tape);
    [-1, 1].forEach(function (s) { var post = K3.mesh(new T.CylinderGeometry(3, 3, 40, 10), K3.mat(C.dim)); post.position.set(s * (W / 2 + 15), 20, 0); sc.add(post); });
    /* a player with a paddle in the right hand; the faint strip on the court is how far they can reach */
    function player(color, accent, z, face) {
      var p = K3.person(color, accent, 74), pad = new T.Group();
      var blade = K3.mesh(new T.CylinderGeometry(9, 9, 1.6, 24), K3.mat(accent, { roughness: 0.4 })); blade.rotation.x = Math.PI / 2; blade.scale.set(1, 1, 1.25); blade.position.y = -12; pad.add(blade);
      var grip = K3.mesh(new T.CylinderGeometry(1.5, 1.5, 9, 8), K3.mat('#2a2824')); grip.position.y = -1; pad.add(grip);
      pad.position.y = -24; p.armR.add(pad);
      var reach = new T.Mesh(new T.BoxGeometry(PW, 0.5, 5), new T.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.4 })); reach.position.set(0, 1.6, 0); p.add(reach);
      p.position.z = z; p.rotation.y = face; sc.add(p); return p;
    }
    M.you = player('#e8dcc6', '#3cc0b2', H / 2 - 20, Math.PI); M.bot = player('#b3a48c', '#d8b56a', -H / 2 + 20, 0);
    M.ball = K3.mesh(new T.SphereGeometry(8, 24, 16), K3.mat('#f0d26a', { roughness: 0.5 })); sc.add(M.ball);
    view.camera.position.set(0, 430, 560); view.camera.lookAt(0, 0, 44);

    function label(msg) { score.textContent = msg || 'You ' + you + ', bot ' + bot; }
    function go() { if (you >= 5 || bot >= 5) { you = 0; bot = 0; } live = true; ball.x = W / 2; ball.y = H / 2; ball.vx = (Math.random() - 0.5) * W * 0.5; ball.vy = H * 0.55; label(); serve.textContent = 'Serve'; }
    function point(toYou) { live = false; if (toYou) you++; else bot++; if (you >= 5) label('You win, ' + you + ' to ' + bot); else if (bot >= 5) label('The bot wins, ' + bot + ' to ' + you); else label(); if (you >= 5 || bot >= 5) serve.textContent = 'Play again'; }
    function step(t, dt) {
      if (keys.ArrowLeft) px -= W * 1.1 * dt; if (keys.ArrowRight) px += W * 1.1 * dt;
      px = Math.max(PW / 2, Math.min(W - PW / 2, px));
      if (live) {
        var want = ball.vy < 0 ? ball.x : W / 2, mv = W * 0.62 * dt;
        bx += Math.max(-mv, Math.min(mv, want - bx));
        ball.x += ball.vx * dt; ball.y += ball.vy * dt;
        if (ball.x < 6 || ball.x > W - 6) { ball.vx *= -1; ball.x = Math.max(6, Math.min(W - 6, ball.x)); }
        if (ball.vy > 0 && ball.y > H - 30 && ball.y < H - 14 && Math.abs(ball.x - px) < PW / 2 + 6) { ball.vy = -Math.abs(ball.vy) * 1.04; ball.vx += (ball.x - px) * 5; M.you.swing(); }
        if (ball.vy < 0 && ball.y < 30 && ball.y > 14 && Math.abs(ball.x - bx) < PW / 2 + 6) { ball.vy = Math.abs(ball.vy) * 1.04; ball.vx += (ball.x - bx) * 5; M.bot.swing(); }
        if (ball.y > H + 10) point(false); else if (ball.y < -10) point(true);
      }
      var f = Math.max(0, Math.min(1, (ball.y - 20) / (H - 40)));                  // 0 at the bot's paddle, 1 at yours
      M.ball.position.set(ball.x - W / 2, 12 + 62 * Math.sin(Math.PI * f), ball.y - H / 2);   // the arc clears the net in the middle
      M.you.step(t, Math.min(1, Math.abs(px - lastPx) / Math.max(dt, 0.001) / 260), dt); M.bot.step(t, Math.min(1, Math.abs(bx - lastBx) / Math.max(dt, 0.001) / 260), dt);
      M.you.position.x = px - W / 2; M.bot.position.x = bx - W / 2; lastPx = px; lastBx = bx;
    }
    function move(e) { var p = view.ground(e); if (p) px = p.x + W / 2; }
    function kd(e) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { keys[e.key] = true; e.preventDefault(); } }
    function ku(e) { keys[e.key] = false; }
    view.canvas.addEventListener('pointermove', move); view.canvas.addEventListener('pointerdown', move);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    serve.onclick = go; label();
    view.start(step);
    cleanup = function () { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); view.dispose(); view = null; };
  }
  (window.GAMES = window.GAMES || {}).pickleball = { start: start, stop: function () { if (cleanup) cleanup(); cleanup = null; } };
})();
