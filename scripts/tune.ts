import { Level, solve, replay } from '../src/engine';
import { LEVELS } from '../src/levels';
const d = LEVELS.find(l => l.id === process.argv[2])!;
for (const period of [160, 200, 240, 300]) for (const phase of [0, 0.25, 0.5, 0.75]) for (const w of [2, 3]) {
  const def = { ...d, platforms: d.platforms!.map(p => ({ ...p, period, phase, w })) };
  const L = new Level(def), r = solve(L);
  if (!r) continue;
  const win = r.flips.map((f, i) => { let n = 0; for (let k = -8; k <= 8; k++) { if (!k) continue; const fl = r.flips.slice(); fl[i] = f + k; if (replay(L, fl).won) n++; } return n + 1; });
  console.log(period, phase, w, r.ticks, r.flips.length, win.join(','));
}
