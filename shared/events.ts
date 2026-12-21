import type { HintCount } from './hints';
import type { AvatarConfig, Filters, GameSettings, Hints, Reaction, Reveal, Room, Stroke, Turn } from './types';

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
  /** Host only, lobby only: game mode, number of rounds and which stages are on. */
  'room:settings': (settings: GameSettings) => void;
  'game:start': (ack?: Ack) => void;
  'game:again': () => void;
  'game:lobby': () => void;
  'game:end': () => void;
  'tab:away': () => void;
  'tab:back': () => void;
  'cheat:vote': (p: { id: string; yes: boolean }) => void;
  guess: (text: string) => void;
  /**
   * Build phase: the giver picks how many words of a hint to reveal (null removes it). The server keeps this as a private
   * draft and builds the text from the secret; guessers see nothing until `stage:send` (or the build cap) reveals it.
   */
  hint: (p: { field: keyof Hints; count: HintCount | null }) => void;
  /** Build phase of the emoji stage: the whole tray ("|" separates words). The server validates every entry. */
  'emoji:set': (tray: string[]) => void;
  /** The 7th emoji, allowed once the bonus slot has unlocked during guessing. */
  'emoji:bonus': (emoji: string) => void;
  /** Clue giver: end the build phase now ("Send hints" / "Send emojis") and start the guessing timer. */
  'stage:send': () => void;
  /** Clue giver: swap the movie for another one (limited, and only before anybody has solved it). */
  'turn:skip': () => void;
  /** Host: add time to the current phase (limited per turn). */
  'timer:extend': () => void;
  /** A floating emoji reaction, rate-limited. */
  'emoji:react': (emoji: string) => void;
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
