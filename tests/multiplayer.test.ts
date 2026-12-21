import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, EXTEND_MS, FEWER_EMOJI_BONUS, FIRST_BONUS, MAX_EXTENDS, MAX_SKIPS, REACTION_EMOJIS, STEAL_BONUS, TEAM_BONUS } from '../shared/constants';
import type { ClientToServerEvents, ServerToClientEvents, StateMsg } from '../shared/events';
import { hintText } from '../shared/hints';
import { MOVIES } from '../shared/movies';
import type { AvatarConfig, GameSettings } from '../shared/types';
import { attachGame } from '../server/index';
import { GameRoom } from '../server/game/GameRoom';

type C = Socket<ServerToClientEvents, ClientToServerEvents> & { last: StateMsg | null; token: string; notices: string[] };
const avatar = (color: string): AvatarConfig => ({ color, hair: 'tuft', hairColor: '#000', outfit: 'tee', outfitColor: '#fff', accessory: 'none', face: 'happy' });
const COLORS = ['#ff5fa8', '#ffab2e', '#7ddc3c', '#33b8ff', '#9b6bff'];

// Timers: guessing 800ms, the clue giver's build cap 500ms, bonus emoji opens 250ms into guessing, "extend" adds 300ms.
const FAST = { stageMs: 800, buildMs: 500, revealMs: 500, graceMs: 800, cheatAwayMs: 250, cheatVoteMs: 1500, extendMs: 300, bonusUnlockMs: 250 };
// A roomy server for the cheat-vote tests, which need several steps to happen inside one guessing phase.
const SLOW = { ...FAST, stageMs: 8000, buildMs: 4000, revealMs: 500 };

let http: Server;
let slowHttp: Server;
let url: string;
let slowUrl: string;
let target = '';
let game: ReturnType<typeof attachGame>;
let slowGame: ReturnType<typeof attachGame>;

beforeAll(async () => {
  http = createServer();
  game = attachGame(http, FAST);
  slowHttp = createServer();
  slowGame = attachGame(slowHttp, SLOW);
  await Promise.all([new Promise<void>((r) => http.listen(0, r)), new Promise<void>((r) => slowHttp.listen(0, r))]);
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
  slowUrl = `http://localhost:${(slowHttp.address() as AddressInfo).port}`;
  target = url;
});
afterAll(() => {
  for (const g of [game, slowGame]) { g.registry.close(); g.io.close(); }
  http.close(); slowHttp.close();
});

function client(token = ''): Promise<C> {
  return new Promise((resolve) => {
    const s = connect(target, { auth: { token }, forceNew: true, reconnection: false }) as C;
    s.last = null; s.token = token; s.notices = [];
    s.on('state', (m) => { s.last = m; });
    s.on('notice', (m) => s.notices.push(m));
    s.on('session', (x) => { s.token = x.token; });
    s.on('connect', () => resolve(s));
  });
}
const until = async (fn: () => boolean, ms = 5000) => {
  const t = Date.now();
  while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout waiting for condition'); await new Promise((r) => setTimeout(r, 15)); }
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ack = <T extends keyof ClientToServerEvents>(s: C, ev: T, ...args: unknown[]) =>
  new Promise<{ ok: boolean; error?: string }>((res) => (s.emit as (...a: unknown[]) => void)(ev, ...args, res));

async function lobby(n: number) {
  const host = await client();
  expect((await ack(host, 'room:create', { name: 'Host', avatar: avatar(COLORS[0]) })).ok).toBe(true);
  await until(() => host.last?.phase === 'lobby');
  const code = host.last!.room!.code;
  const guests: C[] = [];
  for (let i = 1; i < n; i++) {
    const g = await client();
    expect((await ack(g, 'room:join', { code, name: `P${i}`, avatar: avatar(COLORS[i % COLORS.length]) })).ok).toBe(true);
    guests.push(g);
  }
  return { host, guests, all: [host, ...guests], code };
}

type Stages = GameSettings['stages'];
const HINTS_ONLY: Stages = { hints: true, emoji: false, story: false };
const EMOJI_ONLY: Stages = { hints: false, emoji: true, story: false };
const settings = (o: Partial<GameSettings> = {}): GameSettings => ({ mode: 'emoji', rounds: 1, stages: { ...DEFAULT_SETTINGS.stages }, ...o });

/** Lobby → ready → (optional settings) → start, and wait for turn 0. */
async function startGame(n: number, st?: Partial<GameSettings>) {
  const l = await lobby(n);
  if (st) {
    const want = settings(st);
    l.host.emit('room:settings', want);
    await until(() => JSON.stringify(l.host.last!.room!.settings) === JSON.stringify(want));
  }
  l.all.forEach((s) => s.emit('player:ready', true));
  await until(() => l.host.last!.room!.players.every((p) => p.ready));
  expect((await ack(l.host, 'game:start')).ok).toBe(true);
  await until(() => l.all.every((s) => s.last?.phase === 'game'));
  return l;
}
const giverOf = (all: C[]) => all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
const secretOf = (giver: C) => giver.last!.turn!.secret!;

/** Clue giver picks the first word of the title and presses Send: guessing opens. */
async function sendHints(giver: C, others: C[] = []) {
  giver.emit('hint', { field: 'firstWord', count: 1 });
  await until(() => !!giver.last!.turn!.draft?.hints.firstWord);
  giver.emit('stage:send');
  await until(() => giver.last!.turn!.phase === 'guess' && others.every((o) => o.last!.turn!.phase === 'guess'));
}

/** Runs a scenario against the slow server (long timers) for tests that need several steps inside one phase. */
async function onSlow<T>(fn: () => Promise<T>): Promise<T> {
  target = slowUrl;
  try { return await fn(); } finally { target = url; }
}

const itSlow = (name: string, fn: () => Promise<void>, timeout = 30_000) => it(name, () => onSlow(fn), timeout);

describe('lobby', () => {
  it('rejects unknown rooms, makes colours unique, and enforces start rules', async () => {
    const lone = await client();
    expect((await ack(lone, 'room:join', { code: 'ZZZZ', name: 'x', avatar: avatar('#fff') })).ok).toBe(false);

    const { host, guests, all } = await lobby(4);
    guests.forEach((g, i) => g.emit('player:ready', i < 2)); // one guest not ready
    host.emit('player:ready', true);
    await until(() => host.last!.room!.players.filter((p) => p.ready).length === 3);
    const colors = host.last!.room!.players.map((p) => p.avatar.color);
    expect(new Set(colors).size).toBe(colors.length);

    expect((await ack(host, 'game:start')).ok).toBe(false); // not everyone ready
    expect((await ack(guests[0], 'game:start')).ok).toBe(false); // not host
    all.forEach((s) => s.close());
    lone.close();
  });

  it('refuses to start with fewer than 2 players', async () => {
    const { host } = await lobby(1);
    host.emit('player:ready', true);
    await until(() => host.last!.room!.players.every((p) => p.ready));
    expect((await ack(host, 'game:start')).error).toMatch(/at least 2/);
    host.close();
  });

  it('only the host can change filters', async () => {
    const { host, guests, all } = await lobby(4);
    const f = { ...host.last!.room!.filters, difficulty: 'hard' as const };
    guests[0].emit('room:filters', f);
    host.emit('room:filters', { ...f, industries: ['south' as const] });
    await until(() => host.last!.room!.filters.industries[0] === 'south');
    expect(host.last!.room!.filters.difficulty).toBe('hard'); // from the host's call, not the guest's
    all.forEach((s) => s.close());
  });

  it('only the host can change the game settings, and they are validated', async () => {
    const { host, guests, all } = await lobby(3);
    expect(host.last!.room!.settings).toEqual(DEFAULT_SETTINGS);
    guests[0].emit('room:settings', settings({ rounds: 7 }));
    await wait(100);
    expect(host.last!.room!.settings.rounds).toBe(DEFAULT_SETTINGS.rounds);

    host.emit('room:settings', settings({ rounds: 99, mode: 'speed' })); // rounds are clamped to 1–10
    await until(() => host.last!.room!.settings.mode === 'speed');
    expect(host.last!.room!.settings.rounds).toBe(10);
    host.emit('room:settings', settings({ rounds: 0, mode: 'speed' }));
    await until(() => host.last!.room!.settings.rounds === 1);

    host.emit('room:settings', settings({ rounds: 2, mode: 'draw' })); // the drawing mode is behind a flag that is off
    await until(() => host.last!.room!.settings.rounds === 2);
    expect(host.last!.room!.settings.mode).toBe('speed'); // refused: the previous mode stays

    host.emit('room:settings', settings({ rounds: 2, mode: 'team', stages: { hints: false, emoji: false, story: false } })); // at least one stage
    await until(() => host.last!.room!.settings.mode === 'team');
    expect(host.last!.room!.settings.stages).toEqual({ hints: true, emoji: false, story: false });

    host.emit('room:settings', 'garbage' as never);
    await wait(80);
    expect(host.last!.room!.settings.mode).toBe('team');
    all.forEach((s) => s.close());
  });
});

describe('hints stage: two phases', () => {
  itSlow('guessers see only "choosing" and cannot guess; Send reveals everything at once and starts the guessing timer', async () => {
    const { all } = await startGame(3, { stages: HINTS_ONLY });
    const giver = giverOf(all);
    const guessers = all.filter((s) => s !== giver);
    const t = giver.last!.turn!;
    expect(t.stages).toEqual(['hints']);
    expect([t.stage, t.phase, t.phaseMs]).toEqual(['hints', 'build', SLOW.buildMs]);
    const secret = secretOf(giver);

    guessers[0].emit('guess', secret.title); // nobody can guess while the giver is choosing
    await wait(120);
    expect(giver.last!.turn!.correct).toHaveLength(0);

    giver.emit('hint', { field: 'actor', count: 'all' });
    giver.emit('hint', { field: 'firstWord', count: 1 });
    giver.emit('hint', { field: 'actress', count: 7 as never }); // invalid counts are ignored
    await until(() => Object.keys(giver.last!.turn!.draft?.hints ?? {}).length === 2);
    expect(giver.last!.turn!.hints).toEqual({}); // nothing is out yet, even for the giver
    for (const g of guessers) {
      expect(g.last!.turn!.draft).toBeUndefined(); // the draft is the giver's alone
      expect(g.last!.turn!.hints).toEqual({});
      expect(JSON.stringify(g.last)).not.toContain(secret.actor);
    }
    giver.emit('hint', { field: 'actress', count: 1 });
    giver.emit('hint', { field: 'actress', count: null }); // null removes a pick
    await until(() => !giver.last!.turn!.draft?.hints.actress && Object.keys(giver.last!.turn!.draft?.hints ?? {}).length === 2);

    guessers[0].emit('stage:send'); // only the clue giver can send
    await wait(100);
    expect(giver.last!.turn!.phase).toBe('build');

    giver.emit('stage:send');
    await until(() => guessers.every((g) => g.last!.turn!.phase === 'guess'));
    for (const g of guessers) {
      const turn = g.last!.turn!;
      expect(turn.hints.actor).toBe(secret.actor);
      expect(turn.hints.firstWord).toBe(hintText('firstWord', secret, 1));
      expect(turn.hints.actress).toBeUndefined();
      expect(turn.draft).toBeUndefined();
      expect(turn.phaseMs).toBe(SLOW.stageMs);
      expect(turn.stageEndsAt - g.last!.serverNow).toBeGreaterThan(SLOW.stageMs - 300);
      expect(turn.stageEndsAt - g.last!.serverNow).toBeLessThanOrEqual(SLOW.stageMs);
    }
    guessers[0].emit('guess', secret.title);
    await until(() => giver.last!.turn!.correct.length === 1);
    all.forEach((s) => s.close());
  });

  it('auto-sends at the build cap', async () => {
    const { all } = await startGame(3, { stages: HINTS_ONLY });
    const giver = giverOf(all);
    const guesser = all.find((s) => s !== giver)!;
    giver.emit('hint', { field: 'actor', count: 2 });
    await until(() => !!giver.last!.turn!.draft?.hints.actor);
    const t0 = Date.now();
    expect(guesser.last!.turn!.phase).toBe('build');
    await until(() => guesser.last!.turn!.phase === 'guess', 2000);
    expect(Date.now() - t0).toBeGreaterThan(100); // it waited for the cap instead of sending at once
    expect(guesser.last!.turn!.hints.actor).toBe(secretOf(giver).actor.split(' ').slice(0, 2).join(' '));
    all.forEach((s) => s.close());
  });

  it('skips a stage when the giver sends nothing (at the cap or by pressing Send)', async () => {
    const { all } = await startGame(3, { stages: { hints: true, emoji: true, story: false } });
    const giver = giverOf(all);
    const guesser = all.find((s) => s !== giver)!;
    await until(() => guesser.last!.turn!.stage === 'emoji', 2000); // empty hints: skipped at the 500ms cap
    expect(guesser.last!.turn!.skipped).toEqual(['hints']);
    expect(guesser.last!.turn!.feed.some((f) => /skipping/i.test(f.text))).toBe(true);
    giver.emit('stage:send'); // an empty tray skips the emoji stage too, which was the last one
    await until(() => guesser.last!.phase === 'reveal', 2000);
    all.forEach((s) => s.close());
  });
});

describe('emoji stage', () => {
  itSlow('validates the tray server-side, keeps it private until Send, and unlocks a bonus 7th emoji later', async () => {
    const { all } = await startGame(3, { stages: EMOJI_ONLY });
    const giver = giverOf(all);
    const guessers = all.filter((s) => s !== giver);
    const t = giver.last!.turn!;
    expect([t.stages, t.stage, t.phase]).toEqual([['emoji'], 'emoji', 'build']);
    const title = secretOf(giver).title;

    const rejected = [['a'], ['1'], ['1️⃣'], ['🇮🇳'], ['🅰️'], ['🔤'], ['💯'], ['🦁', 'x'], Array(7).fill('😀'), '🦁', [42], [{}]];
    for (const bad of rejected) {
      const n = giver.notices.length;
      giver.emit('emoji:set', bad as never);
      await until(() => giver.notices.length > n);
    }
    expect(giver.last!.turn!.draft!.emojis).toEqual([]); // not one of them got through

    guessers[0].emit('emoji:set', ['🦁']); // only the giver can build
    await wait(100);
    expect(giver.last!.turn!.draft!.emojis).toEqual([]);

    giver.emit('emoji:set', ['|', '🦁', '|', '|', '👑', '|']); // separators are tidied, emojis kept
    await until(() => giver.last!.turn!.draft!.emojis.length === 3);
    expect(giver.last!.turn!.draft!.emojis).toEqual(['🦁', '|', '👑']);
    for (const g of guessers) {
      expect(g.last!.turn!.draft).toBeUndefined();
      expect(g.last!.turn!.emojis).toEqual([]);
      expect(JSON.stringify(g.last)).not.toContain('🦁');
    }

    giver.emit('emoji:bonus', '🔥'); // the bonus slot is for guessing time only
    await wait(80);
    expect(giver.last!.turn!.bonusEmoji).toBeUndefined();

    guessers[1].emit('guess', title); // still building: ignored
    await wait(80);
    expect(giver.last!.turn!.correct).toHaveLength(0);

    giver.emit('stage:send');
    await until(() => guessers.every((g) => g.last!.turn!.phase === 'guess'));
    expect(guessers[0].last!.turn!.emojis).toEqual(['🦁', '|', '👑']);
    expect(guessers[0].last!.turn!.draft).toBeUndefined();

    const unlockAt = giver.last!.turn!.bonusUnlockAt!;
    expect(unlockAt).toBeGreaterThan(Date.now() - 50);
    const n = giver.notices.length;
    giver.emit('emoji:bonus', '🔥'); // too early
    await until(() => giver.notices.length > n);
    expect(giver.last!.turn!.bonusEmoji).toBeUndefined();

    await until(() => Date.now() >= unlockAt + 20);
    giver.emit('emoji:bonus', 'Q'); // letters are still refused
    await wait(60);
    expect(giver.last!.turn!.bonusEmoji).toBeUndefined();
    guessers[0].emit('emoji:bonus', '🔥'); // and only the giver may add it
    await wait(60);
    expect(giver.last!.turn!.bonusEmoji).toBeUndefined();
    giver.emit('emoji:bonus', '🔥');
    await until(() => guessers.every((g) => g.last!.turn!.bonusEmoji === '🔥'));
    giver.emit('emoji:bonus', '🌊'); // once only
    await wait(60);
    expect(giver.last!.turn!.bonusEmoji).toBe('🔥');

    // Scoring: 60 base + first guess + 3 unused slots (2 emojis + the bonus = 3 shown), plus up to 30 for time.
    guessers[1].emit('guess', title);
    await until(() => giver.last!.turn!.correct.length === 1);
    const c = giver.last!.turn!.correct[0];
    expect(c.stage).toBe('emoji');
    expect(c.tags).toEqual(expect.arrayContaining(['first', 'fewer']));
    const floor = 60 + FIRST_BONUS + 3 * FEWER_EMOJI_BONUS;
    expect(c.points).toBeGreaterThanOrEqual(floor);
    expect(c.points).toBeLessThanOrEqual(floor + 30);
    all.forEach((s) => s.close());
  });
});

describe('scoring', () => {
  itSlow('first correct guess + a steal: guessing right just after someone else guessed wrong', async () => {
    const { all } = await startGame(3, { stages: HINTS_ONLY });
    const giver = giverOf(all);
    const [a, b] = all.filter((s) => s !== giver);
    await sendHints(giver, [a, b]);
    const title = secretOf(giver).title;
    a.emit('guess', 'zzz definitely not a movie');
    await until(() => !!giver.last!.turn!.stealUntil && giver.last!.turn!.feed.some((f) => f.kind === 'guess'));
    b.emit('guess', title);
    await until(() => giver.last!.turn!.correct.length === 1);
    const c = giver.last!.turn!.correct[0];
    expect(c.tags).toEqual(expect.arrayContaining(['first', 'steal']));
    expect(c.points).toBeGreaterThanOrEqual(100 + FIRST_BONUS + STEAL_BONUS);
    expect(c.points).toBeLessThanOrEqual(100 + 30 + FIRST_BONUS + STEAL_BONUS);
    expect(giver.last!.turn!.stealUntil).toBeUndefined(); // the window closes once someone steals
    all.forEach((s) => s.close());
  });

  itSlow('you cannot steal from your own wrong guess', async () => {
    const { all } = await startGame(2, { stages: HINTS_ONLY });
    const giver = giverOf(all);
    const guesser = all.find((s) => s !== giver)!;
    await sendHints(giver, [guesser]);
    guesser.emit('guess', 'zzz nope');
    await until(() => !!giver.last!.turn!.stealUntil);
    await wait(380);
    guesser.emit('guess', secretOf(giver).title);
    await until(() => giver.last!.turn!.correct.length === 1);
    expect(giver.last!.turn!.correct[0].tags).toEqual(['first']);
    all.forEach((s) => s.close());
  });

  it('streaks build across consecutive movies and reset when a movie is missed; the game ends after the chosen rounds', async () => {
    const { host, all } = await startGame(2, { rounds: 2, stages: HINTS_ONLY });
    const tags: string[][] = [];
    const solved: boolean[] = [];
    const titles: string[] = [];
    for (let turn = 0; turn < 4; turn++) {
      await until(() => all.every((s) => s.last?.phase === 'game' && s.last.turn!.index === turn), 6000);
      const giver = giverOf(all);
      const guesser = all.find((s) => s !== giver)!;
      titles.push(secretOf(giver).title);
      await sendHints(giver, [guesser]);
      // Movie 1 (index 1) is deliberately missed by its guesser.
      if (turn !== 1) {
        guesser.emit('guess', secretOf(giver).title);
        await until(() => giver.last!.turn!.correct.length === 1);
      }
      await until(() => host.last!.phase === 'reveal', 6000);
      const c = host.last!.turn!.correct[0];
      solved.push(!!c);
      tags.push(c?.tags ?? []);
      expect(host.last!.reveal!.isLast).toBe(turn === 3);
    }
    // The first turn's guesser also guesses turn 2 (two players): that is two in a row, so the second one carries a streak.
    expect(solved).toEqual([true, false, true, true]);
    expect(tags[0]).not.toContain('streak');
    expect(tags[2]).toContain('streak');
    // The other player missed movie 1, so their solve on movie 3 is a fresh streak of one.
    expect(tags[3]).not.toContain('streak');
    expect(new Set(titles).size).toBe(4); // a room never repeats a movie

    await until(() => all.every((s) => s.last?.phase === 'final'), 6000);
    expect(host.last!.room!.endedBy).toBe('rounds');
    expect(host.last!.room!.history).toHaveLength(4);
    all.forEach((s) => s.close());
  }, 40_000);

  itSlow('team battle: two teams, and only the clue giver\'s teammates earn the team bonus', async () => {
    const { host, all } = await startGame(4, { mode: 'team', stages: HINTS_ONLY });
    const players = host.last!.room!.players;
    expect(players.filter((p) => p.team === 0)).toHaveLength(2);
    expect(players.filter((p) => p.team === 1)).toHaveLength(2);
    const giver = giverOf(all);
    const giverTeam = players.find((p) => p.id === giver.last!.myId)!.team;
    const mate = all.find((s) => s !== giver && players.find((p) => p.id === s.last!.myId)!.team === giverTeam)!;
    const rival = all.find((s) => players.find((p) => p.id === s.last!.myId)!.team !== giverTeam)!;
    await sendHints(giver, all.filter((s) => s !== giver));
    const title = secretOf(giver).title;
    mate.emit('guess', title);
    await until(() => giver.last!.turn!.correct.length === 1);
    rival.emit('guess', title);
    await until(() => giver.last!.turn!.correct.length === 2);
    const [m, r] = giver.last!.turn!.correct;
    expect(m.tags).toContain('team');
    expect(m.points).toBeGreaterThanOrEqual(100 + FIRST_BONUS + TEAM_BONUS);
    expect(r.tags).not.toContain('team');
    all.forEach((s) => s.close());
  });
});

describe('timers and host controls', () => {
  it('speed mode halves every timer', async () => {
    const { all } = await startGame(3, { mode: 'speed', stages: HINTS_ONLY });
    const giver = giverOf(all);
    const guesser = all.find((s) => s !== giver)!;
    expect(giver.last!.turn!.phaseMs).toBe(FAST.buildMs * 0.5);
    await sendHints(giver, [guesser]);
    expect(guesser.last!.turn!.phaseMs).toBe(FAST.stageMs * 0.5);
    all.forEach((s) => s.close());
  });

  it('the host can extend the timer a limited number of times; nobody else can', async () => {
    const { host, guests, all } = await startGame(3, { stages: HINTS_ONLY });
    giverOf(all).emit('hint', { field: 'actor', count: 1 }); // something to auto-send at the (extended) cap
    await until(() => !!giverOf(all).last!.turn!.draft?.hints.actor);
    const original = host.last!.turn!.stageEndsAt;
    guests[0].emit('timer:extend');
    await wait(100);
    expect(host.last!.turn!.stageEndsAt).toBe(original);

    host.emit('timer:extend');
    await until(() => host.last!.turn!.stageEndsAt > original);
    expect(host.last!.turn!.stageEndsAt - original).toBe(FAST.extendMs);
    expect(host.last!.turn!.extendsLeft).toBe(MAX_EXTENDS - 1);
    host.emit('timer:extend');
    host.emit('timer:extend');
    await until(() => host.last!.turn!.extendsLeft === 0);
    const end = host.last!.turn!.stageEndsAt;
    expect(end - original).toBe(3 * FAST.extendMs);
    const n = host.notices.length;
    host.emit('timer:extend'); // out of extensions
    await until(() => host.notices.length > n);
    expect(host.last!.turn!.stageEndsAt).toBe(end);
    expect(EXTEND_MS).toBeGreaterThan(0);

    // The build phase really did last longer: it only flips to guessing after the extended deadline.
    await until(() => host.last!.turn!.phase === 'guess', 3000);
    expect(Date.now()).toBeGreaterThanOrEqual(end - 40);
    all.forEach((s) => s.close());
  });

  it('the host can stop the game at any moment and the podium (final) appears with the history so far', async () => {
    const { host, guests, all } = await startGame(3, { rounds: 3, stages: HINTS_ONLY });
    guests[0].emit('game:end'); // not the host → ignored
    await wait(100);
    expect(host.last!.phase).toBe('game');
    host.emit('game:end');
    await until(() => all.every((s) => s.last?.phase === 'final'), 3000);
    expect(host.last!.room!.endedBy).toBe('host');
    expect(host.last!.room!.status).toBe('finished');
    guests[1].emit('game:again'); // only the host can restart
    await wait(100);
    expect(host.last!.phase).toBe('final');
    host.emit('game:lobby');
    await until(() => host.last!.phase === 'lobby');
    expect(host.last!.room!.players.every((p) => p.score === 0 && !p.ready)).toBe(true);
    expect(host.last!.room!.history).toEqual([]);
    all.forEach((s) => s.close());
  });
});

describe('skip movie', () => {
  itSlow('the clue giver can swap the movie a limited number of times, and the swapped-out movie never comes back', async () => {
    const { all } = await startGame(3, { stages: HINTS_ONLY });
    const giver = giverOf(all);
    const guesser = all.find((s) => s !== giver)!;
    const seen = [secretOf(giver).title];
    expect(giver.last!.turn!.skipsLeft).toBe(MAX_SKIPS);

    guesser.emit('turn:skip'); // not the giver
    await wait(100);
    expect(secretOf(giver).title).toBe(seen[0]);

    for (let i = 1; i <= MAX_SKIPS; i++) {
      giver.emit('turn:skip');
      await until(() => giver.last!.turn!.skipsLeft === MAX_SKIPS - i);
      const next = secretOf(giver).title;
      expect(seen).not.toContain(next);
      seen.push(next);
      expect(giver.last!.turn!.stage).toBe('hints'); // the stages start over for the new movie
      expect(giver.last!.turn!.phase).toBe('build');
      expect(guesser.last!.turn!.secret).toBeUndefined();
      expect(JSON.stringify(guesser.last)).not.toContain(next);
    }
    const n = giver.notices.length;
    giver.emit('turn:skip'); // no skips left
    await until(() => giver.notices.length > n);
    expect(secretOf(giver).title).toBe(seen[seen.length - 1]);
    expect(giver.last!.turn!.feed.some((f) => /skipped/i.test(f.text))).toBe(true);

    // The old movie is no longer the answer.
    await sendHints(giver, [guesser]);
    guesser.emit('guess', seen[0]);
    await wait(100);
    expect(giver.last!.turn!.correct).toHaveLength(0);
    all.forEach((s) => s.close());
  });

  itSlow('is refused once somebody has guessed the movie', async () => {
    const { all } = await startGame(3, { stages: HINTS_ONLY });
    const giver = giverOf(all);
    const guesser = all.find((s) => s !== giver)!;
    await sendHints(giver, [guesser]);
    const title = secretOf(giver).title;
    guesser.emit('guess', title);
    await until(() => giver.last!.turn!.correct.length === 1);
    const n = giver.notices.length;
    giver.emit('turn:skip');
    await until(() => giver.notices.length > n);
    expect(secretOf(giver).title).toBe(title);
    all.forEach((s) => s.close());
  });
});

describe('emoji reactions', () => {
  it('anyone can react with an allowed emoji; reactions are rate-limited', () => onSlow(async () => {
    const { all } = await startGame(3, { rounds: 3, stages: HINTS_ONLY });
    const giver = giverOf(all);
    const [a, b] = all.filter((s) => s !== giver);
    await sendHints(giver, [a, b]);
    a.emit('emoji:react', REACTION_EMOJIS[0]);
    await until(() => giver.last!.turn!.reactions.length === 1);
    expect(giver.last!.turn!.reactions[0]).toMatchObject({ emoji: REACTION_EMOJIS[0], playerId: a.last!.myId });
    a.emit('emoji:react', REACTION_EMOJIS[1]); // too soon
    await wait(120);
    expect(giver.last!.turn!.reactions).toHaveLength(1);
    b.emit('emoji:react', '🍔'); // not on the list
    b.emit('emoji:react', 'hello');
    await wait(120);
    expect(giver.last!.turn!.reactions).toHaveLength(1);
    await wait(700);
    a.emit('emoji:react', REACTION_EMOJIS[1]);
    giver.emit('emoji:react', REACTION_EMOJIS[2]); // the clue giver can react too
    await until(() => giver.last!.turn!.reactions.length === 3);
    all.forEach((s) => s.close());
  }));
});

describe('full game', () => {
  it('keeps the answer secret, runs hints → emoji → story, scores once, keeps a history, and finishes after the chosen rounds', async () => {
    const { host, all } = await startGame(4, { rounds: 1 });
    const seenGivers: string[] = [];
    const titles: string[] = [];
    for (let turn = 0; turn < 4; turn++) {
      await until(() => all.every((s) => s.last?.phase === 'game' && s.last.turn!.index === turn), 8000);
      const giver = giverOf(all);
      const guessers = all.filter((s) => s !== giver);
      seenGivers.push(giver.last!.myId);
      expect(giver.last!.turn!.stages).toEqual(['hints', 'emoji', 'story']);
      expect(giver.last!.turn!.rounds).toBe(1);

      // SECRECY: only the clue giver ever holds the movie.
      const secret = secretOf(giver);
      const title = secret.title;
      titles.push(title);
      for (const g of guessers) {
        expect(g.last!.turn!.secret).toBeUndefined();
        expect(JSON.stringify(g.last)).not.toContain(title);
        expect(g.last!.reveal).toBeNull();
      }

      // Giver is not allowed to guess; guessers can't send hints.
      giver.emit('guess', title);
      guessers[0].emit('hint', { field: 'actor', count: 'all' });
      await wait(80);
      expect(giver.last!.turn!.correct).toHaveLength(0);
      expect(giver.last!.turn!.draft?.hints.actor).toBeUndefined();

      // The giver chooses how much to reveal; the server builds the text from the secret and reveals it on Send.
      giver.emit('hint', { field: 'actor', count: 'all' });
      giver.emit('hint', { field: 'actress', count: 1 });
      giver.emit('hint', { field: 'firstWord', count: 3 }); // never the full title, even if it has <= 3 words
      await until(() => Object.keys(giver.last!.turn!.draft?.hints ?? {}).length === 3);
      giver.emit('stage:send');
      await until(() => guessers.every((g) => !!g.last!.turn!.hints.firstWord && g.last!.turn!.phase === 'guess'));
      expect(guessers[0].last!.turn!.hints.actor).toBe(secret.actor);
      expect(guessers[0].last!.turn!.hints.actress).toBe(secret.actress.split(' ')[0]);
      if (title.split(/\s+/).length <= 3) expect(guessers[0].last!.turn!.hints.firstWord).not.toContain(title);

      // Wrong guesses are public; a correct guess scores once even if spammed.
      guessers[0].emit('guess', 'zzz not a movie');
      await until(() => giver.last!.turn!.feed.some((f) => f.kind === 'guess'));
      const solver = guessers[1];
      const before = giver.last!.room!.players.find((p) => p.id === solver.last!.myId)!.score;
      solver.emit('guess', title);
      await until(() => giver.last!.turn!.correct.length === 1);
      await wait(400);
      solver.emit('guess', title);
      solver.emit('guess', title);
      await wait(120);
      const after = giver.last!.room!.players.find((p) => p.id === solver.last!.myId)!.score;
      expect(giver.last!.turn!.correct).toHaveLength(1);
      expect(after - before).toBe(giver.last!.turn!.correct[0].points);
      expect(giver.last!.turn!.correct[0].stage).toBe('hints');
      expect(giver.last!.turn!.correct[0].tags).toContain('first');
      // The correct guess text is never echoed to anyone.
      expect(JSON.stringify(guessers[0].last!.turn!.feed)).not.toContain(`"text":"${title}"`);

      // Emoji stage: nothing sent → skipped at the cap. Story stage: the giver writes while everyone guesses.
      await until(() => giver.last!.turn!.stage === 'story', 4000);
      expect(giver.last!.turn!.skipped).toEqual(['emoji']);
      if (turn === 0) {
        giver.emit('story', `Somebody mentions ${title} out loud`); // leaks the title: refused
        await wait(80);
        expect(giver.last!.turn!.story).toBeUndefined();
        giver.emit('story', secret.story);
        await until(() => guessers[0].last!.turn!.story === secret.story);
      }

      // Turn ends on its own (timers are server-side) and the reveal carries the movie.
      await until(() => all.every((s) => s.last?.phase === 'reveal' || s.last?.phase === 'final'), 4000);
      if (turn < 3) expect(host.last!.reveal!.movie.title).toBe(title);
      expect(host.last!.room!.history).toHaveLength(turn + 1);
      const entry = host.last!.room!.history[turn];
      expect(entry).toMatchObject({ title, clueGiverId: giver.last!.myId, giverPoints: 25 });
      expect(entry.solvers).toHaveLength(1);
      expect(entry.solvers[0]).toMatchObject({ playerId: solver.last!.myId, stage: 'hints' });
    }

    expect(new Set(seenGivers).size).toBe(4); // everyone gave clues exactly once
    expect(new Set(titles).size).toBe(4); // and no movie came up twice
    // One round was chosen: after the last reveal the game ends by itself.
    await until(() => all.every((s) => s.last?.phase === 'final'), 6000);
    expect(host.last!.room!.endedBy).toBe('rounds');
    expect(host.last!.room!.history.map((h) => h.title)).toEqual(titles);
    expect(Math.max(...host.last!.room!.players.map((p) => p.score))).toBeGreaterThan(0);
    host.emit('game:lobby');
    await until(() => host.last!.phase === 'lobby');
    expect(host.last!.room!.players.every((p) => p.score === 0 && !p.ready)).toBe(true);
    all.forEach((s) => s.close());
  }, 60_000);
});

describe('two-player game', () => {
  it('works end to end: each player gives clues once and scoring adds up', async () => {
    const { host, all } = await startGame(2, { stages: HINTS_ONLY });
    const givers = new Set<string>();
    for (let turn = 0; turn < 2; turn++) {
      await until(() => all.every((s) => s.last?.phase === 'game' && s.last.turn!.index === turn), 6000);
      expect(all[0].last!.turn!.total).toBe(2);
      const giver = giverOf(all);
      const guesser = all.find((s) => s !== giver)!;
      givers.add(giver.last!.myId);
      const title = secretOf(giver).title;
      expect(guesser.last!.turn!.secret).toBeUndefined();
      await sendHints(giver, [guesser]);

      const before = giver.last!.room!.players.map((p) => p.score);
      guesser.emit('guess', title);
      // The only guesser solved it, so the turn ends early without waiting for the timers.
      await until(() => giver.last!.phase === 'reveal' || giver.last!.phase === 'final', 3000);
      const players = giver.last!.room!.players;
      const gain = (id: string) => players.find((p) => p.id === id)!.score - before[players.findIndex((p) => p.id === id)];
      expect(gain(guesser.last!.myId)).toBeGreaterThanOrEqual(100 + FIRST_BONUS); // stage-1 base points + first guess
      expect(gain(giver.last!.myId)).toBe(25); // clue giver bonus for one solver
    }
    expect(givers.size).toBe(2);
    await until(() => host.last!.phase === 'final', 6000); // one round: done
    expect(host.last!.room!.endedBy).toBe('rounds');
    all.forEach((s) => s.close());
  }, 30_000);
});

describe('draw mode flag', () => {
  it('the drawing stage never runs while its game-mode flag is off, so strokes are ignored', async () => {
    const { host, all, guests } = await lobby(4);
    host.emit('room:settings', settings({ rounds: 2, mode: 'draw' }));
    await until(() => host.last!.room!.settings.rounds === 2);
    expect(host.last!.room!.settings.mode).toBe('emoji'); // the draw mode was refused
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    expect((await ack(host, 'game:start')).ok).toBe(true);
    await until(() => all.every((s) => s.last?.phase === 'game'));
    void guests;
    const giver = giverOf(all);
    const stroke = { id: 'a', color: '#ff0000', size: 8, points: [[10, 10], [9999, -50]] as [number, number][] };
    giver.emit('stroke', stroke);
    await wait(100);
    expect(giver.last!.turn!.strokes).toHaveLength(0);
    expect(giver.last!.turn!.stages).not.toContain('draw');
    all.forEach((s) => s.close());
  });
});

describe('reconnect', () => {
  itSlow('restores a player (score, seat, secret, private draft) via their token, and replaces the old socket', async () => {
    const { all } = await startGame(4, { stages: HINTS_ONLY });
    const giver = giverOf(all);
    const id = giver.last!.myId;
    const title = secretOf(giver).title;
    const watcher = all.find((s) => s !== giver)!;
    giver.emit('hint', { field: 'actor', count: 'all' });
    await until(() => !!giver.last!.turn!.draft?.hints.actor);

    giver.close(); // drop the connection
    await until(() => watcher.last!.room!.players.find((p) => p.id === id)!.connected === false);

    const back = await client(giver.token);
    await until(() => back.last?.myId === id && back.last.phase === 'game');
    expect(back.last!.turn!.secret!.title).toBe(title); // got the secret back
    expect(back.last!.turn!.draft?.hints.actor).toBe('all'); // and their unsent choices
    await until(() => watcher.last!.room!.players.find((p) => p.id === id)!.connected === true);
    all.forEach((s) => s.close());
    back.close();
  });

  it('removes a lobby player after the grace period and passes the host crown on', async () => {
    const { host, guests } = await lobby(3);
    const leaver = host;
    leaver.close();
    await until(() => guests[0].last!.room!.players.find((p) => p.name === 'Host')!.connected === false);
    expect(guests[0].last!.room!.hostId).not.toBe(leaver.last!.myId); // crown moved immediately
    await until(() => guests[0].last!.room!.players.length === 2, 3000); // gone after grace
    guests.forEach((s) => s.close());
  });

  it('skips the turn when the clue giver stays away past the grace period (the 30s rule, scaled)', async () => {
    const { host, all } = await startGame(4, { stages: HINTS_ONLY });
    const giver = giverOf(all);
    const watcher = all.find((s) => s !== giver && s !== host) ?? host;
    giver.close();
    await until(() => watcher.last!.phase === 'reveal', 4000);
    expect(watcher.last!.reveal!.results.every((r) => r.points === 0)).toBe(true);
    all.forEach((s) => s.close());
  });
});

describe('cheat vote', () => {
  beforeAll(() => { target = slowUrl; });
  afterAll(() => { target = url; });

  it('opens after the away timeout (only while guessing is open), needs a majority, and penalises a cheater', async () => {
    const { host, all } = await startGame(4, { rounds: 3, stages: HINTS_ONLY });
    const giver = giverOf(all);
    const [cheat, a, b] = all.filter((s) => s !== giver);
    const cheatId = cheat.last!.myId;

    // While the giver is still choosing there is nothing to cheat with: no vote, however long they stay away.
    cheat.emit('tab:away');
    await wait(400);
    expect(host.last!.room!.cheatVote).toBeFalsy();
    cheat.emit('tab:back');

    await sendHints(giver, [cheat, a, b]);
    // Coming back before the timeout cancels it.
    cheat.emit('tab:away'); await wait(100); cheat.emit('tab:back');
    await wait(300);
    expect(host.last!.room!.cheatVote).toBeFalsy();

    // The clue giver can never be accused.
    giver.emit('tab:away'); await wait(400);
    expect(host.last!.room!.cheatVote).toBeFalsy();

    // Staying away past the timeout opens a vote everyone sees.
    const scoreBefore = host.last!.room!.players.find((p) => p.id === cheatId)!.score;
    cheat.emit('tab:away');
    await until(() => all.every((s) => !!s.last!.room!.cheatVote));
    const v = host.last!.room!.cheatVote!;
    expect(v.accusedId).toBe(cheatId);
    expect(v.voters).toBe(3);
    expect(v.needed).toBe(2);

    cheat.emit('cheat:vote', { id: v.id, yes: false }); // the accused can't vote
    giver.emit('cheat:vote', { id: v.id, yes: true });
    await until(() => giver.last!.room!.cheatVote?.myVote === 'yes');
    a.emit('cheat:vote', { id: v.id, yes: true });
    await until(() => !!host.last!.room!.cheatVote?.verdict);
    expect(host.last!.room!.cheatVote!.verdict).toMatchObject({ guilty: true, yes: 2, no: 0 });
    const me = host.last!.room!.players.find((p) => p.id === cheatId)!;
    expect(me.cheats).toBe(1);
    expect(me.score).toBe(Math.max(0, scoreBefore - 50));

    // One accusation per player per turn.
    cheat.emit('tab:back'); cheat.emit('tab:away');
    await wait(500);
    await until(() => !host.last!.room!.cheatVote, 7000); // verdict banner clears itself
    expect(host.last!.room!.players.find((p) => p.id === cheatId)!.cheats).toBe(1);
    host.emit('game:end');
    all.forEach((s) => s.close());
  }, 30_000);

  it('clears an accused player when the majority says innocent', async () => {
    const { host, all } = await startGame(3, { rounds: 3, stages: HINTS_ONLY });
    const giver = giverOf(all);
    const [x, y] = all.filter((s) => s !== giver);
    await sendHints(giver, [x, y]);
    x.emit('tab:away');
    await until(() => !!y.last!.room!.cheatVote);
    const id = y.last!.room!.cheatVote!.id;
    y.emit('cheat:vote', { id, yes: false });
    giver.emit('cheat:vote', { id, yes: false });
    await until(() => !!host.last!.room!.cheatVote?.verdict);
    expect(host.last!.room!.cheatVote!.verdict!.guilty).toBe(false);
    expect(host.last!.room!.players.find((p) => p.id === x.last!.myId)!.cheats ?? 0).toBe(0);
    host.emit('game:end');
    all.forEach((s) => s.close());
  }, 30_000);
});

describe('leaving mid-game', () => {
  it('lets a player leave, skips a leaving clue giver, and ends when too few remain', async () => {
    const { all } = await startGame(3, { rounds: 3, stages: HINTS_ONLY });
    const giver = giverOf(all);
    giver.emit('room:leave');
    await until(() => giver.last?.phase === 'none');
    const rest = all.filter((s) => s !== giver);
    await until(() => rest.every((s) => s.last!.room!.players.length === 2));
    await until(() => rest.every((s) => s.last!.phase === 'reveal' || (s.last!.phase === 'game' && s.last!.turn!.clueGiverId !== giver.last!.myId)));
    // Leave again → only one player left → game finishes.
    rest[0].emit('room:leave');
    await until(() => rest[1].last!.phase === 'final', 3000);
    expect(rest[1].last!.room!.endedBy).toBe('players');
    all.forEach((s) => s.close());
  });
});

// The GameRoom itself, with the movie source under the test's control.
describe('GameRoom without sockets', () => {
  const cfg = { stageMs: 400, buildMs: 300, revealMs: 200, graceMs: 500 };
  function room(movies: (typeof MOVIES[number])[]) {
    const queue = [...movies];
    const picked: string[] = [];
    const r = new GameRoom('TEST', () => {}, { ...cfg, pickMovie: async () => { const m = queue.shift() ?? null; if (m) picked.push(m.id); return m; } });
    const host = r.addPlayer('Host', avatar(COLORS[0]), 's1');
    const guest = r.addPlayer('Guest', avatar(COLORS[1]), 's2');
    r.setSettings(host.id, settings({ rounds: 5, stages: HINTS_ONLY }));
    r.setReady(host.id, true); r.setReady(guest.id, true);
    expect(r.start(host.id)).toBeNull();
    return { r, host, guest, picked };
  }

  it('ends the game instead of repeating a movie when the supply runs out', async () => {
    const { r } = room([MOVIES[0], MOVIES[1]]); // two movies, five rounds wanted
    await until(() => r.phase === 'game');
    await until(() => r.phase === 'final', 8000); // build cap → guess → reveal, twice
    expect(r.viewFor(r.hostId).room!.endedBy).toBe('movies');
    expect(r.viewFor(r.hostId).room!.history.map((h) => h.title)).toEqual([MOVIES[0].title, MOVIES[1].title]);
    r.dispose();
  });

  it('a skipped movie is gone for good and the replacement comes from the same supply', async () => {
    const { r, picked } = room([MOVIES[2], MOVIES[3], MOVIES[4]]);
    await until(() => r.phase === 'game');
    const giverId = r.viewFor(r.hostId).turn!.clueGiverId;
    expect(r.viewFor(giverId).turn!.secret!.id).toBe(MOVIES[2].id);
    r.skipMovie(giverId);
    await until(() => r.viewFor(giverId).turn!.secret!.id === MOVIES[3].id);
    expect(picked).toEqual([MOVIES[2].id, MOVIES[3].id]);
    expect(r.viewFor(giverId).turn!.skipsLeft).toBe(MAX_SKIPS - 1);
    r.dispose();
  });
});
