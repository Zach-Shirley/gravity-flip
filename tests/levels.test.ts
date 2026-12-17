import { describe, it, expect } from 'vitest';
import { Level, replay, solve, startState, step, starTimes, starsFor } from '../src/engine';
import { LEVELS, WORLDS } from '../src/levels';
import SOL from '../src/solutions.json';
const sol = SOL as Record<string, { flips: number[]; ticks: number }>;

describe('portal rooms need their portals', () => {
  for (const d of LEVELS.filter(l => new Level(l).portals.length)) it(`${d.id} ${d.name}: the route goes through a portal`, () => {
    const L = new Level(d), s = startState(L), f = new Set(sol[d.id].flips); let warps = 0;
    while (!s.won && !s.dead && s.t < 6000) step(L, s, f.has(s.t), e => { if (e === 'warp') warps++; });
    expect(s.won).toBe(true); expect(warps).toBeGreaterThan(0);
  });
});

describe('saw rooms need their saws', () => {
  for (const d of LEVELS.filter(l => l.saws?.length)) it(`${d.id} ${d.name}: the fastest route without saws dies with them`, () => {
    const bare = solve(new Level({ ...d, saws: [] }))!;
    expect(bare).toBeTruthy(); expect(replay(new Level(d), bare.flips).won).toBe(false);
  });
});

describe('every room is proven clearable', () => {
  for (const d of LEVELS) it(`${d.id} ${d.name}: the recorded route reaches the exit`, () => {
    const r = sol[d.id]; expect(r, 'solution recorded').toBeTruthy();
    const s = replay(new Level(d), r.flips);
    expect(s.won).toBe(true); expect(s.t).toBe(r.ticks);
  });
});

describe('rooms are well formed', () => {
  it('ids are unique and every room has one start and one exit', () => {
    expect(new Set(LEVELS.map(l => l.id)).size).toBe(LEVELS.length);
    for (const d of LEVELS) {
      const all = d.map.join('');
      expect(all.match(/[PQpq]/g)?.length, d.id).toBe(1); expect(all.match(/E/g)?.length, d.id).toBe(1);
      expect(d.map.every(r => r.length === 16), d.id).toBe(true);
    }
  });
  it('3+ worlds and 30+ rooms', () => { expect(WORLDS.length).toBeGreaterThanOrEqual(3); expect(LEVELS.length).toBeGreaterThanOrEqual(30); });
  it('only the first room can be cleared without tapping', () => {
    for (const d of LEVELS.slice(1)) expect(replay(new Level(d), [], 60 * 30).won, d.id).toBe(false);
  });
});

describe('stars', () => {
  it('the fastest route earns three stars, a slow clear one', () => {
    for (const d of LEVELS) {
      const best = sol[d.id].ticks, { gold, silver } = starTimes(best);
      expect(starsFor(best, best)).toBe(3); expect(starsFor(gold + 1, best)).toBe(2); expect(starsFor(silver + 1, best)).toBe(1); expect(starsFor(undefined, best)).toBe(0);
    }
  });
});
