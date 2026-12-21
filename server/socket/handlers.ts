import type { Socket } from 'socket.io';
import type { Ack, ClientToServerEvents, ServerToClientEvents, StateMsg } from '../../shared/events';
import type { AvatarConfig } from '../../shared/types';
import type { GameRoom, ServerPlayer } from '../game/GameRoom';
import type { Registry } from '../game/Registry';

type S = Socket<ClientToServerEvents, ServerToClientEvents>;

const NO_STATE: StateMsg = { serverNow: 0, phase: 'none', myId: '', room: null, turn: null, reveal: null };
const fail = (ack: Ack | undefined, error: string) => ack?.({ ok: false, error });
const validAvatar = (a: unknown): a is AvatarConfig => !!a && typeof a === 'object' && typeof (a as AvatarConfig).color === 'string';

/** Wires one socket to the room it belongs to. Every handler re-derives the player from the socket, never from client input. */
export function registerSocket(socket: S, registry: Registry) {
  let room: GameRoom | null = null;
  let me: ServerPlayer | null = null;

  const bind = (r: GameRoom, p: ServerPlayer) => { room = r; me = p; socket.join(r.code); };

  // Reconnect: a token we know restores the seat (score, ready state, clue-giver secrets).
  const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
  const found = token ? registry.findByToken(token) : null;
  if (found) {
    const p = found.room.find(found.playerId)!;
    // Replace any stale socket still attached to this seat.
    if (p.socketId && p.socketId !== socket.id) registry.io.sockets.sockets.get(p.socketId)?.disconnect(true);
    bind(found.room, p);
    found.room.attach(p, socket.id);
  } else {
    socket.emit('state', NO_STATE);
  }

  socket.on('room:create', (payload, ack) => {
    if (room) return fail(ack, 'You are already in a room');
    if (!validAvatar(payload?.avatar)) return fail(ack, 'Invalid avatar');
    const r = registry.create();
    const p = r.addPlayer(payload.name, payload.avatar, socket.id);
    bind(r, p);
    socket.emit('session', { token: p.token, playerId: p.id });
    ack({ ok: true });
    registry.broadcast(r);
  });

  socket.on('room:join', (payload, ack) => {
    if (room) return fail(ack, 'You are already in a room');
    if (!validAvatar(payload?.avatar)) return fail(ack, 'Invalid avatar');
    const r = registry.get(String(payload?.code ?? ''));
    if (!r) return fail(ack, 'No room with that code');
    const err = r.canJoin();
    if (err) return fail(ack, err);
    const p = r.addPlayer(payload.name, payload.avatar, socket.id);
    bind(r, p);
    socket.emit('session', { token: p.token, playerId: p.id });
    ack({ ok: true });
    registry.broadcast(r);
  });

  const leave = () => {
    if (!room || !me) return;
    const r = room;
    r.removePlayer(me.id);
    socket.leave(r.code);
    socket.emit('state', NO_STATE);
    room = null; me = null;
  };
  socket.on('room:leave', leave);

  // Everything below is a no-op unless the socket is seated in a room.
  const guard = <A extends unknown[]>(fn: (r: GameRoom, p: ServerPlayer, ...a: A) => void) => (...a: A) => {
    if (room && me) fn(room, me, ...a);
  };
  socket.on('player:ready', guard((r, p, ready: boolean) => r.setReady(p.id, ready)));
  socket.on('room:filters', guard((r, p, f) => r.setFilters(p.id, f)));
  socket.on('room:settings', guard((r, p, st) => r.setSettings(p.id, st)));
  socket.on('game:start', (ack) => {
    if (!room || !me) return fail(ack, 'Not in a room');
    const err = room.start(me.id);
    if (err) { socket.emit('notice', err); return fail(ack, err); }
    ack?.({ ok: true });
  });
  socket.on('game:again', guard((r, p) => r.playAgain(p.id)));
  socket.on('game:lobby', guard((r, p) => r.backToLobby(p.id)));
  socket.on('game:end', guard((r, p) => r.endGame(p.id)));
  socket.on('tab:away', guard((r, p) => r.tabAway(p.id)));
  socket.on('tab:back', guard((r, p) => r.tabBack(p.id)));
  socket.on('cheat:vote', guard((r, p, v) => r.voteCheat(p.id, v?.id, !!v?.yes)));
  socket.on('guess', guard((r, p, text) => r.guess(p.id, text)));
  socket.on('hint', guard((r, p, h) => r.hint(p.id, h?.field, h?.count ?? null)));
  socket.on('emoji:set', guard((r, p, tray) => r.setEmojis(p.id, tray)));
  socket.on('emoji:bonus', guard((r, p, e) => r.bonusEmoji(p.id, e)));
  socket.on('stage:send', guard((r, p) => r.send(p.id)));
  socket.on('turn:skip', guard((r, p) => r.skipMovie(p.id)));
  socket.on('timer:extend', guard((r, p) => r.extendTimer(p.id)));
  socket.on('emoji:react', guard((r, p, e) => r.emojiReact(p.id, e)));
  socket.on('story', guard((r, p, t) => r.story(p.id, t)));
  socket.on('stroke', guard((r, p, s) => r.stroke(p.id, s)));
  socket.on('stroke:undo', guard((r, p) => r.undoStroke(p.id)));
  socket.on('stroke:clear', guard((r, p) => r.clearStrokes(p.id)));
  socket.on('react', guard((r, p, x) => r.react(p.id, x)));

  socket.on('disconnect', () => {
    // Ignore if this seat has already been taken over by a newer socket.
    if (room && me && me.socketId === socket.id) room.detach(me);
  });
}
