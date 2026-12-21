'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { STAGE_LABEL } from '@shared/constants';
import type { HistoryEntry, Player, ScoreTag } from '@shared/types';
import { useGame } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

const TAG: Record<ScoreTag, string> = { first: 'first', steal: 'steal', streak: 'streak', fewer: 'few emojis', team: 'team' };

/** The finished movies of this game: title, clue giver, who guessed it in which stage, and the points. */
export function HistoryList({ history, players, newestFirst = true }: { history: HistoryEntry[]; players: Player[]; newestFirst?: boolean }) {
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Player';
  const color = (id: string) => players.find((p) => p.id === id)?.avatar.color ?? '#fff';
  const rows = newestFirst ? [...history].reverse() : history;
  if (!rows.length) return <p className="py-6 text-center text-sm font-semibold text-white/70">No movies finished yet. Past rounds will show up here.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((h) => (
        <li key={h.index} className="rounded-2xl bg-black/25 p-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <div className="min-w-0 truncate text-base font-bold">{h.title} <span className="text-sm font-semibold text-white/70">({h.year})</span></div>
            <div className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-white/60">Round {h.round}</div>
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-white/80">
            <Icon name="clapper" size={12} className="text-mango" />
            <span style={{ color: color(h.clueGiverId) }}>{name(h.clueGiverId)}</span> gave the clues{h.giverPoints > 0 && <span className="text-yellow-200"> · +{h.giverPoints}</span>}
          </div>
          <div className="mt-1.5 flex flex-col gap-1">
            {h.solvers.length === 0 && <div className="flex items-center gap-1.5 text-xs font-semibold text-white/70"><Icon name="frown" size={13} />Nobody guessed it</div>}
            {[...h.solvers].sort((a, b) => a.atMs - b.atMs).map((s) => (
              <div key={s.playerId} className="flex items-center gap-2 text-sm font-bold">
                <span className="h-3 w-3 shrink-0 rounded-full border-2 border-white/70" style={{ background: color(s.playerId) }} />
                <span className="min-w-0 flex-1 truncate">{name(s.playerId)}</span>
                {s.tags?.map((t) => <span key={t} className="hidden rounded-full bg-yellow-300/90 px-1.5 text-[10px] font-bold uppercase text-ink sm:inline">{TAG[t]}</span>)}
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[11px]"><Icon name={STAGE_LABEL[s.stage].icon} size={11} />{STAGE_LABEL[s.stage].title}</span>
                <span className="w-12 shrink-0 text-right tabular-nums text-green-200">+{s.points}</span>
              </div>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** "History" pill that opens the match history as a sheet. */
export function HistoryButton({ label = false, compact = false }: { label?: boolean; compact?: boolean }) {
  const history = useGame((s) => s.room?.history ?? []);
  const players = useGame((s) => s.room?.players ?? []);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="pill relative inline-flex items-center gap-1 !px-2.5 sm:!px-3.5" onClick={() => setOpen(true)} aria-label="Match history">
        <Icon name="history" size={14} />{label && <span>History</span>}{!label && !compact && <span className="hidden sm:inline">History</span>}
        {history.length > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-bubblegum px-1 text-[10px] font-bold">{history.length}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div
              className="glass flex max-h-[85dvh] w-full max-w-lg flex-col gap-2 rounded-[2rem] p-4" initial={{ y: 60, scale: 0.95 }} animate={{ y: 0, scale: 1 }} exit={{ y: 60, opacity: 0 }}
              onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Match history"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-lg font-bold"><Icon name="history" size={20} />Match history</h3>
                <button className="pill" onClick={() => setOpen(false)}>Close</button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto pr-1"><HistoryList history={history} players={players} /></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
