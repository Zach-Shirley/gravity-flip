// Tune a room to a target difficulty. Spike cells of the room (or ?/! marks in an override map) become optional;
// each subset that is solvable is scored with the careful-player simulation, and those in [LO, HI]% are printed.
// usage: node scripts/target.cjs <room id> [map.json]   env LO HI KEEP(min spikes kept) MAX(subsets)
import fs from 'node:fs';
import { Level, replay, solve, type LevelDef } from '../src/engine';
import { LEVELS } from '../src/levels';
const base: LevelDef = process.argv[3] ? { ...LEVELS.find(l => l.id === process.argv[2])!, ...JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) } : LEVELS.find(l => l.id === process.argv[2])!;
const LO = Number(process.env.LO || 20), HI = Number(process.env.HI || 30), J = 3, N = 200;
const spots: [number, number, string][] = [];
base.map.forEach((r, j) => [...r].forEach((c, i) => { if (c === '?' || c === '^') spots.push([j, i, '^']); if (c === '!' || c === 'v') spots.push([j, i, 'v']); }));
const keepMin = Number(process.env.KEEP ?? spots.length - 2);
export function careful(L: Level, def: LevelDef) {
  let safe = solve(new Level(def, 2)); if (!safe || !replay(L, safe.flips).won) safe = solve(L); if (!safe) return -1;
  let f = safe.flips.slice();
  const shift = (a: number[], i: number, k: number) => a.map((t, j) => (j >= i ? t + k : t));
  for (let i = 0; i < f.length; i++) { let lo = 0, hi = 0; while (lo > -20 && replay(L, shift(f, i, lo - 1)).won) lo--; while (hi < 20 && replay(L, shift(f, i, hi + 1)).won) hi++; f = shift(f, i, Math.round((lo + hi) / 2)); }
  let seed = 7, w = 0; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < N; k++) { let p = 0, pr = 0; const g = f.map(t => { const r = Math.max(pr + 1, pr + (t - p) + Math.round((rnd() * 2 - 1) * J)); p = t; pr = r; return r; }); if (replay(L, g).won) w++; }
  return Math.round(w / N * 100);
}
const n = spots.length, out: { map: string[]; rate: number; kept: number; flips: number }[] = [];
let tried = 0, solvable = 0; const rates: number[] = [];
for (let m = (1 << n) - 1; m >= 0 && tried < Number(process.env.MAX || 400); m--) {
  let kept = 0; for (let k = 0; k < n; k++) if (m & (1 << k)) kept++;
  if (kept < keepMin) continue;
  tried++;
  const g = base.map.map(r => r.split('')); spots.forEach(([j, i, c], k) => { g[j][i] = m & (1 << k) ? c : ' '; });
  const map = g.map(r => r.join('')), def = { ...base, map }, L = new Level(def);
  const r = solve(L); if (!r || replay(L, [], 1800).won) continue;
  solvable++; const rate = careful(L, def); rates.push(rate);
  if (rate >= LO && rate <= HI) out.push({ map, rate, kept, flips: r.flips.length });
}
out.sort((a, b) => b.kept - a.kept || b.flips - a.flips);
for (const x of out.slice(0, 2)) console.log(`rate ${x.rate}% spikes ${x.kept} flips ${x.flips}\n` + x.map.map(r => `'${r}'`).join(' '));
console.log(`${out.length} in range of ${tried} tried, ${solvable} solvable, rates ${rates.length ? Math.min(...rates) + '..' + Math.max(...rates) : '-'}`);
