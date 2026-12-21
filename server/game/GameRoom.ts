import { nanoid } from 'nanoid';
import {
  BUILD_MS, CANVAS_H, CANVAS_W, CHEAT_AWAY_MS, CHEAT_PENALTY, CHEAT_VOTE_MS, DEFAULT_FILTERS, DEFAULT_SETTINGS, EXTEND_MS, GIVER_BONUS,
  MAX_EXTENDS, MAX_PLAYERS, MAX_ROUNDS, MAX_SKIPS, MIN_PLAYERS, MIN_ROUNDS, MODES, REACTION_COOLDOWN_MS, REACTION_LIFE_MS, REVEAL_MS,
  SPEED_FACTOR, STAGE_LABEL, STAGE_MS, BONUS_UNLOCK_MS, STEAL_WINDOW_MS, isTwoPhase, resolveStages,
} from '../../shared/constants';
import { emojiCount, isAllowedEmoji, isReactionEmoji, normalizeTray } from '../../shared/emoji';
import type { Phase, StateMsg } from '../../shared/events';
import { matchGuess, normalize } from '../../shared/guess';
import { HINT_OPTIONS, hintText, type HintCount } from '../../shared/hints';
import { pickMovie as pickSample } from '../../shared/movies';
import { scoreGuess } from '../../shared/scoring';
import type {
  AvatarConfig, CheatVote, Draft, FeedItem, Filters, GameSettings, HistoryEntry, Hints, Movie, Player, Reaction, Reveal, Room, ScoreTag,
  Stage, Stroke, Turn,
} from '../../shared/types';

export type MoviePicker = (filters: Filters, used: Set<string>) => Promise<Movie | null>;

export interface RoomConfig {
  /** Length of a guessing phase. */
  stageMs: number;
  /** Cap on a clue giver's build phase (hints / emoji tray) before it is auto-sent. Defaults to BUILD_MS. */
  buildMs?: number;
  revealMs: number;
  /** How long a dropped player may stay away before being removed (lobby) or the turn skipped (clue giver). */
  graceMs: number;
  /** Time a guesser may stay out of the tab before a cheat vote opens / how long that vote runs. */
  cheatAwayMs?: number;
  cheatVoteMs?: number;
  /** Time added by the host's "extend timer" button. Defaults to EXTEND_MS. */
  extendMs?: number;
  /** How long into guessing the bonus emoji slot unlocks. Defaults to half the guessing phase. */
  bonusUnlockMs?: number;
  /** Where movies come from. The server plugs in TMDB; the offline mock and bare rooms use the built-in sample set. */
  pickMovie?: MoviePicker;
}
export const DEFAULT_CONFIG: RoomConfig = { stageMs: STAGE_MS, buildMs: BUILD_MS, revealMs: REVEAL_MS, graceMs: 30_000 };

export interface ServerPlayer extends Player {
  token: string; // secret reconnect credential — never sent to clients
  socketId: string | null;
  lastGuessAt: number;
  lastReactAt?: number;
  dropTimer?: NodeJS.Timeout;
}

const MAX_STROKES = 400;
const MAX_POINTS = 1500;
const HINT_FIELDS = ['firstWord', 'actor', 'actress'] as const;
const TAG_TEXT: Record<ScoreTag, string> = { first: 'first!', steal: 'steal!', streak: 'streak', fewer: 'few emojis', team: 'team' };
const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * One game room. The server is the single source of truth: timers, answers, scoring and guess
 * validation all live here. Clients only ever receive a per-player view built by `viewFor`.
 */
export class GameRoom {
  readonly code: string;
  hostId: string;
  players: ServerPlayer[] = [];
  filters: Filters = { ...DEFAULT_FILTERS };
  settings: GameSettings = { ...DEFAULT_SETTINGS, stages: { ...DEFAULT_SETTINGS.stages } };
  phase: Phase = 'lobby';
  emptySince: number | null = null;

  private order: string[] = [];
  private used = new Set<string>();
  private history: HistoryEntry[] = [];
  private endedBy: Room['endedBy'];
  private movie: Movie | null = null; // THE ANSWER — only ever leaves this class via viewFor (giver) or reveal
  private turn: Turn | null = null;
  private reveal: Reveal | null = null;
  private turnStart = 0;
  private starting = false;
  private skipping = false;
  private timers: NodeJS.Timeout[] = [];
  private reactionTimers = new Map<string, NodeJS.Timeout>();
  private gen = 0; // bumps every turn so stale async work is ignored
  // The giver's private, un-sent hints / emoji tray for the current build phase. Never part of `this.turn`.
  private draft: Draft = { hints: {}, emojis: [] };
  // The one timer that moves the current stage forward (build cap → guessing → next stage). Re-armed by "extend timer".
  private phaseTimer?: NodeJS.Timeout;
  private phaseFn?: () => void;
  private phaseDue = 0;
  // Guessing clock (for the time bonus). Kept separate from `stageEndsAt` so a host extension never pays extra points.
  private guessStartedAt = 0;
  private guessMs = 0;
  private lastWrong: { id: string; at: number } | null = null;
  // Anti-cheat: guessers who leave the tab for CHEAT_AWAY_MS get a vote opened against them (only while guessing is open).
  private awayTimers = new Map<string, NodeJS.Timeout>();
  private awayNow = new Set<string>();
  private accusedThisTurn = new Set<string>();
  private vote: {
    id: string; accusedId: string; endsAt: number; eligible: Set<string>; votes: Map<string, boolean>;
    verdict?: { guilty: boolean; yes: number; no: number }; timer?: NodeJS.Timeout;
  } | null = null;

  constructor(code: string, private onChange: (room: GameRoom) => void, private cfg: RoomConfig = DEFAULT_CONFIG) {
    this.code = code;
    this.hostId = '';
  }

  // ───────────── membership ─────────────

  find(id: string) { return this.players.find((p) => p.id === id); }
  byToken(token: string) { return this.players.find((p) => p.token === token); }
  get connected() { return this.players.filter((p) => p.connected); }

  addPlayer(name: string, avatar: AvatarConfig, socketId: string): ServerPlayer {
    const used = this.players.map((p) => p.avatar.color);
    // Every player gets a distinct body colour.
    const color = used.includes(avatar.color) ? (['#ff5fa8', '#ffab2e', '#ffe135', '#7ddc3c', '#2ee6a8', '#33b8ff', '#9b6bff', '#ff5448', '#ffa07a', '#2a7bff', '#d86cff', '#17c3c3'].find((c) => !used.includes(c)) ?? avatar.color) : avatar.color;
    const p: ServerPlayer = {
      id: nanoid(8), token: nanoid(24), socketId, name: cleanName(name), avatar: { ...avatar, color },
      ready: false, score: 0, connected: true, reaction: 'idle', lastGuessAt: 0, streak: 0,
    };
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    this.emptySince = null;
    return p;
  }

  canJoin(): string | null {
    if (this.phase !== 'lobby') return 'That game has already started';
    if (this.players.length >= MAX_PLAYERS) return 'Room is full';
    return null;
  }

  attach(p: ServerPlayer, socketId: string) {
    clearTimeout(p.dropTimer);
    p.socketId = socketId;
    p.connected = true;
    this.emptySince = null;
    if (this.turn && this.turn.clueGiverId === p.id) this.flash(p.id, 'wave', 1500);
    this.changed();
  }

  /** Socket dropped. Keep the seat for a grace period so a refresh/reconnect restores everything. */
  detach(p: ServerPlayer) {
    p.connected = false;
    p.socketId = null;
    clearTimeout(p.dropTimer);
    p.dropTimer = setTimeout(() => this.onGraceExpired(p), this.cfg.graceMs);
    if (!this.connected.length) this.emptySince = Date.now();
    if (this.hostId === p.id) this.reassignHost();
    // If everyone left who still needed to guess, don't stall the turn.
    this.maybeEndEarly();
    this.changed();
  }

  private onGraceExpired(p: ServerPlayer) {
    if (p.connected) return;
    if (this.phase === 'lobby') { this.removePlayer(p.id); return; }
    // In-game: keep the seat (they may still rejoin) but never stall on a missing clue giver (the 30s disconnect rule).
    if (this.turn && this.turn.clueGiverId === p.id && this.phase === 'game') {
      this.pushFeed({ id: nanoid(6), kind: 'system', text: `${p.name} disconnected — skipping their turn` });
      this.endTurn(false);
    }
  }

  removePlayer(id: string) {
    const p = this.find(id);
    if (!p) return;
    clearTimeout(p.dropTimer);
    this.players = this.players.filter((x) => x.id !== id);
    if (this.hostId === id) this.reassignHost();
    if (!this.players.length) this.emptySince = Date.now();
    this.awayTimers.get(id) && clearTimeout(this.awayTimers.get(id));
    this.awayTimers.delete(id);
    this.awayNow.delete(id);
    if (this.phase === 'game' || this.phase === 'reveal') {
      if (this.connected.length < MIN_PLAYERS) {
        this.pushFeed({ id: nanoid(6), kind: 'system', text: `${p.name} left — not enough players to continue` });
        this.finish('players');
        return;
      }
      if (this.phase === 'game' && this.turn?.clueGiverId === id) {
        this.pushFeed({ id: nanoid(6), kind: 'system', text: `${p.name} left — skipping their turn` });
        this.endTurn(false);
        return;
      }
      if (this.phase === 'game') this.maybeEndEarly();
    }
    this.changed();
  }

  private reassignHost() {
    const next = this.players.find((p) => p.connected) ?? this.players[0];
    this.hostId = next?.id ?? '';
  }

  // ───────────── lobby ─────────────

  setReady(id: string, ready: boolean) {
    const p = this.find(id);
    if (p && this.phase === 'lobby') { p.ready = !!ready; this.changed(); }
  }

  setFilters(id: string, f: Filters) {
    if (id !== this.hostId || this.phase !== 'lobby') return;
    const years = [f.yearFrom, f.yearTo].map((y) => clamp(Math.round(Number(y) || 1990), 1900, new Date().getFullYear()));
    this.filters = {
      industries: f.industries.filter((i) => ['hollywood', 'bollywood', 'south', 'regional', 'international'].includes(i)).slice(0, 5),
      yearPreset: ['any', '1990-2000', '2001-2010', '2011-2020', '2021-present', 'custom'].includes(f.yearPreset) ? f.yearPreset : 'any',
      yearFrom: years[0], yearTo: years[1],
      difficulty: ['easy', 'medium', 'hard', 'all'].includes(f.difficulty) ? f.difficulty : 'all',
      genres: f.genres.filter((g) => ['action', 'comedy', 'romance', 'thriller', 'horror', 'drama', 'scifi'].includes(g)).slice(0, 7),
    };
    if (!this.filters.industries.length) this.filters.industries = ['hollywood'];
    this.changed();
  }

  /** Host-only, lobby-only: game mode, number of rounds and which stages are on. Everything is validated here. */
  setSettings(id: string, s: GameSettings) {
    if (id !== this.hostId || this.phase !== 'lobby' || !s || typeof s !== 'object') return;
    const mode = MODES.some((m) => m.id === s.mode) ? s.mode : this.settings.mode; // "draw" is refused while its flag is off
    const asked = Math.round(Number(s.rounds));
    const rounds = Number.isFinite(asked) ? clamp(asked, MIN_ROUNDS, MAX_ROUNDS) : this.settings.rounds; // 0 → 1, 99 → 10, junk → unchanged
    let stages = { hints: !!s.stages?.hints, emoji: !!s.stages?.emoji, story: !!s.stages?.story };
    if (!stages.hints && !stages.emoji && !stages.story) stages = { ...DEFAULT_SETTINGS.stages, emoji: false, story: false };
    this.settings = { mode, rounds, stages };
    this.changed();
  }

  /** Host-only. Returns an error string if the game can't start. */
  start(id: string): string | null {
    if (id !== this.hostId) return 'Only the host can start the game';
    if (this.phase !== 'lobby' || this.starting) return 'Game already started';
    const ready = this.connected;
    if (ready.length < MIN_PLAYERS) return `Need at least ${MIN_PLAYERS} players`;
    if (!ready.every((p) => p.ready)) return 'Everyone must be ready';
    this.beginGame();
    return null;
  }

  private beginGame() {
    // Drop anyone who is not connected right now; they can't take part.
    this.players = this.players.filter((p) => p.connected);
    this.cancelVote();
    this.used.clear();
    this.history = [];
    this.endedBy = undefined;
    this.order = shuffle(this.players.map((p) => p.id)); // random first clue giver, then rotate
    this.players.forEach((p) => { p.score = 0; p.reaction = 'idle'; p.cheats = 0; p.streak = 0; p.team = undefined; });
    // Team battle: alternate teams along the clue-giver order, so the two teams take turns giving clues.
    if (this.settings.mode === 'team') this.order.forEach((id, i) => { const p = this.find(id); if (p) p.team = (i % 2) as 0 | 1; });
    void this.startTurn(0);
  }

  playAgain(id: string) {
    if (id !== this.hostId || this.phase !== 'final') return;
    this.clearTimers();
    this.phase = 'lobby';
    this.beginGame();
  }

  backToLobby(id: string) {
    if (id !== this.hostId || this.phase !== 'final') return;
    this.clearTimers();
    this.cancelVote();
    this.phase = 'lobby';
    this.turn = null; this.reveal = null; this.movie = null; this.history = []; this.endedBy = undefined;
    // Anyone whose seat timed out during the game is dropped now instead of lingering in the lobby.
    this.players.filter((p) => !p.connected).forEach((p) => { clearTimeout(p.dropTimer); });
    this.players = this.players.filter((p) => p.connected);
    if (!this.find(this.hostId)) this.reassignHost();
    this.players.forEach((p) => { p.ready = false; p.score = 0; p.reaction = 'idle'; p.cheats = 0; p.streak = 0; p.team = undefined; });
    this.changed();
  }

  // ───────────── turn lifecycle ─────────────

  private at(ms: number, fn: () => void) { this.timers.push(setTimeout(fn, ms)); }
  private clearTimers() {
    this.timers.forEach(clearTimeout); this.timers = [];
    clearTimeout(this.phaseTimer); this.phaseTimer = undefined; this.phaseFn = undefined;
    this.gen++;
  }

  /** Arms the single "move this stage forward" timer. */
  private armPhase(ms: number, fn: () => void) {
    clearTimeout(this.phaseTimer);
    const gen = this.gen;
    this.phaseFn = fn;
    this.phaseDue = Date.now() + ms;
    this.phaseTimer = setTimeout(() => { if (gen === this.gen) fn(); }, ms);
  }

  /** Phase lengths for this game: speed rounds run everything at SPEED_FACTOR. */
  private get times() {
    const f = this.settings.mode === 'speed' ? SPEED_FACTOR : 1;
    return { build: Math.round((this.cfg.buildMs ?? BUILD_MS) * f), guess: Math.round(this.cfg.stageMs * f) };
  }

  private pick(): Promise<Movie | null> {
    return (this.cfg.pickMovie ?? (async (f, u) => pickSample(f, u)))(this.filters, this.used);
  }

  private async startTurn(index: number) {
    this.clearTimers();
    // Skip anyone who left or is offline; stop only if there is nobody left to play against.
    if (this.connected.length < MIN_PLAYERS) return this.finish('players');
    const n = this.order.length;
    let tries = 0;
    while (tries < n) {
      const cand = this.find(this.order[index % n]);
      if (cand?.connected) break;
      index++; tries++;
    }
    if (tries >= n) return this.finish('players');
    // The host picks how many laps to play; after the last turn the final podium appears.
    if (index >= n * this.settings.rounds) return this.finish('rounds');
    const gen = this.gen;
    this.starting = true;
    const movie = await this.pick();
    this.starting = false;
    if (gen !== this.gen) return; // room reset while we were fetching
    if (!movie) return this.finish('movies'); // never repeat a movie: out of fresh ones means the game is over
    this.used.add(movie.id);
    const giverId = this.order[index % n];
    this.turn = {
      index, round: Math.floor(index / n) + 1, total: n, rounds: this.settings.rounds, clueGiverId: giverId,
      stages: resolveStages(this.settings), stage: 'hints', phase: 'guess', stageEndsAt: Date.now(), phaseMs: 0, skipped: [],
      hints: {}, emojis: [], strokes: [], correct: [], feed: [{ id: nanoid(6), kind: 'system', text: `${this.find(giverId)?.name} is the clue giver!` }],
      skipsLeft: MAX_SKIPS, extendsLeft: MAX_EXTENDS, reactions: [],
    };
    this.phase = 'game';
    this.players.forEach((p) => (p.reaction = 'idle'));
    this.accusedThisTurn.clear();
    this.reveal = null;
    this.beginMovie(movie);
    // A clue giver who is already offline gets the same grace window.
    const giver = this.find(giverId);
    if (giver && !giver.connected) this.at(this.cfg.graceMs, () => { if (!giver.connected) this.endTurn(false); });
    this.changed();
  }

  /** (Re)starts the stage machine for a movie: used for a fresh turn and when the clue giver skips the movie. */
  private beginMovie(movie: Movie) {
    const t = this.turn!;
    this.movie = movie;
    this.turnStart = Date.now();
    this.draft = { hints: {}, emojis: [] };
    this.lastWrong = null;
    Object.assign(t, { hints: {}, emojis: [], bonusEmoji: undefined, bonusUnlockAt: undefined, story: undefined, strokes: [], skipped: [], stealUntil: undefined });
    this.enterStage(0);
  }

  private enterStage(i: number) {
    const t = this.turn;
    if (!t || this.phase !== 'game') return;
    const stage = t.stages[i];
    if (!stage) return this.endTurn();
    const giver = this.find(t.clueGiverId)?.name ?? 'The clue giver';
    t.stage = stage;
    this.draft = { hints: {}, emojis: [] };
    this.lastWrong = null; t.stealUntil = undefined;
    if (isTwoPhase(stage)) {
      const { build } = this.times;
      t.phase = 'build';
      t.phaseMs = build;
      t.stageEndsAt = Date.now() + build;
      this.armPhase(build, () => this.sendStage(true)); // auto-send at the cap
      this.pushFeed({ id: nanoid(6), kind: 'system', text: stage === 'hints' ? `${giver} is choosing hints…` : `${giver} is picking emojis…` });
    } else {
      this.beginGuess();
      this.pushFeed({ id: nanoid(6), kind: 'system', text: stage === 'draw' ? 'Drawing time!' : 'Story time!' });
    }
    this.changed();
  }

  /** Opens the guessing phase of the current stage and starts its clock. */
  private beginGuess() {
    const t = this.turn!;
    const now = Date.now();
    const { guess } = this.times;
    t.phase = 'guess';
    t.phaseMs = guess;
    t.stageEndsAt = now + guess;
    this.guessStartedAt = now;
    this.guessMs = guess;
    if (t.stage === 'emoji') t.bonusUnlockAt = now + (this.cfg.bonusUnlockMs ?? Math.round((guess * BONUS_UNLOCK_MS) / STAGE_MS));
    const next = t.stages.indexOf(t.stage) + 1;
    this.armPhase(guess, () => this.enterStage(next));
    // Anyone who was already out of the tab while the giver was building starts their away clock now.
    this.awayNow.forEach((id) => this.startAwayTimer(id));
  }

  /** Clue giver: "Send hints" / "Send emojis". */
  send(id: string) {
    if (this.turn && id === this.turn.clueGiverId) this.sendStage(false);
  }

  /** Ends the build phase (the giver pressed send, or the cap hit): reveal everything at once and start the guessing timer. */
  private sendStage(auto: boolean) {
    const t = this.turn;
    const movie = this.movie;
    if (!t || !movie || this.phase !== 'game' || t.phase !== 'build') return;
    const i = t.stages.indexOf(t.stage);
    const giver = this.find(t.clueGiverId)?.name ?? 'The clue giver';
    if (t.stage === 'hints') {
      const hints: Hints = {};
      for (const f of HINT_FIELDS) {
        const c = this.draft.hints[f];
        const out = c ? hintText(f, movie, c) : '';
        if (out && (f === 'firstWord' || !this.leaksTitle(out))) hints[f] = out;
      }
      if (!Object.keys(hints).length) return this.skipStage(i, giver);
      t.hints = hints;
    } else if (t.stage === 'emoji') {
      if (!emojiCount(this.draft.emojis)) return this.skipStage(i, giver);
      t.emojis = [...this.draft.emojis];
    }
    this.draft = { hints: {}, emojis: [] };
    this.beginGuess();
    this.pushFeed({ id: nanoid(6), kind: 'system', text: t.stage === 'hints' ? `${giver} sent the hints${auto ? ' (time was up)' : ''}!` : `${giver} sent the emojis${auto ? ' (time was up)' : ''}!` });
    this.changed();
  }

  /** The giver had nothing to send: skip this stage entirely. */
  private skipStage(i: number, giver: string) {
    const t = this.turn!;
    t.skipped.push(t.stage);
    this.pushFeed({ id: nanoid(6), kind: 'system', text: `${giver} sent no ${t.stage === 'hints' ? 'hints' : 'emojis'} — skipping ${STAGE_LABEL[t.stage].title}` });
    this.enterStage(i + 1);
  }

  private endTurn(countMisses = true) {
    const turn = this.turn;
    const movie = this.movie;
    if (!turn || !movie || this.phase !== 'game') return;
    this.clearTimers();
    this.clearAway();
    const results = this.players
      .filter((p) => p.id !== turn.clueGiverId)
      .map((p) => {
        const c = turn.correct.find((x) => x.playerId === p.id);
        return { playerId: p.id, stage: c?.stage, points: c?.points ?? 0, atMs: c?.atMs, tags: c?.tags };
      });
    const giverPoints = turn.correct.length * GIVER_BONUS;
    results.push({ playerId: turn.clueGiverId, stage: undefined, points: giverPoints, atMs: undefined, tags: undefined });
    // A streak is "consecutive movies guessed": missing a movie resets it (unless the turn was cut short by the giver leaving).
    if (countMisses) this.players.forEach((p) => { if (p.id !== turn.clueGiverId && !turn.correct.some((c) => c.playerId === p.id)) p.streak = 0; });
    this.history.push({
      index: turn.index, round: turn.round, title: movie.title, year: movie.year, clueGiverId: turn.clueGiverId, giverPoints,
      solvers: turn.correct.map((c) => ({ playerId: c.playerId, stage: c.stage, points: c.points, atMs: c.atMs, tags: c.tags })),
    });
    const isLast = turn.index + 1 >= this.order.length * this.settings.rounds;
    this.reveal = { movie, clueGiverId: turn.clueGiverId, results, nextAt: Date.now() + this.cfg.revealMs, isLast };
    this.phase = 'reveal';
    this.players.forEach((p) => {
      const solved = turn.correct.some((c) => c.playerId === p.id);
      p.reaction = p.id === turn.clueGiverId || solved ? 'cheer' : Math.random() > 0.5 ? 'laugh' : 'surprise';
    });
    this.changed();
    this.at(this.cfg.revealMs, () => void this.startTurn(turn.index + 1));
  }

  /** Host only: stop the game right now and show the final podium. */
  endGame(id: string) {
    if (id !== this.hostId || (this.phase !== 'game' && this.phase !== 'reveal')) return;
    this.finish('host');
  }

  private finish(by: NonNullable<Room['endedBy']>) {
    this.clearTimers();
    this.clearAway();
    this.cancelVote();
    this.phase = 'final';
    this.endedBy = by;
    this.movie = null;
    this.players.forEach((p) => (p.reaction = 'idle'));
    this.changed();
  }

  /** End the turn early once every connected guesser has solved it. */
  private maybeEndEarly() {
    const t = this.turn;
    if (!t || this.phase !== 'game') return;
    const guessers = this.players.filter((p) => p.id !== t.clueGiverId && p.connected);
    if (guessers.length && guessers.every((p) => t.correct.some((c) => c.playerId === p.id))) {
      this.at(1800, () => this.endTurn());
    }
  }

  // ───────────── player intents (all validated here) ─────────────

  guess(id: string, raw: string) {
    const t = this.turn;
    const movie = this.movie;
    const p = this.find(id);
    if (!t || !movie || !p || this.phase !== 'game' || typeof raw !== 'string') return;
    if (t.phase !== 'guess') return; // guessers see "choosing…" until the clue giver sends
    if (id === t.clueGiverId || t.correct.some((c) => c.playerId === id)) return; // no double points
    const now = Date.now();
    if (now - p.lastGuessAt < 350) return; // basic rate limit
    p.lastGuessAt = now;
    const text = raw.trim().slice(0, 80);
    if (!text) return;

    const result = matchGuess(text, movie.title);
    if (result === 'correct') {
      const giver = this.find(t.clueGiverId);
      const streak = (p.streak ?? 0) + 1;
      const steal = !!this.lastWrong && this.lastWrong.id !== id && now - this.lastWrong.at <= STEAL_WINDOW_MS;
      const score = scoreGuess({
        stage: t.stage, msLeft: Math.max(0, this.guessMs - (now - this.guessStartedAt)), guessMs: this.guessMs,
        emojiCount: t.stage === 'emoji' ? emojiCount(t.emojis) + (t.bonusEmoji ? 1 : 0) : undefined,
        first: t.correct.length === 0, streak, steal,
        teammate: this.settings.mode === 'team' && !!giver && giver.team !== undefined && giver.team === p.team,
      });
      t.correct.push({ playerId: id, stage: t.stage, points: score.points, atMs: now - this.turnStart, tags: score.tags });
      p.score += score.points;
      p.streak = streak;
      if (giver) giver.score += GIVER_BONUS;
      this.lastWrong = null; t.stealUntil = undefined;
      // The typed text is never echoed for a correct guess.
      const extras = score.tags.length ? ` (${score.tags.map((x) => (x === 'streak' ? `${streak}-streak` : TAG_TEXT[x])).join(', ')})` : '';
      this.pushFeed({ id: nanoid(6), playerId: id, kind: 'correct', text: `${p.name} guessed it! +${score.points}${extras}`, tags: score.tags });
      this.flash(id, 'cheer');
      this.flash(t.clueGiverId, 'laugh', 1800);
      this.maybeEndEarly();
    } else if (result === 'close') {
      this.pushFeed({ id: nanoid(6), playerId: id, kind: 'close', to: id, text: `${text} — so close!` });
      this.flash(id, 'surprise', 1500);
    } else {
      // A wrong guess opens a short "steal" window: anyone who gets it right now earns a bonus.
      this.lastWrong = { id, at: now };
      t.stealUntil = now + STEAL_WINDOW_MS;
      this.pushFeed({ id: nanoid(6), playerId: id, kind: 'guess', text });
      this.flash(id, 'think', 1800);
    }
  }

  /** Hints/stories must not contain the title. */
  private leaksTitle(text: string): boolean {
    if (!this.movie) return false;
    const title = normalize(this.movie.title);
    return title.length > 3 && normalize(text).includes(title);
  }

  /** Build phase of the hints stage: stores the giver's private choice (null removes it). Guessers see nothing yet. */
  hint(id: string, field: keyof Hints, count: HintCount | null) {
    const t = this.turn;
    if (!t || !this.movie || id !== t.clueGiverId || t.stage !== 'hints' || t.phase !== 'build') return;
    if (!HINT_FIELDS.includes(field)) return;
    if (count === null) { delete this.draft.hints[field]; return this.changed(); }
    if (!HINT_OPTIONS[field].includes(count)) return;
    // The hint text is derived here from the secret, so a client can never send arbitrary text as a "hint".
    const out = hintText(field, this.movie, count);
    if (!out) return;
    if (this.leaksTitle(out) && field !== 'firstWord') return this.notice(id, "That hint gives the title away!");
    this.draft.hints[field] = count;
    this.changed();
  }

  /** Build phase of the emoji stage: the giver's whole tray. Every entry is validated here, not just in the UI. */
  setEmojis(id: string, tray: unknown) {
    const t = this.turn;
    if (!t || id !== t.clueGiverId || t.stage !== 'emoji' || t.phase !== 'build' || this.phase !== 'game') return;
    const res = normalizeTray(tray);
    if (!res.ok) return this.notice(id, res.error);
    this.draft.emojis = res.tray;
    this.changed();
  }

  /** The 7th emoji: only once the bonus slot has unlocked, and only once. */
  bonusEmoji(id: string, emoji: unknown) {
    const t = this.turn;
    if (!t || id !== t.clueGiverId || t.stage !== 'emoji' || t.phase !== 'guess' || this.phase !== 'game' || t.bonusEmoji) return;
    if (!isAllowedEmoji(emoji)) return this.notice(id, 'Letters, numbers and flags aren’t allowed — pick a picture emoji');
    if (!t.bonusUnlockAt || Date.now() < t.bonusUnlockAt) return this.notice(id, 'The bonus emoji isn’t unlocked yet');
    t.bonusEmoji = emoji;
    this.pushFeed({ id: nanoid(6), kind: 'system', text: 'Bonus emoji unlocked!' });
    this.changed();
  }

  story(id: string, text: string) {
    const t = this.turn;
    const v = typeof text === 'string' ? text.trim().slice(0, 280) : '';
    if (!t || id !== t.clueGiverId || t.stage !== 'story' || !v) return;
    if (this.leaksTitle(v)) return this.notice(id, "Don't say the movie's name!");
    t.story = v;
    this.changed();
  }

  stroke(id: string, s: Stroke) {
    const t = this.turn;
    if (!t || id !== t.clueGiverId || t.stage !== 'draw' || !s || !Array.isArray(s.points) || t.strokes.length >= MAX_STROKES) return;
    const points = s.points.slice(0, MAX_POINTS).map(([x, y]): [number, number] => [clamp(Number(x) || 0, 0, CANVAS_W), clamp(Number(y) || 0, 0, CANVAS_H)]);
    if (!points.length) return;
    t.strokes.push({
      id: String(s.id).slice(0, 12), color: /^#[0-9a-f]{3,8}$/i.test(s.color) ? s.color : '#1b1140', size: clamp(Number(s.size) || 8, 1, 40), points,
    });
    this.changed();
  }
  undoStroke(id: string) {
    const t = this.turn;
    if (t && id === t.clueGiverId && t.stage === 'draw') { t.strokes.pop(); this.changed(); }
  }
  clearStrokes(id: string) {
    const t = this.turn;
    if (t && id === t.clueGiverId && t.stage === 'draw') { t.strokes = []; this.changed(); }
  }

  /** The clue giver doesn't know this movie: swap it for a fresh one (never a repeat) and start the turn's stages over. */
  skipMovie(id: string) {
    const t = this.turn;
    if (!t || id !== t.clueGiverId || this.phase !== 'game' || this.skipping) return;
    if (t.skipsLeft <= 0) return this.notice(id, 'No skips left this turn');
    if (t.correct.length) return this.notice(id, 'Someone already guessed it — too late to skip');
    void this.doSkip(t);
  }

  private async doSkip(t: Turn) {
    const gen = this.gen;
    this.skipping = true;
    const movie = await this.pick();
    this.skipping = false;
    if (gen !== this.gen || this.turn !== t || this.phase !== 'game' || t.correct.length) return;
    if (!movie) return this.notice(t.clueGiverId, 'No other movies left to swap in');
    this.used.add(movie.id);
    t.skipsLeft--;
    this.pushFeed({ id: nanoid(6), kind: 'system', text: `${this.find(t.clueGiverId)?.name} skipped that movie — here we go again!` });
    this.beginMovie(movie);
  }

  /** Host: add time to the current phase (a few times per turn). Points are never inflated: the bonus clock is unchanged. */
  extendTimer(id: string) {
    const t = this.turn;
    if (id !== this.hostId || !t || this.phase !== 'game') return;
    if (t.extendsLeft <= 0) return this.notice(id, 'No more time extensions this turn');
    const ms = this.cfg.extendMs ?? EXTEND_MS;
    t.extendsLeft--;
    t.stageEndsAt += ms;
    t.phaseMs += ms;
    if (this.phaseFn) this.armPhase(Math.max(0, this.phaseDue - Date.now()) + ms, this.phaseFn);
    this.pushFeed({ id: nanoid(6), kind: 'system', text: `Host added ${Math.round(ms / 1000)} seconds` });
    this.changed();
  }

  react(id: string, r: Reaction) {
    if (!['laugh', 'cheer', 'think', 'surprise', 'wave'].includes(r)) return;
    this.flash(id, r, 2200);
  }

  /** A floating emoji reaction from anyone during a turn. Allow-listed, and rate-limited per player. */
  emojiReact(id: string, emoji: unknown) {
    const t = this.turn;
    const p = this.find(id);
    if (!t || !p || this.phase !== 'game' || !isReactionEmoji(emoji)) return;
    const now = Date.now();
    if (now - (p.lastReactAt ?? 0) < REACTION_COOLDOWN_MS) return;
    p.lastReactAt = now;
    t.reactions = [...t.reactions.filter((r) => now - r.at < REACTION_LIFE_MS), { id: nanoid(6), playerId: id, emoji, at: now }].slice(-12);
    this.changed();
  }

  // ───────────── anti-cheat ─────────────

  private clearAway() { this.awayTimers.forEach(clearTimeout); this.awayTimers.clear(); this.awayNow.clear(); }

  /** A guesser's tab was hidden. If it stays hidden for CHEAT_AWAY_MS while guessing is open, a vote is opened. */
  tabAway(id: string) {
    const t = this.turn;
    const p = this.find(id);
    if (!t || !p || this.phase !== 'game' || id === t.clueGiverId) return;
    this.awayNow.add(id);
    if (t.phase === 'guess') this.startAwayTimer(id);
  }

  private startAwayTimer(id: string) {
    const t = this.turn;
    if (!t || this.phase !== 'game') return;
    if (t.correct.some((c) => c.playerId === id) || this.accusedThisTurn.has(id) || this.awayTimers.has(id)) return;
    const gen = this.gen;
    this.awayTimers.set(id, setTimeout(() => {
      this.awayTimers.delete(id);
      if (gen !== this.gen || this.phase !== 'game' || !this.turn || !this.awayNow.has(id)) return;
      if (this.turn.correct.some((c) => c.playerId === id)) return;
      this.openVote(id);
    }, this.cfg.cheatAwayMs ?? CHEAT_AWAY_MS));
  }

  tabBack(id: string) {
    this.awayNow.delete(id);
    const timer = this.awayTimers.get(id);
    if (timer) { clearTimeout(timer); this.awayTimers.delete(id); }
  }

  private openVote(accusedId: string) {
    const accused = this.find(accusedId);
    if (!accused || (this.vote && !this.vote.verdict)) return;
    const eligible = new Set(this.players.filter((p) => p.connected && p.id !== accusedId).map((p) => p.id));
    if (!eligible.size) return;
    const voteMs = this.cfg.cheatVoteMs ?? CHEAT_VOTE_MS;
    clearTimeout(this.vote?.timer);
    this.accusedThisTurn.add(accusedId);
    const v = { id: nanoid(6), accusedId, endsAt: Date.now() + voteMs, eligible, votes: new Map<string, boolean>() } as NonNullable<GameRoom['vote']>;
    v.timer = setTimeout(() => this.settleVote(v.id), voteMs);
    this.vote = v;
    this.pushFeed({ id: nanoid(6), kind: 'system', text: `${accused.name} wandered off to another tab… suspicious!` });
    this.changed();
  }

  voteCheat(id: string, voteId: string, yes: boolean) {
    const v = this.vote;
    if (!v || v.verdict || v.id !== voteId || !v.eligible.has(id) || v.votes.has(id)) return;
    v.votes.set(id, !!yes);
    const needed = Math.floor(v.eligible.size / 2) + 1;
    const tally = this.tally(v);
    if (tally.yes >= needed || tally.no > v.eligible.size - needed) this.settleVote(v.id);
    else this.changed();
  }

  private tally(v: NonNullable<GameRoom['vote']>) {
    let yes = 0, no = 0;
    v.votes.forEach((y) => (y ? yes++ : no++));
    return { yes, no };
  }

  private settleVote(voteId: string) {
    const v = this.vote;
    if (!v || v.verdict || v.id !== voteId) return;
    clearTimeout(v.timer);
    const needed = Math.floor(v.eligible.size / 2) + 1;
    const { yes, no } = this.tally(v);
    const guilty = yes >= needed;
    v.verdict = { guilty, yes, no };
    const accused = this.find(v.accusedId);
    if (accused && guilty) {
      accused.cheats = (accused.cheats ?? 0) + 1;
      accused.score = Math.max(0, accused.score - CHEAT_PENALTY);
      this.flash(accused.id, 'surprise', 2500);
      this.pushFeed({ id: nanoid(6), kind: 'system', text: `${accused.name} was declared a CHEATER! -${CHEAT_PENALTY} pts` });
    } else if (accused) {
      this.pushFeed({ id: nanoid(6), kind: 'system', text: `${accused.name} is innocent. Probably just checking the weather.` });
    }
    // Let everyone see the verdict for a few seconds, then clear the banner.
    v.timer = setTimeout(() => { if (this.vote === v) { this.vote = null; this.changed(); } }, 5000);
    this.changed();
  }

  private cancelVote() {
    if (this.vote) { clearTimeout(this.vote.timer); this.vote = null; }
    this.accusedThisTurn.clear();
    this.clearAway();
  }

  // ───────────── helpers ─────────────

  private notices: { to: string; msg: string }[] = [];
  private notice(to: string, msg: string) { this.notices.push({ to, msg }); this.changed(); }
  drainNotices() { const n = this.notices; this.notices = []; return n; }

  private flash(id: string, reaction: Reaction, ms = 2400) {
    const p = this.find(id);
    if (!p) return;
    p.reaction = reaction;
    clearTimeout(this.reactionTimers.get(id));
    this.reactionTimers.set(id, setTimeout(() => { p.reaction = 'idle'; this.changed(); }, ms));
    this.changed();
  }
  private pushFeed(item: FeedItem) {
    if (!this.turn) return;
    this.turn.feed = [...this.turn.feed.slice(-60), item];
    this.changed();
  }
  private changed() { this.onChange(this); }

  dispose() {
    this.clearTimers();
    this.reactionTimers.forEach(clearTimeout);
    this.players.forEach((p) => clearTimeout(p.dropTimer));
    this.cancelVote();
  }

  private cheatViewFor(playerId: string): CheatVote | null {
    const v = this.vote;
    if (!v || (this.phase !== 'game' && this.phase !== 'reveal')) return null;
    const mine = v.votes.get(playerId);
    return {
      id: v.id, accusedId: v.accusedId, endsAt: v.endsAt, voters: v.eligible.size, voted: v.votes.size,
      needed: Math.floor(v.eligible.size / 2) + 1,
      myVote: mine === undefined ? undefined : mine ? 'yes' : 'no',
      verdict: v.verdict,
    };
  }

  /** What one specific player is allowed to see. This is the ONLY path state takes to clients. */
  viewFor(playerId: string): StateMsg {
    const publicPlayers: Player[] = this.players.map(({ id, name, avatar, ready, score, connected, reaction, cheats, team, streak }) => ({ id, name, avatar, ready, score, connected, reaction, cheats, team, streak }));
    const room: Room = {
      code: this.code, hostId: this.hostId, players: publicPlayers, filters: this.filters, settings: this.settings, history: this.history,
      status: this.phase === 'lobby' ? 'lobby' : this.phase === 'final' ? 'finished' : 'playing',
      endedBy: this.phase === 'final' ? this.endedBy : undefined,
      cheatVote: this.cheatViewFor(playerId),
    };
    let turn: Turn | null = null;
    if (this.turn && (this.phase === 'game' || this.phase === 'reveal')) {
      const mineToBuild = this.phase === 'game' && playerId === this.turn.clueGiverId && this.turn.phase === 'build';
      turn = {
        ...this.turn,
        feed: this.turn.feed.filter((f) => !f.to || f.to === playerId),
        secret: this.phase === 'game' && playerId === this.turn.clueGiverId ? this.movie ?? undefined : undefined,
        // The giver's un-sent choices are theirs alone; everyone else only sees them once sent.
        draft: mineToBuild ? { hints: { ...this.draft.hints }, emojis: [...this.draft.emojis] } : undefined,
      };
    }
    return {
      serverNow: Date.now(), phase: this.phase, myId: playerId, room, turn,
      reveal: this.phase === 'reveal' ? this.reveal : null,
    };
  }
}

function cleanName(n: string): string {
  const s = String(n ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
  return s || 'Player';
}
