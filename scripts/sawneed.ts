// Check that saws matter: the fastest route with the saws removed must die when the saws are back.
import fs from 'node:fs';
import { Level, replay, solve, type LevelDef } from '../src/engine';
for (const d of JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) as LevelDef[]) {
  const bare = solve(new Level({ ...d, saws: [] }))!, s = replay(new Level(d), bare.flips);
  console.log(d.id, d.name, s.won ? 'SAWS DO NOT MATTER' : 'saws matter', JSON.stringify(d.saws!.map(q => [q.period, q.phase])));
}
