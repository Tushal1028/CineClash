import type { Difficulty, Industry } from './types';

export type Level = Exclude<Difficulty, 'all'>;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/**
 * How famous a film is, 0..1, from TMDB's vote count (long-run fame) and popularity (current buzz).
 * Non-Hollywood films collect far fewer votes, so theirs are scaled up to compare fairly.
 */
export function fameScore(votes: number, popularity: number, industry: Industry): number {
  const v = Math.max(0, votes) * (industry === 'hollywood' ? 1 : 5);
  return 0.7 * clamp01(Math.log10(v + 1) / 4.5) + 0.3 * clamp01(Math.log10(Math.max(0, popularity) + 1) / 2.2);
}

export const EASY_FAME = 0.76;
export const MEDIUM_FAME = 0.58;

export function classifyDifficulty(votes: number, popularity: number, industry: Industry): Level {
  const f = fameScore(votes, popularity, industry);
  return f >= EASY_FAME ? 'easy' : f >= MEDIUM_FAME ? 'medium' : 'hard';
}
