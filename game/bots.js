/* BotArena built-in bots — all deterministic. A bot is {id, name, version, blurb, decide(state)}. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BotArenaBots = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function canBid(s) { return s.capacityLeft >= s.order.size && s.order.ceiling > s.order.cost; }
  function clampBid(s, bid) { return Math.max(s.order.cost + 1, Math.min(s.order.ceiling, Math.round(bid))); }

  var Sprint = { id: 'sprint', name: 'Sprint', version: '1', blurb: 'Bids cost+1 to win volume and bank many small profits.',
    decide: function (s) { return canBid(s) ? s.order.cost + 1 : null; } };

  var Marge = { id: 'marge', name: 'Marge', version: '1', blurb: 'Bids for margin, just under the ceiling; happy to lose thin orders.',
    decide: function (s) {
      if (!canBid(s)) return null;
      var bid = Math.max(s.order.cost + 3, s.order.ceiling - 2);
      return bid <= s.order.ceiling && bid - s.order.cost >= 3 ? bid : null;
    } };

  var Taktik = { id: 'taktik', name: 'Taktik', version: '1', blurb: 'Adapts to remaining capacity and orders left: cheap when capacity is plentiful, dear when it runs scarce.',
    decide: function (s) {
      if (!canBid(s)) return null;
      var scarcity = s.capacityLeft / Math.max(1, s.ordersLeft); // capacity per remaining order
      var margin = scarcity > 1.2 ? 1 : scarcity > 0.7 ? 3 : 6;
      return clampBid(s, s.order.cost + margin);
    } };

  var TaktikV2 = { id: 'taktik-v2', name: 'Taktik v2', version: '2', blurb: 'Taktik refined: prices by profit per capacity unit and saves capacity for fat orders late.',
    decide: function (s) {
      if (!canBid(s)) return null;
      var headroom = s.order.ceiling - s.order.cost;
      var scarcity = s.capacityLeft / Math.max(1, s.ordersLeft);
      var share = scarcity > 1.4 ? 0.15 : scarcity > 0.8 ? 0.45 : 0.75;
      if (s.ordersLeft <= 5 && headroom >= 8) share = 0.2; // late fat order: grab it
      var bid = clampBid(s, s.order.cost + Math.max(1, headroom * share));
      return (bid - s.order.cost) / s.order.size >= 0.8 || s.ordersLeft <= 3 ? bid : null;
    } };

  var ZufallFix = { id: 'zufall-fix', name: 'Zufall-fix', version: '1', blurb: 'Seeded pseudo-random bid in the valid range — same seed, same bids, every time.',
    decide: function (s) {
      if (!canBid(s)) return null;
      if (s.rng < 0.1) return null; // occasionally passes, deterministically
      return clampBid(s, s.order.cost + 1 + s.rng * (s.order.ceiling - s.order.cost - 1));
    } };

  var Wall = { id: 'wall', name: 'Wall', version: '1', blurb: 'Only takes orders with big headroom, then bids mid-range. Starves quietly otherwise.',
    decide: function (s) {
      if (!canBid(s)) return null;
      var headroom = s.order.ceiling - s.order.cost;
      if (headroom < 7 && s.ordersLeft > 4) return null;
      return clampBid(s, s.order.cost + Math.max(2, headroom * 0.5));
    } };

  // Parametric custom bot for the Developer page (no eval needed).
  function makeCustomBot(opts) {
    opts = opts || {};
    var marginShare = Math.min(1, Math.max(0, +opts.marginShare || 0.3));
    var minProfit = Math.max(1, Math.round(+opts.minProfit || 2));
    var name = String(opts.name || 'Custom').slice(0, 24) || 'Custom';
    return { id: 'custom-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: name, version: 'custom',
      blurb: 'Custom: bids cost + ' + Math.round(marginShare * 100) + '% of headroom, min profit ' + minProfit + '.',
      decide: function (s) {
        if (!canBid(s)) return null;
        var bid = clampBid(s, s.order.cost + Math.max(minProfit, (s.order.ceiling - s.order.cost) * marginShare));
        return bid - s.order.cost >= minProfit ? bid : null;
      } };
  }

  var ALL_BOTS = [Sprint, Marge, Taktik, ZufallFix, Wall, TaktikV2];
  return { ALL_BOTS: ALL_BOTS, Sprint: Sprint, Marge: Marge, Taktik: Taktik, TaktikV2: TaktikV2,
    ZufallFix: ZufallFix, Wall: Wall, makeCustomBot: makeCustomBot };
});
