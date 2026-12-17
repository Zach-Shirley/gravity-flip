// Difficulty estimate: replay each recorded route with every tap moved by a random -J..+J ticks; report the clear rate.
import fs from 'node:fs';
import { Level, replay, solve } from '../src/engine';
import { LEVELS } from '../src/levels';
const sol = JSON.parse(fs.readFileSync('src/solutions.json', 'utf8'));
const J = Number(process.env.J || 2), N = 300;
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (const d of LEVELS) {
  const L = new Level(d); let w = 0;
  // a careful route: solved with every spike 2px bigger, so small slips don't kill
  const M = Number(process.env.M ?? 2); let safe = M ? solve(new Level(d, M)) : null; if (safe && !replay(L, safe.flips).won) safe = null;
  let f: number[] = (safe || sol[d.id]).flips.slice();
  // centre each tap in its window (later taps move with it), as a careful player would
  const shift = (a: number[], i: number, k: number) => a.map((t, j) => (j >= i ? t + k : t));
  for (let i = 0; i < f.length; i++) {
    let lo = 0, hi = 0;
    while (lo > -20 && replay(L, shift(f, i, lo - 1)).won) lo--;
    while (hi < 20 && replay(L, shift(f, i, hi + 1)).won) hi++;
    f = shift(f, i, Math.round((lo + hi) / 2));
  }
  for (let k = 0; k < N; k++) { // closed loop: each tap is timed from the previous real tap, as a player times taps off the runner
    let prev = 0, prevReal = 0; const g = f.map((t: number) => { const e = Math.round((rnd() * 2 - 1) * J); const r = Math.max(prevReal + 1, prevReal + (t - prev) + e); prev = t; prevReal = r; return r; });
    if (replay(L, g).won) w++; }
  console.log(d.id.padEnd(5), d.name.padEnd(20), `flips ${String(f.length).padStart(2)}`, safe ? 'safe' : 'fast', `±${J}: ${Math.round(w / N * 100)}%`);
}
