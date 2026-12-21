import type { StoreApi } from 'zustand';
import { randomAvatar } from '@shared/avatar';
import { BUILD_MS, MIN_PLAYERS, REACTION_EMOJIS, REVEAL_MS, STAGE_MS } from '@shared/constants';
import { EMOJI_SEP } from '@shared/emoji';
import type { HintCount } from '@shared/hints';
import { MOVIES } from '@shared/movies';
import type { AvatarConfig, Filters, GameSettings, Hints, Movie, Reaction, Stage, Stroke } from '@shared/types';
import { GameRoom, type RoomConfig, type ServerPlayer } from '../../server/game/GameRoom';
import type { GameStore } from '@/lib/store';
import type { Transport } from '@/lib/transport';

const BOT_NAMES = ['Pixel', 'Noodle', 'Biscuit', 'Zazu', 'Mochi', 'Waffles', 'Ziggy', 'Pogo', 'Juno', 'Tango'];
const BOT_EMOJIS = ['🎬', '🍿', '🔥', '💥', '🚀', '👑', '🦈', '💀', '❤️', '🌊', '🏰', '🕶️', '🤖', '🦖', '🧙', '🚢', '🎭', '⚔️'];
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const code = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.floor(Math.random() * 23)]).join('');

interface GuessPlan { startAt: number; solveAt: number; nextWrongAt: number; wrongLeft: number }

/**
 * Offline stand-in for the server. It runs the REAL GameRoom (same state machine, timers, scoring and validation as
 * production) inside the browser, with scripted bots as the other players, so `?mock=1` can never drift from the server.
 * Add `&fast=1` for short timers.
 */
export class MockTransport implements Transport {
  private room: GameRoom | null = null;
  private meId = '';
  private bots = new Set<string>();
  private timers: number[] = [];
  private brain: number | null = null;
  private nameBag = shuffle(BOT_NAMES);
  private scheduled = new Set<string>();
  private plans = new Map<string, GuessPlan>();
  private startTimer: number | null = null;

  constructor(private store: StoreApi<GameStore>) {}

  private get cfg(): RoomConfig {
    const fast = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('fast');
    return fast
      ? { stageMs: 9_000, buildMs: 7_000, revealMs: 5_000, graceMs: 30_000 }
      : { stageMs: STAGE_MS, buildMs: BUILD_MS, revealMs: REVEAL_MS, graceMs: 30_000 };
  }

  private later(fn: () => void, ms: number) { this.timers.push(window.setTimeout(fn, ms)); }

  private reset() {
    this.timers.forEach(clearTimeout); this.timers = [];
    if (this.brain) clearInterval(this.brain);
    if (this.startTimer) clearTimeout(this.startTimer);
    this.brain = null; this.startTimer = null;
    this.room?.dispose();
    this.room = null;
    this.bots.clear(); this.scheduled.clear(); this.plans.clear();
    this.nameBag = shuffle(BOT_NAMES);
  }

  /** Mirrors what SocketTransport does with each snapshot (no clock skew locally). */
  private sync = () => {
    const room = this.room;
    if (!room) return;
    const msg = structuredClone(room.viewFor(this.meId));
    const screen = msg.phase === 'lobby' ? 'lobby' : msg.phase === 'game' ? 'game' : msg.phase === 'reveal' ? 'reveal' : 'final';
    this.store.setState({ myId: msg.myId, room: msg.room, turn: msg.turn, reveal: msg.reveal, screen });
    for (const n of room.drainNotices()) if (n.to === this.meId) this.store.getState().setNotice(n.msg);
  };

  private open(roomCode: string = code()) {
    this.reset();
    this.room = new GameRoom(roomCode, this.sync, this.cfg);
    this.brain = window.setInterval(() => this.think(), 500);
  }

  private addBot(ready = false): ServerPlayer | null {
    const room = this.room;
    if (!room || room.canJoin()) return null;
    const name = this.nameBag.pop() ?? `Bot${Math.floor(rand(10, 99))}`;
    const bot = room.addPlayer(name, randomAvatar(room.players.map((p) => p.avatar.color)), 'bot');
    this.bots.add(bot.id);
    if (ready) room.setReady(bot.id, true);
    return bot;
  }

  // ───────────── lobby ─────────────

  createRoom(name: string, avatar: AvatarConfig) {
    this.open();
    const me = this.room!.addPlayer(name, avatar, 'me');
    this.meId = me.id;
    this.sync();
    const count = 3 + Math.floor(rand(0, 3));
    for (let i = 0; i < count; i++) {
      this.later(() => {
        const bot = this.addBot();
        if (bot) this.later(() => this.room?.setReady(bot.id, true), rand(1200, 4500));
      }, 900 * (i + 1));
    }
  }

  joinRoom(roomCode: string, name: string, avatar: AvatarConfig) {
    this.open(roomCode.toUpperCase());
    const room = this.room!;
    // A (bot) host is already there with a couple of friends; you take the next seat.
    this.addBot(true);
    for (let i = 0; i < 2; i++) this.addBot(Math.random() > 0.3);
    const me = room.addPlayer(name, avatar, 'me');
    this.meId = me.id;
    this.sync();
    this.later(() => this.addBot(true), 1500);
    // Everyone else readies up shortly.
    this.later(() => room.players.forEach((p) => { if (p.id !== this.meId) room.setReady(p.id, true); }), 3500);
  }

  leaveRoom() {
    this.reset();
    this.store.setState({ room: null, turn: null, reveal: null, screen: 'home' });
  }

  setReady(ready: boolean) { this.room?.setReady(this.meId, ready); }
  updateFilters(filters: Filters) { this.room?.setFilters(this.meId, filters); }
  updateSettings(settings: GameSettings) { this.room?.setSettings(this.meId, settings); }

  startGame() {
    const err = this.room?.start(this.meId);
    if (err) this.store.getState().setNotice(err);
  }

  // ───────────── player intents: straight into the real room ─────────────

  guess(text: string) { this.room?.guess(this.meId, text); }
  setHint(field: keyof Hints, count: HintCount | null) { this.room?.hint(this.meId, field, count); }
  setEmojis(tray: string[]) { this.room?.setEmojis(this.meId, tray); }
  setBonusEmoji(emoji: string) { this.room?.bonusEmoji(this.meId, emoji); }
  sendStage() { this.room?.send(this.meId); }
  skipMovie() { this.room?.skipMovie(this.meId); }
  extendTimer() { this.room?.extendTimer(this.meId); }
  sendEmojiReaction(emoji: string) { this.room?.emojiReact(this.meId, emoji); }
  submitStory(text: string) { this.room?.story(this.meId, text); }
  addStroke(stroke: Stroke) { this.room?.stroke(this.meId, stroke); }
  undoStroke() { this.room?.undoStroke(this.meId); }
  clearStrokes() { this.room?.clearStrokes(this.meId); }
  react(reaction: Reaction) { this.room?.react(this.meId, reaction); }
  playAgain() { this.room?.playAgain(this.meId); }
  backToLobby() {
    this.room?.backToLobby(this.meId);
    // Bots are ready again a moment later so the host can start straight away.
    this.later(() => this.room?.players.forEach((p) => { if (this.bots.has(p.id)) this.room?.setReady(p.id, true); }), 1200);
  }
  endGame() { this.room?.endGame(this.meId); }
  tabAway() { this.room?.tabAway(this.meId); }
  tabBack() { this.room?.tabBack(this.meId); }
  voteCheat(id: string, yes: boolean) { this.room?.voteCheat(this.meId, id, yes); }

  // ───────────── the bots ─────────────

  private think() {
    const room = this.room;
    if (!room) return;
    if (room.phase === 'lobby') return this.thinkLobby(room);
    if (room.phase !== 'game') return;
    const t = room.viewFor(this.meId).turn;
    if (!t) return;
    const giverId = t.clueGiverId;
    const movie = room.viewFor(giverId).turn?.secret; // bots know the answer when it's time for them to get it right
    if (!movie) return;
    const now = Date.now();
    const movieKey = `${t.index}:${movie.id}`;

    if (this.bots.has(giverId)) {
      const k = `${movieKey}:${t.stage}:${t.phase}`;
      if (!this.scheduled.has(k)) { this.scheduled.add(k); this.scriptGiver(giverId, movie, t.stage, t.phase, t.bonusUnlockAt); }
    }
    this.maybeBlip(movieKey, giverId);

    for (const bot of room.players) {
      if (!this.bots.has(bot.id) || bot.id === giverId || !bot.connected) continue;
      if (Math.random() < 0.025) room.emojiReact(bot.id, pick(REACTION_EMOJIS));
      if (t.phase !== 'guess' || t.correct.some((c) => c.playerId === bot.id)) continue;
      const key = `${bot.id}:${movieKey}`;
      let plan = this.plans.get(key);
      if (!plan) {
        // Decided when guessing first opens for this movie: most bots get it eventually, after a few wrong tries.
        plan = {
          startAt: now, solveAt: Math.random() < 0.8 ? now + rand(5_000, 55_000) : Infinity,
          nextWrongAt: now + rand(4_000, 14_000), wrongLeft: Math.floor(rand(1, 4)),
        };
        this.plans.set(key, plan);
      }
      if (now >= plan.solveAt) room.guess(bot.id, movie.title);
      else if (plan.wrongLeft > 0 && now >= plan.nextWrongAt) {
        plan.wrongLeft--;
        plan.nextWrongAt = now + rand(6_000, 16_000);
        room.guess(bot.id, pick(MOVIES.filter((m) => m.id !== movie.id)).title);
      }
    }
  }

  private thinkLobby(room: GameRoom) {
    // In a joined room the (bot) host starts the game once everybody is ready.
    const hostIsBot = this.bots.has(room.hostId);
    const ready = room.players.length >= MIN_PLAYERS && room.players.every((p) => p.ready);
    if (hostIsBot && ready && !this.startTimer) {
      this.startTimer = window.setTimeout(() => { this.startTimer = null; this.room?.start(this.room.hostId); }, 2500);
    } else if ((!hostIsBot || !ready) && this.startTimer) {
      clearTimeout(this.startTimer); this.startTimer = null;
    }
  }

  private scriptGiver(giverId: string, movie: Movie, stage: Stage, phase: string, bonusUnlockAt?: number) {
    const room = this.room!;
    if (stage === 'hints' && phase === 'build') {
      this.later(() => {
        room.hint(giverId, 'firstWord', pick<HintCount>([1, 1, 2]));
        if (Math.random() < 0.8) room.hint(giverId, 'actor', pick<HintCount>([1, 2, 'all']));
        if (Math.random() < 0.6) room.hint(giverId, 'actress', pick<HintCount>([1, 'all']));
        this.later(() => room.send(giverId), rand(600, 1500));
      }, rand(3_000, 9_000));
    } else if (stage === 'emoji' && phase === 'build') {
      this.later(() => {
        const n = 3 + Math.floor(rand(0, 3));
        const tray: string[] = shuffle(BOT_EMOJIS).slice(0, n);
        if (n >= 4) tray.splice(Math.floor(n / 2), 0, EMOJI_SEP);
        room.setEmojis(giverId, tray);
        this.later(() => room.send(giverId), rand(800, 1800));
      }, rand(4_000, 10_000));
    } else if (stage === 'emoji' && phase === 'guess' && bonusUnlockAt) {
      this.later(() => room.bonusEmoji(giverId, pick(BOT_EMOJIS)), Math.max(0, bonusUnlockAt - Date.now()) + 600);
    } else if (stage === 'story' && phase === 'guess') {
      this.later(() => room.story(giverId, movie.story), rand(3_500, 6_000));
    }
  }

  /** One random bot briefly drops and reconnects, to exercise the disconnected UI. */
  private maybeBlip(movieKey: string, giverId: string) {
    const k = `blip:${movieKey}`;
    if (this.scheduled.has(k)) return;
    this.scheduled.add(k);
    const room = this.room!;
    const bots = room.players.filter((p) => this.bots.has(p.id) && p.id !== giverId && p.id !== room.hostId);
    if (!bots.length || Math.random() > 0.4) return;
    const bot = pick(bots);
    const at = rand(10_000, 40_000);
    this.later(() => room.phase === 'game' && room.detach(bot), at);
    this.later(() => room.attach(bot, 'bot'), at + 5_000);
  }
}

