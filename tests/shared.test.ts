import { describe, expect, it } from 'vitest';
import { matchGuess, normalize } from '../shared/guess';
import { pointsFor } from '../shared/scoring';
import { MOVIES, matchesFilters, pickMovie } from '../shared/movies';
import { DEFAULT_FILTERS } from '../shared/constants';

describe('matchGuess', () => {
  it('accepts case, punctuation, accents and a missing article', () => {
    expect(matchGuess('the dark knight', 'The Dark Knight')).toBe('correct');
    expect(matchGuess('dark knight', 'The Dark Knight')).toBe('correct');
    expect(matchGuess('AMELIE', 'Amélie')).toBe('correct');
    expect(matchGuess('3 idiots!', '3 Idiots')).toBe('correct');
  });
  it('accepts the part before a subtitle', () => {
    expect(matchGuess('baahubali', 'Baahubali: The Beginning')).toBe('correct');
  });
  it('forgives one typo on longer titles only', () => {
    expect(matchGuess('jurasic park', 'Jurassic Park')).toBe('correct');
    expect(matchGuess('sholey', 'Sholay')).not.toBe('correct');
  });
  it('flags near misses and rejects wrong guesses', () => {
    expect(matchGuess('jurassic world', 'Jurassic Park')).toBe('close');
    expect(matchGuess('Titanic', 'Inception')).toBe('wrong');
    expect(matchGuess('   ', 'Inception')).toBe('wrong');
  });
  it('normalizes', () => expect(normalize('  The  Matrix ')).toBe('matrix'));
});

describe('pointsFor', () => {
  it('pays more in earlier stages and decays with time', () => {
    expect(pointsFor('hints', 30_000)).toBe(130);
    expect(pointsFor('hints', 0)).toBe(100);
    expect(pointsFor('draw', 15_000)).toBe(85);
    expect(pointsFor('story', 30_000)).toBe(70);
    expect(pointsFor('hints', -5000)).toBe(100);
  });
});

describe('movie filters', () => {
  it('respects industry, year, difficulty and genre', () => {
    const f = { ...DEFAULT_FILTERS, industries: ['bollywood' as const], yearPreset: '2001-2010' as const, difficulty: 'easy' as const, genres: [] };
    const hits = MOVIES.filter((m) => matchesFilters(m, f));
    expect(hits.map((m) => m.title)).toEqual(['3 Idiots']);
  });
  it('never repeats a movie and relaxes filters when the pool is empty', () => {
    const used = new Set<string>();
    const strict = { ...DEFAULT_FILTERS, industries: ['regional' as const], genres: ['horror' as const] };
    for (let i = 0; i < MOVIES.length; i++) used.add(pickMovie(strict, used).id);
    expect(used.size).toBe(MOVIES.length);
  });
});

import { hintText } from '../shared/hints';
import type { Movie } from '../shared/types';

describe('hintText', () => {
  const m = { title: 'The Dark Knight Rises', actor: 'Christian Bale Jr', actress: 'Anne Hathaway' } as Movie;
  it('reveals the first N words of the title, up to 3', () => {
    expect(hintText('firstWord', m, 1)).toBe('The');
    expect(hintText('firstWord', m, 2)).toBe('The Dark');
    expect(hintText('firstWord', m, 3)).toBe('The Dark Knight');
  });
  it('never reveals the whole title: shows its letter pattern instead', () => {
    expect(hintText('firstWord', { ...m, title: 'Up' } as Movie, 1)).toBe('U _');
    expect(hintText('firstWord', { ...m, title: 'Kung Fu Panda' } as Movie, 3)).toBe('K _ _ _   F _   P _ _ _ _');
  });
  it('gives 1–3 words of a name or the full name', () => {
    expect(hintText('actor', m, 1)).toBe('Christian');
    expect(hintText('actor', m, 2)).toBe('Christian Bale');
    expect(hintText('actor', m, 'all')).toBe('Christian Bale Jr');
    expect(hintText('actress', m, 3)).toBe('Anne Hathaway');
  });
});
