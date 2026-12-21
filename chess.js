/* Chess against the bot from my AI-ChessBot repo, ported from Python.
   The bot is unchanged in spirit: it looks three moves deep and counts material, nothing else.
   Row 0 is Black's back rank, as in the original board. */
(function () {
  'use strict';
  var VAL = { p: 1.0, n: 3.0, b: 3.001, r: 5.0, q: 9.0, k: 10000.0 };          // the original piece values
  var GLYPH = { k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F' };
  var NAME = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  var KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  var DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  function col(pc) { return pc === pc.toUpperCase() ? 'w' : 'b'; }
  function fresh() {
    var b = new Array(64).fill(null), back = 'rnbqkbnr', i;
    for (i = 0; i < 8; i++) { b[i] = back[i]; b[8 + i] = 'p'; b[48 + i] = 'P'; b[56 + i] = back[i].toUpperCase(); }
    return { b: b, turn: 'w', castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0 };
  }

  /* Moves that follow how each piece moves, without checking whether the mover's king is left in check. */
  function pseudo(s, c) {
    var out = [], b = s.b, sq, r, f, pc, t, i, d, rr, ff, x;
    function add(from, to, extra) { var m = { from: from, to: to }; if (extra) for (var k in extra) m[k] = extra[k]; out.push(m); }
    for (sq = 0; sq < 64; sq++) {
      pc = b[sq]; if (!pc || col(pc) !== c) continue;
      r = sq >> 3; f = sq & 7; t = pc.toLowerCase();
      if (t === 'p') {
        var dir = c === 'w' ? -1 : 1, home = c === 'w' ? 6 : 1, last = c === 'w' ? 0 : 7; rr = r + dir;
        if (rr >= 0 && rr < 8) {
          if (!b[rr * 8 + f]) { add(sq, rr * 8 + f, rr === last ? { promo: 'q' } : null); if (r === home && !b[(r + 2 * dir) * 8 + f]) add(sq, (r + 2 * dir) * 8 + f, { two: true }); }
          for (i = -1; i <= 1; i += 2) { ff = f + i; if (ff < 0 || ff > 7) continue; x = rr * 8 + ff;
            if (b[x] && col(b[x]) !== c) add(sq, x, rr === last ? { promo: 'q' } : null); else if (x === s.ep) add(sq, x, { ep: true }); }
        }
      } else if (t === 'n' || t === 'k') {
        d = t === 'n' ? KN : KG;
        for (i = 0; i < 8; i++) { rr = r + d[i][0]; ff = f + d[i][1]; if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue; x = rr * 8 + ff; if (!b[x] || col(b[x]) !== c) add(sq, x); }
      } else {
        d = t === 'b' ? DIAG : t === 'r' ? ORTH : DIAG.concat(ORTH);
        for (i = 0; i < d.length; i++) { rr = r + d[i][0]; ff = f + d[i][1];
          while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) { x = rr * 8 + ff; if (!b[x]) add(sq, x); else { if (col(b[x]) !== c) add(sq, x); break; } rr += d[i][0]; ff += d[i][1]; } }
      }
    }
    return out;
  }
  function attacked(s, sq, by) {
    var b = s.b, r = sq >> 3, f = sq & 7, i, rr, ff, x, p, d;
    function is(x, t) { return b[x] && col(b[x]) === by && b[x].toLowerCase() === t; }
    for (i = 0; i < 8; i++) { rr = r + KN[i][0]; ff = f + KN[i][1]; if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && is(rr * 8 + ff, 'n')) return true;
      rr = r + KG[i][0]; ff = f + KG[i][1]; if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && is(rr * 8 + ff, 'k')) return true; }
    rr = r + (by === 'w' ? 1 : -1);
    if (rr >= 0 && rr < 8) { if (f > 0 && is(rr * 8 + f - 1, 'p')) return true; if (f < 7 && is(rr * 8 + f + 1, 'p')) return true; }
    for (i = 0; i < 8; i++) { d = i < 4 ? DIAG[i] : ORTH[i - 4]; rr = r + d[0]; ff = f + d[1];
      while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) { x = rr * 8 + ff; p = b[x];
        if (p) { if (col(p) === by) { p = p.toLowerCase(); if (p === 'q' || p === (i < 4 ? 'b' : 'r')) return true; } break; }
        rr += d[0]; ff += d[1]; } }
    return false;
  }
  function make(s, m) {
    var b = s.b.slice(), pc = b[m.from], c = col(pc), t = pc.toLowerCase(), cs = { K: s.castle.K, Q: s.castle.Q, k: s.castle.k, q: s.castle.q }, cap = !!b[m.to];
    b[m.to] = pc; b[m.from] = null;
    if (m.ep) { b[m.to + (c === 'w' ? 8 : -8)] = null; cap = true; }
    if (m.promo) b[m.to] = c === 'w' ? m.promo.toUpperCase() : m.promo;
    if (m.castle) { if (m.to > m.from) { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = null; } else { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = null; } }
    if (t === 'k') { if (c === 'w') cs.K = cs.Q = false; else cs.k = cs.q = false; }
    [[56, 'Q'], [63, 'K'], [0, 'q'], [7, 'k']].forEach(function (x) { if (m.from === x[0] || m.to === x[0]) cs[x[1]] = false; });
    return { b: b, turn: c === 'w' ? 'b' : 'w', castle: cs, ep: m.two ? (m.from + m.to) / 2 : -1, half: (t === 'p' || cap) ? 0 : s.half + 1 };
  }
  function kingSq(s, c) { return s.b.indexOf(c === 'w' ? 'K' : 'k'); }
  function inCheck(s, c) { var k = kingSq(s, c); return k >= 0 && attacked(s, k, c === 'w' ? 'b' : 'w'); }
  function legal(s) {
    var c = s.turn, foe = c === 'w' ? 'b' : 'w', out = pseudo(s, c).filter(function (m) { return !inCheck(make(s, m), c); });
    var k = c === 'w' ? 60 : 4, b = s.b;
    if (b[k] && b[k].toLowerCase() === 'k' && col(b[k]) === c && !attacked(s, k, foe)) {
      if (s.castle[c === 'w' ? 'K' : 'k'] && !b[k + 1] && !b[k + 2] && b[k + 3] && !attacked(s, k + 1, foe) && !attacked(s, k + 2, foe)) out.push({ from: k, to: k + 2, castle: true });
      if (s.castle[c === 'w' ? 'Q' : 'q'] && !b[k - 1] && !b[k - 2] && !b[k - 3] && b[k - 4] && !attacked(s, k - 1, foe) && !attacked(s, k - 2, foe)) out.push({ from: k, to: k - 2, castle: true });
    }
    return out;
  }

  /* ----- the bot: evaluate_board, minimax and get_best_move from chessengine.py ----- */
  function evaluate(b) { var t = 0, i, p; for (i = 0; i < 64; i++) { p = b[i]; if (p) t += p === p.toUpperCase() ? VAL[p.toLowerCase()] : -VAL[p]; } return t; }
  function minimax(s, depth, alpha, beta, maximizing) {
    if (depth === 0) return evaluate(s.b);
    var moves = pseudo(s, maximizing ? 'w' : 'b'), best = maximizing ? -Infinity : Infinity, i, v;
    for (i = 0; i < moves.length; i++) {
      v = minimax(make(s, moves[i]), depth - 1, alpha, beta, !maximizing);
      if (maximizing) { if (v > best) best = v; if (v > alpha) alpha = v; } else { if (v < best) best = v; if (v < beta) beta = v; }
      if (beta <= alpha) break;
    }
    return best;
  }
  function bestMove(s, depth) {            // Black wants the lowest score; the first of equally good moves wins, as in the original
    var moves = legal(s), best = null, bv = Infinity, i, v;
    for (i = 0; i < moves.length; i++) { v = minimax(make(s, moves[i]), depth - 1, -Infinity, Infinity, true); if (v < bv) { bv = v; best = moves[i]; } }
    return best || moves[0] || null;
  }

  /* ----- board and play ----- */
  var S, hist, sel, targets, lastMove, over, busy, timer, shown = null;
  function el(id) { return document.getElementById(id); }
  function sqName(sq) { return 'abcdefgh'[sq & 7] + (8 - (sq >> 3)); }
  function status(msg) { el('ch-status').textContent = msg; }
  function render() {
    var board = el('ch-board'), sq, pc, btn, chk = inCheck(S, S.turn) ? kingSq(S, S.turn) : -1;
    board.innerHTML = '';
    for (sq = 0; sq < 64; sq++) {
      pc = S.b[sq]; btn = document.createElement('button');
      btn.className = 'sq ' + (((sq >> 3) + (sq & 7)) % 2 ? 'd' : 'l') + (pc ? (col(pc) === 'w' ? ' pw' : ' pb') : '') + (sq === sel ? ' sel' : '') +
        (targets.indexOf(sq) >= 0 ? ' tgt' : '') + (lastMove && (sq === lastMove.from || sq === lastMove.to) ? ' last' : '') + (sq === chk ? ' chk' : '');
      btn.textContent = pc ? GLYPH[pc.toLowerCase()] + '\uFE0E' : '';
      btn.setAttribute('aria-label', sqName(sq) + (pc ? ', ' + (col(pc) === 'w' ? 'white ' : 'black ') + NAME[pc.toLowerCase()] : ', empty') + (targets.indexOf(sq) >= 0 ? ', can move here' : ''));
      btn.dataset.sq = sq; board.appendChild(btn);
    }
    el('ch-undo').disabled = busy || hist.length < 2;
    sync3(lastMove !== shown ? lastMove : null); shown = lastMove;
  }
  function finished() {
    var moves = legal(S);
    if (!moves.length) { over = true; status(inCheck(S, S.turn) ? (S.turn === 'b' ? 'Checkmate. You beat my bot.' : 'Checkmate. The bot got you.') : 'Stalemate. A draw.'); return true; }
    if (S.half >= 100 || S.b.filter(Boolean).length === 2) { over = true; status('A draw.'); return true; }
    return false;
  }
  function play(m) {
    hist.push(S); S = make(S, m); lastMove = m; sel = -1; targets = [];
    if (finished()) { render(); return; }
    if (S.turn === 'b') {
      busy = true; status('The bot is thinking.'); render();
      timer = setTimeout(function () {
        var bm = bestMove(S, 3); busy = false;
        if (!bm) { finished(); render(); return; }
        hist.push(S); S = make(S, bm); lastMove = bm;
        if (!finished()) status(inCheck(S, 'w') ? 'Check. Your move.' : 'Your move. The bot played ' + sqName(bm.from) + ' to ' + sqName(bm.to) + '.');
        render();
      }, 320);
    } else { status('Your move.'); render(); }
  }
  function click(sq) {
    if (over || busy || S.turn !== 'w') return;
    var pc = S.b[sq], moves;
    if (sel >= 0 && targets.indexOf(sq) >= 0) { moves = legal(S).filter(function (m) { return m.from === sel && m.to === sq; }); if (moves.length) { play(moves[0]); return; } }
    if (pc && col(pc) === 'w') { sel = sq; targets = legal(S).filter(function (m) { return m.from === sq; }).map(function (m) { return m.to; }); }
    else { sel = -1; targets = []; }
    render();
    var again = flat && el('ch-board').querySelector('[data-sq="' + sq + '"]'); if (again) again.focus({ preventScroll: true });
  }
  function newGame() { clearTimeout(timer); S = fresh(); hist = []; sel = -1; targets = []; lastMove = null; over = false; busy = false; status('You are White. Your move.'); render(); }
  function undo() { if (busy || hist.length < 2) return; hist.pop(); S = hist.pop(); over = false; sel = -1; targets = []; lastMove = null; status('Taken back. Your move.'); render(); }
  /* ----- the 3D board ----- */
  var K3 = window.K3, V3 = null, B3 = null, flat = false;
  var PROFILE = {
    p: [[0, 0], [.3, 0], [.3, .06], [.2, .12], [.12, .3], [.17, .36], [.1, .42], [0, .42]],
    r: [[0, 0], [.33, 0], [.33, .08], [.22, .14], [.2, .5], [.27, .56], [.27, .72], [.19, .72], [.19, .64], [0, .64]],
    b: [[0, 0], [.33, 0], [.33, .08], [.2, .14], [.12, .5], [.18, .56], [.1, .62], [.15, .72], [.08, .9], [0, .94]],
    q: [[0, 0], [.36, 0], [.36, .08], [.22, .16], [.13, .62], [.2, .7], [.12, .76], [.22, .94], [.14, .96], [0, .9]],
    k: [[0, 0], [.36, 0], [.36, .08], [.23, .16], [.14, .68], [.21, .76], [.13, .82], [.2, 1.0], [0, 1.0]],
    n: [[0, 0], [.33, 0], [.33, .08], [.2, .14], [.17, .3], [0, .3]]
  };
  function pieceMesh(t, white) {
    var T = V3.T, m = B3.mats[white ? 'w' : 'b'], g = new T.Group(), add = function (geo, x, y, z) { var p = K3.mesh(geo, m); p.position.set(x || 0, y || 0, z || 0); g.add(p); return p; };
    if (!B3.lathe[t]) B3.lathe[t] = new T.LatheGeometry(PROFILE[t].map(function (p) { return new T.Vector2(p[0], p[1]); }), 28);
    add(B3.lathe[t]);
    if (t === 'p') add(new T.SphereGeometry(.15, 20, 14), 0, .55);
    if (t === 'b') add(new T.SphereGeometry(.055, 12, 10), 0, .97);
    if (t === 'q') add(new T.SphereGeometry(.07, 12, 10), 0, 1.0);
    if (t === 'k') { add(new T.BoxGeometry(.07, .24, .07), 0, 1.12); add(new T.BoxGeometry(.2, .07, .07), 0, 1.14); }
    if (t === 'n') {                                   // the knight is a horse's head cut from a flat outline and given thickness
      if (!B3.horse) {
        var sh = new T.Shape(), pts = [[-.2, .26], [-.23, .44], [-.12, .62], [-.02, .8], [.02, .98], [.09, .88], [.15, .96], [.17, .82], [.3, .62], [.36, .5], [.3, .42], [.14, .5], [.05, .5], [.17, .26]];
        sh.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(function (p) { sh.lineTo(p[0], p[1]); }); sh.closePath();
        B3.horse = new T.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: true, bevelThickness: .04, bevelSize: .035, bevelSegments: 3 }); B3.horse.translate(-.04, 0, -.1);
      }
      var head = add(B3.horse); head.rotation.y = white ? 0.5 : Math.PI - 0.5;               // turned a little so the profile reads from either side of the board
    }
    return g;
  }
  function build3() {
    V3 = K3.create(el('ch-3d'), { ratio: 0.82, fov: 34, shadow: 7, light: [-0.45, 1, 0.5], near: 0.1, far: 120, touch: 'pan-y', label: 'The chess board in 3D. You play White, nearest you. Use Flat board for a keyboard-friendly view.' });
    var T = V3.T, sc = V3.scene, sq;
    B3 = { sq: [], lathe: {}, mats: { w: K3.mat('#f3ead8', { roughness: 0.45 }), b: K3.mat('#22201d', { roughness: 0.4, metalness: 0.2 }) }, pieces: new T.Group(), marks: new T.Group(), anim: null };
    var base = K3.mesh(new T.BoxGeometry(9, .5, 9), K3.mat('#2a2620')); base.position.y = -.31; sc.add(base);
    var lt = K3.mat('#b9ac93'), dk = K3.mat('#6a6253'), geo = new T.BoxGeometry(1, .12, 1);
    for (sq = 0; sq < 64; sq++) { var m = K3.mesh(geo, ((sq >> 3) + (sq & 7)) % 2 ? dk : lt); m.castShadow = false; m.position.set((sq & 7) - 3.5, 0, (sq >> 3) - 3.5); m.userData.sq = sq; sc.add(m); B3.sq.push(m); }
    sc.add(B3.pieces); sc.add(B3.marks);
    K3.orbit(V3, { radius: 14.6, pol: 0.72, az: 0, zoom: false, target: [0, 0, .25], minPol: 0.25, maxPol: 1.2, onTap: function (e) {
      var h = V3.hit(e, B3.sq.concat(B3.pieces.children)); if (!h) return; var o = h.object; while (o && o.userData.sq == null) o = o.parent; if (o) click(o.userData.sq);
    } });
    V3.start(function () {
      var a = B3.anim; if (!a) return; var k = Math.min(1, (performance.now() - a.t0) / 240), e = k * k * (3 - 2 * k);
      a.obj.position.set(a.from[0] + (a.to[0] - a.from[0]) * e, .06 + Math.sin(Math.PI * k) * .5, a.from[1] + (a.to[1] - a.from[1]) * e); if (k >= 1) B3.anim = null;
    });
  }
  function sync3(moved) {
    if (!V3) return; var T = V3.T, sq, pc, chk = inCheck(S, S.turn) ? kingSq(S, S.turn) : -1;
    while (B3.pieces.children.length) B3.pieces.remove(B3.pieces.children[0]); while (B3.marks.children.length) B3.marks.remove(B3.marks.children[0]);
    function tile(sq, color, op) { var m = new T.Mesh(new T.BoxGeometry(.98, .012, .98), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: op })); m.position.set((sq & 7) - 3.5, .068, (sq >> 3) - 3.5); B3.marks.add(m); }
    if (lastMove) { tile(lastMove.from, '#3cc0b2', .3); tile(lastMove.to, '#3cc0b2', .3); }
    if (chk >= 0) tile(chk, '#e0523a', .6); if (sel >= 0) tile(sel, '#3cc0b2', .62);
    targets.forEach(function (t) { var cap = !!S.b[t], m = new T.Mesh(cap ? new T.TorusGeometry(.42, .04, 8, 32) : new T.CylinderGeometry(.15, .15, .03, 24), new T.MeshBasicMaterial({ color: '#3cc0b2' })); if (cap) m.rotation.x = Math.PI / 2; m.position.set((t & 7) - 3.5, .09, (t >> 3) - 3.5); B3.marks.add(m); });
    for (sq = 0; sq < 64; sq++) { pc = S.b[sq]; if (!pc) continue; var g = pieceMesh(pc.toLowerCase(), col(pc) === 'w'); g.position.set((sq & 7) - 3.5, .06, (sq >> 3) - 3.5); g.userData.sq = sq; B3.pieces.add(g);
      if (moved && moved.to === sq) B3.anim = { obj: g, from: [(moved.from & 7) - 3.5, (moved.from >> 3) - 3.5], to: [(sq & 7) - 3.5, (sq >> 3) - 3.5], t0: performance.now() }; }
  }
  function setView() { el('ch-3d').hidden = flat; el('ch-board').hidden = !flat; el('ch-view').textContent = flat ? '3D board' : 'Flat board'; }

  var wired = false;
  function start() {
    if (!wired) { wired = true;
      el('ch-board').addEventListener('click', function (e) { var b = e.target.closest('[data-sq]'); if (b) click(+b.dataset.sq); });
      el('ch-new').addEventListener('click', newGame); el('ch-undo').addEventListener('click', undo);
      el('ch-view').addEventListener('click', function () { flat = !flat; setView(); });
      try { build3(); } catch (err) { flat = true; el('ch-view').hidden = true; }      // no WebGL: fall back to the flat board
      setView(); }
    if (!S) newGame();
  }
  (window.GAMES = window.GAMES || {}).chess = { start: start, stop: function () {} };
  function screen(sq) { var T = V3.T, v = new T.Vector3((sq & 7) - 3.5, 0.1, (sq >> 3) - 3.5).project(V3.camera), r = V3.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }
  window.__chess = { fresh: fresh, legal: legal, make: make, bestMove: bestMove, inCheck: inCheck, screen: screen, board: function () { return S.b.slice(); },
    perft: function perft(s, d) { if (!d) return 1; var n = 0; legal(s).forEach(function (m) { n += perft(make(s, m), d - 1); }); return n; } };
})();
