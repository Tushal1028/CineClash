'use client';
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { GENRES, INDUSTRIES, STAGE_LABEL, TEAMS } from '@shared/constants';
import { sfx } from '@/lib/sfx';
import { useGame } from '@/lib/store';
import { useCountdown } from '@/hooks/useCountdown';
import { useViewport } from '@/hooks/useViewport';
import { PlayersStage } from '@/components/three/Stages';
import { Poster } from '@/components/game/Poster';
import { GameMenu } from '@/components/game/GameMenu';
import { Confetti } from '@/components/ui/Confetti';
import { Icon } from '@/components/ui/Icon';

export function RevealScreen() {
  const room = useGame((s) => s.room);
  const reveal = useGame((s) => s.reveal);
  const myId = useGame((s) => s.myId);
  const left = useCountdown(reveal?.nextAt, 250);
  const vp = useViewport();
  const revealKey = reveal?.movie.id;
  useEffect(() => { if (revealKey) sfx.sting(); }, [revealKey]);
  if (!room || !reveal) return null;

  const { movie } = reveal;
  const byId = (id: string) => room.players.find((p) => p.id === id);
  const solvers = reveal.results.filter((r) => r.stage && r.playerId !== reveal.clueGiverId).sort((a, b) => (a.atMs ?? 0) - (b.atMs ?? 0));
  const missed = reveal.results.filter((r) => !r.stage && r.playerId !== reveal.clueGiverId);
  const giverRes = reveal.results.find((r) => r.playerId === reveal.clueGiverId);
  const industry = INDUSTRIES.find((i) => i.id === movie.industry);
  const ranked = [...room.players].sort((a, b) => b.score - a.score);

  return (
    <div className="flex h-full flex-col">
      {solvers.length > 0 && <Confetti count={60 + solvers.length * 10} />}
      <div className="absolute right-3 top-2 z-20 sm:right-5"><GameMenu /></div>
      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-3 pt-12 sm:p-5 md:grid-cols-[260px_1fr] lg:grid-cols-[300px_1fr_260px]">
        <motion.div initial={{ rotateY: 90, scale: 0.6 }} animate={{ rotateY: 0, scale: 1 }} transition={{ type: 'spring', bounce: 0.45, duration: 0.9 }} className="mx-auto w-28 self-start sm:w-40 md:w-full">
          <Poster movie={movie} className="w-full shadow-pop" />
        </motion.div>

        <div className="flex min-w-0 flex-col gap-3">
          <motion.div className="glass rounded-[2rem] p-5" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}>
            <div className="text-xs font-bold uppercase tracking-widest text-white/80">The movie was…</div>
            <h1 className="text-4xl font-bold leading-tight sm:text-6xl" style={{ textShadow: '0 4px 0 rgba(27,17,64,.35), 0 8px 24px rgba(27,17,64,.35)' }}>{movie.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold">
              <span className="pill !cursor-default inline-flex items-center gap-1"><Icon name="calendar" size={13} />{movie.year}</span>
              {movie.runtime > 0 && <span className="pill !cursor-default inline-flex items-center gap-1"><Icon name="clock" size={13} />{movie.runtime} min</span>}
              {movie.rating > 0 && <span className="pill !cursor-default inline-flex items-center gap-1"><Icon name="star" size={13} className="text-yellow-300" />{movie.rating.toFixed(1)}</span>}
              <span className="pill !cursor-default inline-flex items-center gap-1"><Icon name={industry?.icon ?? 'film'} size={13} />{industry?.label}</span>
              {movie.genres.map((g) => { const gi = GENRES.find((x) => x.id === g); return <span key={g} className="pill !cursor-default inline-flex items-center gap-1"><Icon name={gi?.icon ?? 'film'} size={13} />{gi?.label}</span>; })}
            </div>
            <p className="mt-3 text-sm font-medium text-white/90 sm:text-base">{movie.overview}</p>
            <div className="mt-3 grid gap-1 text-sm font-semibold sm:grid-cols-2">
              <div className="flex items-start gap-2"><Icon name="clapper" size={16} className="mt-0.5 text-mango" /><span>Directed by <b>{movie.director}</b></span></div>
              <div className="flex items-start gap-2"><Icon name="star" size={16} className="mt-0.5 text-yellow-300" /><span>Starring <b>{movie.cast.join(', ')}</b></span></div>
            </div>
          </motion.div>

          <motion.div className="glass rounded-[2rem] p-4" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
            <h2 className="mb-2 flex items-center gap-2 text-lg font-bold"><Icon name="target" size={20} className="text-bubblegum" /> Who got it?</h2>
            {solvers.length === 0 && <div className="flex items-center justify-center gap-2 py-2 text-center font-semibold text-white/80"><Icon name="frown" size={18} /> Nobody guessed it this time</div>}
            <div className="flex flex-col gap-1.5">
              {solvers.map((r, i) => {
                const p = byId(r.playerId);
                return (
                  <motion.div
                    key={r.playerId} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.7 + i * 0.18 }}
                    className="flex items-center gap-3 rounded-2xl px-3 py-2" style={{ background: `${p?.avatar.color}d0`, border: `3px solid ${r.playerId === myId ? '#fff' : 'rgba(255,255,255,.35)'}` }}
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full text-sm font-bold text-ink" style={{ background: ['#ffd23f', '#d7dde8', '#e0925a'][i] ?? 'rgba(255,255,255,.85)' }}>{i + 1}</span>
                    <span className="flex-1 truncate font-bold">{p?.name}</span>
                    <span className="hidden shrink-0 flex-wrap justify-end gap-1 sm:flex">{r.tags?.map((t) => <span key={t} className="rounded-full bg-yellow-300/90 px-1.5 text-[10px] font-bold uppercase text-ink">{({ first: 'first', steal: 'steal', streak: 'streak', fewer: 'few emojis', team: 'team' })[t]}</span>)}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-xs font-bold"><Icon name={STAGE_LABEL[r.stage!].icon} size={12} /> <span className="hidden sm:inline">{STAGE_LABEL[r.stage!].title} ·</span> {((r.atMs ?? 0) / 1000).toFixed(1)}s</span>
                    <span className="min-w-[3.5ch] text-right text-lg font-bold">+{r.points}</span>
                  </motion.div>
                );
              })}
              {missed.length > 0 && (
                <div className="flex items-center gap-2 px-1 pt-1 text-sm font-semibold text-white/80"><Icon name="no" size={15} /> Missed it: {missed.map((m) => byId(m.playerId)?.name).join(', ')}</div>
              )}
              {giverRes && giverRes.points > 0 && (
                <div className="flex items-center gap-2 px-1 pt-1 text-sm font-bold"><Icon name="clapper" size={15} className="text-mango" /> {byId(reveal.clueGiverId)?.name} earned <span className="text-yellow-300">+{giverRes.points}</span> as clue giver</div>
              )}
            </div>
          </motion.div>
        </div>

        <aside className="glass hidden self-start rounded-[2rem] p-4 lg:block">
          <h2 className="mb-2 flex items-center gap-2 text-lg font-bold"><Icon name="trophy" size={20} className="text-yellow-300" /> Leaderboard</h2>
          <div className="flex flex-col gap-1.5">
            {ranked.map((p, i) => {
              const gained = reveal.results.find((r) => r.playerId === p.id)?.points ?? 0;
              return (
                <motion.div layout key={p.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-bold" style={{ background: `${p.avatar.color}cc` }}>
                  <span className="w-4 text-center">{i + 1}</span>
                  {room.settings.mode === 'team' && p.team !== undefined && <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-white" style={{ background: TEAMS[p.team].color }} />}
                  <span className="flex-1 truncate">{p.name}</span>
                  {gained > 0 && <span className="text-xs text-yellow-200">+{gained}</span>}
                  <span className="tabular-nums">{p.score}</span>
                </motion.div>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Phones skip the 3D audience here: the results need the room, and the countdown sits in a slim bar instead. */}
      {vp.w >= 768 && vp.h >= 640 ? (
        <div className="relative h-[24%] min-h-[150px] shrink-0">
          <div className="absolute inset-0" style={{ WebkitMaskImage: 'linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)', maskImage: 'linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)' }}><PlayersStage players={room.players} clueGiverId={reveal.clueGiverId} myId={myId} /></div>
          <div className="sticker absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 px-4 py-1.5 text-sm font-bold">
            <Icon name={reveal.isLast ? 'flag' : 'arrow'} size={16} /> {reveal.isLast ? 'Final results in' : 'Next round in'} {Math.ceil(left)}s
          </div>
        </div>
      ) : (
        <div className="flex shrink-0 justify-center px-3 pb-3 pt-1">
          <div className="sticker flex items-center gap-2 px-4 py-1.5 text-sm font-bold"><Icon name={reveal.isLast ? 'flag' : 'arrow'} size={16} /> {reveal.isLast ? 'Final results in' : 'Next round in'} {Math.ceil(left)}s</div>
        </div>
      )}
    </div>
  );
}
