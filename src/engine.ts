// Gravity Flip engine: a fixed 60 Hz simulation, shared by the game, the solver and the tests,
// so a recorded list of flip ticks always replays the same way.

export const T = 16;               // tile size in room pixels
export const RUN = 1.5;            // run speed, px per tick
export const GRAV = 0.34;          // px per tick²
export const MAXV = 5.2;           // fastest fall
export const KICK = 1.1;           // the push off the surface when you flip
export const PW = 10, PH = 14;     // the runner's box
export const COYOTE = 5;           // ticks after leaving a surface when a flip still works
export const BUFFER = 7;           // ticks a tap waits for the runner to touch down
export const LOWG = 0.4;           // gravity inside a light field

export interface Platform { x: number; y: number; w: number; dx: number; dy: number; period: number; phase?: number }
export type FieldKind = 'up' | 'down' | 'low';
export interface Field { r: [number, number, number, number]; kind: FieldKind }
/** A saw blade: centre starts at tile (x, y) and eases out and back by (dx, dy) tiles once per period. */
export interface Saw { x: number; y: number; dx: number; dy: number; period: number; phase?: number }
export interface LevelDef { id: string; name: string; map: string[]; platforms?: Platform[]; fields?: Field[]; saws?: Saw[]; hint?: string }
export interface Rect { x: number; y: number; w: number; h: number }

/* Map key:
   #  wall              P / Q  start running right / left (gravity down)
   E  exit              p / q  start running right / left on the ceiling (gravity up)
   ^ v > <  spikes on the floor, ceiling, left wall, right wall (pointing that way)
   a b c  switches      A B C  gates, solid until their switch is touched
   1 2 / 3 4  portal pairs: touch one with your middle and come out of its partner, same speed and gravity */

export const SWITCHES = 'abc', GATES = 'ABC', PORTALS = '1234';
export const PLAT_H = 8, SAW_R = 7, SAW_HIT = 9;

export class Level {
  def: LevelDef; w: number; h: number; cells: string[];
  start = { x: 0, y: 0, face: 1 as 1 | -1, g: 1 as 1 | -1 };
  exit: Rect = { x: 0, y: 0, w: 0, h: 0 };
  spikes: Rect[] = []; switches: { r: Rect; bit: number }[] = [];
  portals: { i: number; j: number; pair: number }[] = [];
  period = 1; sawPad = 0;
  constructor(def: LevelDef, margin = 0) {
    this.def = def; this.h = def.map.length; this.w = Math.max(...def.map.map(r => r.length));
    this.cells = def.map.map(r => r.padEnd(this.w, ' '));
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const c = this.cells[j][i], x = i * T, y = j * T;
      if ('PQpq'.includes(c)) {
        const up = c === 'p' || c === 'q';
        this.start = { x: x + (T - PW) / 2, y: up ? y : y + T - PH, face: c === 'P' || c === 'p' ? 1 : -1, g: up ? -1 : 1 };
      } else if (c === 'E') this.exit = { x: x + 2, y: y + 1, w: T - 4, h: T - 2 };
      else if (c === '^') this.spikes.push({ x: x + 3, y: y + 11, w: T - 6, h: 5 });
      else if (c === 'v') this.spikes.push({ x: x + 3, y, w: T - 6, h: 5 });
      else if (c === '>') this.spikes.push({ x, y: y + 3, w: 5, h: T - 6 });
      else if (c === '<') this.spikes.push({ x: x + 11, y: y + 3, w: 5, h: T - 6 });
      else if (PORTALS.includes(c)) this.portals.push({ i, j, pair: PORTALS.indexOf(c) ^ 1 });
      else if (SWITCHES.includes(c)) this.switches.push({ r: { x: x + 3, y: y + 3, w: T - 6, h: T - 6 }, bit: 1 << SWITCHES.indexOf(c) });
    }
    if (margin) this.spikes = this.spikes.map(r => ({ x: r.x - margin, y: r.y - margin, w: r.w + margin * 2, h: r.h + margin * 2 }));
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    for (const p of [...(def.platforms || []), ...(def.saws || [])]) this.period = (this.period * p.period) / gcd(this.period, p.period);
    this.sawPad = margin;
  }
  cell(i: number, j: number) { return j < 0 || j >= this.h ? ' ' : i < 0 || i >= this.w ? '#' : this.cells[j][i]; }
  solidCell(i: number, j: number, sw: number) {
    const c = this.cell(i, j);
    if (c === '#') return true;
    const g = GATES.indexOf(c);
    return g >= 0 && !(sw & (1 << g));
  }
  /** Where a moving platform is at tick t: it eases out and back along its path once per period. */
  plat(k: number, t: number): Rect {
    const p = this.def.platforms![k];
    const ph = (((t + (p.phase || 0) * p.period) % p.period) + p.period) % p.period / p.period;
    const s0 = ph < 0.5 ? ph * 2 : 2 - ph * 2, s = s0 * s0 * (3 - 2 * s0);
    return { x: (p.x + p.dx * s) * T, y: (p.y + p.dy * s) * T + (T - PLAT_H) / 2, w: p.w * T, h: PLAT_H };
  }
  /** A saw's hit box at tick t (smaller than the drawn blade, like spikes). */
  saw(k: number, t: number): Rect {
    const p = this.def.saws![k];
    const ph = (((t + (p.phase || 0) * p.period) % p.period) + p.period) % p.period / p.period;
    const s0 = ph < 0.5 ? ph * 2 : 2 - ph * 2, e = s0 * s0 * (3 - 2 * s0), r = SAW_HIT / 2 + this.sawPad;
    return { x: (p.x + p.dx * e) * T - r, y: (p.y + p.dy * e) * T - r, w: r * 2, h: r * 2 };
  }
  fieldAt(px: number, py: number): FieldKind | null {
    const i = Math.floor(px / T), j = Math.floor(py / T);
    for (const f of this.def.fields || []) if (i >= f.r[0] && i < f.r[2] && j >= f.r[1] && j < f.r[3]) return f.kind;
    return null;
  }
}

export interface State {
  x: number; y: number; vy: number; g: 1 | -1; face: 1 | -1; t: number; sw: number;
  ground: number; buf: number; ride: number; flips: number; dead: boolean; won: boolean; warp: number;
}
export type Ev = 'flip' | 'land' | 'bump' | 'switch' | 'die' | 'win' | 'warp';

export function startState(L: Level): State {
  return { x: L.start.x, y: L.start.y, vy: 0, g: L.start.g, face: L.start.face, t: 0, sw: 0, ground: COYOTE, buf: 0, ride: -1, flips: 0, dead: false, won: false, warp: 0 };
}
export const cloneState = (s: State): State => ({ ...s });

const hit = (a: Rect, x: number, y: number, w: number, h: number) => a.x < x + w && a.x + a.w > x && a.y < y + h && a.y + a.h > y;

/** Every solid rectangle that overlaps a box: wall cells, closed gates and (optionally) platforms. */
function solids(L: Level, s: State, x: number, y: number, t: number, plats = true, skip = -1): Rect[] {
  const out: Rect[] = [];
  const i0 = Math.floor(x / T), i1 = Math.floor((x + PW - 1e-6) / T), j0 = Math.floor(y / T), j1 = Math.floor((y + PH - 1e-6) / T);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (L.solidCell(i, j, s.sw)) out.push({ x: i * T, y: j * T, w: T, h: T });
  if (plats && L.def.platforms) for (let k = 0; k < L.def.platforms.length; k++) {
    if (k === skip) continue;
    const r = L.plat(k, t); if (hit(r, x, y, PW, PH)) out.push(r);
  }
  return out;
}
function moveX(L: Level, s: State, dx: number, t: number, plats = true) {
  s.x += dx;
  const rs = solids(L, s, s.x, s.y, t, plats);
  if (!rs.length) return false;
  s.x = dx > 0 ? Math.min(...rs.map(r => r.x)) - PW : Math.max(...rs.map(r => r.x + r.w));
  return true;
}
function moveY(L: Level, s: State, dy: number, t: number, plats = true) {
  s.y += dy;
  const rs = solids(L, s, s.x, s.y, t, plats);
  if (!rs.length) return false;
  s.y = dy > 0 ? Math.min(...rs.map(r => r.y)) - PH : Math.max(...rs.map(r => r.y + r.h));
  return true;
}

/** One tick. `flip` is a tap on this tick. */
export function step(L: Level, s: State, flip: boolean, ev?: (e: Ev) => void) {
  if (s.dead || s.won) return;
  const t1 = s.t + 1;
  // moving platforms carry a runner standing on them and shove one they run into
  const ps = L.def.platforms;
  if (ps) for (let k = 0; k < ps.length; k++) {
    const a = L.plat(k, s.t), b = L.plat(k, t1), dx = b.x - a.x, dy = b.y - a.y;
    if (s.ride === k) {
      moveX(L, s, dx, t1, false); moveY(L, s, dy, t1, false);
    } else if (hit(b, s.x, s.y, PW, PH)) {
      if (Math.abs(dy) >= Math.abs(dx)) s.y = dy > 0 ? b.y + b.h : b.y - PH;
      else s.x = dx > 0 ? b.x + b.w : b.x - PW;
    }
    if (hit(b, s.x, s.y, PW, PH) || solids(L, s, s.x, s.y, t1, false).length) { s.dead = true; ev?.('die'); s.t = t1; return; }
  }
  if (flip) s.buf = BUFFER;
  const f = L.fieldAt(s.x + PW / 2, s.y + PH / 2);
  const forced = f === 'up' || f === 'down';
  if (s.buf > 0 && s.ground > 0 && !forced) {
    s.g = -s.g as 1 | -1; s.vy = KICK * s.g; s.ground = 0; s.buf = 0; s.ride = -1; s.flips++; ev?.('flip');
  }
  if (s.buf > 0) s.buf--;
  const ge = f === 'up' ? -1 : f === 'down' ? 1 : s.g, mul = f === 'low' ? LOWG : 1, cap = f === 'low' ? MAXV * 0.55 : MAXV;
  s.vy = Math.max(-cap, Math.min(cap, s.vy + GRAV * ge * mul));
  if (moveX(L, s, s.face * RUN, t1)) { s.face = -s.face as 1 | -1; ev?.('bump'); }
  const vy0 = s.vy;
  if (moveY(L, s, s.vy, t1)) { if (Math.sign(vy0) === ge && Math.abs(vy0) > 1.5) ev?.('land'); s.vy = 0; }
  // standing on something on the gravity side?
  const under = solids(L, s, s.x, s.y + ge, t1);
  if (under.length) {
    s.ground = COYOTE; s.ride = -1;
    if (ps) for (let k = 0; k < ps.length; k++) { const r = L.plat(k, t1); if (under.some(u => u.x === r.x && u.y === r.y)) s.ride = k; }
  } else { s.ground = Math.max(0, s.ground - 1); s.ride = -1; }
  s.t = t1;
  // portals: the middle of the runner entering one moves it to the partner; it must leave before warping again
  if (L.portals.length) {
    const ci = Math.floor((s.x + PW / 2) / T), cj = Math.floor((s.y + PH / 2) / T);
    const pin = L.portals.find(q => q.i === ci && q.j === cj);
    if (!pin) s.warp = 0;
    else if (!s.warp) {
      const out = L.portals.find(q => PORTALS.indexOf(L.cells[q.j][q.i]) === pin.pair);
      if (out) { s.x += (out.i - pin.i) * T; s.y += (out.j - pin.j) * T; s.warp = 1; s.ride = -1; ev?.('warp'); }
    }
  }
  for (const sw of L.switches) if (!(s.sw & sw.bit) && hit(sw.r, s.x, s.y, PW, PH)) { s.sw |= sw.bit; ev?.('switch'); }
  if (L.spikes.some(r => hit(r, s.x + 1, s.y + 1, PW - 2, PH - 2)) || (L.def.saws && L.def.saws.some((_, k) => hit(L.saw(k, s.t), s.x + 1, s.y + 1, PW - 2, PH - 2))) || s.y > L.h * T + 24 || s.y < -24 - PH) { s.dead = true; ev?.('die'); return; }
  if (hit(L.exit, s.x, s.y, PW, PH)) { s.won = true; ev?.('win'); }
}

/** Replay a list of flip ticks; returns the final state. */
export function replay(L: Level, flips: number[], maxT = 60 * 90) {
  const s = startState(L), set = new Set(flips);
  while (!s.dead && !s.won && s.t < maxT) step(L, s, set.has(s.t));
  return s;
}

/** Fastest route by breadth-first search over ticks. A flip is only tried when it would happen
 *  (on or just after a surface); states are merged on position, speed and everything else that matters. */
export function solve(L: Level, maxT = 60 * 60, maxStates = 3_000_000, reach?: Set<number>) {
  type N = { s: State; par: N | null; flipAt: number };
  const key = (s: State) => `${Math.round(s.x * 4)},${Math.round(s.y * 4)},${Math.round(s.vy * 8)},${s.g},${s.face},${s.sw},${s.ground},${s.ride},${s.warp},${s.t % L.period}`;
  let front: N[] = [{ s: startState(L), par: null, flipAt: -1 }];
  const seen = new Set<string>([key(front[0].s)]);
  for (let t = 0; t < maxT && front.length; t++) {
    const next: N[] = [];
    for (const n of front) {
      const opts: boolean[] = [false];
      const f = L.fieldAt(n.s.x + PW / 2, n.s.y + PH / 2);
      if (n.s.ground > 0 && f !== 'up' && f !== 'down') opts.push(true);
      for (const fl of opts) {
        const s = cloneState(n.s); step(L, s, fl);
        if (s.dead) continue;
        const m: N = { s, par: n, flipAt: fl ? n.s.t : -1 };
        if (s.won) { const flips: number[] = []; for (let q: N | null = m; q; q = q.par) if (q.flipAt >= 0) flips.unshift(q.flipAt); return { flips, ticks: s.t, states: seen.size }; }
        const k = key(s); if (seen.has(k)) continue; seen.add(k); next.push(m);
        reach?.add(Math.floor((s.y + PH / 2) / T) * 1000 + Math.floor((s.x + PW / 2) / T));
      }
    }
    if (seen.size > maxStates) break;
    front = next;
  }
  return null;
}

/** Stars from a time in ticks: clear, beat the silver time, beat the gold time. */
export function starTimes(best: number) { return { gold: Math.ceil(best * 1.12 / 6) * 6 + 30, silver: Math.ceil(best * 1.5 / 6) * 6 + 90 }; }
export function starsFor(ticks: number | undefined, solverTicks: number) {
  if (!ticks) return 0;
  const { gold, silver } = starTimes(solverTicks);
  return ticks <= gold ? 3 : ticks <= silver ? 2 : 1;
}
export const fmtTime = (ticks: number) => (ticks / 60).toFixed(2);
