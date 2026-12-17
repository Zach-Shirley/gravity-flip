// Design helper: in a hand-drawn room, cells marked ? (floor side: ?, ceiling side: ! ) are candidate spikes.
// Tries subsets and prints the solvable versions with the most flips whose every tap has a window of 4+ ticks.
import fs from 'node:fs';
import { Level, solve, replay, type LevelDef } from '../src/engine';
const base: LevelDef = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const minWin = Number(process.env.MINWIN || 4), need = Number(process.env.MINSP || 0);
const spots: [number, number, string][] = [];
base.map.forEach((r, j) => [...r].forEach((c, i) => { if (c === '?') spots.push([j, i, '^']); if (c === '!') spots.push([j, i, 'v']); }));
const res: { map: string[]; flips: number; ticks: number; win: number; cnt: number }[] = [];
const N = spots.length, limit = Math.min(1 << N, 4096);
for (let m = 0; m < limit; m++) {
  const mask = N <= 12 ? m : Math.floor(Math.random() * (1 << N));
  let cnt = 0; for (let k = 0; k < N; k++) if (mask & (1 << k)) cnt++;
  if (cnt < need) continue;
  const g = base.map.map(r => r.split(''));
  spots.forEach(([j, i, c], k) => { g[j][i] = mask & (1 << k) ? c : ' '; });
  const map = g.map(r => r.join('')), L = new Level({ ...base, map }), r = solve(L, 3600, 400000);
  if (!r || replay(L, [], 1800).won) continue;
  const win = Math.min(...r.flips.map((f, i) => { let n = 0; for (let k = -8; k <= 8; k++) { if (!k) continue; const fl = r.flips.slice(); fl[i] = f + k; if (replay(L, fl).won) n++; } return n + 1; }));
  if (win < minWin) continue;
  res.push({ map, flips: r.flips.length, ticks: r.ticks, win, cnt });
}
res.sort((a, b) => b.flips - a.flips || b.cnt - a.cnt || b.ticks - a.ticks);
for (const x of res.slice(0, Number(process.env.TOP || 3))) console.log(`flips ${x.flips} time ${(x.ticks / 60).toFixed(2)} minwin ${x.win}\n` + x.map.map(r => JSON.stringify(r)).join(',\n'));
console.log(`${res.length} good of ${limit}`);
