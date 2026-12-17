import { describe, it, expect } from 'vitest';
import { Level, T, startState, step, replay, solve, type LevelDef } from '../src/engine';

const room = (rows: string[], extra: Partial<LevelDef> = {}) => new Level({ id: 't', name: 't', map: rows, ...extra });
const box = (mid: string[]) => ['################', ...mid, '################'];
const run = (L: Level, ticks: number, flipAt: number[] = []) => { const s = startState(L); for (let i = 0; i < ticks && !s.dead && !s.won; i++) step(L, s, flipAt.includes(s.t)); return s; };

describe('gravity flip physics', () => {
  const open = room(box(['#              #', '#              #', '#              #', '#              #', '#P             #']));
  it('the runner runs by itself and turns around at walls', () => {
    const s = run(open, 200);
    expect(s.face).toBe(-1); expect(s.dead).toBe(false);
  });
  it('a tap flips gravity and the runner lands on the ceiling', () => {
    const s = run(open, 60, [2]);
    expect(s.g).toBe(-1); expect(s.y).toBe(16); expect(s.ground).toBeGreaterThan(0);
  });
  it('no flipping in mid-air, but a tap just before landing is kept', () => {
    const L = open, s = startState(L);
    step(L, s, true); expect(s.g).toBe(-1);
    for (let i = 0; i < 5; i++) step(L, s, i === 0); expect(s.g).toBe(-1);   // mid-air: ignored...
    const s2 = startState(L); step(L, s2, true); let t = 0; while (s2.ground === 0 && t++ < 100) step(L, s2, t === 15);
    for (let i = 0; i < 3; i++) step(L, s2, false);
    expect(s2.flips).toBe(2);                                                 // ...but buffered a few ticks before touchdown
  });
  it('spikes and falling out of the room end the run', () => {
    expect(run(room(box(['#              #', '#P     ^^     E#'])), 300).dead).toBe(true);
    expect(run(room(['################', '#              #', '#P             #', '####    ########', '                ']), 300).dead).toBe(true);
  });
  it('a switch opens the gates of its colour', () => {
    const L = room(box(['#   a      A   #', '#          A   #', '#P         A  E#']));
    expect(run(L, 400).won).toBe(false);
    const r = solve(L)!; expect(r).toBeTruthy();
    const s = startState(L), f = new Set(r.flips); let opened = -1;
    while (!s.won && s.t < 2000) { step(L, s, f.has(s.t)); if (s.sw && opened < 0) opened = s.t; }
    expect(opened).toBeGreaterThan(0); expect(s.won).toBe(true);
  });
  it('moving platforms carry the runner', () => {
    const L = room(['################', '#              #', '#              #', '#P            E#', '###          ###', '                '], { platforms: [{ x: 3, y: 3.75, w: 4, dx: 6, dy: 0, period: 240 }] });
    const s = startState(L); let rode = 0;
    while (!s.dead && !s.won && s.t < 400) { step(L, s, false); if (s.ride === 0) rode++; }
    expect(rode).toBeGreaterThan(20);
  });
  it('an up field lifts the runner; a light field makes it float further', () => {
    const L = room(box(['#              #', '#              #', '#              #', '#              #', '#P             #']), { fields: [{ r: [4, 1, 6, 6], kind: 'up' }] });
    const s = startState(L); let top = s.y; for (let i = 0; i < 80; i++) { step(L, s, false); top = Math.min(top, s.y); }
    expect(top).toBeLessThan(40);
    const flat = run(open, 16, [1]), low = run(room(open.def.map, { fields: [{ r: [0, 0, 16, 7], kind: 'low' }] }), 16, [1]);
    expect(low.y).toBeGreaterThan(flat.y);
  });
  it('a portal moves the runner to its partner, keeping speed and gravity, once per touch', () => {
    const L = room(['################', '#            2 #', '#              #', '################', '#P        1    #', '################']);
    const s = startState(L); let warps = 0, t0 = -1;
    while (!s.dead && s.t < 200) { step(L, s, false, e => { if (e === 'warp') { warps++; if (t0 < 0) t0 = s.t; } }); }
    expect(warps).toBe(1); expect(s.y).toBeLessThan(3 * T); expect(s.g).toBe(1);
  });
  it('a saw on the floor kills, and timing the flip past it survives', () => {
    const L = room(box(['#              #', '#              #', '#              #', '#P            E#']), { saws: [{ x: 8, y: 4.5, dx: 0, dy: 0, period: 60 }] });
    expect(run(L, 400).dead).toBe(true);
    expect(solve(L)).toBeTruthy();
  });
  it('replays are deterministic', () => {
    const L = room(box(['#              #', '#P   ^^^      E#']));
    expect(replay(L, [5, 30]).t).toBe(replay(L, [5, 30]).t);
  });
});
