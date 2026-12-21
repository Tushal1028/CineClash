import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/events';
import { pickMovieForRoom } from '../movies/tmdb';
import { DEFAULT_CONFIG, GameRoom, type RoomConfig } from './GameRoom';

export type IO = Server<ClientToServerEvents, ServerToClientEvents>;

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I/L/O to avoid look-alikes

/** All live rooms + the token → room index used for reconnects. */
export class Registry {
  private rooms = new Map<string, GameRoom>();
  private sweeper: NodeJS.Timeout;

  private cfg: RoomConfig;

  constructor(readonly io: IO, cfg: RoomConfig = DEFAULT_CONFIG) {
    // Real games draw their movies from TMDB (falling back to the built-in set); rooms never repeat a movie.
    this.cfg = { pickMovie: pickMovieForRoom, ...cfg };
    // Delete rooms that have been empty for 2 minutes.
    this.sweeper = setInterval(() => {
      for (const [code, room] of this.rooms) {
        if (room.emptySince && Date.now() - room.emptySince > 120_000) { room.dispose(); this.rooms.delete(code); }
      }
    }, 15_000);
    this.sweeper.unref();
  }

  get(code: string) { return this.rooms.get(code.toUpperCase()); }

  create(): GameRoom {
    let code = '';
    do { code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); } while (this.rooms.has(code));
    const room = new GameRoom(code, (r) => this.broadcast(r), this.cfg);
    this.rooms.set(code, room);
    return room;
  }

  findByToken(token: string): { room: GameRoom; playerId: string } | null {
    for (const room of this.rooms.values()) {
      const p = room.byToken(token);
      if (p) return { room, playerId: p.id };
    }
    return null;
  }

  /** Sends every connected player their own filtered view. */
  broadcast(room: GameRoom) {
    for (const p of room.players) {
      if (p.socketId) this.io.to(p.socketId).emit('state', room.viewFor(p.id));
    }
    for (const n of room.drainNotices()) {
      const p = room.find(n.to);
      if (p?.socketId) this.io.to(p.socketId).emit('notice', n.msg);
    }
  }

  get size() { return this.rooms.size; }

  close() {
    clearInterval(this.sweeper);
    this.rooms.forEach((r) => r.dispose());
    this.rooms.clear();
  }
}
