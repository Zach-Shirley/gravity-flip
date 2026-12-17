// Solves every level (or the ids given) and writes src/solutions.json: the fastest flip list per level.
// Run: npx esbuild scripts/solve.ts --bundle --platform=node --outfile=scripts/solve.cjs && node scripts/solve.cjs [ids...]
import fs from 'node:fs';
import { Level, replay, solve, startState, step } from '../src/engine';
import { LEVELS } from '../src/levels';
const file = 'src/solutions.json';
const out: Record<string, { flips: number[]; ticks: number }> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const want = process.argv.slice(2);
for (const d of LEVELS) {
  if (want.length && !want.includes(d.id)) continue;
  const L = new Level(d), t0 = Date.now();
  const bad = d.map.findIndex(r => r.length !== 16);
  const idle = replay(L, [], 60 * 30);
  const r = solve(L);
  if (!r) { console.log(d.id.padEnd(5), d.name.padEnd(16), 'NO SOLUTION', `${Date.now() - t0}ms`, bad >= 0 ? `row ${bad} len` : ''); delete out[d.id]; continue; }
  // how forgiving is the route: for each flip, how many ticks either side still win (others fixed)
  const win = r.flips.map((f, i) => { let n = 0; for (let k = -8; k <= 8; k++) { if (!k) continue; const fl = r.flips.slice(); fl[i] = f + k; if (replay(L, fl).won) n++; } return n + 1; });
  out[d.id] = { flips: r.flips, ticks: r.ticks };
  console.log(d.id.padEnd(5), d.name.padEnd(16), `${(r.ticks / 60).toFixed(2)}s`, `flips ${r.flips.length}`, `windows ${win.join(',')}`, idle.won ? 'IDLE-WINS' : '', `${r.states} st ${Date.now() - t0}ms`, bad >= 0 ? `row ${bad} len` : '');
}
fs.writeFileSync(file, JSON.stringify(out, null, 0).replace(/\},"/g, '},\n"') + '\n');
void startState; void step;
