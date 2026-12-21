'use client';
import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import type { Player, Turn } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

/** Live guess feed. Correct guesses never show the typed text. */
export function Feed({ turn, players, limit }: { turn: Turn; players: Player[]; limit?: number }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [turn.feed.length]);
  const items = limit ? turn.feed.slice(-limit) : turn.feed;
  return (
    <div className="flex h-full flex-col justify-end gap-1.5 overflow-y-auto">
      {items.map((f) => {
        const p = players.find((x) => x.id === f.playerId);
        const color = p?.avatar.color ?? '#ffffff';
        if (f.kind === 'system') return <div key={f.id} className="px-2 py-0.5 text-center text-xs font-semibold text-white/70"><span className="rounded-full bg-black/20 px-3 py-0.5">{f.text}</span></div>;
        return (
          <motion.div
            key={f.id} initial={{ x: 30, opacity: 0, scale: 0.9 }} animate={{ x: 0, opacity: 1, scale: 1 }}
            className="rounded-2xl px-3 py-1.5 text-sm font-semibold"
            style={{
              background: f.kind === 'correct' ? 'linear-gradient(90deg,#34d65a,#1fa84a)' : f.kind === 'close' ? 'linear-gradient(90deg,#ffb020,#ff7a1a)' : 'rgba(27,17,64,.55)',
              border: `2px solid ${f.kind === 'guess' ? color : 'rgba(255,255,255,.7)'}`,
            }}
          >
            {f.kind === 'guess' && <b style={{ color }}>{p?.name}: </b>}
            {f.kind === 'correct' && <Icon name="ok" size={15} className="mr-1.5 -mt-0.5" />}
            {f.kind === 'close' && <Icon name="flame" size={15} className="mr-1.5 -mt-0.5" />}
            {f.text}
          </motion.div>
        );
      })}
      <div ref={end} />
    </div>
  );
}
