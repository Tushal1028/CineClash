import type { Filters, Industry, Genre, Stage, YearPreset, Difficulty, GameMode, GameSettings } from './types';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const STAGE_MS = 30_000;
export const REVEAL_MS = 14_000;
/** The default stage order (the draw stage only runs in the draw game mode). */
export const STAGES: Stage[] = ['hints', 'emoji', 'story'];
export const STAGE_ORDER: Stage[] = ['hints', 'draw', 'emoji', 'story'];
export const CANVAS_W = 800;
export const CANVAS_H = 600;

/** Flag for the legacy drawing stage. Off by default; flip it to let hosts pick the "Draw It" game mode. */
export const DRAW_MODE_ENABLED = false;

/** Build phase: the clue giver prepares hints / emojis in private for at most this long, then they are auto-sent. */
export const BUILD_MS = 25_000;
/** Speed round: every timer is multiplied by this. */
export const SPEED_FACTOR = 0.5;
/** A host may add this much time to the current phase, up to MAX_EXTENDS times per turn. */
export const EXTEND_MS = 15_000;
export const MAX_EXTENDS = 3;
/** The clue giver may skip a movie they don't know (only before anybody has solved it). */
export const MAX_SKIPS = 2;

export const EMOJI_MAX = 6;
/** The 7th (bonus) emoji slot opens this long after guessing starts (scaled with the stage timer). */
export const BONUS_UNLOCK_MS = 15_000;

export const STAGE_POINTS: Record<Stage, number> = { hints: 100, draw: 70, emoji: 60, story: 40 };
export const TIME_BONUS_MAX = 30;
export const GIVER_BONUS = 25;
/** First correct guesser of a movie. */
export const FIRST_BONUS = 20;
/** Per consecutive-correct level above the first (capped at STREAK_MAX_STEPS levels). */
export const STREAK_BONUS = 10;
export const STREAK_MAX_STEPS = 3;
/** Guessing correctly while another player's wrong guess is still "hot". */
export const STEAL_BONUS = 15;
export const STEAL_WINDOW_MS = 4_000;
/** Emoji stage: per unused tray slot (6 minus emojis shown), so a sparser tray pays more. */
export const FEWER_EMOJI_BONUS = 3;
/** Team mode: a correct guess from the clue giver's own team. */
export const TEAM_BONUS = 10;

/** Team battle: two teams, shared score. */
export const TEAMS = [
  { id: 0 as const, name: 'Blue team', short: 'Blue', color: '#2a7bff' },
  { id: 1 as const, name: 'Pink team', short: 'Pink', color: '#ff3f9a' },
];

export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 10;

export const REACTION_EMOJIS = ['😂', '👏', '🔥', '😮', '❤️', '🤔', '🎉', '💀'];
export const REACTION_COOLDOWN_MS = 700;
export const REACTION_LIFE_MS = 4_000;

export const DEFAULT_SETTINGS: GameSettings = { mode: 'emoji', rounds: 3, stages: { hints: true, emoji: true, story: true } };

export const MODES: { id: GameMode; label: string; blurb: string; icon: string }[] = [
  { id: 'emoji', label: 'Emoji It!', blurb: 'Hints, then an emoji tray, then a story.', icon: 'smile' },
  { id: 'speed', label: 'Speed round', blurb: 'Same stages, half the time.', icon: 'zap' },
  { id: 'team', label: 'Team battle', blurb: 'Two teams, shared score.', icon: 'users' },
  ...(DRAW_MODE_ENABLED ? [{ id: 'draw' as const, label: 'Draw It', blurb: 'Hints, a drawing, then a story.', icon: 'palette' }] : []),
];

/** The stages that actually run for these settings (always at least one). */
export function resolveStages(s: GameSettings): Stage[] {
  const middle: Stage = s.mode === 'draw' && DRAW_MODE_ENABLED ? 'draw' : 'emoji';
  const out: Stage[] = [];
  if (s.stages.hints) out.push('hints');
  if (s.stages.emoji) out.push(middle);
  if (s.stages.story) out.push('story');
  return out.length ? out : ['hints'];
}

/** Hints and emoji have a private build phase; story and draw run as a single live phase. */
export const isTwoPhase = (stage: Stage) => stage === 'hints' || stage === 'emoji';

/** `icon` is a key understood by the UI's <Icon> (shared/ stays free of React). */
export const STAGE_LABEL: Record<Stage, { n: number; title: string; icon: string; cta: string }> = {
  hints: { n: 1, title: 'Word Hints', icon: 'hints', cta: 'Hint it!' },
  draw: { n: 2, title: 'Draw It', icon: 'palette', cta: 'Draw it!' },
  emoji: { n: 2, title: 'Emoji It!', icon: 'smile', cta: 'Emoji it!' },
  story: { n: 3, title: 'Story Time', icon: 'book', cta: 'Tell it!' },
};

export const INDUSTRIES: { id: Industry; label: string; icon: string }[] = [
  { id: 'hollywood', label: 'Hollywood', icon: 'star' },
  { id: 'bollywood', label: 'Bollywood', icon: 'music' },
  { id: 'south', label: 'South Indian', icon: 'flame' },
  { id: 'regional', label: 'Other Indian', icon: 'landmark' },
  { id: 'international', label: 'International', icon: 'globe' },
];

export const YEAR_PRESETS: { id: YearPreset; label: string }[] = [
  { id: 'any', label: 'Any year' },
  { id: '1990-2000', label: '1990–2000' },
  { id: '2001-2010', label: '2001–2010' },
  { id: '2011-2020', label: '2011–2020' },
  { id: '2021-present', label: '2021–now' },
  { id: 'custom', label: 'Custom' },
];

export const DIFFICULTIES: { id: Difficulty; label: string; icon: string }[] = [
  { id: 'easy', label: 'Easy', icon: 'smile' },
  { id: 'medium', label: 'Medium', icon: 'gauge' },
  { id: 'hard', label: 'Hard', icon: 'skull' },
  { id: 'all', label: 'All levels', icon: 'dice' },
];

export const GENRES: { id: Genre; label: string; icon: string }[] = [
  { id: 'action', label: 'Action', icon: 'swords' },
  { id: 'comedy', label: 'Comedy', icon: 'laugh' },
  { id: 'romance', label: 'Romance', icon: 'heart' },
  { id: 'thriller', label: 'Thriller', icon: 'siren' },
  { id: 'horror', label: 'Horror', icon: 'ghost' },
  { id: 'drama', label: 'Drama', icon: 'drama' },
  { id: 'scifi', label: 'Sci-fi', icon: 'rocket' },
];

export const DEFAULT_FILTERS: Filters = {
  industries: ['hollywood', 'bollywood'],
  yearPreset: 'any',
  yearFrom: 1990,
  yearTo: new Date().getFullYear(),
  difficulty: 'all',
  genres: [],
};

export function yearRange(f: Filters): [number, number] {
  const now = new Date().getFullYear();
  switch (f.yearPreset) {
    case 'any': return [1900, now];
    case '1990-2000': return [1990, 2000];
    case '2001-2010': return [2001, 2010];
    case '2011-2020': return [2011, 2020];
    case '2021-present': return [2021, now];
    case 'custom': return [Math.min(f.yearFrom, f.yearTo), Math.max(f.yearFrom, f.yearTo)];
  }
}

/** A guesser who leaves the tab for longer than this is flagged for a cheat vote. */
export const CHEAT_AWAY_MS = 6_000;
export const CHEAT_VOTE_MS = 15_000;
export const CHEAT_PENALTY = 50;
