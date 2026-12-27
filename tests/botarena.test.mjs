import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../game/engine.js');
const B = require('../game/bots.js');

test('orders: 30, size 1-5, ceiling 8-28, cost 3/unit', () => {
  for (const seed of ['1', '42', 'hello', '99999']) {
    const orders = E.generateOrders(seed);
    assert.equal(orders.length, 30);
    for (const o of orders) {
      assert.ok(o.size >= 1 && o.size <= 5);
      assert.ok(o.ceiling >= 8 && o.ceiling <= 28);
      assert.equal(o.cost, o.size * 3);
    }
  }
});

test('determinism: same seed + bots = identical log and hash', () => {
  const a = E.playDuel(B.Taktik, B.Sprint, '42');
  const b = E.playDuel(B.Taktik, B.Sprint, '42');
  assert.deepEqual(a, b);
  assert.match(a.hash, /^[0-9a-f]{8}$/);
  assert.equal(E.hashLog(a), a.hash);
  assert.notEqual(E.playDuel(B.Taktik, B.Sprint, '43').hash, a.hash);
});

test('duel structure: 60 entries, seats swapped, totals add up', () => {
  const log = E.playDuel(B.Marge, B.ZufallFix, '7');
  assert.equal(log.entries.length, 60);
  assert.deepEqual(log.entries[0].seatBotIds, ['marge', 'zufall-fix']);
  assert.deepEqual(log.entries[30].seatBotIds, ['zufall-fix', 'marge']);
  assert.deepEqual(log.entries.slice(0, 30).map(e => e.size), log.entries.slice(30).map(e => e.size));
  assert.equal(log.totals.A, log.legScores[0].A + log.legScores[1].A);
  assert.equal(log.totals.B, log.legScores[0].B + log.legScores[1].B);
  const profitSum = log.entries.reduce((s, e) => s + e.profit, 0);
  assert.equal(profitSum, log.totals.A + log.totals.B);
});

test('bid rules: valid only above cost, <= ceiling, enough capacity', () => {
  const order = { size: 2, cost: 6, ceiling: 20 };
  assert.equal(E.validateBid(6, order, 24).valid, false);
  assert.equal(E.validateBid(21, order, 24).valid, false);
  assert.equal(E.validateBid(7, order, 1).valid, false);
  assert.equal(E.validateBid(null, order, 24).valid, false);
  assert.equal(E.validateBid(7.5, order, 24).valid, false);
  assert.equal(E.validateBid(7, order, 24).valid, true);
});

test('lowest valid bid wins; tie goes to seat priority; capacity spent', () => {
  const mk = (id, bid) => ({ id, name: id, version: '1', decide: () => bid });
  const log = E.playDuel(mk('low', 10), mk('high', 12), '5');
  // Where both bids are valid, 'low' must win; profit = bid - cost.
  for (const e of log.entries.filter(e => e.valid[0] && e.valid[1])) {
    assert.equal(e.winnerBotId, 'low');
    assert.equal(e.profit, 10 - e.cost);
  }
  const tie = E.playDuel(mk('x', 10), mk('y', 10), '5');
  for (const e of tie.entries.filter(e => e.valid[0] && e.valid[1])) assert.equal(e.winnerSeat, 0);
});

test('all built-in bots are deterministic and never crash a duel', () => {
  assert.ok(B.ALL_BOTS.length >= 4);
  for (const bot of B.ALL_BOTS) {
    const l1 = E.playDuel(bot, B.Sprint, '123');
    const l2 = E.playDuel(bot, B.Sprint, '123');
    assert.equal(l1.hash, l2.hash, bot.name);
  }
});

test('leaderboard: every ordered pair, points 3/1/0 consistent', () => {
  const { rows, duels } = E.leaderboard(B.ALL_BOTS, [1, 2]);
  assert.equal(rows.length, B.ALL_BOTS.length);
  assert.equal(duels.length, B.ALL_BOTS.length * (B.ALL_BOTS.length - 1) * 2);
  for (const r of rows) {
    assert.equal(r.points, r.wins * 3 + r.draws);
    assert.equal(r.wins + r.draws + r.losses, r.duels);
  }
  assert.ok(rows[0].points >= rows[rows.length - 1].points);
});

test('version comparison: same opponents/seeds, diff and changed orders', () => {
  const opps = [B.Sprint, B.Marge, B.Wall];
  const r = E.compareVersions(B.Taktik, B.TaktikV2, opps, [11, 22, 33]);
  assert.equal(r.perOpponent.length, 3);
  assert.equal(r.diff, r.totalY - r.totalX);
  assert.equal(r.diff, r.perOpponent.reduce((s, p) => s + p.diff, 0));
  for (const c of r.changed) assert.notEqual(c.xProfit, c.yProfit);
  const same = E.compareVersions(B.Taktik, B.Taktik, opps, [11]);
  assert.equal(same.diff, 0);
  assert.equal(same.changed.length, 0);
});

test('custom bot builder produces a playable deterministic bot', () => {
  const bot = B.makeCustomBot({ name: 'Mine!', marginShare: 0.5, minProfit: 2 });
  assert.equal(E.playDuel(bot, B.Marge, '9').hash, E.playDuel(bot, B.Marge, '9').hash);
});
