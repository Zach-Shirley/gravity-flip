// Prints a level with its solution path drawn in: digits mark each flip, '·' the path.
import fs from 'node:fs';
import { Level, startState, step, T, PW, PH } from '../src/engine';
import { LEVELS } from '../src/levels';
const sol = JSON.parse(fs.readFileSync('src/solutions.json', 'utf8'));
for (const id of process.argv.slice(2)) {
  const d = LEVELS.find(l => l.id === id)!; const L = new Level(d);
  const g = L.cells.map(r => r.split(''));
  const s = startState(L), fl = new Set<number>(sol[id]?.flips || []); let n = 0;
  while (!s.dead && !s.won && s.t < 3000) {
    const f = fl.has(s.t); step(L, s, f);
    const i = Math.floor((s.x + PW / 2) / T), j = Math.floor((s.y + PH / 2) / T);
    if (g[j] && g[j][i] !== undefined) { if (f) g[j][i] = String(++n % 10); else if (g[j][i] === ' ') g[j][i] = '·'; }
  }
  console.log(id, d.name, sol[id] ? `${sol[id].ticks}t flips@${sol[id].flips}` : 'unsolved', s.won ? 'WIN' : s.dead ? 'DEAD' : '');
  console.log(g.map(r => r.join('')).join('\n'));
}
