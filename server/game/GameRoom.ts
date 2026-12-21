import { nanoid } from 'nanoid';
import { CANVAS_H, CANVAS_W, CHEAT_AWAY_MS, CHEAT_PENALTY, CHEAT_VOTE_MS, DEFAULT_FILTERS, GIVER_BONUS, MAX_PLAYERS, MIN_PLAYERS, REVEAL_MS, STAGES, STAGE_MS } from '../../shared/constants';
import type { Phase, StateMsg } from '../../shared/events';
import { matchGuess, normalize } from '../../shared/guess';
import { HINT_OPTIONS, hintText, type HintCount } from '../../shared/hints';
import { pointsFor } from '../../shared/scoring';
import type {
  AvatarConfig, CheatVote, FeedItem, Filters, Hints, Movie, Player, Reaction, Reveal, Room, Stage, Stroke, Turn,
} from '../../shared/types';
import { pickMovieForRoom } from '../movies/tmdb';

export interface RoomConfig {
  stageMs: number;
  revealMs: number;
  /** How long a dropped player may stay away before being removed (lobby) or the turn skipped (clue giver). */
  graceMs: number;
  /** Time a guesser may stay out of the tab before a cheat vote opens / how long that vote runs. */
  cheatAwayMs?: number;
  cheatVoteMs?: number;
}
export const DEFAULT_CONFIG: RoomConfig = { stageMs: STAGE_MS, revealMs: REVEAL_MS, graceMs: 30_000 };

export interface ServerPlayer extends Player {
  token: string; // secret reconnect credential — never sent to clients
  socketId: string | null;
  lastGuessAt: number;
  dropTimer?: NodeJS.Timeout;
}

const MAX_STROKES = 400;
const MAX_POINTS = 1500;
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
  phase: Phase = 'lobby';
  emptySince: number | null = null;

  private order: string[] = [];
  private used = new Set<string>();
  private movie: Movie | null = null; // THE ANSWER — only ever leaves this class via viewFor (giver) or reveal
  private turn: Turn | null = null;
  private reveal: Reveal | null = null;
  private turnStart = 0;
  private starting = false;
  private timers: NodeJS.Timeout[] = [];
  private reactionTimers = new Map<string, NodeJS.Timeout>();
  private gen = 0; // bumps every turn so stale async work is ignored
  // Anti-cheat: guessers who leave the tab for CHEAT_AWAY_MS get a vote opened against them.
  private awayTimers = new Map<string, NodeJS.Timeout>();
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
      ready: false, score: 0, connected: true, reaction: 'idle', lastGuessAt: 0,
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
    // In-game: keep the seat (they may still rejoin) but never stall on a missing clue giver.
    if (this.turn && this.turn.clueGiverId === p.id && this.phase === 'game') {
      this.pushFeed({ id: nanoid(6), kind: 'system', text: `${p.name} disconnected — skipping their turn` });
      this.endTurn();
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
    if (this.phase === 'game' || this.phase === 'reveal') {
      if (this.connected.length < MIN_PLAYERS) {
        this.pushFeed({ id: nanoid(6), kind: 'system', text: `${p.name} left — not enough players to continue` });
        this.finish();
        return;
      }
      if (this.phase === 'game' && this.turn?.clueGiverId === id) {
        this.pushFeed({ id: nanoid(6), kind: 'system', text: `${p.name} left — skipping their turn` });
        this.endTurn();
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
    this.order = shuffle(this.players.map((p) => p.id)); // random first clue giver, then rotate
    this.players.forEach((p) => { p.score = 0; p.reaction = 'idle'; p.cheats = 0; });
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
    this.turn = null; this.reveal = null; this.movie = null;
    // Anyone whose seat timed out during the game is dropped now instead of lingering in the lobby.
    this.players.filter((p) => !p.connected).forEach((p) => { clearTimeout(p.dropTimer); });
    this.players = this.players.filter((p) => p.connected);
    if (!this.find(this.hostId)) this.reassignHost();
    this.players.forEach((p) => { p.ready = false; p.score = 0; p.reaction = 'idle'; p.cheats = 0; });
    this.changed();
  }

  // ───────────── turn lifecycle ─────────────

  private at(ms: number, fn: () => void) { this.timers.push(setTimeout(fn, ms)); }
  private clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; this.gen++; }

  private async startTurn(index: number) {
    this.clearTimers();
    // The game never ends on its own: keep rotating through the players until the host ends it.
    // Skip anyone who left or is offline; stop only if there is nobody left to play against.
    if (this.connected.length < MIN_PLAYERS) return this.finish();
    const n = this.order.length;
    let tries = 0;
    while (tries < n) {
      const cand = this.find(this.order[index % n]);
      if (cand?.connected) break;
      index++; tries++;
    }
    if (tries >= n) return this.finish();
    const gen = this.gen;
    this.starting = true;
    const movie = await pickMovieForRoom(this.filters, this.used);
    this.starting = false;
    if (gen !== this.gen) return; // room reset while we were fetching
    this.used.add(movie.id);
    this.movie = movie;
    const giverId = this.order[index % n];
    const now = Date.now();
    this.turnStart = now;
    this.reveal = null;
    this.accusedThisTurn.clear();
    this.turn = {
      index, round: Math.floor(index / n) + 1, total: n, clueGiverId: giverId, stage: 'hints', stageEndsAt: now + this.cfg.stageMs,
      hints: {}, strokes: [], correct: [], feed: [{ id: nanoid(6), kind: 'system', text: `${this.find(giverId)?.name} is the clue giver!` }],
    };
    this.phase = 'game';
    this.players.forEach((p) => (p.reaction = 'idle'));
    const s = this.cfg.stageMs;
    this.at(s, () => this.enterStage('draw'));
    this.at(s * 2, () => this.enterStage('story'));
    this.at(s * 3, () => this.endTurn());
    // A clue giver who is already offline gets the same grace window.
    const giver = this.find(giverId);
    if (giver && !giver.connected) this.at(this.cfg.graceMs, () => { if (!giver.connected) this.endTurn(); });
    this.changed();
  }

  private enterStage(stage: Stage) {
    if (!this.turn) return;
    this.turn.stage = stage;
    this.turn.stageEndsAt = this.turnStart + (STAGES.indexOf(stage) + 1) * this.cfg.stageMs;
    this.pushFeed({ id: nanoid(6), kind: 'system', text: stage === 'draw' ? 'Drawing time!' : 'Story time!' });
  }

  private endTurn() {
    const turn = this.turn;
    const movie = this.movie;
    if (!turn || !movie || this.phase !== 'game') return;
    this.clearTimers();
    this.clearAway();
    const results = this.players
      .filter((p) => p.id !== turn.clueGiverId)
      .map((p) => {
        const c = turn.correct.find((x) => x.playerId === p.id);
        return { playerId: p.id, stage: c?.stage, points: c?.points ?? 0, atMs: c?.atMs };
      });
    results.push({ playerId: turn.clueGiverId, stage: undefined, points: turn.correct.length * GIVER_BONUS, atMs: undefined });
    this.reveal = { movie, clueGiverId: turn.clueGiverId, results, nextAt: Date.now() + this.cfg.revealMs, isLast: false };
    this.phase = 'reveal';
    this.players.forEach((p) => {
      const solved = turn.correct.some((c) => c.playerId === p.id);
      p.reaction = p.id === turn.clueGiverId || solved ? 'cheer' : Math.random() > 0.5 ? 'laugh' : 'surprise';
    });
    this.changed();
    this.at(this.cfg.revealMs, () => void this.startTurn(turn.index + 1));
  }

  /** Host only: stop the (otherwise endless) game and show the final leaderboard. */
  endGame(id: string) {
    if (id !== this.hostId || (this.phase !== 'game' && this.phase !== 'reveal')) return;
    this.finish();
  }

  private finish() {
    this.clearTimers();
    this.clearAway();
    this.cancelVote();
    this.phase = 'final';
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
    if (id === t.clueGiverId || t.correct.some((c) => c.playerId === id)) return; // no double points
    const now = Date.now();
    if (now - p.lastGuessAt < 350) return; // basic rate limit
    p.lastGuessAt = now;
    const text = raw.trim().slice(0, 80);
    if (!text) return;

    const result = matchGuess(text, movie.title);
    if (result === 'correct') {
      const points = pointsFor(t.stage, t.stageEndsAt - now, this.cfg.stageMs);
      t.correct.push({ playerId: id, stage: t.stage, points, atMs: now - this.turnStart });
      p.score += points;
      const giver = this.find(t.clueGiverId);
      if (giver) giver.score += GIVER_BONUS;
      // The typed text is never echoed for a correct guess.
      this.pushFeed({ id: nanoid(6), playerId: id, kind: 'correct', text: `${p.name} guessed it! +${points}` });
      this.flash(id, 'cheer');
      this.flash(t.clueGiverId, 'laugh', 1800);
      this.maybeEndEarly();
    } else if (result === 'close') {
      this.pushFeed({ id: nanoid(6), playerId: id, kind: 'close', to: id, text: `${text} — so close!` });
      this.flash(id, 'surprise', 1500);
    } else {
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

  hint(id: string, field: keyof Hints, count: HintCount) {
    const t = this.turn;
    if (!t || !this.movie || id !== t.clueGiverId || t.stage !== 'hints') return;
    if (!['firstWord', 'actor', 'actress'].includes(field) || !HINT_OPTIONS[field].includes(count)) return;
    // The hint text is derived here from the secret, so a client can never send arbitrary text as a "hint".
    const out = hintText(field, this.movie, count);
    if (!out) return;
    if (this.leaksTitle(out) && field !== 'firstWord') return this.notice(id, "That hint gives the title away!");
    t.hints[field] = out;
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

  react(id: string, r: Reaction) {
    if (!['laugh', 'cheer', 'think', 'surprise', 'wave'].includes(r)) return;
    this.flash(id, r, 2200);
  }

  // ───────────── anti-cheat ─────────────

  private clearAway() { this.awayTimers.forEach(clearTimeout); this.awayTimers.clear(); }

  /** A guesser's tab was hidden. If it stays hidden for CHEAT_AWAY_MS a vote is opened. */
  tabAway(id: string) {
    const t = this.turn;
    const p = this.find(id);
    if (!t || !p || this.phase !== 'game' || id === t.clueGiverId) return;
    if (t.correct.some((c) => c.playerId === id) || this.accusedThisTurn.has(id) || this.awayTimers.has(id)) return;
    const gen = this.gen;
    this.awayTimers.set(id, setTimeout(() => {
      this.awayTimers.delete(id);
      if (gen !== this.gen || this.phase !== 'game' || !this.turn) return;
      if (this.turn.correct.some((c) => c.playerId === id)) return;
      this.openVote(id);
    }, this.cfg.cheatAwayMs ?? CHEAT_AWAY_MS));
  }

  tabBack(id: string) {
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
    const publicPlayers: Player[] = this.players.map(({ id, name, avatar, ready, score, connected, reaction, cheats }) => ({ id, name, avatar, ready, score, connected, reaction, cheats }));
    const room: Room = {
      code: this.code, hostId: this.hostId, players: publicPlayers, filters: this.filters,
      status: this.phase === 'lobby' ? 'lobby' : this.phase === 'final' ? 'finished' : 'playing',
      cheatVote: this.cheatViewFor(playerId),
    };
    let turn: Turn | null = null;
    if (this.turn && (this.phase === 'game' || this.phase === 'reveal')) {
      turn = {
        ...this.turn,
        feed: this.turn.feed.filter((f) => !f.to || f.to === playerId),
        secret: this.phase === 'game' && playerId === this.turn.clueGiverId ? this.movie ?? undefined : undefined,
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
