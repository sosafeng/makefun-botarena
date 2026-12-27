'use strict';
const E = window.BotArenaEngine, B = window.BotArenaBots;
let bots = B.ALL_BOTS.slice();
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FACES = ['🤖','🦾','🧠','🎲','🧱','🚀','👾','🦉'];
const face = bot => FACES[Math.abs(E.hashString(bot.id)) % FACES.length];
const botById = id => bots.find(b => b.id === id) || bots[0];

function fillSelect(sel, selectedId) {
  sel.innerHTML = bots.map(b => `<option value="${esc(b.id)}">${esc(b.name)} (v${esc(b.version)})</option>`).join('');
  if (selectedId) sel.value = selectedId;
}
function fillAllSelects() {
  fillSelect($('arena-a'), $('arena-a').value || 'taktik');
  fillSelect($('arena-b'), $('arena-b').value || 'sprint');
  fillSelect($('replay-a'), $('replay-a').value || 'taktik');
  fillSelect($('replay-b'), $('replay-b').value || 'sprint');
  fillSelect($('cmp-x'), $('cmp-x').value || 'taktik');
  fillSelect($('cmp-y'), $('cmp-y').value || 'taktik-v2');
  $('bot-list').innerHTML = '<table><tr><th></th><th>Bot</th><th>Style</th></tr>' +
    bots.map(b => `<tr><td>${face(b)}</td><td><b>${esc(b.name)}</b> v${esc(b.version)}</td><td>${esc(b.blurb || '')}</td></tr>`).join('') + '</table>';
}

// Tabs
document.querySelectorAll('#tabs button').forEach(btn => btn.onclick = () => {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + btn.dataset.screen));
});
function showScreen(name) { document.querySelector(`#tabs button[data-screen="${name}"]`).click(); }

/* ---------- shared duel rendering ---------- */
// cursor = number of entries revealed (0..60). Scores/capacity are per bot identity A/B.
function stateAt(log, cursor) {
  const cap = { A: E.START_CAPACITY, B: E.START_CAPACITY }, score = { A: 0, B: 0 };
  // capacity resets each leg; walk entries up to cursor
  let leg = 1;
  for (let i = 0; i < cursor; i++) {
    const e = log.entries[i];
    if (e.leg !== leg) { leg = e.leg; cap.A = cap.B = E.START_CAPACITY; }
    const seatBot = e.seatBotIds, idA = log.bots[0].id;
    cap.A = e.capacityAfter[seatBot.indexOf(idA)];
    cap.B = e.capacityAfter[1 - seatBot.indexOf(idA)];
    score.A = log.legScores[0].A && e.leg === 2 ? log.legScores[0].A + e.scoreAfter[seatBot.indexOf(idA)] : e.scoreAfter[seatBot.indexOf(idA)];
    score.B = e.leg === 2 ? log.legScores[0].B + e.scoreAfter[1 - seatBot.indexOf(idA)] : e.scoreAfter[1 - seatBot.indexOf(idA)];
  }
  return { cap, score };
}
function renderStage(el, log, cursor) {
  const botA = botById(log.bots[0].id), botB = botById(log.bots[1].id);
  const names = { [log.bots[0].id]: log.bots[0].name, [log.bots[1].id]: log.bots[1].name };
  const st = stateAt(log, cursor);
  const e = cursor > 0 ? log.entries[cursor - 1] : null;
  const bidFor = id => { if (!e) return '—'; const b = e.bids[e.seatBotIds.indexOf(id)]; return b === null ? 'PASS' : b; };
  const subFor = id => {
    if (!e) return 'ready';
    const seat = e.seatBotIds.indexOf(id);
    return e.valid[seat] ? (e.winnerBotId === id ? `wins +${e.profit} profit` : 'valid, outbid') : esc(e.reasons[seat]);
  };
  const fighter = (bot, side) => `
    <div class="fighter ${e && e.winnerBotId === bot.id ? 'winner' : ''}">
      <div class="face">${face(bot)}</div><h2>${esc(names[bot.id])}</h2>
      <div class="bid">${bidFor(bot.id)}</div><div class="sub">${subFor(bot.id)}</div>
      <div class="bar"><i style="width:${st.cap[side] / E.START_CAPACITY * 100}%"></i></div>
      <div class="sub">capacity left ${st.cap[side]}/${E.START_CAPACITY} · seat ${e ? (e.seatBotIds.indexOf(bot.id) === 0 ? '0 (tie priority)' : '1') : (side === 'A' ? '0' : '1')}</div>
      <div class="score">${st.score[side]} pts</div>
    </div>`;
  const done = cursor >= log.entries.length;
  const center = done
    ? `<div class="order">🏁 Duel over</div><div class="score">${log.totals.A} — ${log.totals.B}</div>
       <div class="why">${log.winner === 'draw' ? 'Draw!' : esc(names[log.winner === 'A' ? log.bots[0].id : log.bots[1].id]) + ' wins the duel 🎉'}</div>
       <div class="sub">leg 1: ${log.legScores[0].A}–${log.legScores[0].B} · leg 2 (seats swapped): ${log.legScores[1].A}–${log.legScores[1].B}</div>`
    : e
      ? `<div class="order">Leg ${e.leg} · Order ${e.orderIndex + 1}/30</div>
         <div>📦 size ${e.size} · cost ${e.cost} · ceiling ${e.ceiling}</div>
         <div class="why">${e.winnerBotId ? esc(names[e.winnerBotId]) + ' wins — ' : 'No winner — '}${esc(e.why)}</div>`
      : `<div class="order">Leg 1 · Order 1/30 next</div><div class="why">Press ▶ Play or Step</div>`;
  el.innerHTML = `<div class="stage">${fighter(botA, 'A')}<div class="center">${center}</div>${fighter(botB, 'B')}</div>`;
}
function renderLog(el, log, cursor) {
  const names = { [log.bots[0].id]: log.bots[0].name, [log.bots[1].id]: log.bots[1].name };
  const rows = log.entries.map((e, i) => {
    const bid = id => { const b = e.bids[e.seatBotIds.indexOf(id)]; return b === null ? 'pass' : b; };
    return `<tr class="${i === cursor - 1 ? 'current' : i >= cursor ? 'dim' : ''}">
      <td>${e.leg}.${e.orderIndex + 1}</td><td>📦${e.size} ≤${e.ceiling}</td>
      <td>${bid(log.bots[0].id)}</td><td>${bid(log.bots[1].id)}</td>
      <td>${e.winnerBotId ? `<span class="win">${esc(names[e.winnerBotId])} +${e.profit}</span>` : '—'}</td>
      <td>${esc(e.why)}</td><td>${e.capacityAfter.join(' / ')}</td></tr>`;
  }).join('');
  el.innerHTML = `<table><tr><th>Order</th><th>Size/ceiling</th><th>${esc(log.bots[0].name)} bid</th><th>${esc(log.bots[1].name)} bid</th><th>Winner</th><th>Why</th><th>Capacity (seats)</th></tr>${rows}</table>`;
  const cur = el.querySelector('tr.current'); if (cur) cur.scrollIntoView({ block: 'nearest' });
}
const metaText = log => `seed: ${log.seed} · duel-log hash: ${log.hash} · ${log.bots[0].name} vs ${log.bots[1].name} · final ${log.totals.A}–${log.totals.B}`;

/* ---------- 1. Arena ---------- */
let arena = { log: null, cursor: 0, timer: null };
function arenaRender() {
  $('arena-meta').textContent = metaText(arena.log) + ` · revealed ${arena.cursor}/60`;
  renderStage($('arena-stage'), arena.log, arena.cursor);
  renderLog($('arena-log'), arena.log, arena.cursor);
  $('arena-play').textContent = arena.timer ? '⏸ Pause' : (arena.cursor >= 60 ? '↺ Replay' : '▶ Play');
}
function arenaNew() {
  stopArena();
  arena.log = E.playDuel(botById($('arena-a').value), botById($('arena-b').value), $('arena-seed').value.trim() || '42');
  arena.cursor = 0; arenaRender();
}
function stopArena() { if (arena.timer) { clearInterval(arena.timer); arena.timer = null; } }
$('arena-new').onclick = arenaNew;
$('arena-random').onclick = () => { $('arena-seed').value = Math.floor(Math.random() * 100000); arenaNew(); };
$('arena-step').onclick = () => { stopArena(); arena.cursor = Math.min(60, arena.cursor + 1); arenaRender(); };
$('arena-back').onclick = () => { stopArena(); arena.cursor = Math.max(0, arena.cursor - 1); arenaRender(); };
$('arena-play').onclick = () => {
  if (arena.timer) { stopArena(); arenaRender(); return; }
  if (arena.cursor >= 60) arena.cursor = 0;
  arena.timer = setInterval(() => {
    arena.cursor++;
    if (arena.cursor >= 60) stopArena();
    arenaRender();
  }, +$('arena-speed').value);
  arenaRender();
};
$('arena-speed').onchange = () => { if (arena.timer) { $('arena-play').click(); $('arena-play').click(); } };

/* ---------- 2. Replay ---------- */
let replay = { log: null, cursor: 0 };
function replayRender() {
  $('replay-meta').textContent = metaText(replay.log) + ` · stepped to order ${replay.cursor}/60`;
  $('replay-slider').value = replay.cursor;
  renderStage($('replay-stage'), replay.log, replay.cursor);
  renderLog($('replay-log'), replay.log, replay.cursor);
}
function loadReplay(aId, bId, seed, cursor) {
  $('replay-a').value = aId; $('replay-b').value = bId; $('replay-seed').value = seed;
  replay.log = E.playDuel(botById(aId), botById(bId), seed);
  replay.cursor = cursor == null ? 60 : cursor;
  replayRender();
}
$('replay-load').onclick = () => loadReplay($('replay-a').value, $('replay-b').value, $('replay-seed').value.trim() || '42', 0);
$('replay-step').onclick = () => { replay.cursor = Math.min(60, replay.cursor + 1); replayRender(); };
$('replay-back').onclick = () => { replay.cursor = Math.max(0, replay.cursor - 1); replayRender(); };
$('replay-slider').oninput = e => { replay.cursor = +e.target.value; replayRender(); };

/* ---------- 3. Leaderboard ---------- */
$('lb-run').onclick = () => {
  const seeds = $('lb-seeds').value.split(',').map(s => s.trim()).filter(Boolean);
  const { rows, duels } = E.leaderboard(B.ALL_BOTS, seeds.length ? seeds : [1, 2, 3]);
  $('lb-out').innerHTML = `
    <div class="card"><h3>🏆 Standings (${duels.length} duels)</h3>
    <table><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>League points</th><th>Avg score</th></tr>
    ${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${face(botById(r.id))} <b>${esc(r.name)}</b></td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.avgScore}</td></tr>`).join('')}
    </table></div>
    <div class="card"><h3>All duels — click to replay</h3><div class="logwrap"><table>
    <tr><th>Match</th><th>Seed</th><th>Score</th><th>Hash</th></tr>
    ${duels.map(d => `<tr class="clickable" data-a="${esc(d.aId)}" data-b="${esc(d.bId)}" data-seed="${esc(d.seed)}">
      <td>${esc(botById(d.aId).name)} vs ${esc(botById(d.bId).name)}</td><td>${esc(d.seed)}</td>
      <td>${d.totals.A}–${d.totals.B} ${d.winner === 'draw' ? '(draw)' : ''}</td><td><code>${d.hash}</code></td></tr>`).join('')}
    </table></div></div>`;
  document.querySelectorAll('#lb-out tr.clickable').forEach(tr => tr.onclick = () => {
    loadReplay(tr.dataset.a, tr.dataset.b, tr.dataset.seed, 60); showScreen('replay');
  });
};

/* ---------- 4. Version comparison ---------- */
$('cmp-run').onclick = () => {
  const x = botById($('cmp-x').value), y = botById($('cmp-y').value);
  const opponents = B.ALL_BOTS.filter(b => b.id !== x.id && b.id !== y.id).slice(0, 3);
  const seeds = $('cmp-seeds').value.split(',').map(s => s.trim()).filter(Boolean);
  const r = E.compareVersions(x, y, opponents, seeds.length ? seeds : [11, 22, 33]);
  const verdict = r.diff > 0 ? `✅ ${esc(r.y)} is better by ${r.diff} points` : r.diff < 0 ? `❌ ${esc(r.y)} is worse by ${-r.diff} points` : '➖ Identical totals';
  $('cmp-out').innerHTML = `
    <div class="card"><h3>${esc(r.x)} → ${esc(r.y)} · opponents: ${opponents.map(o => esc(o.name)).join(', ')} · seeds ${r.seeds.join(', ')}</h3>
    <table><tr><th>Opponent</th><th>${esc(r.x)} score</th><th>${esc(r.y)} score</th><th>Difference (Y−X)</th></tr>
    ${r.perOpponent.map(p => `<tr><td>${esc(p.opponent)}</td><td>${p.xScore}</td><td>${p.yScore}</td>
      <td class="${p.diff > 0 ? 'win' : p.diff < 0 ? 'lose' : ''}">${p.diff > 0 ? '+' : ''}${p.diff}</td></tr>`).join('')}
    <tr><td><b>Total</b></td><td><b>${r.totalX}</b></td><td><b>${r.totalY}</b></td><td><b>${r.diff > 0 ? '+' : ''}${r.diff}</b></td></tr></table>
    <p class="score" style="font-size:19px">${verdict}</p></div>
    <div class="card"><h3>Orders where the result changed (${r.changed.length})</h3>
    ${r.changed.length ? `<div class="logwrap"><table><tr><th>Opponent</th><th>Seed</th><th>Order</th><th>Size/ceiling</th><th>${esc(r.x)} bid → profit</th><th>${esc(r.y)} bid → profit</th></tr>
      ${r.changed.map(c => `<tr><td>${esc(c.opponent)}</td><td>${esc(c.seed)}</td><td>${c.leg}.${c.orderIndex + 1}</td><td>📦${c.size} ≤${c.ceiling}</td>
        <td>${c.xBid === null ? 'pass' : c.xBid} → ${c.xProfit}</td><td>${c.yBid === null ? 'pass' : c.yBid} → ${c.yProfit}</td></tr>`).join('')}
      </table></div>` : '<p>No order changed — the two versions play identically on these seeds.</p>'}
    </div>`;
};

/* ---------- 5. Developer ---------- */
$('custom-share').oninput = e => $('custom-share-val').textContent = e.target.value + '%';
$('custom-add').onclick = () => {
  const bot = B.makeCustomBot({ name: $('custom-name').value, marginShare: $('custom-share').value / 100, minProfit: $('custom-min').value });
  bots = bots.filter(b => b.id !== bot.id).concat(bot);
  fillAllSelects();
  $('arena-b').value = bot.id; arenaNew();
  $('custom-msg').textContent = `Added "${bot.name}" — selected as Bot B in the Arena.`;
  showScreen('arena');
};
$('json-export').onclick = () => {
  $('json-box').value = JSON.stringify(arena.log, null, 2);
  $('json-msg').textContent = `Exported seed ${arena.log.seed}, hash ${arena.log.hash}.`;
};
$('json-download').onclick = () => {
  if (!$('json-box').value) $('json-export').click();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([$('json-box').value], { type: 'application/json' }));
  a.download = `botarena-duel-seed-${arena.log.seed}-${arena.log.hash}.json`; a.click();
  URL.revokeObjectURL(a.href);
};
$('json-import').onclick = () => {
  try {
    const log = JSON.parse($('json-box').value);
    if (log.game !== 'BotArena' || !Array.isArray(log.entries) || log.entries.length !== 60) throw new Error('not a BotArena duel log (need 60 entries)');
    const recomputed = E.hashLog(log);
    const ok = recomputed === log.hash;
    // Replay it if both bots are known locally; otherwise just verify the hash.
    const known = log.bots.every(b => bots.some(x => x.id === b.id));
    let replayNote = 'bots not installed locally, hash check only';
    if (known) {
      const fresh = E.playDuel(botById(log.bots[0].id), botById(log.bots[1].id), log.seed);
      replayNote = fresh.hash === log.hash ? 'replayed from seed — identical log ✅' : 'replayed from seed — log differs (bots changed?)';
      loadReplay(log.bots[0].id, log.bots[1].id, log.seed, 60);
    }
    $('json-msg').textContent = `${ok ? '✅ Hash verified' : '❌ Hash mismatch'} (stored ${log.hash}, recomputed ${recomputed}); ${replayNote}. Final ${log.totals.A}–${log.totals.B}.`;
    if (known) showScreen('replay');
  } catch (err) { $('json-msg').textContent = '❌ Import failed: ' + err.message; }
};

/* ---------- init: deep-linkable state (?screen=&a=&b=&seed=&cursor=) ---------- */
fillAllSelects();
const q = new URLSearchParams(location.search);
if (q.get('a')) { $('arena-a').value = q.get('a'); $('replay-a').value = q.get('a'); }
if (q.get('b')) { $('arena-b').value = q.get('b'); $('replay-b').value = q.get('b'); }
if (q.get('seed')) { $('arena-seed').value = q.get('seed'); $('replay-seed').value = q.get('seed'); }
arenaNew();
arena.cursor = Math.min(60, Math.max(0, +(q.get('cursor') || 0))); arenaRender();
loadReplay($('replay-a').value, $('replay-b').value, $('replay-seed').value, Math.min(60, Math.max(0, +(q.get('cursor') || 37))));
$('lb-run').click(); $('cmp-run').click();
if (q.get('screen')) showScreen(q.get('screen'));
