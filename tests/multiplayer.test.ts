import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ClientToServerEvents, ServerToClientEvents, StateMsg } from '../shared/events';
import type { AvatarConfig } from '../shared/types';
import { attachGame } from '../server/index';

type C = Socket<ServerToClientEvents, ClientToServerEvents> & { last: StateMsg | null; token: string; notices: string[] };
const avatar = (color: string): AvatarConfig => ({ color, hair: 'tuft', hairColor: '#000', outfit: 'tee', outfitColor: '#fff', accessory: 'none', face: 'happy' });
const COLORS = ['#ff5fa8', '#ffab2e', '#7ddc3c', '#33b8ff', '#9b6bff'];

let http: Server;
let url: string;
let game: ReturnType<typeof attachGame>;

beforeAll(async () => {
  http = createServer();
  // Short timers so a whole game runs in a few seconds.
  game = attachGame(http, { stageMs: 600, revealMs: 500, graceMs: 800, cheatAwayMs: 250, cheatVoteMs: 1500 });
  await new Promise<void>((r) => http.listen(0, r));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
});
afterAll(() => { game.registry.close(); game.io.close(); http.close(); });

function client(token = ''): Promise<C> {
  return new Promise((resolve) => {
    const s = connect(url, { auth: { token }, forceNew: true, reconnection: false }) as C;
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
});

describe('full game', () => {
  it('keeps the answer secret, validates guesses, scores once, and rotates every player through', async () => {
    const { host, all } = await lobby(4);
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    expect((await ack(host, 'game:start')).ok).toBe(true);

    const seenGivers: string[] = [];
    for (let turn = 0; turn < 4; turn++) {
      await until(() => all.every((s) => s.last?.phase === 'game' && s.last.turn!.index === turn));
      const giver = all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
      const guessers = all.filter((s) => s !== giver);
      seenGivers.push(giver.last!.myId);

      // SECRECY: only the clue giver ever holds the movie.
      const title = giver.last!.turn!.secret!.title;
      expect(title).toBeTruthy();
      for (const g of guessers) {
        expect(g.last!.turn!.secret).toBeUndefined();
        expect(JSON.stringify(g.last)).not.toContain(title);
        expect(g.last!.reveal).toBeNull();
      }

      // Giver is not allowed to guess; guessers can't send hints.
      giver.emit('guess', title);
      guessers[0].emit('hint', { field: 'actor', count: 'all' });
      await new Promise((r) => setTimeout(r, 80));
      expect(giver.last!.turn!.correct).toHaveLength(0);
      expect(giver.last!.turn!.hints.actor).toBeUndefined();

      // The giver picks how much to reveal; the server builds the text from the secret.
      const secret = giver.last!.turn!.secret!;
      giver.emit('hint', { field: 'actor', count: 'all' });
      await until(() => giver.last!.turn!.hints.actor === secret.actor);
      giver.emit('hint', { field: 'actress', count: 1 });
      await until(() => giver.last!.turn!.hints.actress === secret.actress.split(' ')[0]);
      giver.emit('hint', { field: 'firstWord', count: 3 }); // never the full title, even if it has <= 3 words
      await until(() => !!giver.last!.turn!.hints.firstWord);
      if (title.split(/\s+/).length <= 3) expect(giver.last!.turn!.hints.firstWord).not.toContain(title);
      giver.emit('hint', { field: 'actor', count: 7 as never }); // invalid counts are ignored
      await new Promise((r) => setTimeout(r, 60));
      expect(giver.last!.turn!.hints.actor).toBe(secret.actor);
      // Wrong guess is public; close guess is private to the guesser.
      guessers[0].emit('guess', 'zzz not a movie');
      await until(() => giver.last!.turn!.feed.some((f) => f.kind === 'guess'));

      // Correct guess + spam of the same answer must only score once.
      const solver = guessers[1];
      const before = giver.last!.room!.players.find((p) => p.id === solver.last!.myId)!.score;
      solver.emit('guess', title);
      await until(() => giver.last!.turn!.correct.length === 1);
      await new Promise((r) => setTimeout(r, 400));
      solver.emit('guess', title);
      solver.emit('guess', title);
      await new Promise((r) => setTimeout(r, 120));
      const after = giver.last!.room!.players.find((p) => p.id === solver.last!.myId)!.score;
      expect(giver.last!.turn!.correct).toHaveLength(1);
      expect(after - before).toBe(giver.last!.turn!.correct[0].points);
      expect(giver.last!.turn!.correct[0].stage).toBe('hints');
      // The correct guess text is never echoed to anyone.
      expect(JSON.stringify(guessers[0].last!.turn!.feed)).not.toContain(`"text":"${title}"`);

      // Turn ends on its own (timers are server-side) and the reveal carries the movie.
      await until(() => all.every((s) => s.last?.phase === 'reveal' || s.last?.phase === 'final'));
      const rev = host.last!.reveal ?? null;
      if (rev) expect(rev.movie.title).toBe(title);
    }

    expect(new Set(seenGivers).size).toBe(4); // everyone gave clues exactly once
    // The game does NOT stop after one lap: round 2 starts with the same rotation until the host ends it.
    await until(() => all.every((s) => s.last?.phase === 'game' && s.last.turn!.index === 4), 8000);
    expect(host.last!.turn!.round).toBe(2);
    expect(host.last!.turn!.clueGiverId).toBe(seenGivers[0]);
    all[1].emit('game:end'); // not the host → ignored
    await new Promise((r) => setTimeout(r, 100));
    expect(host.last!.phase).toBe('game');
    host.emit('game:end');
    await until(() => host.last!.phase === 'final', 3000);
    const scores = host.last!.room!.players.map((p) => p.score);
    expect(Math.max(...scores)).toBeGreaterThan(0);
    // Only the host can restart.
    all[1].emit('game:again');
    await new Promise((r) => setTimeout(r, 100));
    expect(host.last!.phase).toBe('final');
    host.emit('game:lobby');
    await until(() => host.last!.phase === 'lobby');
    expect(host.last!.room!.players.every((p) => p.score === 0 && !p.ready)).toBe(true);
    all.forEach((s) => s.close());
  });
});

describe('two-player game', () => {
  it('works end to end: each player gives clues once and scoring adds up', async () => {
    const { host, all } = await lobby(2);
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    expect((await ack(host, 'game:start')).ok).toBe(true);

    const givers = new Set<string>();
    for (let turn = 0; turn < 2; turn++) {
      await until(() => all.every((s) => s.last?.phase === 'game' && s.last.turn!.index === turn));
      expect(all[0].last!.turn!.total).toBe(2);
      const giver = all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
      const guesser = all.find((s) => s !== giver)!;
      givers.add(giver.last!.myId);
      const title = giver.last!.turn!.secret!.title;
      expect(guesser.last!.turn!.secret).toBeUndefined();

      const before = giver.last!.room!.players.map((p) => p.score);
      guesser.emit('guess', title);
      // The only guesser solved it, so the turn ends early without waiting for the timers.
      await until(() => giver.last!.phase === 'reveal' || giver.last!.phase === 'final', 3000);
      const solved = giver.last!.turn?.correct ?? host.last!.reveal?.results;
      expect(solved).toBeTruthy();
      const players = giver.last!.room!.players;
      const gain = (id: string) => players.find((p) => p.id === id)!.score - before[players.findIndex((p) => p.id === id)];
      expect(gain(guesser.last!.myId)).toBeGreaterThanOrEqual(100); // stage-1 base points
      expect(gain(giver.last!.myId)).toBe(25); // clue giver bonus for one solver
    }
    expect(givers.size).toBe(2);
    await until(() => all.every((s) => s.last?.phase === 'game' && s.last.turn!.index === 2), 5000);
    expect(host.last!.turn!.round).toBe(2); // keeps going past the first lap
    host.emit('game:end');
    await until(() => host.last!.phase === 'final', 3000);
    all.forEach((s) => s.close());
  });
});

describe('drawing', () => {
  it('accepts strokes only from the clue giver during the draw stage and clamps them', async () => {
    const { host, all } = await lobby(4);
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    await ack(host, 'game:start');
    await until(() => all.every((s) => s.last?.phase === 'game'));
    const giver = all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
    const other = all.find((s) => s !== giver)!;
    const stroke = { id: 'a', color: '#ff0000', size: 8, points: [[10, 10], [9999, -50]] as [number, number][] };

    giver.emit('stroke', stroke); // still the hints stage → ignored
    await new Promise((r) => setTimeout(r, 100));
    expect(giver.last!.turn!.strokes).toHaveLength(0);

    await until(() => giver.last!.turn!.stage === 'draw');
    other.emit('stroke', stroke); // not the giver → ignored
    giver.emit('stroke', stroke);
    await until(() => other.last!.turn!.strokes.length === 1);
    expect(other.last!.turn!.strokes[0].points[1]).toEqual([800, 0]); // clamped to the canvas
    giver.emit('stroke:undo');
    await until(() => other.last!.turn!.strokes.length === 0);
    all.forEach((s) => s.close());
  });
});

describe('reconnect', () => {
  it('restores a player (score, seat, secret) via their token, and replaces the old socket', async () => {
    const { host, all } = await lobby(4);
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    await ack(host, 'game:start');
    await until(() => all.every((s) => s.last?.phase === 'game'));
    const giver = all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
    const id = giver.last!.myId;
    const title = giver.last!.turn!.secret!.title;
    const watcher = all.find((s) => s !== giver)!;

    giver.close(); // drop the connection
    await until(() => watcher.last!.room!.players.find((p) => p.id === id)!.connected === false);

    const back = await client(giver.token);
    await until(() => back.last?.myId === id && back.last.phase === 'game');
    expect(back.last!.turn!.secret!.title).toBe(title); // got the secret back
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

  it('skips the turn when the clue giver stays away past the grace period', async () => {
    const { host, all } = await lobby(4);
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    await ack(host, 'game:start');
    await until(() => all.every((s) => s.last?.phase === 'game'));
    const giver = all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
    const watcher = all.find((s) => s !== giver && s !== host) ?? host;
    giver.close();
    await until(() => watcher.last!.phase === 'reveal', 4000);
    all.forEach((s) => s.close());
  });
});

describe('cheat vote', () => {
  it('opens after the away timeout, needs a majority, and penalises a cheater', async () => {
    const { host, all } = await lobby(4);
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    await ack(host, 'game:start');
    await until(() => all.every((s) => s.last?.phase === 'game'));
    const giver = all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
    const [cheat, a, b] = all.filter((s) => s !== giver);
    const cheatId = cheat.last!.myId;

    // Coming back before the timeout cancels it.
    cheat.emit('tab:away'); await new Promise((r) => setTimeout(r, 100)); cheat.emit('tab:back');
    await new Promise((r) => setTimeout(r, 300));
    expect(host.last!.room!.cheatVote).toBeFalsy();

    // The clue giver can never be accused.
    giver.emit('tab:away'); await new Promise((r) => setTimeout(r, 400));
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
    await new Promise((r) => setTimeout(r, 500));
    await until(() => !host.last!.room!.cheatVote, 7000); // verdict banner clears itself
    expect(host.last!.room!.players.find((p) => p.id === cheatId)!.cheats).toBe(1);
    void b;
    all.forEach((s) => s.close());
  });

  it('clears an accused player when the majority says innocent', async () => {
    const { host, all } = await lobby(3);
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    await ack(host, 'game:start');
    await until(() => all.every((s) => s.last?.phase === 'game'));
    const giver = all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
    const [x, y] = all.filter((s) => s !== giver);
    x.emit('tab:away');
    await until(() => !!y.last!.room!.cheatVote);
    const id = y.last!.room!.cheatVote!.id;
    y.emit('cheat:vote', { id, yes: false });
    giver.emit('cheat:vote', { id, yes: false });
    await until(() => !!host.last!.room!.cheatVote?.verdict);
    expect(host.last!.room!.cheatVote!.verdict!.guilty).toBe(false);
    expect(host.last!.room!.players.find((p) => p.id === x.last!.myId)!.cheats ?? 0).toBe(0);
    all.forEach((s) => s.close());
  });
});

describe('leaving mid-game', () => {
  it('lets a player leave, skips a leaving clue giver, and ends when too few remain', async () => {
    const { host, all } = await lobby(3);
    all.forEach((s) => s.emit('player:ready', true));
    await until(() => host.last!.room!.players.every((p) => p.ready));
    await ack(host, 'game:start');
    await until(() => all.every((s) => s.last?.phase === 'game'));
    const giver = all.find((s) => s.last!.myId === s.last!.turn!.clueGiverId)!;
    giver.emit('room:leave');
    await until(() => giver.last?.phase === 'none');
    const rest = all.filter((s) => s !== giver);
    await until(() => rest.every((s) => s.last!.room!.players.length === 2));
    await until(() => rest.every((s) => s.last!.phase === 'reveal' || (s.last!.phase === 'game' && s.last!.turn!.clueGiverId !== giver.last!.myId)));
    // Leave again → only one player left → game finishes.
    rest[0].emit('room:leave');
    await until(() => rest[1].last!.phase === 'final', 3000);
    all.forEach((s) => s.close());
  });
});
