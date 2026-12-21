import { describe, expect, it } from 'vitest';
import { matchGuess, normalize } from '../shared/guess';
import { pointsFor, scoreGuess } from '../shared/scoring';
import { MOVIES, matchesFilters, pickMovie } from '../shared/movies';
import {
  DEFAULT_FILTERS, DEFAULT_SETTINGS, EMOJI_MAX, FEWER_EMOJI_BONUS, FIRST_BONUS, MODES, REACTION_EMOJIS, STAGE_POINTS, STEAL_BONUS, STREAK_BONUS, TEAM_BONUS,
  isTwoPhase, resolveStages,
} from '../shared/constants';
import { EMOJI_GROUPS, EMOJI_SEP, emojiCount, isAllowedEmoji, normalizeTray } from '../shared/emoji';
import { classifyDifficulty, fameScore } from '../shared/difficulty';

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
    for (let i = 0; i < MOVIES.length; i++) used.add(pickMovie(strict, used)!.id);
    expect(used.size).toBe(MOVIES.length);
  });
  it('returns null instead of repeating a movie once every one has been used', () => {
    const used = new Set(MOVIES.map((m) => m.id));
    expect(pickMovie(DEFAULT_FILTERS, used)).toBeNull();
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

describe('scoreGuess', () => {
  const base = { stage: 'emoji' as const, msLeft: 0, guessMs: 30_000, emojiCount: EMOJI_MAX, first: false, streak: 1, steal: false };
  it('emoji stage is worth 60 plus the usual time bonus', () => {
    expect(STAGE_POINTS.emoji).toBe(60);
    expect(scoreGuess({ ...base }).points).toBe(60);
    expect(scoreGuess({ ...base, msLeft: 30_000 }).points).toBe(90);
    expect(scoreGuess({ ...base, msLeft: 15_000 }).time).toBe(15);
  });
  it('pays a small bonus for guessing with fewer emojis (and none on other stages)', () => {
    expect(scoreGuess({ ...base, emojiCount: 3 }).bonus.fewer).toBe(3 * FEWER_EMOJI_BONUS);
    expect(scoreGuess({ ...base, emojiCount: EMOJI_MAX + 1 }).bonus.fewer).toBeUndefined(); // the bonus 7th emoji never goes negative
    expect(scoreGuess({ ...base, stage: 'hints', emojiCount: 1 }).bonus.fewer).toBeUndefined();
  });
  it('adds first-guess, streak and steal bonuses, and tags them', () => {
    const r = scoreGuess({ ...base, first: true, steal: true, streak: 3 });
    expect(r.bonus).toMatchObject({ first: FIRST_BONUS, steal: STEAL_BONUS, streak: STREAK_BONUS * 2 });
    expect(r.tags.sort()).toEqual(['first', 'steal', 'streak']);
    expect(r.points).toBe(60 + FIRST_BONUS + STEAL_BONUS + STREAK_BONUS * 2);
  });
  it('streaks start at the second correct movie in a row and are capped', () => {
    expect(scoreGuess({ ...base, streak: 1 }).bonus.streak).toBeUndefined();
    expect(scoreGuess({ ...base, streak: 2 }).bonus.streak).toBe(STREAK_BONUS);
    expect(scoreGuess({ ...base, streak: 50 }).bonus.streak).toBe(STREAK_BONUS * 3);
  });
  it('team bonus only for teammates of the clue giver', () => {
    expect(scoreGuess({ ...base, teammate: true }).bonus.team).toBe(TEAM_BONUS);
    expect(scoreGuess({ ...base }).bonus.team).toBeUndefined();
  });
});

describe('emoji validation', () => {
  it('accepts picture emojis, including skin tones, families and variation selectors', () => {
    for (const e of ['😀', '👍🏽', '👨‍👩‍👧', '❤️', '🕵️', '⭐', '🎬']) expect(isAllowedEmoji(e), e).toBe(true);
  });
  it('refuses letters, numbers, keycaps, flags and letter-like symbols', () => {
    for (const e of ['a', 'Z', '1', '#', '*', '1️⃣', '🇮🇳', '🇺', '🅰️', '🆎', '🔤', '🔢', '🔟', '💯', 'Ⓜ️', 'ℹ️', '🆗', '🈁', '™️', '©️', '😀a', '😀😀', '', ' ', 'hello']) {
      expect(isAllowedEmoji(e), JSON.stringify(e)).toBe(false);
    }
    expect(isAllowedEmoji(42)).toBe(false);
    expect(isAllowedEmoji(null)).toBe(false);
  });
  it('every emoji in the picker is allowed', () => {
    const bad = EMOJI_GROUPS.flatMap((g) => g.emojis.filter((e) => !isAllowedEmoji(e)));
    expect(bad).toEqual([]);
    expect(REACTION_EMOJIS.every((e) => typeof e === 'string' && e.length > 0)).toBe(true);
  });
  it('normalises a tray: tidies separators and enforces the 6-emoji cap', () => {
    const ok = normalizeTray([EMOJI_SEP, '🦁', EMOJI_SEP, EMOJI_SEP, '👑', EMOJI_SEP]);
    expect(ok).toEqual({ ok: true, tray: ['🦁', EMOJI_SEP, '👑'] });
    expect(normalizeTray(Array(6).fill('😀')).ok).toBe(true);
    expect(normalizeTray(Array(7).fill('😀')).ok).toBe(false);
    expect(normalizeTray(['🦁', EMOJI_SEP, 'x']).ok).toBe(false);
    expect(normalizeTray(['🦁', '1️⃣']).ok).toBe(false);
    expect(normalizeTray('🦁').ok).toBe(false);
    expect(normalizeTray(Array(40).fill(EMOJI_SEP)).ok).toBe(false);
    expect(emojiCount(['🦁', EMOJI_SEP, '👑'])).toBe(2);
  });
});

describe('difficulty from popularity and vote count', () => {
  it('rates blockbusters easy, cult films hard, and is monotonic in both inputs', () => {
    expect(classifyDifficulty(25_000, 60, 'hollywood')).toBe('easy');
    expect(classifyDifficulty(2_500, 20, 'hollywood')).toBe('medium');
    expect(classifyDifficulty(150, 4, 'hollywood')).toBe('hard');
    expect(fameScore(5_000, 10, 'hollywood')).toBeGreaterThan(fameScore(500, 10, 'hollywood'));
    expect(fameScore(500, 80, 'hollywood')).toBeGreaterThan(fameScore(500, 2, 'hollywood'));
  });
  it('compares non-Hollywood films on a fairer scale (they collect fewer votes)', () => {
    expect(fameScore(1_500, 15, 'bollywood')).toBeGreaterThan(fameScore(1_500, 15, 'hollywood'));
    expect(classifyDifficulty(0, 0, 'south')).toBe('hard');
  });
});

describe('stages and modes', () => {
  it('the default game is hints → emoji → story, with no drawing', () => {
    expect(resolveStages(DEFAULT_SETTINGS)).toEqual(['hints', 'emoji', 'story']);
  });
  it('honours the stage toggles and never returns an empty list', () => {
    expect(resolveStages({ ...DEFAULT_SETTINGS, stages: { hints: false, emoji: true, story: false } })).toEqual(['emoji']);
    expect(resolveStages({ ...DEFAULT_SETTINGS, stages: { hints: false, emoji: false, story: false } })).toEqual(['hints']);
  });
  it('keeps the drawing stage behind its flag: the draw mode is not offered and does not resolve to a draw stage', () => {
    expect(MODES.map((m) => m.id)).toEqual(['emoji', 'speed', 'team']);
    expect(resolveStages({ ...DEFAULT_SETTINGS, mode: 'draw' })).not.toContain('draw');
  });
  it('hints and emoji are the two-phase stages', () => {
    expect([isTwoPhase('hints'), isTwoPhase('emoji'), isTwoPhase('story'), isTwoPhase('draw')]).toEqual([true, true, false, false]);
  });
});
