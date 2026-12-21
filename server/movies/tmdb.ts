import { yearRange } from '../../shared/constants';
import { MOVIES, pickMovie as pickMock } from '../../shared/movies';
import type { Difficulty, Filters, Genre, Industry, Movie } from '../../shared/types';

const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/w500';

// TMDB can't exclude languages, so "international" lists non-English, non-Indian languages explicitly.
const INTERNATIONAL = ['ko', 'ja', 'fr', 'es', 'de', 'it', 'zh', 'cn', 'th', 'sv', 'da', 'ru', 'pt', 'tr', 'pl', 'fa', 'ar'];
// TMDB original-language codes per industry. "international" = a list of non-English, non-Indian languages.
const LANGS: Record<Industry, string[]> = {
  international: INTERNATIONAL,
  hollywood: ['en'],
  bollywood: ['hi'],
  south: ['ta', 'te', 'ml', 'kn'],
  regional: ['bn', 'mr', 'pa', 'gu', 'or', 'as'],
};
const GENRE_IDS: Record<Genre, number> = { action: 28, comedy: 35, romance: 10749, thriller: 53, horror: 27, drama: 18, scifi: 878 };
const GENRE_BY_ID = Object.fromEntries(Object.entries(GENRE_IDS).map(([k, v]) => [v, k as Genre])) as Record<number, Genre>;
// Rough popularity bands by TMDB vote count: famous = easy, cult = hard. Non-Hollywood films get far fewer votes.
const BANDS: Record<'big' | 'small', Record<Exclude<Difficulty, 'all'>, [number, number]>> = {
  big: { easy: [6000, 10_000_000], medium: [1500, 6000], hard: [200, 1500] },
  small: { easy: [800, 10_000_000], medium: [200, 800], hard: [30, 200] },
};

interface TmdbMovie {
  id: number; title: string; release_date?: string; overview?: string; tagline?: string; runtime?: number | null; vote_average?: number;
  poster_path?: string | null; genres?: { id: number }[];
  credits?: { cast?: { name: string; gender: number; order: number }[]; crew?: { name: string; job: string }[] };
}

// Movies served recently across ALL rooms, so a fresh game (or a server restart-free session) doesn't open with the same film.
const RECENT_MAX = 200;
const recent: string[] = [];
const remember = (id: string) => { recent.push(id); if (recent.length > RECENT_MAX) recent.shift(); };
const SORTS = ['popularity.desc', 'vote_count.desc', 'vote_average.desc'];
const MAX_PAGE = 25;

const rand = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

async function get<T>(path: string, params: Record<string, string | number>, key: string): Promise<T> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const headers: Record<string, string> = {};
  // v4 read tokens are long JWTs; v3 keys are 32 hex chars.
  if (key.length > 60) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set('api_key', key);
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return (await res.json()) as T;
}

/** Fetches a random movie matching the room's filters from TMDB. Throws if nothing usable is found. */
async function pickFromTmdb(filters: Filters, used: Set<string>, key: string): Promise<Movie> {
  const industry = rand(filters.industries.length ? filters.industries : (['hollywood'] as Industry[]));
  const [from, to] = yearRange(filters);
  const diff: Exclude<Difficulty, 'all'> = filters.difficulty === 'all' ? rand(['easy', 'medium', 'hard']) : filters.difficulty;
  const [minVotes, maxVotes] = BANDS[industry === 'hollywood' ? 'big' : 'small'][diff];

  const base: Record<string, string | number> = {
    sort_by: rand(SORTS), include_adult: 'false',
    'primary_release_date.gte': `${from}-01-01`, 'primary_release_date.lte': new Date(`${to}-12-31`) > new Date() ? new Date().toISOString().slice(0, 10) : `${to}-12-31`,
    with_original_language: LANGS[industry].join('|'),
  };
  if (filters.genres.length) base.with_genres = filters.genres.map((g) => GENRE_IDS[g]).join('|');

  // Try the requested difficulty band first, then progressively widen so a narrow filter still finds something.
  const tiers: Record<string, string | number>[] = [
    { 'vote_count.gte': minVotes, 'vote_count.lte': maxVotes },
    { 'vote_count.gte': Math.max(10, Math.floor(minVotes / 4)) },
    { 'vote_count.gte': 5 },
  ];
  let candidates: { id: number }[] = [];
  for (const tier of tiers) {
    const params = { ...base, ...tier };
    const first = await get<{ results: { id: number }[]; total_pages: number }>('/discover/movie', { ...params, page: 1 }, key);
    const pages = Math.min(first.total_pages || 1, MAX_PAGE);
    const seen = new Set<number>();
    // Sample random pages (not just the first few) so results differ every game.
    for (let tryNo = 0; tryNo < 3 && !candidates.length; tryNo++) {
      const pageNo = 1 + Math.floor(Math.random() * pages);
      if (seen.has(pageNo)) continue;
      seen.add(pageNo);
      const res = pageNo === 1 ? first : await get<{ results: { id: number }[] }>('/discover/movie', { ...params, page: pageNo }, key);
      candidates = res.results.filter((r) => !used.has(`tmdb:${r.id}`) && !recent.includes(`tmdb:${r.id}`));
    }
    if (candidates.length) break;
  }
  if (!candidates.length) throw new Error('no TMDB candidates');
  const chosen = rand(candidates);
  const detail = await get<TmdbMovie>(`/movie/${chosen.id}`, { append_to_response: 'credits' }, key);

  const cast = detail.credits?.cast ?? [];
  const actor = cast.find((c) => c.gender === 2)?.name;
  const actress = cast.find((c) => c.gender === 1)?.name;
  if (!detail.title || !actor || !actress) throw new Error('incomplete TMDB movie');
  const year = Number((detail.release_date ?? '').slice(0, 4)) || from;
  return {
    id: `tmdb:${detail.id}`, title: detail.title, year, industry, difficulty: diff,
    genres: (detail.genres ?? []).map((g) => GENRE_BY_ID[g.id]).filter(Boolean),
    director: detail.credits?.crew?.find((c) => c.job === 'Director')?.name ?? 'Unknown',
    actor, actress, cast: cast.slice(0, 5).map((c) => c.name),
    overview: detail.overview ?? '', story: detail.overview ?? '', tagline: detail.tagline || '',
    rating: Math.round((detail.vote_average ?? 0) * 10) / 10, runtime: detail.runtime ?? 0,
    colors: ['#7c3aed', '#1b1140'],
    posterUrl: detail.poster_path ? IMG + detail.poster_path : undefined,
  };
}

/** TMDB when TMDB_API_KEY is set (falls back to the built-in sample set on any failure). */
export async function pickMovieForRoom(filters: Filters, used: Set<string>): Promise<Movie> {
  const key = process.env.TMDB_API_KEY?.trim();
  if (key) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try { const m = await pickFromTmdb(filters, used, key); remember(m.id); return m; } catch (e) {
        if (attempt === 2) console.warn('[movies] TMDB failed, using sample set:', (e as Error).message);
      }
    }
  }
  const m = pickMock(filters, new Set([...used, ...recent]));
  remember(m.id);
  return m;
}

export const SAMPLE_COUNT = MOVIES.length;
