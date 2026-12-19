import './style.css';
import { GATES, Level, PORTALS, SAW_R, PH, PW, SWITCHES, T, fmtTime, startState, starTimes, starsFor, step, type Ev, type State } from './engine';
import { LEVELS, WORLDS, label, type World } from './levels';
import SOLUTIONS from './solutions.json';
import { getPrefs, setMusic, setPlaying, setSfx, sfx, unlock } from './audio';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const cv = $<HTMLCanvasElement>('scene');
const g = cv.getContext('2d')!;
const KEY = 'gravity-flip';
const SOL = SOLUTIONS as Record<string, { flips: number[]; ticks: number }>;

// ---------- saves: best time (ticks) per level id; ids never change ----------
const store = {
  get best(): Record<string, number> { try { const v = JSON.parse(localStorage.getItem(`${KEY}.best`) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } },
  setBest(id: string, ticks: number) { const b = store.best; if (!b[id] || ticks < b[id]) { b[id] = ticks; localStorage.setItem(`${KEY}.best`, JSON.stringify(b)); return true; } return false; },
  get falls() { return Number(localStorage.getItem(`${KEY}.falls`)) || 0; },
  set falls(v: number) { localStorage.setItem(`${KEY}.falls`, String(v)); },
};
const starsOf = (id: string) => starsFor(store.best[id], SOL[id]?.ticks ?? 120);
const cleared = (i: number) => !!store.best[LEVELS[i]?.id];
/** A room is open when it is the first, or when either of the two before it is cleared (you may skip one). */
const unlocked = (i: number) => i === 0 || cleared(i) || cleared(i - 1) || cleared(i - 2);
const worldOf = (i: number): World => WORLDS.find(w => w.levels.includes(LEVELS[i]))!;

// ---------- state ----------
type Mode = 'menu' | 'play' | 'paused' | 'end' | 'dying';
let mode: Mode = 'menu';
let li = 0;
let L = new Level(LEVELS[0]);
let s: State = startState(L);
let prev = { x: s.x, y: s.y };
let tap = false;
let auto: Set<number> | null = null;   // test hook: taps on these ticks
let falls = 0;
let dieT = 0;
let acc = 0, last = performance.now(), clock = 0;
let shake = 0;
let squash = 0;                 // landing squash, fades out
let hintShown = false;
const trail: { x: number; y: number; a: number }[] = [];
const PORT_COL = ['#c77dff', '#ff9e3d'];
let warped = false;
type Part = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; sz: number };
const parts: Part[] = [];
const SW_COL = ['#ffb02e', '#4dd6ff', '#ff5fd2'];

// ---------- layout: fit the room; on a tall phone turn it sideways so the tiles are bigger ----------
let W = 0, H = 0, dpr = 1, K = 1, rot = false, vcx = 0, vcy = 0;
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  layout();
}
function layout() {
  const rw = L.w * T, rh = L.h * T, top = 58, bottom = 16, side = 10;
  const aw = W - side * 2, ah = H - top - bottom;
  const kUp = Math.min(aw / rw, ah / rh), kSide = Math.min(aw / rh, ah / rw);
  rot = kSide > kUp * 1.3;
  K = rot ? kSide : kUp;
  vcx = W / 2; vcy = top + ah / 2;
}

// ---------- particles ----------
function burst(x: number, y: number, n: number, c: string, sp: number, life = 0.5, sz = 3) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.8); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c, sz: sz * (0.6 + Math.random() * 0.8) }); }
}

// ---------- game flow ----------
function onEv(e: Ev) {
  const cx = s.x + PW / 2, cy = s.y + PH / 2;
  if (e === 'flip') { sfx(s.g < 0 ? 'flipUp' : 'flipDown'); burst(cx, s.g < 0 ? s.y + PH : s.y, 8, worldOf(li).color, 60, 0.3, 2.5); squash = -0.35; hideHint(); }
  else if (e === 'land') { sfx('land'); squash = 0.4; burst(cx, s.g > 0 ? s.y + PH : s.y, 5, 'rgba(255,255,255,0.7)', 35, 0.25, 2); }
  else if (e === 'bump') sfx('bump');
  else if (e === 'switch') { sfx('switch'); const sw = L.switches.find(q => s.sw & q.bit && Math.abs(q.r.x - s.x) < 20 && Math.abs(q.r.y - s.y) < 24); burst(cx, cy, 18, sw ? SW_COL[Math.log2(sw.bit)] : '#fff', 90, 0.5); banner('Gate open!'); }
  else if (e === 'warp') { sfx('warp'); const q = L.portals.find(p => p.i === Math.floor(cx / T) && p.j === Math.floor(cy / T)), pc = PORT_COL[q ? Math.floor(PORTALS.indexOf(L.cells[q.j][q.i]) / 2) : 0]; burst(prev.x + PW / 2, prev.y + PH / 2, 14, pc, 80, 0.4, 2.5); burst(cx, cy, 14, pc, 80, 0.4, 2.5); trail.length = 0; warped = true; }
  else if (e === 'die') { sfx('die'); burst(cx, cy, 34, '#ffe14d', 140, 0.7, 3.5); burst(cx, cy, 14, '#ff4d6d', 100, 0.6, 3); shake = 0.35; }
  else if (e === 'win') { sfx('win'); burst(L.exit.x + 6, L.exit.y + 7, 50, worldOf(li).color, 160, 0.9, 3); burst(L.exit.x + 6, L.exit.y + 7, 30, '#ffe14d', 120, 0.9, 3); }
}
function tick() {
  prev = { x: s.x, y: s.y };
  const wasGround = s.ground;
  warped = false;
  step(L, s, tap || !!auto?.has(s.t), onEv); tap = false;
  if (warped) prev = { x: s.x, y: s.y };
  void wasGround;
  if (s.ground === 0 || s.vy !== 0) { trail.push({ x: s.x, y: s.y, a: 1 }); if (trail.length > 8) trail.shift(); }
  else if (trail.length) trail.shift();
  if (s.dead) { mode = 'dying'; dieT = 0.5; falls++; store.falls = store.falls + 1; hud(); }
  else if (s.won) win();
}
function respawn() {
  if (auto) auto = new Set(SOL[LEVELS[li].id].flips);
  s = startState(L); prev = { x: s.x, y: s.y }; trail.length = 0; tap = false; mode = 'play'; acc = 0; squash = 0;
  hud();
}
function load(i: number) {
  li = i; L = new Level(LEVELS[i]); falls = 0; parts.length = 0; layout();
  document.documentElement.style.setProperty('--accent', worldOf(i).color);
  respawn();
  hideAll(); $('hud').hidden = false; setPlaying(true); sfx('start');
  banner(`${label(LEVELS[i].id)}  ${LEVELS[i].name}`);
  const h = LEVELS[i].hint;
  hintShown = !!h && !store.best[LEVELS[i].id];
  if (hintShown) { $('hint').textContent = h!; $('hint').hidden = false; } else $('hint').hidden = true;
  localStorage.setItem(`${KEY}.last`, LEVELS[i].id);
}
function hideHint() { if (hintShown && LEVELS[li].id === '1-1') { /* keep it until the first room is cleared */ } else $('hint').hidden = true; }
function win() {
  mode = 'end'; setPlaying(false);
  const id = LEVELS[li].id, ticks = s.t, before = starsOf(id), prevBest = store.best[id];
  const record = store.setBest(id, ticks);
  const st = starsOf(id), got = starsFor(ticks, SOL[id]?.ticks ?? 120);
  const { gold, silver } = starTimes(SOL[id]?.ticks ?? 120);
  setTimeout(() => {
    if (mode !== 'end') return;
    $('hud').hidden = true; $('hint').hidden = true;
    $('end-title').textContent = li === LEVELS.length - 1 ? 'You cleared every room!' : 'Room clear!';
    $('end-stars').innerHTML = [1, 2, 3].map(k => (k <= got ? `<b style="animation-delay:${0.15 + k * 0.15}s">★</b>` : '<i>★</i>')).join('');
    $('end-time').textContent = `${fmtTime(ticks)}s`;
    const parts2: string[] = [];
    if (record && prevBest) parts2.push(`New best! (was ${fmtTime(prevBest)}s)`);
    else if (!record) parts2.push(`Best ${fmtTime(prevBest)}s.`);
    if (got < 3) parts2.push(got === 2 ? `★★★ under ${fmtTime(gold)}s.` : `★★ under ${fmtTime(silver)}s, ★★★ under ${fmtTime(gold)}s.`);
    if (falls) parts2.push(`${falls} ${falls === 1 ? 'fall' : 'falls'}.`);
    $('end-text').textContent = parts2.join(' ');
    $('end-next').hidden = li >= LEVELS.length - 1;
    show('end');
    for (let k = 1; k <= got; k++) setTimeout(() => sfx('star', k), 150 + k * 150);
    void before; void st;
  }, 650);
}
function nextLevel() { if (li < LEVELS.length - 1) load(li + 1); else openLevels(); }

// ---------- HUD and overlays ----------
function hud() {
  $('h-level').textContent = label(LEVELS[li].id); $('h-name').textContent = LEVELS[li].name;
  $('h-deaths').textContent = String(falls);
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
const OVERLAYS = ['menu', 'levels', 'how', 'paused', 'end'];
function show(id: string) { for (const o of OVERLAYS) $(o).hidden = o !== id; $(id).querySelector<HTMLElement>('.btn.primary, .level:not(:disabled)')?.focus({ preventScroll: true }); }
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('sfx-btn').setAttribute('aria-pressed', String(p.sfx));
  $('mute').textContent = p.music || p.sfx ? '🔊' : '🔇';
}
function totals() {
  const b = store.best; let stars = 0, done = 0;
  for (const l of LEVELS) { if (b[l.id]) done++; stars += starsOf(l.id); }
  return { stars, done };
}
function firstOpen() { const i = LEVELS.findIndex(l => !store.best[l.id]); return i < 0 ? 0 : i; }
function openMenu() {
  mode = 'menu'; setPlaying(false); $('hud').hidden = true; $('hint').hidden = true;
  const { stars, done } = totals(), i = firstOpen();
  $('play').textContent = done === 0 ? 'Play' : done === LEVELS.length ? 'Play again' : `Play ${label(LEVELS[i].id)}`;
  $('records').textContent = done ? `★ ${stars} / ${LEVELS.length * 3}  ·  ${done} of ${LEVELS.length} rooms cleared` : `${LEVELS.length} rooms in ${WORLDS.length} worlds`;
  // show the next room behind the menu
  li = i; L = new Level(LEVELS[i]); s = startState(L); prev = { x: s.x, y: s.y }; layout();
  document.documentElement.style.setProperty('--accent', worldOf(i).color);
  syncToggles(); show('menu');
}
function openLevels() {
  mode = 'menu'; setPlaying(false); $('hud').hidden = true; $('hint').hidden = true;
  const b = store.best;
  $('level-list').innerHTML = WORLDS.map(w => {
    const ws = w.levels.reduce((a, l) => a + starsOf(l.id), 0);
    return `<div class="world" style="--wc:${w.color}"><h3 style="color:${w.color}">${w.name}</h3><em>${w.tag}</em><span class="wst">★ ${ws}/${w.levels.length * 3}</span></div>
      <div class="level-grid">${w.levels.map(l => {
        const i = LEVELS.indexOf(l), open = unlocked(i), st = starsOf(l.id);
        return `<button class="level" type="button" data-i="${i}" style="--wc:${w.color}" ${open ? '' : 'disabled'}><b>${label(l.id)}</b><span>${l.name}</span>
          ${open ? `<span class="st">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span><em>${b[l.id] ? `${fmtTime(b[l.id])}s` : '—'}</em>` : '<em>🔒 locked</em>'}</button>`;
      }).join('')}</div>`;
  }).join('');
  $('level-list').querySelectorAll<HTMLButtonElement>('.level').forEach(el => el.addEventListener('click', () => { unlock(); sfx('click'); load(Number(el.dataset.i)); }));
  show('levels');
}
function pause() { if (mode !== 'play' && mode !== 'dying') return; mode = 'paused'; setPlaying(false); show('paused'); }
function resume() { if (mode !== 'paused') return; hideAll(); mode = s.dead ? 'dying' : 'play'; setPlaying(true); last = performance.now(); acc = 0; }

// ---------- input: a tap anywhere flips ----------
function flipInput() {
  unlock();
  if (mode === 'play') tap = true;
}
cv.addEventListener('pointerdown', e => { e.preventDefault(); flipInput(); });
cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  const k = e.key;
  if ([' ', 'ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S', 'z', 'Z', 'x', 'X'].includes(k)) {
    if (mode === 'play') { e.preventDefault(); if (!e.repeat) flipInput(); return; }
    if (mode === 'end' && (k === ' ') && !e.repeat) { e.preventDefault(); nextLevel(); return; }
  }
  if (k === 'Enter' && mode === 'end') { e.preventDefault(); nextLevel(); }
  if ((k === 'r' || k === 'R') && (mode === 'play' || mode === 'dying' || mode === 'end')) { e.preventDefault(); load(li); }
  if (k === 'Escape' || k === 'p' || k === 'P') { if (mode === 'play' || mode === 'dying') pause(); else if (mode === 'paused') resume(); }
});
const click = (id: string, fn: () => void) => $(id).addEventListener('click', e => { e.stopPropagation(); unlock(); sfx('click'); fn(); });
click('play', () => load(firstOpen()));
click('levels-btn', openLevels);
click('levels-back', openMenu);
click('how-btn', () => show('how'));
click('how-close', openMenu);
click('pause', pause);
click('resume', resume);
click('retry', () => load(li));
click('pause-levels', openLevels);
click('quit', openMenu);
click('restart', () => load(li));
click('end-next', nextLevel);
click('end-retry', () => load(li));
click('end-levels', openLevels);
click('music-btn', () => { setMusic(!getPrefs().music); syncToggles(); });
click('sfx-btn', () => { setSfx(!getPrefs().sfx); syncToggles(); });
click('mute', () => { const p = getPrefs(), on = !(p.music || p.sfx); setMusic(on); setSfx(on); syncToggles(); });
for (const id of ['restart', 'mute', 'pause']) $(id).addEventListener('pointerdown', e => e.stopPropagation());
addEventListener('resize', resize);
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------- drawing ----------
function roomTransform() {
  const rw = L.w * T, rh = L.h * T;
  let sx = 0, sy = 0;
  if (shake > 0) { sx = (Math.random() - 0.5) * shake * 18; sy = (Math.random() - 0.5) * shake * 18; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.translate(vcx + sx, vcy + sy);
  if (rot) g.rotate(-Math.PI / 2);
  g.scale(K, K);
  g.translate(-rw / 2, -rh / 2);
}
function rr(x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function draw(alpha: number) {
  const w = worldOf(li), col = w.color;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#0c0f1f'; g.fillRect(0, 0, W, H);
  // soft glow behind the room
  const gr = g.createRadialGradient(vcx, vcy, 0, vcx, vcy, Math.max(W, H) * 0.7);
  gr.addColorStop(0, hexA(col, 0.12)); gr.addColorStop(1, 'rgba(12,15,31,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  roomTransform();
  const rw = L.w * T, rh = L.h * T;
  // floor of the room: dot grid
  g.fillStyle = '#121735'; g.fillRect(0, 0, rw, rh);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let j = 0; j <= L.h; j++) for (let i = 0; i <= L.w; i++) g.fillRect(i * T - 0.75, j * T - 0.75, 1.5, 1.5);
  // fields
  for (const f of L.def.fields || []) {
    const [i0, j0, i1, j1] = f.r, x = i0 * T, y = j0 * T, fw = (i1 - i0) * T, fh = (j1 - j0) * T;
    const fc = f.kind === 'up' ? '#4d8bff' : f.kind === 'down' ? '#ff8a3d' : '#b26bff';
    g.fillStyle = hexA(fc, 0.16); g.fillRect(x, y, fw, fh);
    g.save(); g.beginPath(); g.rect(x, y, fw, fh); g.clip();
    g.strokeStyle = hexA(fc, 0.55); g.lineWidth = 1.6; g.lineCap = 'round'; g.lineJoin = 'round';
    if (f.kind === 'low') {
      g.fillStyle = hexA(fc, 0.5);
      for (let k = 0; k < (fw * fh) / 260; k++) { const px = x + ((k * 37.3) % fw), py = y + fh - ((k * 53.1 + clock * 10 * (1 + (k % 3) * 0.3)) % fh); g.beginPath(); g.arc(px, py, 1.4 + (k % 3) * 0.5, 0, 7); g.fill(); }
    } else {
      const d = f.kind === 'up' ? -1 : 1, off = ((clock * 22) % 16) * d;
      for (let yy = y - 16; yy < y + fh + 16; yy += 16) for (let xx = x + 8; xx < x + fw; xx += 16) { g.beginPath(); g.moveTo(xx - 4, yy + off - 2 * d); g.lineTo(xx, yy + off + 2 * d); g.lineTo(xx + 4, yy + off - 2 * d); g.stroke(); }
    }
    g.restore();
    g.strokeStyle = hexA(fc, 0.5); g.lineWidth = 1; g.setLineDash([3, 3]); g.strokeRect(x + 0.5, y + 0.5, fw - 1, fh - 1); g.setLineDash([]);
  }
  // walls: filled tiles with an accent edge where they face open space
  for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) if (L.cells[j][i] === '#') { g.fillStyle = '#232c56'; g.fillRect(i * T, j * T, T, T); }
  g.fillStyle = hexA(col, 0.9);
  for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) {
    if (L.cells[j][i] !== '#') continue;
    const open = (a: number, b: number) => L.cell(a, b) !== '#' && !(b < 0 || b >= L.h);
    if (open(i, j - 1)) g.fillRect(i * T, j * T, T, 2);
    if (open(i, j + 1)) g.fillRect(i * T, j * T + T - 2, T, 2);
    if (j >= 0 && open(i - 1, j) && i > 0) g.fillRect(i * T, j * T, 2, T);
    if (open(i + 1, j) && i < L.w - 1) g.fillRect(i * T + T - 2, j * T, 2, T);
  }
  // gates and switches
  for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) {
    const c = L.cells[j][i], gi = GATES.indexOf(c), si = SWITCHES.indexOf(c);
    if (gi >= 0) {
      const openG = !!(s.sw & (1 << gi)), gc = SW_COL[gi];
      if (openG) { g.strokeStyle = hexA(gc, 0.35); g.lineWidth = 1; g.setLineDash([2, 3]); g.strokeRect(i * T + 1.5, j * T + 1.5, T - 3, T - 3); g.setLineDash([]); }
      else {
        g.fillStyle = hexA(gc, 0.85); rr(i * T + 1, j * T + 1, T - 2, T - 2, 3); g.fill();
        g.strokeStyle = 'rgba(12,15,31,0.45)'; g.lineWidth = 2;
        g.beginPath(); for (let k = -T; k < T; k += 6) { g.moveTo(i * T + k, j * T + T); g.lineTo(i * T + k + T, j * T); } g.save(); rr(i * T + 1, j * T + 1, T - 2, T - 2, 3); g.clip(); g.stroke(); g.restore();
        // the matching switch's shape, stamped on every gate cell
        g.fillStyle = '#0c0f1f'; glyph(gi, i * T + T / 2, j * T + T / 2, 4.6); g.fill();
        g.fillStyle = '#fff'; glyph(gi, i * T + T / 2, j * T + T / 2, 2.6); g.fill();
      }
    } else if (si >= 0) {
      const on = !!(s.sw & (1 << si)), sc = SW_COL[si], cx = i * T + T / 2, cy = j * T + T / 2;
      g.fillStyle = hexA(sc, on ? 0.25 : 0.25 + 0.15 * Math.sin(clock * 6)); g.beginPath(); g.arc(cx, cy, 7.5, 0, 7); g.fill();
      g.fillStyle = on ? hexA(sc, 0.45) : sc; glyph(si, cx, cy, on ? 3.5 : 5.5); g.fill();
      if (on) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - 3, cy); g.lineTo(cx - 1, cy + 2); g.lineTo(cx + 3, cy - 2); g.stroke(); }
    }
  }
  // portals: a spinning ring, each pair in its own colour
  for (const q of L.portals) {
    const pc = PORT_COL[Math.floor(PORTALS.indexOf(L.cells[q.j][q.i]) / 2)], cx = q.i * T + T / 2, cy = q.j * T + T / 2;
    g.fillStyle = hexA(pc, 0.22 + 0.08 * Math.sin(clock * 5)); g.beginPath(); g.ellipse(cx, cy, 7.5, 7.5, 0, 0, 7); g.fill();
    g.strokeStyle = pc; g.lineWidth = 2; g.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const a = clock * 4 + k * 2.09; g.beginPath(); g.arc(cx, cy, 6, a, a + 1.3); g.stroke(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 1.6, 0, 7); g.fill();
  }
  // spikes
  g.fillStyle = '#ff4d6d';
  for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) {
    const c = L.cells[j][i], x = i * T, y = j * T;
    if (!'^v<>'.includes(c)) continue;
    g.beginPath();
    for (let k = 0; k < 2; k++) {
      const a = k * T / 2;
      if (c === '^') { g.moveTo(x + a, y + T); g.lineTo(x + a + T / 4, y + T * 0.45); g.lineTo(x + a + T / 2, y + T); }
      if (c === 'v') { g.moveTo(x + a, y); g.lineTo(x + a + T / 4, y + T * 0.55); g.lineTo(x + a + T / 2, y); }
      if (c === '>') { g.moveTo(x, y + a); g.lineTo(x + T * 0.55, y + a + T / 4); g.lineTo(x, y + a + T / 2); }
      if (c === '<') { g.moveTo(x + T, y + a); g.lineTo(x + T * 0.45, y + a + T / 4); g.lineTo(x + T, y + a + T / 2); }
    }
    g.fill();
  }
  // moving platforms (drawn between ticks)
  (L.def.platforms || []).forEach((p, k) => {
    const a = L.plat(k, s.t), b = L.plat(k, s.t + 1), x = a.x + (b.x - a.x) * alpha, y = a.y + (b.y - a.y) * alpha;
    g.strokeStyle = hexA(col, 0.25); g.lineWidth = 1.5; g.setLineDash([2, 4]);
    g.beginPath(); g.moveTo(p.x * T + a.w / 2, p.y * T + T / 2); g.lineTo((p.x + p.dx) * T + a.w / 2, (p.y + p.dy) * T + T / 2); g.stroke(); g.setLineDash([]);
    g.fillStyle = col; rr(x, y, a.w, a.h, 3); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x + 3, y + 1.5, a.w - 6, 1.5);
  });
  // saws: a dashed rail along the path, then a spinning toothed blade
  if (L.def.saws) L.def.saws.forEach((q, k) => {
    g.strokeStyle = 'rgba(255,77,109,0.35)'; g.lineWidth = 2; g.setLineDash([2, 4]);
    g.beginPath(); g.moveTo(q.x * T, q.y * T); g.lineTo((q.x + q.dx) * T, (q.y + q.dy) * T); g.stroke(); g.setLineDash([]);
    const r = L.saw(k, s.t), cx = r.x + r.w / 2, cy = r.y + r.h / 2, rot = clock * 9;
    if (q.dx || q.dy) {
      // rhythm cue: a shadow along the rail where the blade will sweep over the next half second,
      // and end stops that light up as the blade reaches them
      g.strokeStyle = 'rgba(255,77,109,0.22)'; g.lineWidth = SAW_R * 1.6; g.lineCap = 'round'; g.beginPath();
      for (let d = 0; d <= 30; d += 2) { const f = L.saw(k, s.t + d); d ? g.lineTo(f.x + f.w / 2, f.y + f.h / 2) : g.moveTo(f.x + f.w / 2, f.y + f.h / 2); }
      g.stroke();
      const len = Math.hypot(q.dx, q.dy) * T;
      for (const [ex, ey] of [[q.x * T, q.y * T], [(q.x + q.dx) * T, (q.y + q.dy) * T]]) {
        const near = Math.max(0, 1 - Math.hypot(cx - ex, cy - ey) / Math.max(16, len * 0.35));
        g.fillStyle = `rgba(255,${Math.round(77 + 140 * near)},109,${0.35 + 0.6 * near})`;
        g.beginPath(); g.arc(ex, ey, 2.5 + 2 * near, 0, 7); g.fill();
      }
    }
    g.fillStyle = '#ff4d6d'; g.beginPath();
    for (let i = 0; i < 16; i++) { const a = rot + i * Math.PI / 8, rad = i % 2 ? SAW_R * 0.72 : SAW_R; g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
    g.closePath(); g.fill();
    g.fillStyle = '#2a1030'; g.beginPath(); g.arc(cx, cy, 2.6, 0, 7); g.fill();
  });
  // exit
  {
    const e = L.exit, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, 16); glow.addColorStop(0, 'rgba(255,255,255,0.8)'); glow.addColorStop(0.4, hexA(col, 0.5)); glow.addColorStop(1, hexA(col, 0));
    g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, 16, 0, 7); g.fill();
    // a doorway with a gold star, so it never reads as a portal ring
    g.strokeStyle = '#fff'; g.lineWidth = 1.8;
    rr(e.x + 0.5, e.y + 0.5, e.w - 1, e.h - 1, 4); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.18)'; rr(e.x + 0.5, e.y + 0.5, e.w - 1, e.h - 1, 4); g.fill();
    const rs = 5.2 + Math.sin(clock * 5) * 0.6, rot = clock * 1.5;
    g.fillStyle = '#ffe14d'; g.beginPath();
    for (let k = 0; k < 10; k++) { const a = rot + k * Math.PI / 5 - Math.PI / 2, r = k % 2 ? rs * 0.45 : rs; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  // runner
  if (!(mode === 'dying') && !(mode === 'end' && s.won && clockSinceWin() > 0.05)) drawRunner(alpha);
  else if (mode === 'end') drawRunner(alpha, Math.max(0, 1 - clockSinceWin() * 3));
  // particles
  for (const p of parts) { g.globalAlpha = Math.max(0, p.life / p.max); g.fillStyle = p.c; g.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz); }
  g.globalAlpha = 1;
}
let winClock = 0;
const clockSinceWin = () => clock - winClock;
function drawRunner(alpha: number, fade = 1) {
  const x = prev.x + (s.x - prev.x) * alpha, y = prev.y + (s.y - prev.y) * alpha;
  for (let k = 0; k < trail.length; k++) { const t = trail[k]; g.globalAlpha = (k / trail.length) * 0.25 * fade; g.fillStyle = '#ffe14d'; rr(t.x + 1, t.y + 1, PW - 2, PH - 2, 3); g.fill(); }
  g.globalAlpha = fade;
  const air = s.ground === 0;
  const sq = squash > 0 ? squash : air ? -0.18 : squash;           // squash on landing, stretch in the air
  const w = PW * (1 + sq * 0.5), h = PH * (1 - sq * 0.45), cx = x + PW / 2, feet = s.g > 0 ? y + PH : y;
  const ry = s.g > 0 ? feet - h : feet;
  g.fillStyle = 'rgba(0,0,0,0.3)'; rr(cx - w / 2 + 1, ry + 1.5, w, h, 3.5); g.fill();
  g.fillStyle = '#ffe14d'; rr(cx - w / 2, ry, w, h, 3.5); g.fill();
  g.fillStyle = '#fff6b0'; g.fillRect(cx - w / 2 + 2, s.g > 0 ? ry + 1.5 : ry + h - 3, w - 4, 1.5);
  // eyes look the way it runs, on the side away from the floor
  const ey = s.g > 0 ? ry + h * 0.32 : ry + h * 0.68, ex = cx + s.face * 2;
  g.fillStyle = '#0c0f1f';
  g.fillRect(ex - 3, ey - 1.6, 2.2, 3.2); g.fillRect(ex + 1.2, ey - 1.6, 2.2, 3.2);
  g.globalAlpha = 1;
}
/** Each switch/gate pair has its own shape as well as colour: circle, diamond, square (no triangles: they would read as spikes). */
function glyph(k: number, x: number, y: number, r: number) {
  g.beginPath();
  if (k === 1) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); }
  else if (k === 2) { const h = r * 0.75; g.rect(x - h, y - h, h * 2, h * 2); }
  else g.arc(x, y, r * 0.85, 0, 7);
}
function hexA(hex: string, a: number) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

// ---------- main loop ----------
const DT = 1 / 60;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; clock += dt;
  if (mode === 'play') {
    acc += dt;
    while (acc >= DT && mode === 'play') { acc -= DT; tick(); if (s.won) winClock = clock; }
    $('h-time').textContent = fmtTime(s.t);
  } else if (mode === 'dying') {
    dieT -= dt; if (dieT <= 0) respawn();
  }
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt * (s.g || 1); p.vx *= 0.98; p.life -= dt; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
  if (shake > 0) shake = Math.max(0, shake - dt);
  if (squash !== 0) squash *= Math.pow(0.0005, dt);
  if (Math.abs(squash) < 0.01) squash = 0;
  draw(mode === 'play' ? acc / DT : 1);
  requestAnimationFrame(frame);
}

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
(window as unknown as Record<string, unknown>).__flip = {
  get mode() { return mode; }, get level() { return LEVELS[li].id; }, get s() { return s; }, get falls() { return falls; },
  get solution() { return SOL[LEVELS[li].id]; }, load: (id: string) => load(LEVELS.findIndex(l => l.id === id)), get rot() { return rot; }, autoplay: (on: boolean) => { auto = on ? new Set(SOL[LEVELS[li].id].flips) : null; },
};
resize();
openMenu();
requestAnimationFrame(frame);
