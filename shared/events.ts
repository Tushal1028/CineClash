import type { HintCount } from './hints';
import type { AvatarConfig, Filters, Hints, Reaction, Reveal, Room, Stroke, Turn } from './types';

export type Phase = 'none' | 'lobby' | 'game' | 'reveal' | 'final';

/** Full per-player view of a room. The server builds one per socket, so secrets never leak. */
export interface StateMsg {
  serverNow: number; // lets clients correct for clock skew
  phase: Phase;
  myId: string;
  room: Room | null;
  turn: Turn | null; // `turn.secret` is only present for the clue giver
  reveal: Reveal | null; // only exists once the turn is over
}

export type Ack = (res: { ok: true } | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  'room:create': (p: { name: string; avatar: AvatarConfig }, ack: Ack) => void;
  'room:join': (p: { code: string; name: string; avatar: AvatarConfig }, ack: Ack) => void;
  'room:leave': () => void;
  'player:ready': (ready: boolean) => void;
  'room:filters': (filters: Filters) => void;
  'game:start': (ack?: Ack) => void;
  'game:again': () => void;
  'game:lobby': () => void;
  'game:end': () => void;
  'tab:away': () => void;
  'tab:back': () => void;
  'cheat:vote': (p: { id: string; yes: boolean }) => void;
  guess: (text: string) => void;
  /** The server builds the hint text from the secret; the giver only chooses how many words to reveal. */
  hint: (p: { field: keyof Hints; count: HintCount }) => void;
  story: (text: string) => void;
  stroke: (s: Stroke) => void;
  'stroke:undo': () => void;
  'stroke:clear': () => void;
  react: (r: Reaction) => void;
}

export interface ServerToClientEvents {
  state: (s: StateMsg) => void;
  notice: (msg: string) => void;
  session: (s: { token: string; playerId: string }) => void;
}
