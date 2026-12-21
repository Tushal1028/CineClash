import type { StoreApi } from 'zustand';
import { nanoid } from 'nanoid';
import { COLOR_HEX, randomAvatar } from '@shared/avatar';
import {
  CANVAS_H, CANVAS_W, DEFAULT_FILTERS, GIVER_BONUS, MAX_PLAYERS, MIN_PLAYERS, REVEAL_MS, STAGES, STAGE_MS,
} from '@shared/constants';
import { matchGuess } from '@shared/guess';
import { MOVIES, pickMovie } from '@shared/movies';
import { hintText, type HintCount } from '@shared/hints';
import { pointsFor } from '@shared/scoring';
import type {
  AvatarConfig, Filters, FeedItem, Hints, Movie, Player, Reaction, Reveal, Stage, Stroke, Turn,
} from '@shared/types';
import type { GameStore } from '@/lib/store';
import type { Transport } from '@/lib/transport';

const BOT_NAMES = ['Pixel', 'Noodle', 'Biscuit', 'Zazu', 'Mochi', 'Waffles', 'Ziggy', 'Pogo', 'Juno', 'Tango'];
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const code = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.floor(Math.random() * 23)]).join('');

/**
 * Phase-1 stand-in for the server: simulated bot players, timers, scoring and reveals,
 * all driven through the same Transport interface the real socket client will implement.
 * The movie answer lives in this class (never in the store) unless you are the clue giver.
 */
export class MockTransport implements Transport {
  private lobbyTimers: number[] = [];
  private turnTimers: number[] = [];
  private order: string[] = [];
  private used = new Set<string>();
  private movie: Movie | null = null;
  private turnStart = 0;
  private stageStart = 0;
  private nameBag = shuffle(BOT_NAMES);

  constructor(private store: StoreApi<GameStore>) {}

  private get s() { return this.store.getState(); }
  private set(p: Partial<GameStore>) { this.store.setState(p); }
  private lobby(fn: () => void, ms: number) { this.lobbyTimers.push(window.setTimeout(fn, ms)); }
  private turnT(fn: () => void, ms: number) { this.turnTimers.push(window.setTimeout(fn, ms)); }
  private clear(which: 'lobby' | 'turn' | 'all') {
    if (which !== 'turn') { this.lobbyTimers.forEach(clearTimeout); this.lobbyTimers = []; }
    if (which !== 'lobby') { this.turnTimers.forEach(clearTimeout); this.turnTimers = []; }
  }

  private patchPlayers(fn: (p: Player) => Player) {
    const room = this.s.room;
    if (room) this.set({ room: { ...room, players: room.players.map(fn) } });
  }
  private patchPlayer(id: string, patch: Partial<Player>) {
    this.patchPlayers((p) => (p.id === id ? { ...p, ...patch } : p));
  }
  private flashReaction(id: string, reaction: Reaction, ms = 2400) {
    this.patchPlayer(id, { reaction });
    this.turnT(() => this.patchPlayer(id, { reaction: 'idle' }), ms);
  }
  private playerName(id: string) { return this.s.room?.players.find((p) => p.id === id)?.name ?? '???'; }

  // ───────────── lobby ─────────────

  private makeBot(): Player {
    const used = this.s.room?.players.map((p) => p.avatar.color) ?? [];
    const name = this.nameBag.pop() ?? `Bot${Math.floor(rand(10, 99))}`;
    return { id: `bot-${nanoid(5)}`, name, avatar: randomAvatar(used), ready: false, score: 0, connected: true };
  }

  private addBot(ready = false) {
    const room = this.s.room;
    if (!room || room.players.length >= MAX_PLAYERS || room.status !== 'lobby') return;
    this.set({ room: { ...room, players: [...room.players, { ...this.makeBot(), ready }] } });
  }

  private trickleBots(count: number, readyAfter = true) {
    for (let i = 0; i < count; i++) {
      this.lobby(() => {
        this.addBot();
        const bot = this.s.room?.players[this.s.room.players.length - 1];
        if (bot && readyAfter) this.lobby(() => { this.patchPlayer(bot.id, { ready: true }); this.maybeHostStarts(); }, rand(1200, 4500));
      }, 900 * (i + 1));
    }
  }

  createRoom(name: string, avatar: AvatarConfig) {
    this.clear('all');
    this.used.clear();
    this.nameBag = shuffle(BOT_NAMES);
    const me: Player = { id: 'me', name, avatar, ready: false, score: 0, connected: true };
    this.set({
      myId: 'me', turn: null, reveal: null, screen: 'lobby',
      room: { code: code(), hostId: 'me', players: [me], filters: { ...DEFAULT_FILTERS }, status: 'lobby' },
    });
    this.trickleBots(3 + Math.floor(rand(0, 3)));
  }

  joinRoom(roomCode: string, name: string, avatar: AvatarConfig) {
    this.clear('all');
    this.used.clear();
    this.nameBag = shuffle(BOT_NAMES);
    const me: Player = { id: 'me', name, avatar, ready: false, score: 0, connected: true };
    const host = { ...this.makeBot(), ready: true };
    this.set({
      myId: 'me', turn: null, reveal: null, screen: 'lobby',
      room: {
        code: roomCode.toUpperCase(), hostId: host.id, players: [host], status: 'lobby',
        filters: { ...DEFAULT_FILTERS, industries: ['hollywood', 'bollywood', 'south'], difficulty: 'all' },
      },
    });
    for (let i = 0; i < 2; i++) { this.addBot(Math.random() > 0.3); }
    this.set({ room: { ...this.s.room!, players: [...this.s.room!.players, me] } });
    this.lobby(() => this.addBot(true), 1500);
    // Everyone not yet ready readies up shortly.
    this.lobby(() => {
      this.patchPlayers((p) => (p.id === 'me' ? p : { ...p, ready: true }));
      this.maybeHostStarts();
    }, 3500);
  }

  leaveRoom() {
    this.clear('all');
    this.set({ room: null, turn: null, reveal: null, screen: 'home' });
  }

  setReady(ready: boolean) {
    this.patchPlayer('me', { ready });
    this.maybeHostStarts();
  }

  updateFilters(filters: Filters) {
    const room = this.s.room;
    if (room && room.hostId === this.s.myId) this.set({ room: { ...room, filters } });
  }

  /** In a joined room the (bot) host starts the game once everybody is ready. */
  private maybeHostStarts() {
    const room = this.s.room;
    if (!room || room.status !== 'lobby' || room.hostId === 'me') return;
    if (room.players.length >= MIN_PLAYERS && room.players.every((p) => p.ready)) {
      this.lobby(() => this.startGame(true), 2500);
    }
  }

  startGame(byHost = false) {
    const room = this.s.room;
    if (!room || room.status !== 'lobby') return;
    if (!byHost && room.hostId !== this.s.myId) return;
    if (room.players.length < MIN_PLAYERS) { this.set({ notice: `Need at least ${MIN_PLAYERS} players!` }); return; }
    if (!room.players.every((p) => p.ready)) { this.set({ notice: 'Waiting for everyone to get ready…' }); return; }
    this.clear('all');
    this.used.clear();
    this.order = shuffle(room.players.map((p) => p.id)); // random first clue giver, then rotate
    this.set({ room: { ...room, status: 'playing', players: room.players.map((p) => ({ ...p, score: 0, reaction: 'idle' })) } });
    this.startTurn(0);
  }

  // ───────────── turn lifecycle ─────────────

  private startTurn(index: number) {
    const room = this.s.room!;
    this.clear('turn');
    const giverId = this.order[index];
    const movie = pickMovie(room.filters, this.used);
    this.used.add(movie.id);
    this.movie = movie;
    const now = Date.now();
    this.turnStart = now;
    this.stageStart = now;
    const turn: Turn = {
      index, round: Math.floor(index / this.order.length) + 1, total: this.order.length, clueGiverId: giverId, stage: 'hints', stageEndsAt: now + STAGE_MS,
      hints: {}, strokes: [], correct: [], feed: [this.sys(`${this.playerName(giverId)} is the clue giver!`)],
      secret: giverId === this.s.myId ? movie : undefined,
    };
    this.patchPlayers((p) => ({ ...p, reaction: 'idle' }));
    this.set({ turn, reveal: null, screen: 'game' });

    this.turnT(() => this.enterStage('draw'), STAGE_MS);
    this.turnT(() => this.enterStage('story'), STAGE_MS * 2);
    this.turnT(() => this.endTurn(), STAGE_MS * 3);

    if (giverId !== this.s.myId) this.scriptBotGiver(movie);
    this.scriptBotGuessers(giverId, movie);
    this.scriptDisconnectBlip(giverId);
  }

  private enterStage(stage: Stage) {
    const turn = this.s.turn;
    if (!turn) return;
    const idx = STAGES.indexOf(stage);
    this.stageStart = this.turnStart + idx * STAGE_MS;
    this.set({ turn: { ...turn, stage, stageEndsAt: this.stageStart + STAGE_MS } });
    this.pushFeed(this.sys(stage === 'draw' ? 'Drawing time!' : 'Story time!'));
  }

  private sys(text: string): FeedItem { return { id: nanoid(6), kind: 'system', text }; }
  private pushFeed(item: FeedItem) {
    const turn = this.s.turn;
    if (turn) this.set({ turn: { ...turn, feed: [...turn.feed.slice(-40), item] } });
  }
  private patchTurn(p: Partial<Turn>) {
    const turn = this.s.turn;
    if (turn) this.set({ turn: { ...turn, ...p } });
  }

  private endTurn() {
    const turn = this.s.turn;
    const movie = this.movie;
    const room = this.s.room;
    if (!turn || !movie || !room) return;
    this.clear('turn');
    const guessers = room.players.filter((p) => p.id !== turn.clueGiverId);
    const results = guessers.map((p) => {
      const c = turn.correct.find((x) => x.playerId === p.id);
      return { playerId: p.id, stage: c?.stage, points: c?.points ?? 0, atMs: c?.atMs };
    });
    results.push({ playerId: turn.clueGiverId, stage: undefined, points: turn.correct.length * GIVER_BONUS, atMs: undefined });
    const isLast = turn.index + 1 >= turn.total;
    const reveal: Reveal = { movie, clueGiverId: turn.clueGiverId, results, nextAt: Date.now() + REVEAL_MS, isLast };
    // Reactions: solvers celebrate, the rest groan/laugh.
    this.patchPlayers((p) => ({
      ...p,
      reaction: p.id === turn.clueGiverId ? 'cheer' : turn.correct.some((c) => c.playerId === p.id) ? 'cheer' : Math.random() > 0.5 ? 'laugh' : 'surprise',
    }));
    this.set({ reveal, screen: 'reveal' });
    this.movie = null;
    this.turnT(() => {
      if (isLast) {
        this.patchPlayers((p) => ({ ...p, reaction: 'idle' }));
        const r = this.s.room!;
        this.set({ screen: 'final', room: { ...r, status: 'finished' } });
      } else this.startTurn(turn.index + 1);
    }, REVEAL_MS);
  }

  // ───────────── player intents ─────────────

  guess(text: string) {
    this.processGuess(this.s.myId, text);
  }

  private processGuess(playerId: string, text: string) {
    const turn = this.s.turn;
    const movie = this.movie;
    const t = text.trim().slice(0, 80);
    if (!turn || !movie || !t || playerId === turn.clueGiverId || turn.correct.some((c) => c.playerId === playerId)) return;
    const result = matchGuess(t, movie.title);
    const name = this.playerName(playerId);
    if (result === 'correct') {
      const now = Date.now();
      const points = pointsFor(turn.stage, turn.stageEndsAt - now);
      const correct = [...turn.correct, { playerId, stage: turn.stage, points, atMs: now - this.turnStart }];
      this.patchPlayers((p) => (p.id === playerId ? { ...p, score: p.score + points } : p.id === turn.clueGiverId ? { ...p, score: p.score + GIVER_BONUS } : p));
      this.patchTurn({ correct });
      // Never echo the guess text — only that the player got it.
      this.pushFeed({ id: nanoid(6), playerId, kind: 'correct', text: `${name} guessed it! +${points}` });
      this.flashReaction(playerId, 'cheer');
      this.flashReaction(turn.clueGiverId, 'laugh', 1800);
      const guesserCount = (this.s.room?.players.length ?? 1) - 1;
      if (correct.length >= guesserCount) this.turnT(() => this.endTurn(), 1800);
    } else if (result === 'close' && playerId === this.s.myId) {
      this.pushFeed({ id: nanoid(6), playerId, kind: 'close', text: `${t} — so close!` });
      this.flashReaction(playerId, 'surprise', 1500);
    } else {
      this.pushFeed({ id: nanoid(6), playerId, kind: 'guess', text: t });
      this.flashReaction(playerId, 'think', 1800);
    }
  }

  submitHint(field: keyof Hints, count: HintCount) {
    const turn = this.s.turn;
    const v = turn?.secret ? hintText(field, turn.secret, count) : '';
    if (!turn || turn.clueGiverId !== this.s.myId || turn.stage !== 'hints' || !v) return;
    this.patchTurn({ hints: { ...turn.hints, [field]: v } });
  }

  submitStory(text: string) {
    const turn = this.s.turn;
    const t = text.trim().slice(0, 280);
    if (!turn || turn.clueGiverId !== this.s.myId || turn.stage !== 'story' || !t) return;
    if (this.movie && t.toLowerCase().includes(this.movie.title.toLowerCase())) {
      this.set({ notice: "Don't say the movie's name!" });
      return;
    }
    this.patchTurn({ story: t });
  }

  addStroke(stroke: Stroke) {
    const turn = this.s.turn;
    if (turn && turn.clueGiverId === this.s.myId && turn.stage === 'draw') this.patchTurn({ strokes: [...turn.strokes, stroke] });
  }
  undoStroke() {
    const turn = this.s.turn;
    if (turn && turn.clueGiverId === this.s.myId) this.patchTurn({ strokes: turn.strokes.slice(0, -1) });
  }
  clearStrokes() {
    const turn = this.s.turn;
    if (turn && turn.clueGiverId === this.s.myId) this.patchTurn({ strokes: [] });
  }

  react(reaction: Reaction) {
    this.patchPlayer(this.s.myId, { reaction });
    this.lobby(() => this.patchPlayer(this.s.myId, { reaction: 'idle' }), 2200);
  }

  playAgain() {
    const room = this.s.room;
    if (!room) return;
    this.clear('all');
    this.set({ room: { ...room, status: 'lobby', players: room.players.map((p) => ({ ...p, ready: true })) } });
    this.startGame(true);
  }

  endGame() {
    if (!this.s.room) return;
    this.clear('all');
    this.set({ screen: 'final', turn: null, reveal: null, room: { ...this.s.room, status: 'finished' } });
  }
  tabAway() {}
  tabBack() {}
  voteCheat() {}

  backToLobby() {
    const room = this.s.room;
    if (!room) return;
    this.clear('all');
    this.set({
      screen: 'lobby', turn: null, reveal: null,
      room: { ...room, status: 'lobby', players: room.players.map((p) => ({ ...p, ready: p.id !== 'me', score: 0, reaction: 'idle' })) },
    });
  }

  // ───────────── simulated players ─────────────

  private scriptBotGiver(movie: Movie) {
    this.turnT(() => this.patchTurn({ hints: { firstWord: hintText('firstWord', movie, 1) } }), rand(2000, 4000));
    this.turnT(() => this.patchTurn({ hints: { ...this.s.turn!.hints, actor: movie.actor } }), rand(9000, 12000));
    this.turnT(() => this.patchTurn({ hints: { ...this.s.turn!.hints, actress: movie.actress } }), rand(17000, 22000));
    // Doodle during stage 2.
    const colors = ['#1b1140', '#ff4fa3', '#2fb7ff', '#ffb020', '#7cdc3a'];
    for (let i = 0; i < 6; i++) {
      this.turnT(() => {
        const t = this.s.turn;
        if (t) this.patchTurn({ strokes: [...t.strokes, botScribble(colors[i % colors.length])] });
      }, STAGE_MS + 2500 + i * 4200);
    }
    this.turnT(() => this.patchTurn({ story: movie.story }), STAGE_MS * 2 + rand(3500, 6000));
  }

  private scriptBotGuessers(giverId: string, movie: Movie) {
    const bots = this.s.room!.players.filter((p) => p.id !== 'me' && p.id !== giverId);
    const others = MOVIES.filter((m) => m.id !== movie.id);
    bots.forEach((bot) => {
      const wrongs = Math.floor(rand(1, 4));
      for (let i = 0; i < wrongs; i++) {
        this.turnT(() => this.processGuess(bot.id, others[Math.floor(Math.random() * others.length)].title), rand(5000, STAGE_MS * 3 - 6000));
      }
      if (Math.random() < 0.8) {
        // Biased toward later stages as more hints appear.
        const at = rand(6000, STAGE_MS * 3 - 3000) * 0.5 + rand(0, STAGE_MS * 1.5);
        this.turnT(() => this.processGuess(bot.id, movie.title), Math.min(at, STAGE_MS * 3 - 2500));
      }
    });
  }

  /** One random bot briefly drops and reconnects, to exercise the disconnected UI. */
  private scriptDisconnectBlip(giverId: string) {
    const bots = this.s.room!.players.filter((p) => p.id !== 'me' && p.id !== giverId);
    if (!bots.length || Math.random() > 0.6) return;
    const bot = bots[Math.floor(Math.random() * bots.length)];
    const at = rand(10000, 50000);
    this.turnT(() => this.patchPlayer(bot.id, { connected: false }), at);
    this.turnT(() => this.patchPlayer(bot.id, { connected: true }), at + 5000);
  }
}

/** A wobbly closed doodle (circle/star/zig-zag) for bot clue givers. */
function botScribble(color: string): Stroke {
  const cx = rand(160, CANVAS_W - 160), cy = rand(140, CANVAS_H - 140), r = rand(50, 120);
  const kind = Math.floor(rand(0, 3));
  const pts: [number, number][] = [];
  if (kind === 0) {
    for (let a = 0; a <= Math.PI * 2.05; a += 0.18) pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8]);
  } else if (kind === 1) {
    for (let i = 0; i <= 10; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  } else {
    for (let i = 0; i < 9; i++) pts.push([cx - r + i * (r / 4), cy + (i % 2 ? -r * 0.5 : r * 0.5)]);
  }
  return { id: nanoid(6), color, size: 8, points: pts.map(([x, y]) => [Math.round(x), Math.round(y)]) };
}

export { COLOR_HEX };
