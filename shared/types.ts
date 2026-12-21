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
  /** Team mode only: 0 or 1. */
  team?: 0 | 1;
  /** Consecutive movies this player has guessed correctly. */
  streak?: number;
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
  /** TMDB popularity and vote count (when known); they drive the difficulty rating. */
  popularity?: number;
  votes?: number;
}

/** `draw` only exists behind the draw game-mode flag; the default stages are hints → emoji → story. */
export type Stage = 'hints' | 'draw' | 'emoji' | 'story';
/** Hints and emoji stages are two-phase: the giver builds in private, then everything is revealed at once. */
export type StagePhase = 'build' | 'guess';
export type GameMode = 'emoji' | 'speed' | 'team' | 'draw';

export interface GameSettings {
  mode: GameMode;
  /** Laps through the players. The game ends after `rounds * players` turns (or when the host stops it). */
  rounds: number;
  /** Which stages are on. `emoji` is the middle stage (Draw It in the draw mode). */
  stages: { hints: boolean; emoji: boolean; story: boolean };
}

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

/** Bonus labels shown next to a correct guess. */
export type ScoreTag = 'first' | 'steal' | 'streak' | 'fewer' | 'team';

export interface FeedItem {
  id: string;
  playerId?: string;
  kind: 'guess' | 'correct' | 'close' | 'system';
  text: string;
  /** If set, only this player may see the item (e.g. "so close!" hints). */
  to?: string;
  /** Bonuses earned by a `correct` item. */
  tags?: ScoreTag[];
}

export interface CorrectGuess {
  playerId: string;
  stage: Stage;
  points: number;
  atMs: number; // ms since the turn started
  tags?: ScoreTag[];
}

/** A floating emoji reaction ("laugh", "fire"…) sent by any player during a turn. */
export interface FlyingReaction {
  id: string;
  playerId: string;
  emoji: string;
  at: number; // server time
}

/** What the clue giver has prepared but not sent yet (only ever visible to them). Hints are stored as word counts. */
export interface Draft {
  hints: Partial<Record<keyof Hints, 1 | 2 | 3 | 'all'>>;
  emojis: string[];
}

export interface Turn {
  index: number;
  /** Which lap through the players this is (1-based). The game keeps going until the host ends it. */
  round: number;
  /** Number of players in the rotation. */
  total: number;
  /** Total number of laps the host chose. */
  rounds: number;
  clueGiverId: string;
  /** The stages this turn runs through, in order. */
  stages: Stage[];
  stage: Stage;
  /** `build`: the giver is preparing (guessers cannot guess yet). `guess`: everything is revealed and the guessing clock runs. */
  phase: StagePhase;
  /** End of the current phase (build cap or guessing timer). */
  stageEndsAt: number;
  /** Nominal length of the current phase, for the countdown ring. */
  phaseMs: number;
  /** Stages that were skipped because the giver sent nothing. */
  skipped: Stage[];
  hints: Hints;
  /** The revealed emoji tray; "|" entries separate words. */
  emojis: string[];
  /** The 7th emoji, which the giver may add once `bonusUnlockAt` has passed. */
  bonusEmoji?: string;
  /** When the bonus emoji slot unlocks (emoji stage, guessing phase). */
  bonusUnlockAt?: number;
  story?: string;
  strokes: Stroke[];
  correct: CorrectGuess[];
  feed: FeedItem[];
  /** While set and in the future, a correct guess "steals" bonus points (someone just guessed wrong). */
  stealUntil?: number;
  skipsLeft: number;
  extendsLeft: number;
  reactions: FlyingReaction[];
  /** Only ever present for the clue giver, during a build phase. */
  draft?: Draft;
  /** Only ever present for the clue giver. */
  secret?: Movie;
}

export interface RevealResult {
  playerId: string;
  stage?: Stage;
  points: number;
  atMs?: number;
  tags?: ScoreTag[];
}

/** One finished movie, for the in-game match history. */
export interface HistoryEntry {
  index: number;
  round: number;
  title: string;
  year: number;
  clueGiverId: string;
  solvers: { playerId: string; stage: Stage; points: number; atMs: number; tags?: ScoreTag[] }[];
  giverPoints: number;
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
  settings: GameSettings;
  /** Finished movies of this game, oldest first. */
  history: HistoryEntry[];
  /** Why the game ended (set once it is finished). */
  endedBy?: 'host' | 'rounds' | 'players' | 'movies';
  cheatVote?: CheatVote | null;
}
