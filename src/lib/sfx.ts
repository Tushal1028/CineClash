'use client';
import { useSyncExternalStore } from 'react';

/**
 * Sound effects and music, synthesised with the Web Audio API (no audio files to ship).
 * One mute switch silences everything and is remembered between visits. Browsers only allow audio after a user
 * gesture, so the context is created/resumed on the first click or key press.
 */

const MUTE_KEY = 'cineclash:muted';
const MUSIC_VOL = 0.055;
const SFX_VOL = 0.9;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let muted = false;
let wantMusic = false;
let installed = false;
let unlocked = false;
const listeners = new Set<() => void>();

try { muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1'; } catch { /* private mode */ }

const emit = () => listeners.forEach((l) => l());

function audio(): { c: AudioContext; out: GainNode } | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : SFX_VOL;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = MUSIC_VOL;
    musicBus.connect(master);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { c: ctx, out: master! };
}

/** One shaped note. `to` slides the pitch; `at` is seconds from now. */
function tone(freq: number, at: number, dur: number, opts: { type?: OscillatorType; vol?: number; to?: number; bus?: AudioNode } = {}) {
  const a = audio();
  if (!a || muted) return;
  const { c, out } = a;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  const v = opts.vol ?? 0.3;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(opts.bus ?? out);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/** A band-passed noise burst (crowd noise, claps, whooshes). */
function noise(at: number, dur: number, opts: { freq: number; q?: number; vol?: number; swell?: boolean }) {
  const a = audio();
  if (!a || muted) return;
  const { c, out } = a;
  const t0 = c.currentTime + at;
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = opts.freq;
  f.Q.value = opts.q ?? 0.8;
  const g = c.createGain();
  const v = opts.vol ?? 0.25;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + (opts.swell ? dur * 0.45 : 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t0);
}

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz

export const sfx = {
  /** Bright "correct!" bell. */
  ding() {
    tone(NOTE(88), 0, 0.5, { vol: 0.28 });
    tone(NOTE(95), 0.07, 0.6, { vol: 0.2 });
  },
  /** A little crowd cheer: a swell of noise with a rising "woo". */
  cheer() {
    noise(0, 1.1, { freq: 1500, q: 0.6, vol: 0.32, swell: true });
    noise(0.05, 0.9, { freq: 3200, q: 1.2, vol: 0.12, swell: true });
    tone(420, 0.05, 0.6, { type: 'triangle', to: 880, vol: 0.12 });
  },
  /** Short ta-da. */
  fanfare() {
    [60, 64, 67, 72].forEach((n, i) => tone(NOTE(n), i * 0.09, 0.22, { type: 'square', vol: 0.11 }));
    [60, 64, 67, 72].forEach((n) => tone(NOTE(n + 12), 0.4, 0.55, { type: 'triangle', vol: 0.12 }));
  },
  /** "Ha ha ha ha": four falling, voiced bursts. Sound only, nothing on screen. */
  laugh() {
    const a = audio();
    if (!a || muted) return;
    const { c, out } = a;
    for (let i = 0; i < 4; i++) {
      const t0 = c.currentTime + i * 0.15;
      const o = c.createOscillator();
      o.type = 'sawtooth';
      const base = 250 - i * 16;
      o.frequency.setValueAtTime(base * 1.25, t0);
      o.frequency.exponentialRampToValueAtTime(base * 0.8, t0 + 0.12);
      // Two formant filters give it an "aah" vowel shape.
      const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 800; f1.Q.value = 3;
      const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1250; f2.Q.value = 4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
      o.connect(f1).connect(g);
      o.connect(f2).connect(g);
      g.connect(out);
      o.start(t0);
      o.stop(t0 + 0.14);
    }
  },
  /** Countdown tick; `urgent` is higher. */
  tick(urgent = false) {
    tone(urgent ? 1500 : 1000, 0, 0.05, { type: 'square', vol: urgent ? 0.1 : 0.06 });
  },
  /** Dramatic reveal: dun-dun-DUNNN. */
  sting() {
    tone(NOTE(55), 0, 0.14, { type: 'sawtooth', vol: 0.16 });
    tone(NOTE(55), 0.17, 0.14, { type: 'sawtooth', vol: 0.16 });
    tone(NOTE(60), 0.36, 0.9, { type: 'sawtooth', vol: 0.18 });
    tone(NOTE(67), 0.36, 0.9, { type: 'triangle', vol: 0.12 });
    noise(0.36, 0.7, { freq: 2500, q: 0.7, vol: 0.12 });
  },
  /** Soft pop when the clue giver sends and everything appears. */
  pop() {
    tone(520, 0, 0.12, { type: 'triangle', to: 1040, vol: 0.18 });
  },
  /** Reaction blip. */
  blip() {
    tone(880, 0, 0.08, { type: 'sine', to: 1320, vol: 0.1 });
  },
};

// ───────────── music: a cheerful little loop, scheduled a bit ahead of time ─────────────

const BPM = 112;
const BEAT = 60 / BPM;
const CHORDS: { root: number; notes: number[] }[] = [
  { root: 48, notes: [60, 64, 67, 64] }, // C
  { root: 45, notes: [57, 60, 64, 60] }, // Am
  { root: 41, notes: [57, 60, 65, 60] }, // F
  { root: 43, notes: [59, 62, 67, 62] }, // G
];
let musicTimer: ReturnType<typeof setInterval> | null = null;
let nextBeat = 0;
let beatNo = 0;

function scheduleMusic() {
  const a = audio();
  if (!a || muted || !musicBus) return;
  const { c } = a;
  if (nextBeat < c.currentTime) nextBeat = c.currentTime + 0.05;
  while (nextBeat < c.currentTime + 0.4) {
    const bar = Math.floor(beatNo / 4) % CHORDS.length;
    const chord = CHORDS[bar];
    const inBar = beatNo % 4;
    const at = nextBeat - c.currentTime;
    if (inBar === 0 || inBar === 2) tone(NOTE(chord.root), at, BEAT * 0.9, { type: 'triangle', vol: 0.9, bus: musicBus });
    // two arpeggio notes per beat
    tone(NOTE(chord.notes[inBar]), at, BEAT * 0.45, { type: 'square', vol: 0.35, bus: musicBus });
    tone(NOTE(chord.notes[(inBar + 2) % 4] + 12), at + BEAT / 2, BEAT * 0.35, { type: 'square', vol: 0.22, bus: musicBus });
    nextBeat += BEAT;
    beatNo++;
  }
}

function runMusic() {
  if (musicTimer || muted || !wantMusic || !unlocked) return;
  if (!audio()) return;
  nextBeat = 0;
  musicTimer = setInterval(scheduleMusic, 120);
  scheduleMusic();
}
function haltMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}

export const music = {
  start() { wantMusic = true; runMusic(); },
  stop() { wantMusic = false; haltMusic(); },
};

/** Browsers block sound until the player interacts; the first gesture wakes the audio engine (and the music). */
export function installAudioUnlock() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const unlock = () => { unlocked = true; audio(); runMusic(); };
  ['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, unlock, { passive: true }));
}

export const isMuted = () => muted;

export function setMuted(m: boolean) {
  muted = m;
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* ignore */ }
  if (master) master.gain.value = m ? 0 : SFX_VOL;
  if (m) haltMusic(); else runMusic();
  emit();
}

/** [muted, toggle] for the mute button. */
export function useMuted(): [boolean, () => void] {
  const m = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => muted,
    () => false,
  );
  return [m, () => setMuted(!muted)];
}
