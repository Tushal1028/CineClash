import type { Filters, Industry, Genre, Stage, YearPreset, Difficulty } from './types';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const STAGE_MS = 30_000;
export const REVEAL_MS = 14_000;
export const STAGES: Stage[] = ['hints', 'draw', 'story'];
export const CANVAS_W = 800;
export const CANVAS_H = 600;

export const STAGE_POINTS: Record<Stage, number> = { hints: 100, draw: 70, story: 40 };
export const TIME_BONUS_MAX = 30;
export const GIVER_BONUS = 25;

/** `icon` is a key understood by the UI's <Icon> (shared/ stays free of React). */
export const STAGE_LABEL: Record<Stage, { n: number; title: string; icon: string; cta: string }> = {
  hints: { n: 1, title: 'Word Hints', icon: 'hints', cta: 'Hint it!' },
  draw: { n: 2, title: 'Draw It', icon: 'palette', cta: 'Draw it!' },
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
