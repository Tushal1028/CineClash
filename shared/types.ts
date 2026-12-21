// Types shared by the Next.js client and the Node/Socket.IO server.

export type HairStyle = 'none' | 'tuft' | 'spikes' | 'bob' | 'mohawk' | 'afro';
export type OutfitStyle = 'tee' | 'stripes' | 'overalls';
export type Accessory = 'none' | 'glasses' | 'shades' | 'crown' | 'cap' | 'headphones' | 'bowtie' | 'antenna';
export type Face = 'happy' | 'wink' | 'cool' | 'goofy';
export type Reaction = 'idle' | 'laugh' | 'cheer' | 'think' | 'surprise' | 'wave';

export interface AvatarConfig {
  color: string;
  hair: HairStyle;
  hairColor: string;
  outfit: OutfitStyle;
  outfitColor: string;
  accessory: Accessory;
  face: Face;
}

export interface Player {
  id: string;
  name: string;
  avatar: AvatarConfig;
  ready: boolean;
  score: number;
  connected: boolean;
  reaction?: Reaction;
  /** Times this player was voted a cheater this game. */
  cheats?: number;
}

export type Industry = 'hollywood' | 'bollywood' | 'south' | 'regional' | 'international';
export type YearPreset = 'any' | '1990-2000' | '2001-2010' | '2011-2020' | '2021-present' | 'custom';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'all';
export type Genre = 'action' | 'comedy' | 'romance' | 'thriller' | 'horror' | 'drama' | 'scifi';

export interface Filters {
  industries: Industry[];
  yearPreset: YearPreset;
  yearFrom: number;
  yearTo: number;
  difficulty: Difficulty;
  genres: Genre[]; // empty = any genre
}

export interface Movie {
  id: string;
  title: string;
  year: number;
  industry: Industry;
  genres: Genre[];
  difficulty: Exclude<Difficulty, 'all'>;
  director: string;
  actor: string;
  actress: string;
  cast: string[];
  overview: string;
  story: string; // spoiler-free-ish description used by bot clue givers
  tagline: string;
  rating: number;
  runtime: number;
  colors: [string, string];
  posterUrl?: string;
}

export type Stage = 'hints' | 'draw' | 'story';

export interface Hints {
  firstWord?: string;
  actor?: string;
  actress?: string;
}

/** Points are in a fixed 800x600 logical canvas. */
export interface Stroke {
  id: string;
  color: string;
  size: number;
  points: [number, number][];
}

export interface FeedItem {
  id: string;
  playerId?: string;
  kind: 'guess' | 'correct' | 'close' | 'system';
  text: string;
  /** If set, only this player may see the item (e.g. "so close!" hints). */
  to?: string;
}

export interface CorrectGuess {
  playerId: string;
  stage: Stage;
  points: number;
  atMs: number; // ms since the turn started
}

export interface Turn {
  index: number;
  /** Which lap through the players this is (1-based). The game keeps going until the host ends it. */
  round: number;
  /** Number of players in the rotation. */
  total: number;
  clueGiverId: string;
  stage: Stage;
  stageEndsAt: number;
  hints: Hints;
  story?: string;
  strokes: Stroke[];
  correct: CorrectGuess[];
  feed: FeedItem[];
  /** Only ever present for the clue giver. */
  secret?: Movie;
}

export interface RevealResult {
  playerId: string;
  stage?: Stage;
  points: number;
  atMs?: number;
}

export interface Reveal {
  movie: Movie;
  clueGiverId: string;
  results: RevealResult[];
  nextAt: number;
  isLast: boolean;
}

/** A "did they cheat?" vote opened when a guesser stays out of the tab too long. */
export interface CheatVote {
  id: string;
  accusedId: string;
  endsAt: number;
  voters: number; // eligible voters (everyone except the accused)
  voted: number;
  needed: number; // yes-votes required for a majority
  myVote?: 'yes' | 'no';
  /** Present once the vote is settled; the banner lingers briefly to show it. */
  verdict?: { guilty: boolean; yes: number; no: number };
}

export interface Room {
  code: string;
  hostId: string;
  players: Player[];
  filters: Filters;
  status: 'lobby' | 'playing' | 'finished';
  cheatVote?: CheatVote | null;
}
