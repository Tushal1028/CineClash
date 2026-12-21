import { io, type Socket } from 'socket.io-client';
import type { StoreApi } from 'zustand';
import type { ClientToServerEvents, ServerToClientEvents, StateMsg } from '@shared/events';
import type { HintCount } from '@shared/hints';
import type { AvatarConfig, Filters, GameSettings, Hints, Reaction, Stroke } from '@shared/types';
import type { GameStore } from './store';
import type { Transport } from './transport';

const TOKEN_KEY = 'cineclash:token';

/**
 * Where the game server lives. NEXT_PUBLIC_SERVER_URL may say "localhost", which only works on the
 * machine running the server — so when the page was opened via a LAN address (e.g. a friend on the
 * same Wi-Fi), swap in the hostname the page was loaded from.
 */
function serverUrl(): string | undefined {
  const configured = process.env.NEXT_PUBLIC_SERVER_URL;
  if (!configured) return undefined; // same origin (single-process mode)
  try {
    const url = new URL(configured);
    const local = ['localhost', '127.0.0.1', '[::1]'];
    if (local.includes(url.hostname) && !local.includes(window.location.hostname)) url.hostname = window.location.hostname;
    return url.origin;
  } catch {
    return configured;
  }
}

/**
 * Real multiplayer. All game state arrives as a per-player `state` snapshot from the server;
 * this class only forwards intents and mirrors snapshots into the store.
 */
export class SocketTransport implements Transport {
  private socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  private inRoom = false;

  constructor(private store: StoreApi<GameStore>) {
    // Same origin by default; set NEXT_PUBLIC_SERVER_URL when the frontend runs separately from the game server.
    this.socket = io(serverUrl(), {
      // Re-read on every (re)connect so a refresh or dropped connection restores the same seat.
      auth: (cb) => cb({ token: sessionStorage.getItem(TOKEN_KEY) ?? '' }),
      reconnectionDelayMax: 3000,
    });
    this.socket.on('session', ({ token }) => sessionStorage.setItem(TOKEN_KEY, token));
    this.socket.on('state', (msg) => this.apply(msg));
    this.socket.on('notice', (m) => this.store.getState().setNotice(m));
    this.socket.on('disconnect', () => { if (this.inRoom) this.store.getState().setNotice('Connection lost — reconnecting…'); });
    this.socket.on('connect_error', () => this.store.getState().setNotice('Can\'t reach the game server'));
  }

  private apply(msg: StateMsg) {
    const s = this.store.getState();
    if (msg.phase === 'none' || !msg.room) {
      if (this.inRoom) s.setNotice('You left the room');
      this.inRoom = false;
      this.store.setState({ room: null, turn: null, reveal: null, screen: ['lobby', 'game', 'reveal', 'final'].includes(s.screen) ? 'home' : s.screen });
      return;
    }
    this.inRoom = true;
    // Convert server timestamps into this machine's clock so countdowns agree across clients.
    const skew = msg.serverNow - Date.now();
    const turn = msg.turn ? {
      ...msg.turn,
      stageEndsAt: msg.turn.stageEndsAt - skew,
      bonusUnlockAt: msg.turn.bonusUnlockAt === undefined ? undefined : msg.turn.bonusUnlockAt - skew,
      stealUntil: msg.turn.stealUntil === undefined ? undefined : msg.turn.stealUntil - skew,
      reactions: msg.turn.reactions.map((r) => ({ ...r, at: r.at - skew })),
    } : null;
    const reveal = msg.reveal ? { ...msg.reveal, nextAt: msg.reveal.nextAt - skew } : null;
    const screen = msg.phase === 'lobby' ? 'lobby' : msg.phase === 'game' ? 'game' : msg.phase === 'reveal' ? 'reveal' : 'final';
    this.store.setState({ myId: msg.myId, room: msg.room, turn, reveal, screen });
  }

  private ack = (res: { ok: boolean; error?: string }) => { if (!res.ok) this.store.getState().setNotice(res.error ?? 'Something went wrong'); };

  createRoom(name: string, avatar: AvatarConfig) { this.socket.emit('room:create', { name, avatar }, this.ack as never); }
  joinRoom(code: string, name: string, avatar: AvatarConfig) { this.socket.emit('room:join', { code, name, avatar }, this.ack as never); }
  leaveRoom() { this.socket.emit('room:leave'); sessionStorage.removeItem(TOKEN_KEY); }
  setReady(ready: boolean) { this.socket.emit('player:ready', ready); }
  updateFilters(filters: Filters) { this.socket.emit('room:filters', filters); }
  updateSettings(settings: GameSettings) { this.socket.emit('room:settings', settings); }
  startGame() { this.socket.emit('game:start', this.ack as never); }
  guess(text: string) { this.socket.emit('guess', text); }
  setHint(field: keyof Hints, count: HintCount | null) { this.socket.emit('hint', { field, count }); }
  setEmojis(tray: string[]) { this.socket.emit('emoji:set', tray); }
  setBonusEmoji(emoji: string) { this.socket.emit('emoji:bonus', emoji); }
  sendStage() { this.socket.emit('stage:send'); }
  skipMovie() { this.socket.emit('turn:skip'); }
  extendTimer() { this.socket.emit('timer:extend'); }
  sendEmojiReaction(emoji: string) { this.socket.emit('emoji:react', emoji); }
  submitStory(text: string) { this.socket.emit('story', text); }
  addStroke(stroke: Stroke) { this.socket.emit('stroke', stroke); }
  undoStroke() { this.socket.emit('stroke:undo'); }
  clearStrokes() { this.socket.emit('stroke:clear'); }
  react(r: Reaction) { this.socket.emit('react', r); }
  playAgain() { this.socket.emit('game:again'); }
  backToLobby() { this.socket.emit('game:lobby'); }
  endGame() { this.socket.emit('game:end'); }
  tabAway() { this.socket.emit('tab:away'); }
  tabBack() { this.socket.emit('tab:back'); }
  voteCheat(id: string, yes: boolean) { this.socket.emit('cheat:vote', { id, yes }); }
}
