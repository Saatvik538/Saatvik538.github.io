/* Island: a Catan-style settlement game for one player and three bots.
   Part 1 is the rules engine (no drawing), part 2 the bots, part 3 the board and controls. */
(function () {
  'use strict';
  var RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  var COST = { road: { wood: 1, brick: 1 }, settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 }, city: { wheat: 2, ore: 3 }, dev: { sheep: 1, wheat: 1, ore: 1 } };
  var PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
  var DEVNAME = { knight: 'Knight', road: 'Road building', plenty: 'Year of plenty', monopoly: 'Monopoly', vp: 'Victory point' };
  var SIZE = 60, NAMES = ['You', 'Ada', 'Bo', 'Cy'];

  /* ================================ 1. Rules ================================ */
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function empty() { return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 }; }
  function total(m) { return RES.reduce(function (s, r) { return s + (m[r] || 0); }, 0); }

  function newGame(allBots) {
    var G = { hexes: [], V: [], E: [], players: [], log: [], turn: 0, phase: 'setup', dice: null, robber: -1, lr: -1, la: -1, over: false, winner: -1, turnNo: 0, devPlayed: false, freeRoads: 0 };
    var vkey = {}, ekey = {}, q, r, k;
    function vertex(x, y) { var key = Math.round(x) + ',' + Math.round(y); if (vkey[key] == null) { vkey[key] = G.V.length; G.V.push({ id: G.V.length, x: x, y: y, hexes: [], adj: [], edges: [], owner: -1, city: false, port: null }); } return vkey[key]; }
    for (q = -2; q <= 2; q++) for (r = Math.max(-2, -q - 2); r <= Math.min(2, -q + 2); r++) {
      var cx = SIZE * Math.sqrt(3) * (q + r / 2), cy = SIZE * 1.5 * r, h = { id: G.hexes.length, x: cx, y: cy, v: [], res: null, num: 0 };
      for (k = 0; k < 6; k++) { var a = Math.PI / 180 * (60 * k - 30); h.v.push(vertex(cx + SIZE * Math.cos(a), cy + SIZE * Math.sin(a))); }
      G.hexes.push(h);
    }
    G.hexes.forEach(function (h) {
      for (var k = 0; k < 6; k++) {
        var a = h.v[k], b = h.v[(k + 1) % 6], key = Math.min(a, b) + '-' + Math.max(a, b);
        if (ekey[key] == null) { ekey[key] = G.E.length; G.E.push({ id: G.E.length, a: a, b: b, owner: -1, hexes: [] }); G.V[a].adj.push(b); G.V[b].adj.push(a); G.V[a].edges.push(ekey[key]); G.V[b].edges.push(ekey[key]); }
        G.E[ekey[key]].hexes.push(h.id); if (G.V[a].hexes.indexOf(h.id) < 0) G.V[a].hexes.push(h.id);
      }
    });
    // land and numbers; no 6 next to an 8
    var land = shuffle('wood wood wood wood sheep sheep sheep sheep wheat wheat wheat wheat brick brick brick ore ore ore desert'.split(' '));
    G.hexes.forEach(function (h, i) { h.res = land[i]; if (h.res === 'desert') G.robber = h.id; });
    var nums, ok, tries = 0;
    do {
      nums = shuffle([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]); var n = 0; ok = true;
      G.hexes.forEach(function (h) { h.num = h.res === 'desert' ? 0 : nums[n++]; });
      G.E.forEach(function (e) { if (e.hexes.length === 2) { var x = G.hexes[e.hexes[0]].num, y = G.hexes[e.hexes[1]].num; if ((x === 6 || x === 8) && (y === 6 || y === 8)) ok = false; } });
    } while (!ok && ++tries < 200);
    // nine harbours, evenly spaced round the coast
    var coast = G.E.filter(function (e) { return e.hexes.length === 1; }).sort(function (e, f) {
      function ang(e) { return Math.atan2((G.V[e.a].y + G.V[e.b].y) / 2, (G.V[e.a].x + G.V[e.b].x) / 2); } return ang(e) - ang(f); });
    var kinds = shuffle(['any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'wheat', 'ore']);
    G.ports = [0, 3, 7, 10, 13, 17, 20, 23, 27].map(function (i, n) { var e = coast[i]; G.V[e.a].port = kinds[n]; G.V[e.b].port = kinds[n]; return { edge: e.id, kind: kinds[n] }; });
    G.deck = shuffle([].concat(rep('knight', 14), rep('vp', 5), rep('road', 2), rep('plenty', 2), rep('monopoly', 2)));
    for (var i = 0; i < 4; i++) G.players.push({ id: i, name: NAMES[i], bot: allBots || i > 0, res: empty(), dev: [], knights: 0, roads: 15, setts: 5, cities: 4, vpCards: 0, roadLen: 0 });
    G.setup = { order: [0, 1, 2, 3, 3, 2, 1, 0], i: 0, stage: 'settlement', last: -1 };
    G.turn = 0; return G;
  }
  function rep(x, n) { var a = []; while (n--) a.push(x); return a; }
  function say(G, msg) { G.log.push(msg); if (G.log.length > 60) G.log.shift(); }
  function afford(p, cost) { return RES.every(function (r) { return p.res[r] >= (cost[r] || 0); }); }
  function pay(p, cost) { RES.forEach(function (r) { p.res[r] -= cost[r] || 0; }); }
  function other(e, v) { return e.a === v ? e.b : e.a; }

  function settlementSpots(G, pi, setup) {
    return G.V.filter(function (v) {
      if (v.owner >= 0 || v.adj.some(function (a) { return G.V[a].owner >= 0; })) return false;
      return setup || v.edges.some(function (e) { return G.E[e].owner === pi; });
    }).map(function (v) { return v.id; });
  }
  function roadSpots(G, pi, fromV) {
    return G.E.filter(function (e) {
      if (e.owner >= 0) return false;
      if (fromV != null) return e.a === fromV || e.b === fromV;
      return [e.a, e.b].some(function (v) {
        var V = G.V[v]; if (V.owner === pi) return true; if (V.owner >= 0) return false;       // someone else's building blocks the way
        return V.edges.some(function (x) { return G.E[x].owner === pi; });
      });
    }).map(function (e) { return e.id; });
  }
  function citySpots(G, pi) { return G.V.filter(function (v) { return v.owner === pi && !v.city; }).map(function (v) { return v.id; }); }

  function roadLength(G, pi) {
    var used = {}, best = 0;
    function walk(v) {
      var m = 0;
      G.V[v].edges.forEach(function (id) {
        var e = G.E[id]; if (e.owner !== pi || used[id]) return;
        var o = other(e, v), blocked = G.V[o].owner >= 0 && G.V[o].owner !== pi; used[id] = 1;
        m = Math.max(m, 1 + (blocked ? 0 : walk(o))); used[id] = 0;
      });
      return m;
    }
    G.V.forEach(function (v) { if (v.edges.some(function (id) { return G.E[id].owner === pi; })) best = Math.max(best, walk(v.id)); });
    return best;
  }
  function updateRoads(G) {
    var lens = G.players.map(function (p) { p.roadLen = roadLength(G, p.id); return p.roadLen; }), best = Math.max.apply(null, lens), before = G.lr;
    if (best < 5) G.lr = -1;
    else if (!(G.lr >= 0 && lens[G.lr] === best)) { var top = lens.map(function (l, i) { return l === best ? i : -1; }).filter(function (i) { return i >= 0; }); G.lr = top.length === 1 ? top[0] : -1; }
    if (G.lr !== before && G.lr >= 0) say(G, G.players[G.lr].name + (G.lr ? ' takes' : ' take') + ' the longest road.');
  }
  function updateArmy(G) {
    var before = G.la;
    G.players.forEach(function (p) { if (p.knights >= 3 && (G.la < 0 || p.knights > G.players[G.la].knights)) G.la = p.id; });
    if (G.la !== before) say(G, G.players[G.la].name + (G.la ? ' takes' : ' take') + ' the largest army.');
  }
  function vp(G, pi, hidden) {
    var p = G.players[pi], n = 0;
    G.V.forEach(function (v) { if (v.owner === pi) n += v.city ? 2 : 1; });
    return n + (G.lr === pi ? 2 : 0) + (G.la === pi ? 2 : 0) + (hidden ? p.vpCards : 0);
  }
  function checkWin(G) { if (!G.over && G.phase !== 'setup' && vp(G, G.turn, true) >= 10) { G.over = true; G.winner = G.turn; say(G, G.players[G.turn].name + (G.turn ? ' wins' : ' win') + ' with ' + vp(G, G.turn, true) + ' points.'); } }

  function buildSettlement(G, pi, v, free) { var p = G.players[pi]; if (!free) pay(p, COST.settlement); G.V[v].owner = pi; p.setts--; updateRoads(G); checkWin(G); }
  function buildRoad(G, pi, e, free) { var p = G.players[pi]; if (!free) pay(p, COST.road); G.E[e].owner = pi; p.roads--; updateRoads(G); checkWin(G); }
  function buildCity(G, pi, v) { var p = G.players[pi]; pay(p, COST.city); G.V[v].city = true; p.cities--; p.setts++; checkWin(G); }

  function setupSettlement(G, v) {
    var pi = G.setup.order[G.setup.i]; buildSettlement(G, pi, v, true); G.setup.last = v; G.setup.stage = 'road';
    if (G.setup.i >= 4) G.V[v].hexes.forEach(function (h) { var r = G.hexes[h].res; if (r !== 'desert') G.players[pi].res[r]++; });
  }
  function setupRoad(G, e) {
    buildRoad(G, G.setup.order[G.setup.i], e, true); G.setup.i++; G.setup.stage = 'settlement';
    if (G.setup.i >= 8) { G.phase = 'roll'; G.turn = 0; G.turnNo = 1; say(G, 'The island is settled. ' + G.players[0].name + ' roll' + (G.players[0].bot ? 's' : '') + ' first.'); } else G.turn = G.setup.order[G.setup.i];
  }
  function roll(G) {
    var a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6), n = a + b; G.dice = [a, b];
    say(G, G.players[G.turn].name + ' rolled ' + n + '.'); checkWin(G); if (G.over) return n;
    if (n === 7) { G.phase = 'seven'; return 7; }
    G.hexes.forEach(function (h) { if (h.num !== n || h.id === G.robber) return; h.v.forEach(function (v) { var V = G.V[v]; if (V.owner >= 0) G.players[V.owner].res[h.res] += V.city ? 2 : 1; }); });
    G.phase = 'main'; return n;
  }
  function mustDiscard(G) { var out = {}; G.players.forEach(function (p) { var t = total(p.res); if (t > 7) out[p.id] = Math.floor(t / 2); }); return out; }
  function discard(G, pi, map) { var p = G.players[pi]; RES.forEach(function (r) { p.res[r] -= map[r] || 0; }); say(G, p.name + ' discarded ' + total(map) + ' cards.'); }
  function victims(G, pi, hex) { var s = {}; G.hexes[hex].v.forEach(function (v) { var o = G.V[v].owner; if (o >= 0 && o !== pi && total(G.players[o].res) > 0) s[o] = 1; }); return Object.keys(s).map(Number); }
  function steal(G, pi, from) {
    var f = G.players[from], bag = []; RES.forEach(function (r) { for (var i = 0; i < f.res[r]; i++) bag.push(r); }); if (!bag.length) return;
    var r = bag[Math.floor(Math.random() * bag.length)]; f.res[r]--; G.players[pi].res[r]++;
    say(G, G.players[pi].name + ' stole a card from ' + (from ? f.name : 'you') + (pi === 0 || from === 0 ? ' (' + r + ')' : '') + '.');
  }
  function buyDev(G, pi) { var p = G.players[pi], c = G.deck.pop(); pay(p, COST.dev); if (c === 'vp') { p.vpCards++; } else p.dev.push({ type: c, turn: G.turnNo }); say(G, p.name + ' bought a development card.'); checkWin(G); return c; }
  function playable(G, pi, type) { var p = G.players[pi]; return !G.devPlayed && p.dev.some(function (d) { return d.type === type && d.turn < G.turnNo; }); }
  function useDev(G, pi, type) { var p = G.players[pi], i = p.dev.findIndex(function (d) { return d.type === type && d.turn < G.turnNo; }); p.dev.splice(i, 1); G.devPlayed = true; }
  function playKnight(G, pi) { useDev(G, pi, 'knight'); G.players[pi].knights++; say(G, G.players[pi].name + ' played a knight.'); updateArmy(G); checkWin(G); }
  function playPlenty(G, pi, a, b) { useDev(G, pi, 'plenty'); G.players[pi].res[a]++; G.players[pi].res[b]++; say(G, G.players[pi].name + ' played Year of plenty and took ' + a + ' and ' + b + '.'); }
  function playMonopoly(G, pi, r) { useDev(G, pi, 'monopoly'); var n = 0; G.players.forEach(function (p) { if (p.id !== pi) { n += p.res[r]; p.res[r] = 0; } }); G.players[pi].res[r] += n; say(G, G.players[pi].name + ' played Monopoly and took ' + n + ' ' + r + '.'); }
  function bankRate(G, pi, r) { var rate = 4; G.V.forEach(function (v) { if (v.owner === pi && v.port) rate = Math.min(rate, v.port === r ? 2 : v.port === 'any' ? 3 : 4); }); return rate; }
  function bankTrade(G, pi, give, get) { var p = G.players[pi], rate = bankRate(G, pi, give); if (give === get || p.res[give] < rate) return false; p.res[give] -= rate; p.res[get]++; say(G, p.name + ' traded ' + rate + ' ' + give + ' to the bank for 1 ' + get + '.'); return true; }
  function swap(G, a, b, give, get) {       // a gives `give` to b and receives `get`
    var A = G.players[a], B = G.players[b]; RES.forEach(function (r) { A.res[r] += (get[r] || 0) - (give[r] || 0); B.res[r] += (give[r] || 0) - (get[r] || 0); });
    say(G, A.name + ' traded ' + words(give) + ' to ' + (b ? B.name : 'you') + ' for ' + words(get) + '.');
  }
  function words(m) { return RES.filter(function (r) { return m[r]; }).map(function (r) { return m[r] + ' ' + r; }).join(' and ') || 'nothing'; }
  function endTurn(G) { G.turn = (G.turn + 1) % 4; G.turnNo++; G.phase = 'roll'; G.devPlayed = false; G.freeRoads = 0; G.dice = null; }

  /* ================================ 2. Bots ================================ */
  function produces(G, pi) { var m = empty(); G.V.forEach(function (v) { if (v.owner === pi) v.hexes.forEach(function (h) { var H = G.hexes[h]; if (H.res !== 'desert') m[H.res] += PIPS[H.num] * (v.city ? 2 : 1); }); }); return m; }
  function spotValue(G, v, pi) {
    var V = G.V[v], mine = produces(G, pi), s = 0, seen = {};
    V.hexes.forEach(function (h) { var H = G.hexes[h]; if (H.res === 'desert') return; s += PIPS[H.num]; if (!seen[H.res]) { seen[H.res] = 1; if (!mine[H.res]) s += 0.8; } });
    if (V.port) s += V.port === 'any' ? 0.5 : (mine[V.port] ? 1.2 : 0.4);
    return s;
  }
  function free(G, v) { var V = G.V[v]; return V.owner < 0 && !V.adj.some(function (a) { return G.V[a].owner >= 0; }); }
  /* How good is building this road? Looks up to three steps ahead for a place to settle. */
  function roadValue(G, e, pi) {
    var best = -Infinity;
    [G.E[e].a, G.E[e].b].forEach(function (start) {
      if (G.V[start].owner >= 0 && G.V[start].owner !== pi) return;
      var seen = {}, queue = [[start, 0]]; seen[start] = 1;
      while (queue.length) {
        var cur = queue.shift(), v = cur[0], d = cur[1];
        if (free(G, v)) best = Math.max(best, spotValue(G, v, pi) - 1.6 * d);
        if (d >= 2) continue;
        G.V[v].edges.forEach(function (id) { var E = G.E[id], o = other(E, v); if (E.owner >= 0 || seen[o] || G.V[o].owner >= 0) return; seen[o] = 1; queue.push([o, d + 1]); });
      }
    });
    return best;
  }
  function bestBy(list, f) { var b = list.length ? list[0] : null, bv = -Infinity; list.forEach(function (x) { var v = f(x); if (v > bv) { bv = v; b = x; } }); return b; }
  function botSetup(G) {
    var pi = G.setup.order[G.setup.i], v = bestBy(settlementSpots(G, pi, true), function (v) { return spotValue(G, v, pi) + Math.random() * 0.4; });
    setupSettlement(G, v);
    setupRoad(G, bestBy(roadSpots(G, pi, v), function (e) { return roadValue(G, e, pi) + Math.random() * 0.3; }));
    say(G, G.players[pi].name + ' placed a settlement and a road.');
  }
  function goals(G, pi) {
    var p = G.players[pi], g = [], spots = settlementSpots(G, pi, false);
    if (p.cities > 0 && citySpots(G, pi).length) g.push('city');
    if (p.setts > 0 && spots.length) g.push('settlement');
    if (p.roads > 0 && roadSpots(G, pi).length && ((p.setts > 0 && !spots.length) || (p.res.wood >= 2 && p.res.brick >= 2))) g.push('road');
    if (G.deck.length) g.push('dev');
    return g;
  }
  function missing(p, cost) { var m = {}, n = 0; RES.forEach(function (r) { var d = (cost[r] || 0) - p.res[r]; if (d > 0) { m[r] = d; n += d; } }); m.n = n; return m; }
  function botDiscard(G, pi, n) {
    var p = G.players[pi], g = goals(G, pi)[0], need = COST[g] || {}, map = empty();
    while (n-- > 0) { var r = bestBy(RES.filter(function (r) { return p.res[r] - map[r] > 0; }), function (r) { return (p.res[r] - map[r]) - 2 * (need[r] || 0) + Math.random() * 0.1; }); map[r]++; }
    discard(G, pi, map);
  }
  function botRobber(G, pi) {
    var hex = bestBy(G.hexes.filter(function (h) { return h.id !== G.robber; }), function (h) {
      var s = h.res === 'desert' ? -1 : 0;
      h.v.forEach(function (v) { var V = G.V[v]; if (V.owner === pi) s -= 100; else if (V.owner >= 0) s += (PIPS[h.num] || 0) * (V.city ? 2 : 1) * (1 + vp(G, V.owner) / 6); });
      return s + Math.random() * 0.2;
    });
    G.robber = hex.id; say(G, G.players[pi].name + ' moved the robber.');
    var vs = victims(G, pi, hex.id); if (vs.length) steal(G, pi, bestBy(vs, function (o) { return vp(G, o) + Math.random(); }));
  }
  /* Would bot `bi` accept receiving `give` and handing over `get`? */
  function botAccepts(G, bi, from, give, get) {
    var b = G.players[bi], need = COST[goals(G, bi)[0]] || {}, useful = 0;
    if (vp(G, from) >= 8 || total(give) < total(get) || !total(get)) return false;
    if (!RES.every(function (r) { return b.res[r] - (need[r] || 0) >= (get[r] || 0); })) return false;
    RES.forEach(function (r) { useful += Math.min(give[r] || 0, Math.max(0, (need[r] || 0) - b.res[r])); });
    return useful >= 1 || total(give) > total(get);
  }

  async function sevenRolled(G, hooks) {
    var need = mustDiscard(G), ids = Object.keys(need).map(Number), i;
    for (i = 0; i < ids.length; i++) { var pi = ids[i]; if (G.players[pi].bot) botDiscard(G, pi, need[pi]); else discard(G, pi, await hooks.discard(need[pi])); }
    if (G.players[G.turn].bot) { botRobber(G, G.turn); G.phase = 'main'; } else G.phase = 'robber';
  }
  async function botTurn(G, hooks) {
    var pi = G.turn, p = G.players[pi], my = G, guard = 0, offered = false;
    function gone() { return G.over || hooks.stale(my); }
    await hooks.pause(500); if (gone()) return;
    if (playable(G, pi, 'knight') && (G.hexes[G.robber].v.some(function (v) { return G.V[v].owner === pi; }) || (p.knights >= 2 && G.la !== pi))) { playKnight(G, pi); botRobber(G, pi); hooks.render(); await hooks.pause(600); if (gone()) return; }
    if (roll(G) === 7) await sevenRolled(G, hooks);
    hooks.render(); await hooks.pause(700); if (gone()) return;
    if (playable(G, pi, 'knight') && Math.random() < 0.5) { playKnight(G, pi); botRobber(G, pi); hooks.render(); await hooks.pause(500); }
    if (playable(G, pi, 'plenty')) { var m0 = missing(p, COST[goals(G, pi)[0]] || COST.dev), w = RES.filter(function (r) { return m0[r]; }); playPlenty(G, pi, w[0] || 'ore', w[1] || w[0] || 'wheat'); }
    if (playable(G, pi, 'monopoly')) { var tgt = bestBy(RES, function (r) { return G.players.reduce(function (s, o) { return s + (o.id === pi ? 0 : o.res[r]); }, 0); }); if (G.players.reduce(function (s, o) { return s + (o.id === pi ? 0 : o.res[tgt]); }, 0) >= 4) playMonopoly(G, pi, tgt); }
    if (playable(G, pi, 'road') && p.roads >= 1) { useDev(G, pi, 'road'); say(G, p.name + ' played Road building.'); for (var k = 0; k < 2 && p.roads > 0; k++) { var rs = roadSpots(G, pi); if (rs.length) buildRoad(G, pi, bestBy(rs, function (e) { return roadValue(G, e, pi); }), true); } }
    while (!gone() && guard++ < 14) {
      var g = goals(G, pi), did = null, i;
      for (i = 0; i < g.length && !did; i++) {
        if (!afford(p, COST[g[i]])) continue;
        if (g[i] === 'dev' && g.slice(0, i).some(function (x) { return missing(p, COST[x]).n <= 1; })) continue;      // save up instead
        if (g[i] === 'city') { buildCity(G, pi, bestBy(citySpots(G, pi), function (v) { return spotValue(G, v, pi); })); did = 'built a city'; }
        else if (g[i] === 'settlement') { buildSettlement(G, pi, bestBy(settlementSpots(G, pi, false), function (v) { return spotValue(G, v, pi); })); did = 'built a settlement'; }
        else if (g[i] === 'road') { var e = bestBy(roadSpots(G, pi), function (e) { return roadValue(G, e, pi) + Math.random() * 0.2; }); if (e != null && (roadValue(G, e, pi) > -Infinity || p.res.wood + p.res.brick >= 6)) { buildRoad(G, pi, e); did = 'built a road'; } }
        else if (g[i] === 'dev') { buyDev(G, pi); did = ''; }
      }
      if (did) { say(G, p.name + ' ' + did + '.'); }
      if (did == null) {                         // nothing affordable: trade with the bank toward the nearest goal
        for (i = 0; i < g.length && did == null; i++) {
          var need = COST[g[i]], mm = missing(p, need); if (mm.n === 0 || mm.n > 2) continue;
          var want = RES.filter(function (r) { return mm[r]; })[0], src = RES.filter(function (r) { return r !== want && p.res[r] - (need[r] || 0) >= bankRate(G, pi, r); })[0];
          if (src) { bankTrade(G, pi, src, want); did = ''; }
          else if (!offered && mm.n === 1) {     // one card short: ask the player
            var spare = RES.filter(function (r) { return r !== want && p.res[r] - (need[r] || 0) >= 1; })[0];
            if (spare && (G.players[0].bot || G.players[0].res[want] > 0)) { offered = true; var give = {}, get = {}; give[spare] = 1; get[want] = 1;
              var okay = G.players[0].bot ? (G.players[0].res[want] > 0 && botAccepts(G, 0, pi, give, get)) : await hooks.offer(pi, give, get);
              if (gone()) return; if (okay && G.players[0].res[want] > 0) { swap(G, pi, 0, give, get); did = ''; } }
          }
        }
      }
      if (did == null) break;
      hooks.render(); await hooks.pause(550);
    }
    if (gone()) return;
    endTurn(G);
  }

  /* ================================ 3. Board and controls ================================ */
  var G = null, ui = { mode: null, panel: null }, PCOL = ['#f3ead8', '#3cc0b2', '#5a9cf0', '#e58bd0'];
  var HEXCOL = { wood: '#2f5d45', brick: '#9a4f38', sheep: '#7fae5e', wheat: '#c9a652', ore: '#6f7884', desert: '#a59676' };
  var NS = 'http://www.w3.org/2000/svg', wired = false, fast = false;
  function el(id) { return document.getElementById(id); }
  function svg(tag, attrs, parent) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }
  function h(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  var hooks = {
    pause: function (ms) { return fast ? Promise.resolve() : new Promise(function (r) { setTimeout(r, ms); }); },
    render: function () { if (!fast) render(); },
    stale: function (g) { return g !== G; },
    discard: function (n) { return new Promise(function (res) { ui.panel = { type: 'discard', n: n, pick: empty(), done: res }; render(); }); },
    offer: function (bi, give, get) { return new Promise(function (res) { ui.panel = { type: 'offer', bot: bi, give: give, get: get, done: res }; render(); }); }
  };
  function me() { return G.players[0]; }
  function myTurn() { return G && !G.over && G.turn === 0 && !me().bot; }

  async function run() {             // lets the bots play until the game needs you
    var my = G;
    while (G === my && !G.over) {
      var p = G.players[G.turn];
      if (G.phase === 'setup') {
        if (p.bot) { await hooks.pause(450); if (G !== my) return; botSetup(G); render(); continue; }
        ui.mode = G.setup.stage; render(); return;
      }
      if (!p.bot) { ui.mode = null; render(); return; }
      await botTurn(G, hooks); if (G !== my) return; render();
    }
    if (G === my) render();
  }

  function status() {
    if (G.over) return G.winner === 0 ? 'You win with ' + vp(G, 0, true) + ' points.' : G.players[G.winner].name + ' wins. You finished on ' + vp(G, 0, true) + '.';
    if (ui.panel && ui.panel.type === 'discard') return 'A seven. Discard ' + ui.panel.n + ' cards.';
    if (ui.panel && ui.panel.type === 'offer') return G.players[ui.panel.bot].name + ' wants to trade.';
    if (!myTurn()) return G.players[G.turn].name + ' is playing.';
    if (G.phase === 'setup') return ui.mode === 'road' ? 'Place a road next to your new settlement.' : 'Place a settlement on a corner.';
    if (ui.mode === 'robber') return 'Move the robber: pick a hex.';
    if (ui.mode === 'settlement') return 'Pick a corner for the settlement.';
    if (ui.mode === 'road') return G.freeRoads ? 'Road building: place ' + G.freeRoads + ' free road' + (G.freeRoads > 1 ? 's' : '') + '.' : 'Pick an edge for the road.';
    if (ui.mode === 'city') return 'Pick a settlement to upgrade.';
    if (G.phase === 'roll') return 'Your turn. Roll the dice.';
    return 'Your turn' + (G.dice ? ': you rolled ' + (G.dice[0] + G.dice[1]) : '') + '. Build, trade, or end your turn.';
  }

  function render() {
    if (!G) return;
    el('is-status').textContent = status();
    drawBoard(); sync3(); drawPlayers(); drawHand(); drawActions(); drawPanel();
    var log = el('is-log'); log.innerHTML = ''; G.log.slice(-7).reverse().forEach(function (l) { log.appendChild(h('li', '', l)); });
  }
  function house(x, y, s, city) {
    return city ? [[-s, s * 0.8], [-s, -s * 0.2], [-s * 0.35, -s * 0.9], [s * 0.2, -s * 0.2], [s, -s * 0.2], [s, s * 0.8]] : [[-s * 0.75, s * 0.75], [-s * 0.75, -s * 0.15], [0, -s * 0.9], [s * 0.75, -s * 0.15], [s * 0.75, s * 0.75]];
  }
  function legal() {                    // what you may click right now
    var L = { V: [], E: [], H: [] };
    if (myTurn() && !ui.panel) {
      if (ui.mode === 'settlement') L.V = settlementSpots(G, 0, G.phase === 'setup');
      if (ui.mode === 'city') L.V = citySpots(G, 0);
      if (ui.mode === 'road') L.E = roadSpots(G, 0, G.phase === 'setup' ? G.setup.last : null);
      if (ui.mode === 'robber') L.H = G.hexes.filter(function (x) { return x.id !== G.robber; }).map(function (x) { return x.id; });
    }
    return L;
  }
  function drawBoard() {
    var root = el('is-board'); root.innerHTML = '';
    var L = legal(), legalV = L.V, legalE = L.E, legalH = L.H;
    G.ports.forEach(function (pt) {
      var e = G.E[pt.edge], a = G.V[e.a], b = G.V[e.b], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(mx, my), ox = mx + mx / d * 30, oy = my + my / d * 30;
      svg('line', { x1: a.x, y1: a.y, x2: ox, y2: oy, stroke: '#a89c88', 'stroke-width': 2 }, root); svg('line', { x1: b.x, y1: b.y, x2: ox, y2: oy, stroke: '#a89c88', 'stroke-width': 2 }, root);
      svg('circle', { cx: ox, cy: oy, r: 15, fill: pt.kind === 'any' ? '#161614' : HEXCOL[pt.kind], stroke: '#a89c88', 'stroke-width': 1.5 }, root);
      var t = svg('text', { x: ox, y: oy + 4.5, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 600, fill: '#f3ead8' }, root); t.textContent = pt.kind === 'any' ? '3:1' : '2:1';
      var tt = svg('title', {}, t); tt.textContent = pt.kind === 'any' ? 'Harbour: any 3 for 1' : 'Harbour: 2 ' + pt.kind + ' for 1';
    });
    G.hexes.forEach(function (x) {
      var pts = x.v.map(function (v) { return G.V[v].x.toFixed(1) + ',' + G.V[v].y.toFixed(1); }).join(' ');
      var poly = svg('polygon', { points: pts, fill: HEXCOL[x.res], stroke: '#0d0d0d', 'stroke-width': 4 }, root);
      svg('title', {}, poly).textContent = x.res + (x.num ? ', ' + x.num : '');
      var t = svg('text', { x: x.x, y: x.y - 24, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: 'rgba(13,13,13,.72)' }, root); t.textContent = x.res;
      if (x.num) {
        svg('circle', { cx: x.x, cy: x.y + 4, r: 17, fill: '#efe6d2', opacity: x.id === G.robber ? 0.35 : 1 }, root);
        var n = svg('text', { x: x.x, y: x.y + 10, 'text-anchor': 'middle', 'font-size': 17, 'font-weight': 700, fill: x.num === 6 || x.num === 8 ? '#b53a22' : '#161614', opacity: x.id === G.robber ? 0.4 : 1 }, root); n.textContent = x.num;
      }
      if (x.id === G.robber) { svg('circle', { cx: x.x, cy: x.y - 3, r: 9, fill: '#0d0d0d', stroke: '#f3ead8', 'stroke-width': 1.5 }, root); svg('path', { d: 'M' + (x.x - 11) + ' ' + (x.y + 20) + ' Q' + x.x + ' ' + (x.y - 6) + ' ' + (x.x + 11) + ' ' + (x.y + 20) + ' Z', fill: '#0d0d0d', stroke: '#f3ead8', 'stroke-width': 1.5 }, root); }
      if (legalH.indexOf(x.id) >= 0) hot(svg('polygon', { points: pts, fill: 'rgba(60,192,178,.16)', stroke: '#3cc0b2', 'stroke-width': 2.5, 'data-h': x.id }, root), 'Move the robber to the ' + x.res + ' hex' + (x.num ? ' numbered ' + x.num : ''));
    });
    G.E.forEach(function (e) {
      var a = G.V[e.a], b = G.V[e.b];
      if (e.owner >= 0) { svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#0d0d0d', 'stroke-width': 11, 'stroke-linecap': 'round' }, root); svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: PCOL[e.owner], 'stroke-width': 6.5, 'stroke-linecap': 'round' }, root); }
      else if (legalE.indexOf(e.id) >= 0) hot(svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#3cc0b2', 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.6, 'data-e': e.id }, root), 'Build a road here');
    });
    G.V.forEach(function (v) {
      if (v.owner >= 0) {
        var s = v.city ? 14 : 11, pts = house(0, 0, s, v.city).map(function (p) { return (v.x + p[0]).toFixed(1) + ',' + (v.y + p[1]).toFixed(1); }).join(' ');
        var b = svg('polygon', { points: pts, fill: PCOL[v.owner], stroke: '#0d0d0d', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, root);
        svg('title', {}, b).textContent = G.players[v.owner].name + (v.city ? ': city' : ': settlement');
        if (legalV.indexOf(v.id) >= 0) hot(svg('circle', { cx: v.x, cy: v.y, r: 17, fill: 'rgba(60,192,178,.2)', stroke: '#3cc0b2', 'stroke-width': 2.5, 'data-v': v.id }, root), 'Upgrade this settlement to a city');
      } else if (legalV.indexOf(v.id) >= 0) hot(svg('circle', { cx: v.x, cy: v.y, r: 13, fill: 'rgba(60,192,178,.3)', stroke: '#3cc0b2', 'stroke-width': 2.5, 'data-v': v.id }, root), 'Build a settlement here');
    });
  }
  function hot(n, label) { n.setAttribute('tabindex', '0'); n.setAttribute('role', 'button'); n.setAttribute('aria-label', label); n.setAttribute('class', 'hot'); }

  function drawPlayers() {
    var box = el('is-players'); box.innerHTML = '';
    G.players.forEach(function (p) {
      var row = h('div', 'is-p' + (G.turn === p.id && !G.over ? ' on' : '')), dot = h('i'); dot.style.background = PCOL[p.id]; row.appendChild(dot);
      row.appendChild(h('b', '', p.name)); row.appendChild(h('span', 'pts', vp(G, p.id, p.id === 0 || G.over) + ' pts'));
      row.appendChild(h('span', '', total(p.res) + ' cards, ' + (p.dev.length + (p.id === 0 ? 0 : p.vpCards)) + ' dev, ' + p.knights + ' knights' + (G.la === p.id ? ' (largest army)' : '') + ', road ' + p.roadLen + (G.lr === p.id ? ' (longest)' : '')));
      box.appendChild(row);
    });
  }
  function drawHand() {
    var box = el('is-hand'); box.innerHTML = '';
    RES.forEach(function (r) { var c = h('span', 'chip'), d = h('i'); d.style.background = HEXCOL[r]; c.appendChild(d); c.appendChild(document.createTextNode(r + ' ')); c.appendChild(h('b', '', me().res[r])); box.appendChild(c); });
    var dev = el('is-dev'); dev.innerHTML = '';
    var counts = {}; me().dev.forEach(function (d) { counts[d.type] = (counts[d.type] || 0) + 1; });
    Object.keys(counts).forEach(function (t) {
      var b = h('button', 'btn sm', DEVNAME[t] + (counts[t] > 1 ? ' ×' + counts[t] : '')); b.disabled = !(myTurn() && !ui.panel && !ui.mode && (G.phase === 'main' || (G.phase === 'roll' && t === 'knight')) && playable(G, 0, t));
      b.title = 'Play this card'; b.addEventListener('click', function () { playCard(t); }); dev.appendChild(b);
    });
    if (me().vpCards) dev.appendChild(h('span', 'chip', 'Victory point ×' + me().vpCards));
    if (!me().dev.length && !me().vpCards) dev.appendChild(h('span', 'cap', 'No development cards.'));
  }
  function drawActions() {
    var box = el('is-actions'); box.innerHTML = '';
    function btn(label, on, fn, primary) { var b = h('button', primary ? 'more filled sm' : 'btn sm', label); b.disabled = !on; b.addEventListener('click', fn); box.appendChild(b); return b; }
    if (G.over) { btn('New game', true, start2, true); return; }
    var mine = myTurn() && !ui.panel, main = mine && G.phase === 'main' && !ui.mode, p = me();
    if (ui.mode && G.phase !== 'setup' && ui.mode !== 'robber' && !G.freeRoads) { btn('Cancel', true, function () { ui.mode = null; render(); }); return; }
    btn('Roll', mine && G.phase === 'roll' && !ui.mode, doRoll, true);
    btn('Road', main && afford(p, COST.road) && p.roads > 0 && roadSpots(G, 0).length > 0, function () { ui.mode = 'road'; render(); });
    btn('Settlement', main && afford(p, COST.settlement) && p.setts > 0 && settlementSpots(G, 0).length > 0, function () { ui.mode = 'settlement'; render(); });
    btn('City', main && afford(p, COST.city) && p.cities > 0 && citySpots(G, 0).length > 0, function () { ui.mode = 'city'; render(); });
    btn('Buy card', main && afford(p, COST.dev) && G.deck.length > 0, function () { var c = buyDev(G, 0); say(G, 'You drew ' + DEVNAME[c] + '.'); render(); });
    btn('Bank trade', main, function () { ui.panel = { type: 'bank' }; render(); });
    btn('Trade with bots', main, function () { ui.panel = { type: 'trade' }; render(); });
    btn('End turn', main, function () { endTurn(G); run(); }, true);
  }
  function select(opts, val) { var s = document.createElement('select'); opts.forEach(function (o) { var x = document.createElement('option'); x.value = o[0]; x.textContent = o[1]; s.appendChild(x); }); if (val != null) s.value = val; return s; }
  function labelled(text, control) { var l = h('label', 'fld'); l.appendChild(h('span', '', text)); l.appendChild(control); return l; }
  function drawPanel() {
    var box = el('is-panel'), P = ui.panel; box.innerHTML = ''; box.hidden = !P; if (!P) return;
    var resOpts = RES.map(function (r) { return [r, r]; }), qty = [[1, '1'], [2, '2'], [3, '3']], go, close = h('button', 'btn sm', 'Close');
    close.addEventListener('click', function () { ui.panel = null; render(); });
    if (P.type === 'bank') {
      var g = select(RES.map(function (r) { return [r, bankRate(G, 0, r) + ' ' + r]; })), t = select(resOpts, 'brick'); box.appendChild(h('h4', '', 'Trade with the bank'));
      box.appendChild(labelled('Give', g)); box.appendChild(labelled('Get 1', t)); go = h('button', 'more filled sm', 'Trade');
      go.addEventListener('click', function () { if (!bankTrade(G, 0, g.value, t.value)) say(G, 'You need ' + bankRate(G, 0, g.value) + ' ' + g.value + ' for that.'); render(); });
      box.appendChild(go); box.appendChild(close);
    } else if (P.type === 'trade') {
      var gn = select(qty), gr = select(resOpts), tn = select(qty), tr = select(resOpts, 'brick'); box.appendChild(h('h4', '', 'Offer the bots a trade'));
      var r1 = h('div', 'pair'); r1.appendChild(labelled('Give', gn)); r1.appendChild(labelled('of', gr)); box.appendChild(r1);
      var r2 = h('div', 'pair'); r2.appendChild(labelled('For', tn)); r2.appendChild(labelled('of', tr)); box.appendChild(r2);
      go = h('button', 'more filled sm', 'Offer');
      go.addEventListener('click', function () {
        var give = {}, get = {}; give[gr.value] = +gn.value; get[tr.value] = +tn.value;
        if (gr.value === tr.value) say(G, 'Pick two different resources.');
        else if (me().res[gr.value] < +gn.value) say(G, 'You do not have ' + words(give) + '.');
        else { var taker = [1, 2, 3].filter(function (b) { return botAccepts(G, b, 0, give, get); })[0]; if (taker) swap(G, 0, taker, give, get); else say(G, 'Nobody took ' + words(give) + ' for ' + words(get) + '.'); }
        render();
      });
      box.appendChild(go); box.appendChild(close);
    } else if (P.type === 'discard') {
      box.appendChild(h('h4', '', 'Discard ' + P.n + ' cards'));
      RES.forEach(function (r) {
        var row = h('div', 'step'), minus = h('button', 'btn sm', '−'), plus = h('button', 'btn sm', '+');
        minus.setAttribute('aria-label', 'One fewer ' + r); plus.setAttribute('aria-label', 'One more ' + r);
        minus.disabled = !P.pick[r]; plus.disabled = P.pick[r] >= me().res[r] || total(P.pick) >= P.n;
        minus.addEventListener('click', function () { P.pick[r]--; render(); }); plus.addEventListener('click', function () { P.pick[r]++; render(); });
        row.appendChild(h('span', '', r + ' (' + me().res[r] + ')')); row.appendChild(minus); row.appendChild(h('b', '', P.pick[r])); row.appendChild(plus); box.appendChild(row);
      });
      go = h('button', 'more filled sm', 'Discard'); go.disabled = total(P.pick) !== P.n; go.addEventListener('click', function () { ui.panel = null; P.done(P.pick); }); box.appendChild(go);
    } else if (P.type === 'offer') {
      box.appendChild(h('h4', '', G.players[P.bot].name + ' offers a trade')); box.appendChild(h('p', 'cap', 'You get ' + words(P.give) + ' and give ' + words(P.get) + '.'));
      var yes = h('button', 'more filled sm', 'Accept'), no = h('button', 'btn sm', 'Decline'); yes.disabled = !RES.every(function (r) { return me().res[r] >= (P.get[r] || 0); });
      yes.addEventListener('click', function () { ui.panel = null; P.done(true); }); no.addEventListener('click', function () { ui.panel = null; P.done(false); render(); }); box.appendChild(yes); box.appendChild(no);
    } else if (P.type === 'steal') {
      box.appendChild(h('h4', '', 'Steal a card from'));
      P.from.forEach(function (o) { var b = h('button', 'btn sm', G.players[o].name + ' (' + total(G.players[o].res) + ' cards)'); b.addEventListener('click', function () { ui.panel = null; steal(G, 0, o); afterRobber(); }); box.appendChild(b); });
    } else if (P.type === 'plenty') {
      var a = select(resOpts), b2 = select(resOpts, 'brick'); box.appendChild(h('h4', '', 'Year of plenty: take two')); box.appendChild(labelled('First', a)); box.appendChild(labelled('Second', b2));
      go = h('button', 'more filled sm', 'Take'); go.addEventListener('click', function () { ui.panel = null; playPlenty(G, 0, a.value, b2.value); render(); }); box.appendChild(go); box.appendChild(close);
    } else if (P.type === 'monopoly') {
      var m = select(resOpts); box.appendChild(h('h4', '', 'Monopoly: take every card of one kind')); box.appendChild(labelled('Resource', m));
      go = h('button', 'more filled sm', 'Take'); go.addEventListener('click', function () { ui.panel = null; playMonopoly(G, 0, m.value); render(); }); box.appendChild(go); box.appendChild(close);
    }
  }

  async function doRoll() { var my = G; if (roll(G) === 7) { await sevenRolled(G, hooks); if (G !== my) return; ui.mode = 'robber'; } render(); }
  function playCard(t) {
    if (t === 'knight') { playKnight(G, 0); ui.back = G.phase; ui.mode = 'robber'; }
    else if (t === 'road') { useDev(G, 0, 'road'); say(G, 'You played Road building.'); G.freeRoads = Math.min(2, me().roads, roadSpots(G, 0).length); if (G.freeRoads) ui.mode = 'road'; }
    else ui.panel = { type: t };
    render();
  }
  function afterRobber() { ui.mode = null; if (G.phase === 'robber') G.phase = 'main'; else if (ui.back) G.phase = ui.back; ui.back = null; render(); }
  function pick(target) { pickId(target.getAttribute('data-v'), target.getAttribute('data-e'), target.getAttribute('data-h')); }
  function pickId(v, e, x) {
    if (!myTurn() || ui.panel) return;
    if (v != null) { v = +v;
      if (G.phase === 'setup') { setupSettlement(G, v); ui.mode = 'road'; }
      else if (ui.mode === 'city') { buildCity(G, 0, v); say(G, 'You built a city.'); ui.mode = null; }
      else { buildSettlement(G, 0, v); say(G, 'You built a settlement.'); ui.mode = null; }
      render();
    } else if (e != null) { e = +e;
      if (G.phase === 'setup') { setupRoad(G, e); ui.mode = null; run(); return; }
      if (G.freeRoads) { buildRoad(G, 0, e, true); G.freeRoads = Math.min(G.freeRoads - 1, me().roads, roadSpots(G, 0).length); if (!G.freeRoads) ui.mode = null; }
      else { buildRoad(G, 0, e); say(G, 'You built a road.'); ui.mode = null; }
      render();
    } else if (x != null) { x = +x; G.robber = x; say(G, 'You moved the robber.');
      var vs = victims(G, 0, x); if (vs.length > 1) { ui.panel = { type: 'steal', from: vs }; ui.mode = null; if (G.phase === 'robber') G.phase = 'main'; else if (ui.back) { G.phase = ui.back; ui.back = null; } render(); return; }
      if (vs.length === 1) steal(G, 0, vs[0]); afterRobber();
    }
  }
  /* ----- the 3D island ----- */
  var K3 = window.K3, V3 = null, I3 = null, flat = false;
  function setView() { el('is-3d').hidden = flat; el('is-board').style.display = flat ? '' : 'none'; el('is-view').textContent = flat ? '3D board' : 'Flat board'; }
  function build3() {
    V3 = K3.create(el('is-3d'), { ratio: 0.84, fov: 34, shadow: 340, light: [-0.5, 1, 0.4], far: 6000, touch: 'pan-y', label: 'The island in 3D. Drag to look around. Use Flat board for a keyboard-friendly view.' });
    var T = V3.T, sea = K3.mesh(new T.CircleGeometry(2200, 64), K3.mat('#0d2126', { roughness: 0.6 })); sea.rotation.x = -Math.PI / 2; sea.castShadow = false; V3.scene.add(sea);
    I3 = { fixed: new T.Group(), dyn: new T.Group(), hot: [], geo: {
      hex: new T.CylinderGeometry(SIZE - 1.5, SIZE - 1.5, 10, 6), hexHot: new T.CylinderGeometry(SIZE - 7, SIZE - 7, 2, 6), tree: new T.ConeGeometry(6, 17, 8), trunk: new T.CylinderGeometry(1.4, 1.4, 5, 6),
      peak: new T.ConeGeometry(13, 26, 7), sheep: new T.SphereGeometry(4.2, 12, 10), stalk: new T.CylinderGeometry(1.6, 2, 9, 6), brick: new T.BoxGeometry(11, 5, 6), dune: new T.SphereGeometry(14, 16, 8, 0, 6.3, 0, 1.2),
      road: new T.BoxGeometry(SIZE * 0.68, 5, 7), roadHot: new T.BoxGeometry(SIZE * 0.68, 6, 10), house: new T.BoxGeometry(17, 11, 17), roof: new T.ConeGeometry(15, 10, 4), hall: new T.BoxGeometry(27, 14, 17), tower: new T.BoxGeometry(10, 27, 10),
      spot: new T.SphereGeometry(6.5, 18, 12), robBody: new T.CylinderGeometry(5, 8, 20, 14), robHead: new T.SphereGeometry(6.5, 16, 12), pier: new T.BoxGeometry(22, 2, 5) } };
    V3.scene.add(I3.fixed); V3.scene.add(I3.dyn);
    K3.orbit(V3, { radius: 860, pol: 0.66, az: 0, zoom: false, target: [0, 0, 14], minPol: 0.15, maxPol: 1.25, onTap: function (e) { var h = V3.hit(e, I3.hot); if (h) { var u = h.object.userData; pickId(u.v, u.e, u.h); } },
      onHover: function (e) { V3.canvas.style.cursor = I3.hot.length && V3.hit(e, I3.hot) ? 'pointer' : 'grab'; } });
    V3.start(function (t) { var o = 0.72 + 0.24 * Math.sin(t * 4); I3.hot.forEach(function (m) { m.material.opacity = o; }); });
  }
  function empty3(g) { while (g.children.length) g.remove(g.children[0]); }
  function static3() {
    if (!V3) return; var T = V3.T, q = I3.geo; empty3(I3.fixed);
    var M = { wood: K3.mat('#16382a'), trunk: K3.mat('#4a3526'), peak: K3.mat('#99a2ad'), sheep: K3.mat('#f1ece0'), stalk: K3.mat('#e6c66d'), brick: K3.mat('#6f3222'), dune: K3.mat('#b8a783'), pier: K3.mat('#8d8474') };
    function put(geo, m, x, y, z, ry) { var o = K3.mesh(geo, m); o.position.set(x, y, z); if (ry) o.rotation.y = ry; I3.fixed.add(o); return o; }
    G.hexes.forEach(function (x) {
      put(q.hex, K3.mat(HEXCOL[x.res], { roughness: 0.9 }), x.x, 5, x.y);
      for (var k = 0; k < 6; k++) {
        var a = k / 6 * 6.283 + x.id * 0.7, r = 34 + (k % 2) * 7, px = x.x + Math.cos(a) * r, pz = x.y + Math.sin(a) * r;
        if (x.res === 'wood') { put(q.trunk, M.trunk, px, 12, pz); put(q.tree, M.wood, px, 22, pz); }
        else if (x.res === 'ore' && k % 2 === 0) put(q.peak, M.peak, px, 22, pz, a);
        else if (x.res === 'sheep' && k % 2 === 0) put(q.sheep, M.sheep, px, 13, pz);
        else if (x.res === 'wheat') put(q.stalk, M.stalk, px, 14, pz);
        else if (x.res === 'brick' && k % 2 === 0) put(q.brick, M.brick, px, 12.5, pz, a);
        else if (x.res === 'desert' && k % 3 === 0) put(q.dune, M.dune, px, 9, pz);
      }
    });
    G.ports.forEach(function (pt) {
      var e = G.E[pt.edge], a = G.V[e.a], b = G.V[e.b], mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2, d = Math.hypot(mx, mz), ux = mx / d, uz = mz / d;
      put(q.pier, M.pier, mx + ux * 13, 6, mz + uz * 13, -Math.atan2(uz, ux));
      var lab = K3.label(pt.kind === 'any' ? '3:1' : '2:1', { bg: pt.kind === 'any' ? '#161614' : HEXCOL[pt.kind], ring: '#a89c88', font: 46, size: 30 }); lab.position.set(mx + ux * 34, 20, mz + uz * 34); I3.fixed.add(lab);
    });
  }
  function sync3() {
    if (!V3 || !G) return; var T = V3.T, q = I3.geo, L = legal(); empty3(I3.dyn); I3.hot = [];
    function put(geo, m, x, y, z, ry) { var o = K3.mesh(geo, m); o.position.set(x, y, z); if (ry) o.rotation.y = ry; I3.dyn.add(o); return o; }
    function glow(geo, x, y, z, ry, data) { var o = new T.Mesh(geo, new T.MeshBasicMaterial({ color: '#7fe0d5', transparent: true, opacity: 0.7, depthWrite: false })); o.position.set(x, y, z); if (ry) o.rotation.y = ry; o.userData = data; I3.dyn.add(o); I3.hot.push(o); }
    var pm = PCOL.map(function (c) { return K3.mat(c, { roughness: 0.55 }); }), dark = K3.mat('#2b2927', { roughness: 0.4 });
    G.hexes.forEach(function (x) {
      if (x.num) { var t = K3.label(String(x.num), { bg: '#efe6d2', fg: x.num === 6 || x.num === 8 ? '#b53a22' : '#161614', font: 66, size: 34, opacity: x.id === G.robber ? 0.4 : 1 }); t.position.set(x.x, 27, x.y); I3.dyn.add(t); }
      if (x.id === G.robber) { put(q.robBody, dark, x.x, 20, x.y); put(q.robHead, dark, x.x, 35, x.y); }
      if (L.H.indexOf(x.id) >= 0) glow(q.hexHot, x.x, 11.5, x.y, 0, { h: x.id });
    });
    G.E.forEach(function (e) {
      var a = G.V[e.a], b = G.V[e.b], ry = -Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
      if (e.owner >= 0) put(q.road, pm[e.owner], mx, 12.5, mz, ry); else if (L.E.indexOf(e.id) >= 0) glow(q.roadHot, mx, 13, mz, ry, { e: e.id });
    });
    G.V.forEach(function (v) {
      if (v.owner >= 0) {
        if (v.city) { put(q.hall, pm[v.owner], v.x, 17, v.y); put(q.tower, pm[v.owner], v.x + 8, 23.5, v.y); var r2 = put(q.roof, pm[v.owner], v.x - 6, 29, v.y, Math.PI / 4); r2.scale.set(0.85, 1, 0.85); }
        else { put(q.house, pm[v.owner], v.x, 15.5, v.y); put(q.roof, pm[v.owner], v.x, 26, v.y, Math.PI / 4); }
      }
      if (L.V.indexOf(v.id) >= 0) glow(q.spot, v.x, v.owner >= 0 ? 42 : 19, v.y, 0, { v: v.id });
    });
  }

  function start2() { G = newGame(false); ui = { mode: null, panel: null }; say(G, 'New game. Place your first settlement.'); frame(); static3(); run(); }
  function frame() { var xs = G.V.map(function (v) { return v.x; }), ys = G.V.map(function (v) { return v.y; }), pad = 52; el('is-board').setAttribute('viewBox', [Math.min.apply(null, xs) - pad, Math.min.apply(null, ys) - pad, Math.max.apply(null, xs) - Math.min.apply(null, xs) + 2 * pad, Math.max.apply(null, ys) - Math.min.apply(null, ys) + 2 * pad].join(' ')); }
  function start() {
    if (!wired) { wired = true; var b = el('is-board');
      b.addEventListener('click', function (e) { var t = e.target.closest('.hot'); if (t) pick(t); });
      b.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('hot')) { e.preventDefault(); pick(e.target); } });
      el('is-new').addEventListener('click', start2);
      el('is-view').addEventListener('click', function () { flat = !flat; setView(); });
      try { build3(); } catch (err) { flat = true; el('is-view').hidden = true; }       // no WebGL: fall back to the flat board
      setView(); }
    if (!G) start2();
  }
  (window.GAMES = window.GAMES || {}).island = { start: start, stop: function () {} };

  /* For automated checks: four bots play a whole game with no drawing or waiting. */
  window.__island = {
    hot: function () { var r = V3.canvas.getBoundingClientRect(); return I3.hot.map(function (o) { var v = o.position.clone().project(V3.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }); },
    counts: function () { return { setts: G.V.filter(function (v) { return v.owner === 0; }).length, roads: G.E.filter(function (e) { return e.owner === 0; }).length, phase: G.phase }; },
    sim: async function () {
      var keepG = G, keepFast = fast; fast = true; G = newGame(true);
      var g = G, turns = 0, bad = null;
      while (g.phase === 'setup') botSetup(g);
      while (!g.over && turns < 600) { await botTurn(g, hooks); turns++; g.players.forEach(function (p) { RES.forEach(function (r) { if (p.res[r] < 0 || p.res[r] !== Math.floor(p.res[r])) bad = 'bad count ' + p.name + ' ' + r; }); if (p.roads < 0 || p.setts < 0 || p.cities < 0) bad = 'piece count ' + p.name; }); }
      var out = { over: g.over, winner: g.winner, turns: turns, vp: g.players.map(function (p) { return vp(g, p.id, true); }), lr: g.lr, la: g.la, roads: g.players.map(function (p) { return p.roadLen; }), bad: bad, V: g.V.length, E: g.E.length, hexes: g.hexes.length };
      G = keepG; fast = keepFast; return out;
    },
    state: function () { return G; }
  };
})();
