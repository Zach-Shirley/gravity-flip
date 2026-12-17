// Tune saw rooms: sample saw phases and periods, score each with the careful-player sim and keep the variant
// closest to each room's target clear rate. usage: node scripts/sawtune.cjs drafts.json targets.json out.json  env TRIES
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
const defs: LevelDef[] = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const target: Record<string, number> = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const PER = [60, 90, 120, 180], TRIES = Number(process.env.TRIES || 30);
let seed = 99; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const out: LevelDef[] = [];
for (const d of defs) {
  let best: { def: LevelDef; rate: number; flips: number } | null = null;
  for (let k = 0; k < TRIES; k++) {
    const def: LevelDef = k === 0 ? d : { ...d, saws: d.saws!.map(q => ({ ...q, period: PER[Math.floor(rnd() * PER.length)], phase: Math.round(rnd() * 8) / 8 })) };
    const L = new Level(def), r = solve(L, 3600, 1_500_000);
    if (!r || r.flips.length === 0 || replay(L, [], 1800).won) continue;
    const bare = solve(new Level({ ...def, saws: [] })); if (bare && replay(L, bare.flips).won) continue; // saws must matter
    const rate = careful(L, def);
    if (!best || Math.abs(rate - target[d.id]) < Math.abs(best.rate - target[d.id])) best = { def, rate, flips: r.flips.length };
    if (Math.abs(rate - target[d.id]) <= 2) break;
  }
  console.log(d.id, d.name, best ? `rate ${best.rate}% (target ${target[d.id]}) flips ${best.flips}` : 'none');
  if (best) out.push(best.def);
}
fs.writeFileSync(process.argv[4], JSON.stringify(out));
