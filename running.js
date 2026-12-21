/* Running page: a track in 3D with a jointed runner. Numbers come from data.js. */
(function () {
  'use strict';
  var U = window.U, $ = U.$, C = U.C, R = (window.SITE || {}).running || {};
  var cv = $('#track'), stats = $('#runStats');

  [['This week', R.milesThisWeek != null ? R.milesThisWeek + ' mi' : null], ['Last run', R.lastRun], ['Longest this year', R.longestThisYear], ['Marathon', R.marathon]].forEach(function (s) {
    if (s[1] == null || s[1] === '') return;
    var d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = s[0]; dd.textContent = s[1]; d.appendChild(dt); d.appendChild(dd); stats.appendChild(d);
  });
  $('#runNote').textContent = 'Training for a marathon in ' + (R.marathon || '2027') + '.' + (R.updated ? ' Updated ' + R.updated + '.' : '');

  var A = 4.4, B = 2.4, pitch = 0.46, dist = 13, g, W, H, LW;
  var lapSeconds = Math.max(4, (R.paceSecondsPerMile || 540) / 60);    // a 9:00 mile laps in 9 seconds
  var week = R.week || [], maxW = Math.max.apply(null, week.concat([1])), anyWeek = week.some(function (v) { return v > 0; });

  function size() { var f = U.fit(cv); g = f.g; W = f.w; H = f.h; LW = Math.max(0.8, W / 520); }
  function project(p, yaw) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy;
    var cp = Math.cos(pitch), sp = Math.sin(pitch), y2 = p[1] * cp - z * sp, z2 = p[1] * sp + z * cp;
    var k = dist / (dist + z2), s = Math.min(W / 10.6, H / 5.4);
    return [W / 2 + x * k * s, H * 0.63 - y2 * k * s, k];
  }
  function seg(a, b, yaw, color, width) {
    var p = project(a, yaw), q = project(b, yaw);
    g.strokeStyle = color; g.lineWidth = width * LW * (p[2] + q[2]) / 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
  }
  function ring(scale, yaw, color, width) {
    g.strokeStyle = color; g.lineWidth = width; g.beginPath();
    for (var i = 0; i <= 90; i++) {
      var a = i / 90 * Math.PI * 2, p = project([A * scale * Math.cos(a), 0, B * scale * Math.sin(a)], yaw);
      if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]);
    }
    g.stroke();
  }
  /* A point `along` metres ahead of p, `up` metres above the ground and `out` metres to the side. */
  function off(p, fw, side, along, up, out) { return [p[0] + fw[0] * along + side[0] * out, p[1] + up, p[2] + fw[2] * along + side[2] * out]; }

  function runner(theta, phase, yaw) {
    // theta grows with time, and the tangent below is the direction of growing theta: he faces the way he moves
    var pos = [A * 0.93 * Math.cos(theta), 0, B * 0.93 * Math.sin(theta)];
    var tx = -A * Math.sin(theta), tz = B * Math.cos(theta), tl = Math.hypot(tx, tz);
    var fw = [tx / tl, 0, tz / tl], side = [-fw[2], 0, fw[0]], S = 1.45;
    var hipY = (0.92 + 0.05 * Math.abs(Math.sin(phase))) * S;
    var hip = off(pos, fw, side, 0, hipY, 0), neck = off(pos, fw, side, 0.16 * S, hipY + 0.54 * S, 0);
    function limb(from, len1, a1, len2, a2, col, w1, w2, floor) {
      var mid = [from[0] + fw[0] * Math.sin(a1) * len1, from[1] - Math.cos(a1) * len1, from[2] + fw[2] * Math.sin(a1) * len1];
      var end = [mid[0] + fw[0] * Math.sin(a2) * len2, mid[1] - Math.cos(a2) * len2, mid[2] + fw[2] * Math.sin(a2) * len2];
      if (floor) end[1] = Math.max(0.03, end[1]);
      seg(from, mid, yaw, col, w1); seg(mid, end, yaw, col, w2);
    }
    function leg(ph, sgn, col) {            // thigh swings forward and back; the knee only ever bends backward
      var a = 0.8 * Math.sin(ph), k = 1.15 * Math.max(0, Math.cos(ph)) + 0.1;   // most bent mid-swing, as the leg comes forward
      limb(off(hip, fw, side, 0, 0, 0.11 * S * sgn), 0.46 * S, a, 0.46 * S, a - k, col, 4.6, 4, true);
    }
    function arm(ph, sgn, col) {            // arms swing opposite the legs; the elbow bends forward
      var a = 0.85 * Math.sin(ph);
      limb(off(neck, fw, side, 0, -0.05 * S, 0.18 * S * sgn), 0.3 * S, a, 0.27 * S, a + 1.4, col, 3.6, 3.2, false);
    }
    var sp = project(pos, yaw); g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(sp[0], sp[1], 17 * LW * sp[2], 5.5 * LW * sp[2], 0, 0, 7); g.fill();
    leg(phase + Math.PI, -1, C.dim); arm(phase, -1, C.dim);
    seg(hip, neck, yaw, C.beige, 5.6);
    leg(phase, 1, C.beige); arm(phase + Math.PI, 1, C.beige);
    var head = project(off(neck, fw, side, 0.07 * S, 0.2 * S, 0), yaw);
    g.fillStyle = C.beige; g.beginPath(); g.arc(head[0], head[1], 7.6 * LW * head[2], 0, 7); g.fill();
  }

  function draw(t) {
    g.clearRect(0, 0, W, H);
    var yaw = U.reduce ? 0.5 : 0.5 + t * 0.07;
    ring(1.1, yaw, C.line, 1.4); ring(1.02, yaw, C.line, 1); ring(0.94, yaw, C.dim, 1.3); ring(0.86, yaw, C.line, 1.4);
    seg([A * 0.86, 0, 0], [A * 1.1, 0, 0], yaw, C.teal, 2.2);
    for (var i = 0; anyWeek && i < 7; i++) {
      var x = (i - 3) * 0.66, h = week[i] ? 0.25 + 1.5 * week[i] / maxW : 0.04;
      seg([x, 0, 0], [x, h, 0], yaw, week[i] ? C.teal : C.line, 8);
    }
    runner(U.reduce ? 0.9 : t / lapSeconds * Math.PI * 2, U.reduce ? 0.9 : t * 11, yaw);
  }
  size();
  window.addEventListener('resize', size);
  if (U.reduce) draw(0); else U.loop(draw);
})();
