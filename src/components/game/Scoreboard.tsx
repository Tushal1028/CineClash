'use client';
import { motion } from 'framer-motion';
import type { Player, Turn } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

const MEDAL = ['#ffd23f', '#d7dde8', '#e0925a'];

function Status({ p, turn }: { p: Player; turn: Turn }) {
  if (!p.connected) return <Icon name="wifioff" size={14} className="text-white/80" />;
  if (p.id === turn.clueGiverId) return <Icon name="clapper" size={14} className="text-yellow-200" />;
  if (turn.correct.some((c) => c.playerId === p.id)) return <Icon name="ok" size={15} className="text-white" />;
  return <Icon name="chat" size={14} className="text-white/60" />;
}

/** Live leaderboard. Desktop = vertical rail, mobile = horizontal chips. */
export function Scoreboard({ players, turn, myId, horizontal }: { players: Player[]; turn: Turn; myId: string; horizontal?: boolean }) {
  const ranked = [...players].sort((a, b) => b.score - a.score);
  return (
    <div className={horizontal ? 'flex gap-2 overflow-x-auto px-3 pb-1' : 'glass flex w-52 flex-col gap-1.5 overflow-y-auto rounded-3xl p-3'}>
      {!horizontal && (
        <h3 className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-widest text-white/80">
          <Icon name="trophy" size={14} className="text-yellow-300" /> Leaderboard
        </h3>
      )}
      {ranked.map((p, i) => (
        <motion.div
          layout key={p.id} transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className={`flex shrink-0 items-center gap-2 rounded-2xl px-2 py-1.5 ${horizontal ? 'min-w-[130px]' : ''}`}
          style={{ background: `${p.avatar.color}cc`, border: p.id === myId ? '3px solid #fff' : '3px solid rgba(255,255,255,.25)', opacity: p.connected ? 1 : 0.55 }}
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-ink" style={{ background: i < 3 && p.score > 0 ? MEDAL[i] : 'rgba(255,255,255,.85)' }}>
            {i + 1}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-bold" style={{ textShadow: '0 1px 0 rgba(0,0,0,.3)' }}>{p.name}</span>
          {!!p.cheats && <span title={`Declared a cheater ${p.cheats}×`} className="inline-flex items-center gap-0.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold"><Icon name="siren" size={11} />{p.cheats}</span>}
          <Status p={p} turn={turn} />
          <motion.span key={p.score} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="min-w-[2ch] text-right text-sm font-bold tabular-nums">
            {p.score}
          </motion.span>
        </motion.div>
      ))}
    </div>
  );
}
