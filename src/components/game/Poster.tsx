'use client';
import type { Genre, Movie } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

const GLYPH: Record<Genre, string> = { action: 'swords', comedy: 'laugh', romance: 'heart', thriller: 'siren', horror: 'ghost', drama: 'drama', scifi: 'rocket' };

/** TMDB poster when available, otherwise a generated poster (gradient + genre glyph + title). */
export function Poster({ movie, className = '' }: { movie: Movie; className?: string }) {
  if (movie.posterUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={movie.posterUrl} alt={`${movie.title} poster`} className={`aspect-[2/3] rounded-2xl object-cover ${className}`} style={{ border: '4px solid rgba(255,255,255,.9)' }} />;
  }
  const glyph = GLYPH[movie.genres[0]] ?? 'film';
  return (
    <div
      className={`relative flex aspect-[2/3] flex-col items-center justify-between overflow-hidden rounded-2xl p-4 text-center ${className}`}
      style={{ background: `linear-gradient(165deg, ${movie.colors[0]}, ${movie.colors[1]})`, border: '4px solid rgba(255,255,255,.9)' }}
    >
      <div className="absolute inset-0 opacity-25" style={{ background: 'radial-gradient(circle at 50% 30%, #fff, transparent 60%)' }} />
      <div className="relative text-xs font-bold uppercase tracking-[.25em] text-white/80">{movie.tagline}</div>
      <div className="relative grid h-28 w-28 place-items-center rounded-full bg-white/15" style={{ boxShadow: 'inset 0 2px 0 rgba(255,255,255,.4), 0 10px 30px rgba(0,0,0,.25)' }}>
        <Icon name={glyph} size={64} strokeWidth={2} />
      </div>
      <div className="relative">
        <div className="text-2xl font-bold leading-tight drop-shadow sm:text-3xl">{movie.title}</div>
        <div className="mt-1 text-sm font-semibold text-white/85">{movie.director}</div>
      </div>
    </div>
  );
}
