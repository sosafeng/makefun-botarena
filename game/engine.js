/* BotArena engine — deterministic sealed-bid delivery duels. UMD: browser + Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BotArenaEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var ORDERS_PER_LEG = 30, START_CAPACITY = 24, COST_PER_UNIT = 3;

  function hashString(str) {
    var h = 0x811c9dc5;
    str = String(str);
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function generateOrders(seed) {
    var rng = mulberry32(hashString('botarena:' + seed));
    var orders = [];
    for (var i = 0; i < ORDERS_PER_LEG; i++) {
      var size = 1 + Math.floor(rng() * 5);            // 1..5
      var cost = size * COST_PER_UNIT;
      // Ceiling within the brief's 8..28, biased so most orders can profit.
      var lo = Math.max(8, cost + 1);
      var ceiling = lo + Math.floor(rng() * (28 - lo + 1));
      orders.push({ index: i, size: size, cost: cost, ceiling: ceiling });
    }
    return orders;
  }
  function validateBid(bid, order, capacityLeft) {
    if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
    if (!Number.isInteger(bid)) return { valid: false, reason: 'bid is not an integer' };
    if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity (' + capacityLeft + ' < ' + order.size + ')' };
    if (bid <= order.cost) return { valid: false, reason: 'bid ' + bid + ' not above cost ' + order.cost };
    if (bid > order.ceiling) return { valid: false, reason: 'bid ' + bid + ' above ceiling ' + order.ceiling };
    return { valid: true, reason: 'valid' };
  }
  function decide(bot, state) {
    try { return bot.decide(state); } catch (e) { return null; }
  }
  // One leg: seat0 bot has tie priority. Returns entries + per-seat totals.
  function playLeg(orders, seatBots, seed, leg) {
    var capacity = [START_CAPACITY, START_CAPACITY], score = [0, 0], entries = [];
    orders.forEach(function (order, i) {
      var bids = [], checks = [];
      for (var seat = 0; seat < 2; seat++) {
        var rng = mulberry32(hashString(seed + ':' + leg + ':' + i + ':' + seat));
        var state = {
          seed: String(seed), leg: leg, seat: seat, orderIndex: i,
          ordersLeft: ORDERS_PER_LEG - i, // including current
          order: { size: order.size, ceiling: order.ceiling, cost: order.cost },
          capacityLeft: capacity[seat], score: score[seat],
          rng: rng(), // deterministic per (seed, leg, order, seat)
        };
        var bid = decide(seatBots[seat], state);
        bids.push(bid === undefined ? null : bid);
        checks.push(validateBid(bid, order, capacity[seat]));
      }
      var winnerSeat = -1, why;
      if (checks[0].valid && checks[1].valid) {
        if (bids[0] < bids[1]) { winnerSeat = 0; why = 'lower bid (' + bids[0] + ' < ' + bids[1] + ')'; }
        else if (bids[1] < bids[0]) { winnerSeat = 1; why = 'lower bid (' + bids[1] + ' < ' + bids[0] + ')'; }
        else { winnerSeat = 0; why = 'equal bids (' + bids[0] + ') — seat priority wins'; }
      } else if (checks[0].valid) { winnerSeat = 0; why = 'only valid bid (opponent: ' + checks[1].reason + ')'; }
      else if (checks[1].valid) { winnerSeat = 1; why = 'only valid bid (opponent: ' + checks[0].reason + ')'; }
      else why = 'no valid bid (' + checks[0].reason + ' / ' + checks[1].reason + ')';
      var profit = 0;
      if (winnerSeat >= 0) {
        profit = bids[winnerSeat] - order.cost;
        capacity[winnerSeat] -= order.size;
        score[winnerSeat] += profit;
      }
      entries.push({
        leg: leg, orderIndex: i, size: order.size, cost: order.cost, ceiling: order.ceiling,
        seatBotIds: [seatBots[0].id, seatBots[1].id], bids: bids,
        valid: [checks[0].valid, checks[1].valid], reasons: [checks[0].reason, checks[1].reason],
        winnerSeat: winnerSeat, winnerBotId: winnerSeat >= 0 ? seatBots[winnerSeat].id : null,
        profit: profit, why: why,
        capacityAfter: capacity.slice(), scoreAfter: score.slice(),
      });
    });
    return { entries: entries, score: score, capacity: capacity };
  }
  // Full duel: same 30 orders twice, seats swapped in leg 2.
  function playDuel(botA, botB, seed) {
    seed = String(seed);
    var orders = generateOrders(seed);
    var leg1 = playLeg(orders, [botA, botB], seed, 1);
    var leg2 = playLeg(orders, [botB, botA], seed, 2);
    var totalA = leg1.score[0] + leg2.score[1];
    var totalB = leg1.score[1] + leg2.score[0];
    var log = {
      game: 'BotArena', version: 1, seed: seed,
      bots: [{ id: botA.id, name: botA.name, version: botA.version || '1' },
             { id: botB.id, name: botB.name, version: botB.version || '1' }],
      orders: orders, entries: leg1.entries.concat(leg2.entries),
      legScores: [{ A: leg1.score[0], B: leg1.score[1] }, { A: leg2.score[1], B: leg2.score[0] }],
      totals: { A: totalA, B: totalB },
      winner: totalA > totalB ? 'A' : totalB > totalA ? 'B' : 'draw',
    };
    log.hash = hashLog(log);
    return log;
  }
  function hashLog(log) {
    var copy = {}; Object.keys(log).forEach(function (k) { if (k !== 'hash') copy[k] = log[k]; });
    return ('0000000' + hashString(JSON.stringify(copy)).toString(16)).slice(-8);
  }
  function leaderboard(bots, seeds) {
    seeds = seeds && seeds.length ? seeds : [1, 2, 3];
    var table = {};
    bots.forEach(function (b) { table[b.id] = { id: b.id, name: b.name, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0, duels: 0 }; });
    var duels = [];
    for (var i = 0; i < bots.length; i++) for (var j = 0; j < bots.length; j++) {
      if (i === j) continue; // each ordered pair: both seat orders
      seeds.forEach(function (seed) {
        var log = playDuel(bots[i], bots[j], seed);
        duels.push({ aId: bots[i].id, bId: bots[j].id, seed: String(seed), totals: log.totals, winner: log.winner, hash: log.hash });
        var A = table[bots[i].id], B = table[bots[j].id];
        A.duels++; B.duels++; A.scoreSum += log.totals.A; B.scoreSum += log.totals.B;
        if (log.winner === 'A') { A.wins++; B.losses++; A.points += 3; }
        else if (log.winner === 'B') { B.wins++; A.losses++; B.points += 3; }
        else { A.draws++; B.draws++; A.points += 1; B.points += 1; }
      });
    }
    var rows = Object.keys(table).map(function (k) {
      var r = table[k]; r.avgScore = r.duels ? +(r.scoreSum / r.duels).toFixed(2) : 0; return r;
    }).sort(function (a, b) { return b.points - a.points || b.avgScore - a.avgScore || a.name.localeCompare(b.name); });
    return { rows: rows, duels: duels, seeds: seeds.map(String) };
  }
  // X vs Y against the same opponents on the same seeds; list changed orders.
  function compareVersions(botX, botY, opponents, seeds) {
    seeds = seeds && seeds.length ? seeds : [11, 22, 33];
    var perOpponent = [], changed = [], totalX = 0, totalY = 0;
    opponents.forEach(function (opp) {
      var sx = 0, sy = 0;
      seeds.forEach(function (seed) {
        var lx = playDuel(botX, opp, seed), ly = playDuel(botY, opp, seed);
        sx += lx.totals.A; sy += ly.totals.A;
        lx.entries.forEach(function (ex, idx) {
          var ey = ly.entries[idx];
          // Compare from the tested bot's perspective (it is "A" in both duels).
          var xWon = ex.winnerBotId === botX.id, yWon = ey.winnerBotId === botY.id;
          var xProfit = xWon ? ex.profit : 0, yProfit = yWon ? ey.profit : 0;
          if (xWon !== yWon || xProfit !== yProfit) {
            changed.push({ opponent: opp.name, seed: String(seed), leg: ex.leg, orderIndex: ex.orderIndex,
              size: ex.size, ceiling: ex.ceiling, xBid: ex.bids[ex.seatBotIds.indexOf(botX.id)],
              yBid: ey.bids[ey.seatBotIds.indexOf(botY.id)], xProfit: xProfit, yProfit: yProfit });
          }
        });
      });
      perOpponent.push({ opponent: opp.name, xScore: sx, yScore: sy, diff: sy - sx });
      totalX += sx; totalY += sy;
    });
    return { x: botX.name, y: botY.name, perOpponent: perOpponent, totalX: totalX, totalY: totalY, diff: totalY - totalX, changed: changed, seeds: seeds.map(String) };
  }
  return { ORDERS_PER_LEG: ORDERS_PER_LEG, START_CAPACITY: START_CAPACITY, COST_PER_UNIT: COST_PER_UNIT,
    hashString: hashString, mulberry32: mulberry32, generateOrders: generateOrders,
    validateBid: validateBid, playLeg: playLeg, playDuel: playDuel, hashLog: hashLog,
    leaderboard: leaderboard, compareVersions: compareVersions };
});
