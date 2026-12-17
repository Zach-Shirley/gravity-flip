// Solve and score a JSON list of draft rooms: fastest route, tap windows and careful-player clear rate.
// usage: node scripts/score.cjs drafts.json
import fs from 'node:fs';
import { Level, replay, solve, type LevelDef } from '../src/engine';
const J = 3, N = 200;
export function careful(L: Level, def: LevelDef) {
  let safe = solve(new Level(def, 2)); if (!safe || !replay(L, safe.flips).won) safe = solve(L); if (!safe) return -1;
  let f = safe.flips.slice();
  const shift = (a: number[], i: number, k: number) => a.map((t, j) => (j >= i ? t + k : t));
  for (let i = 0; i < f.length; i++) { let lo = 0, hi = 0; while (lo > -20 && replay(L, shift(f, i, lo - 1)).won) lo--; while (hi < 20 && replay(L, shift(f, i, hi + 1)).won) hi++; f = shift(f, i, Math.round((lo + hi) / 2)); }
  let seed = 7, w = 0; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < N; k++) { let p = 0, pr = 0; const g = f.map(t => { const r = Math.max(pr + 1, pr + (t - p) + Math.round((rnd() * 2 - 1) * J)); p = t; pr = r; return r; }); if (replay(L, g).won) w++; }
  return Math.round(w / N * 100);
}
for (const d of JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) as LevelDef[]) {
  const L = new Level(d), r = solve(L);
  if (!r) { console.log(d.id.padEnd(5), d.name.padEnd(16), 'NO SOLUTION'); continue; }
  const idle = replay(L, [], 1800).won;
  console.log(d.id.padEnd(5), d.name.padEnd(16), `${(r.ticks / 60).toFixed(2)}s flips ${r.flips.length}`, idle ? 'IDLE' : `careful ${careful(L, d)}%`);
}
