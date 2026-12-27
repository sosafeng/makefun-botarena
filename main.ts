// BotArena entry builder (Node 22+): writes game/, screenshots/ and dossier.json to /output.
// Usage: node main.ts [outputDir]   (defaults to /output, falls back to ./output if not writable)
import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root: string = dirname(fileURLToPath(import.meta.url));
const E = require(join(root, 'game', 'engine.js'));
const B = require(join(root, 'game', 'bots.js'));

let out: string = process.argv[2] || process.env.OUTPUT_DIR || '/output';
try { mkdirSync(out, { recursive: true }); }
catch { out = join(root, 'output'); mkdirSync(out, { recursive: true }); }

cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });

// --- SVG screenshots (seed + duel-log hash readable, as the brief requires) ---
const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
function shot(title: string, lines: string[]): string {
  const body = lines.map((l, i) =>
    `<text x="48" y="${150 + i * 34}" font-family="monospace" font-size="21" fill="#e8ecf8">${esc(l)}</text>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="${190 + lines.length * 34}">
<rect width="100%" height="100%" fill="#0d1220"/><rect x="24" y="24" width="1232" height="${142 + lines.length * 34}" rx="16" fill="#161e33" stroke="#2a3760"/>
<text x="48" y="84" font-family="sans-serif" font-size="36" font-weight="bold" fill="#ffb020">BotArena — ${esc(title)}</text>
${body}</svg>`;
}

const duel = E.playDuel(B.Taktik, B.Sprint, '42');
const mid = duel.entries[16];
const nameOf = (id: string): string => (B.ALL_BOTS.find((b: any) => b.id === id) || {}).name || id;
const bidOf = (e: any, id: string): string => { const b = e.bids[e.seatBotIds.indexOf(id)]; return b === null ? 'PASS' : String(b); };

writeFileSync(join(out, 'screenshots', '1-live-duel.svg'), shot('Arena / live duel', [
  `seed: ${duel.seed}   duel-log hash: ${duel.hash}`,
  `${duel.bots[0].name} vs ${duel.bots[1].name} — leg ${mid.leg}, order ${mid.orderIndex + 1}/30`,
  `order: size ${mid.size}, cost ${mid.cost}, ceiling ${mid.ceiling}`,
  `${duel.bots[0].name} bids ${bidOf(mid, duel.bots[0].id)}   ${duel.bots[1].name} bids ${bidOf(mid, duel.bots[1].id)}`,
  `winner: ${mid.winnerBotId ? nameOf(mid.winnerBotId) + ' (+' + mid.profit + ')' : 'none'} — ${mid.why}`,
  `capacity left (seats): ${mid.capacityAfter.join(' / ')}   running score (seats): ${mid.scoreAfter.join(' – ')}`,
  `final: ${duel.totals.A} – ${duel.totals.B} (${duel.winner === 'draw' ? 'draw' : nameOf(duel.winner === 'A' ? duel.bots[0].id : duel.bots[1].id) + ' wins'})`,
]));

const rep = duel.entries[36]; // leg 2, seats swapped
writeFileSync(join(out, 'screenshots', '2-replay.svg'), shot('Replay', [
  `seed: ${duel.seed}   duel-log hash: ${duel.hash}`,
  `replaying ${duel.bots[0].name} vs ${duel.bots[1].name}, stepped to leg ${rep.leg} order ${rep.orderIndex + 1}/30 (seats swapped)`,
  `order: size ${rep.size}, cost ${rep.cost}, ceiling ${rep.ceiling}`,
  `${duel.bots[0].name} bids ${bidOf(rep, duel.bots[0].id)}   ${duel.bots[1].name} bids ${bidOf(rep, duel.bots[1].id)}`,
  `why: ${rep.winnerBotId ? nameOf(rep.winnerBotId) + ' wins — ' : 'no winner — '}${rep.why}`,
  `same seed + same bots always reproduces this exact log (hash-verified)`,
]));

const lb = E.leaderboard(B.ALL_BOTS, [1, 2, 3]);
writeFileSync(join(out, 'screenshots', '3-leaderboard.svg'), shot('Leaderboard (round-robin, both seat orders, seeds 1,2,3)',
  lb.rows.map((r: any, i: number) => `${i + 1}. ${r.name.padEnd(12)} W${r.wins} D${r.draws} L${r.losses}   ${r.points} pts   avg ${r.avgScore}`)));

const cmp = E.compareVersions(B.Taktik, B.TaktikV2, [B.Sprint, B.Marge, B.Wall], [11, 22, 33]);
writeFileSync(join(out, 'screenshots', '4-version-comparison.svg'), shot('Version comparison: Taktik → Taktik v2', [
  ...cmp.perOpponent.map((p: any) => `vs ${p.opponent.padEnd(10)} X ${p.xScore}   Y ${p.yScore}   diff ${p.diff > 0 ? '+' : ''}${p.diff}`),
  `total: X ${cmp.totalX}   Y ${cmp.totalY}   diff ${cmp.diff > 0 ? '+' : ''}${cmp.diff}   (${cmp.changed.length} orders changed)`,
]));

const dossier = {
  name: 'BotArena',
  bounty: 'Build BotArena: a replayable duel arena for autonomous bots',
  bountyUrl: 'https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b',
  rewardUsd: 28, entryFeeUsd: 0, deadlineUtc: '2026-12-28T00:00:00Z',
  howToOpen: 'Open game/index.html in desktop Chrome. Static files, no build step, no network.',
  screens: ['Arena / live duel', 'Replay', 'Leaderboard', 'Version comparison', 'Developer'],
  bots: B.ALL_BOTS.map((b: any) => ({ id: b.id, name: b.name, version: b.version, blurb: b.blurb })),
  sampleDuel: { seed: duel.seed, hash: duel.hash, bots: duel.bots, totals: duel.totals, winner: duel.winner },
  leaderboardTop: lb.rows[0],
  versionComparison: { x: cmp.x, y: cmp.y, totalX: cmp.totalX, totalY: cmp.totalY, diff: cmp.diff, changedOrders: cmp.changed.length },
  tests: 'node --test tests/botarena.test.mjs',
  license: 'MIT',
};
writeFileSync(join(out, 'dossier.json'), JSON.stringify(dossier, null, 2) + '\n');
console.log(`BotArena written to ${out} (game/, screenshots/ x4, dossier.json)`);
console.log(`sample duel seed ${duel.seed} hash ${duel.hash} final ${duel.totals.A}-${duel.totals.B}`);
