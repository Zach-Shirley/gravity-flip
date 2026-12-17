// Scratch: solve candidate rooms from a JSON file and print stats plus the route.
import fs from 'node:fs';
import { Level, solve, replay, startState, step, T, PW, PH, type LevelDef } from '../src/engine';
const defs: LevelDef[] = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const d of defs) {
  const L = new Level(d); const r = solve(L);
  if (!r) { console.log(d.id, 'NO SOLUTION'); continue; }
  const win = r.flips.map((f, i) => { let n = 0; for (let k = -8; k <= 8; k++) { if (!k) continue; const fl = r.flips.slice(); fl[i] = f + k; if (replay(L, fl).won) n++; } return n + 1; });
  const g = L.cells.map(x => x.split('')); const s = startState(L), fl = new Set(r.flips); let n = 0;
  while (!s.won && !s.dead) { const f = fl.has(s.t); step(L, s, f); const i = Math.floor((s.x + PW / 2) / T), j = Math.floor((s.y + PH / 2) / T); if (g[j]?.[i] !== undefined) { if (f) g[j][i] = String(++n % 10); else if (g[j][i] === ' ') g[j][i] = '·'; } }
  console.log(d.id, d.name, `${(r.ticks / 60).toFixed(2)}s flips ${r.flips.length} minwin ${Math.min(...win)} windows ${win.join(',')}`, replay(L, [], 1800).won ? 'IDLE' : '');
  if (process.env.SHOW) console.log(g.map(x => x.join('')).join('\n'));
}
