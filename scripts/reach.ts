// For an unsolved level: draws every cell the runner can reach ('·').
import { Level, solve } from '../src/engine';
import { LEVELS } from '../src/levels';
for (const id of process.argv.slice(2)) {
  const d = LEVELS.find(l => l.id === id)!; const L = new Level(d); const reach = new Set<number>();
  const r = solve(L, 3600, 3e6, reach);
  const g = L.cells.map(x => x.split(''));
  for (const k of reach) { const j = Math.floor(k / 1000), i = k % 1000; if (g[j] && g[j][i] === ' ') g[j][i] = '·'; }
  console.log(id, d.name, r ? 'solved' : 'unsolved'); console.log(g.map(x => x.join('')).join('\n'));
}
