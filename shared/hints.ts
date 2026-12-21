import type { Hints, Movie } from './types';

/** How much of a hint to reveal: the first 1–3 words, or ('all') the full name. */
export type HintCount = 1 | 2 | 3 | 'all';
export type HintField = keyof Hints;

/** Title hints go up to 3 words (never the full title); names can be given in full. */
export const HINT_OPTIONS: Record<HintField, HintCount[]> = {
  firstWord: [1, 2, 3],
  actor: [1, 2, 3, 'all'],
  actress: [1, 2, 3, 'all'],
};

export const isHintCount = (v: unknown): v is HintCount => v === 1 || v === 2 || v === 3 || v === 'all';

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/**
 * The text a clue giver reveals for a hint. Used by the server (authoritative) and by the client for the live preview.
 * If a title hint would reveal the whole title, only its letter pattern is shown instead.
 */
export function hintText(field: HintField, movie: Movie, count: HintCount): string {
  if (field === 'firstWord') {
    const w = words(movie.title);
    const n = count === 'all' ? 3 : count;
    if (n >= w.length) {
      // Showing every word would give away the answer: show the shape (first letter of each word + blanks).
      return w.map((word) => word.toUpperCase().split('').map((c, i) => (i === 0 || !/[A-Z0-9]/.test(c) ? c : '_')).join(' ')).join('   ');
    }
    return w.slice(0, n).join(' ').replace(/[:,]+$/, '');
  }
  const name = words(movie[field]);
  return (count === 'all' ? name : name.slice(0, count)).join(' ');
}

/** The giver's un-sent hint choices (how many words per hint). */
export type HintDraft = Partial<Record<HintField, HintCount>>;
