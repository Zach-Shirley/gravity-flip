// All sound is synthesised with Web Audio: no audio files.
// Music: an original, bright 120 BPM loop in E minor: pulse bass, plucked arpeggio and soft hats.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'gravity-flip';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.3;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}


export type Sfx = 'flipUp' | 'flipDown' | 'land' | 'bump' | 'switch' | 'die' | 'win' | 'star' | 'click' | 'start' | 'warp';
export function sfx(kind: Sfx, x = 0) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'flipUp': tone(sfxBus, t, 330, 0.09, 0.12, 'square', 880); tone(sfxBus, t, 660, 0.03, 0.1, 'sine', 1320); break;
    case 'flipDown': tone(sfxBus, t, 700, 0.09, 0.12, 'square', 260); tone(sfxBus, t, 1400, 0.03, 0.1, 'sine', 520); break;
    case 'land': tone(sfxBus, t, 140, 0.07, 0.08, 'triangle', 70); break;
    case 'bump': tone(sfxBus, t, 220, 0.04, 0.05, 'square', 160); break;
    case 'warp': tone(sfxBus, t, 220, 0.04, 0.14, 'sine', 990); tone(sfxBus, t + 0.05, 990, 0.04, 0.12, 'triangle', 330); break;
    case 'switch': tone(sfxBus, t, mtof(76), 0.07, 0.09, 'square'); tone(sfxBus, t + 0.08, mtof(83), 0.07, 0.16, 'square'); break;
    case 'die': noiseHit(t, 0.28, 0.35, 900); tone(sfxBus, t, 420, 0.12, 0.35, 'sawtooth', 60); break;
    case 'win': [64, 67, 71, 76, 79].forEach((m, i) => tone(sfxBus, t + i * 0.06, mtof(m + 12), 0.07, 0.25, 'square')); tine(sfxBus, t + 0.32, mtof(88), 0.07); break;
    case 'star': tine(sfxBus, t, mtof(84 + x * 3), 0.08); break;
    case 'start': tone(sfxBus, t, mtof(64), 0.05, 0.1, 'square'); tone(sfxBus, t + 0.08, mtof(71), 0.05, 0.14, 'square'); break;
    case 'click': tone(sfxBus, t, mtof(84), 0.04, 0.05, 'square'); break;
  }
}

// ---- music: E minor, 120 BPM: pulse bass on eighths, a plucked arpeggio and soft hats ----
let timer = 0, step = 0, next = 0, playing = false;
const BPM = 120;
export function setPlaying(on: boolean) { playing = on; }
// Em – C – G – D
const CH = [[52, 55, 59], [48, 52, 55], [43, 47, 50], [50, 54, 57]];
function hat(t: number, vol: number) {
  const c = ctx!, b = c.createBuffer(1, c.sampleRate * 0.04, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  n.connect(f).connect(g).connect(musicBus); n.start(t);
}
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 8) % 4, pos = s % 8, ch = CH[bar];
  if (!playing) { if (pos === 0) tone(musicBus, t, mtof(ch[0] - 12), 0.05, 1.8, 'sine'); return; }
  tone(musicBus, t, mtof(ch[0] - 12), 0.07, 0.2, 'triangle');
  const arp = [0, 1, 2, 1, 2, 0, 2, 1][pos];
  tone(musicBus, t, mtof(ch[arp] + 12), 0.035, 0.18, 'square');
  if (pos % 2 === 1) hat(t, 0.05);
  if (pos === 0 && Math.floor(s / 32) % 2 === 1) tine(musicBus, t, mtof(ch[2] + 24), 0.025);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += 60 / BPM / 2; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
