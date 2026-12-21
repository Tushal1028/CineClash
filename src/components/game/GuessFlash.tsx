'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Player, Turn } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

interface Flash { id: string; tone: 'right' | 'wrong' | 'close' | 'other'; title: string; sub?: string }

const TONES = {
  right: { bg: 'linear-gradient(135deg,#34d65a,#12a04a)', icon: 'ok' },
  wrong: { bg: 'linear-gradient(135deg,#ff6b6b,#d62f4b)', icon: 'no' },
  close: { bg: 'linear-gradient(135deg,#ffb020,#ff6a1a)', icon: 'flame' },
  other: { bg: 'linear-gradient(135deg,#7c3aed,#b23aed)', icon: 'party' },
} as const;

/**
 * Big pop-up feedback for every guess result:
 *  - your guess was right / wrong / close
 *  - someone else got it (so the clue giver and the others see it too)
 * It watches the live feed, so it works the same with the mock and the real server.
 */
export function GuessFlash({ turn, players, myId }: { turn: Turn; players: Player[]; myId: string }) {
  const [flash, setFlash] = useState<Flash | null>(null);
  const seen = useRef<string | null>(null);
  const turnKey = useRef(-1);

  useEffect(() => {
    const feed = turn.feed;
    // New turn (or first mount): start from "everything so far already seen".
    if (turnKey.current !== turn.index) {
      turnKey.current = turn.index;
      seen.current = feed.length ? feed[feed.length - 1].id : null;
      return;
    }
    const lastSeen = feed.findIndex((f) => f.id === seen.current);
    const fresh = feed.slice(lastSeen + 1);
    if (!fresh.length) return;
    seen.current = feed[feed.length - 1].id;

    for (const f of fresh) {
      if (f.kind === 'system' || !f.playerId) continue;
      const mine = f.playerId === myId;
      const who = players.find((p) => p.id === f.playerId)?.name ?? 'Someone';
      let next: Flash | null = null;
      if (f.kind === 'correct') {
        const pts = f.text.match(/\+(\d+)/)?.[1];
        const extras = f.tags?.length ? ` · ${f.tags.map((t) => ({ first: 'first!', steal: 'steal!', streak: 'streak!', fewer: 'few emojis', team: 'team' })[t]).join(' ')}` : '';
        next = mine
          ? { id: f.id, tone: 'right', title: f.tags?.includes('steal') ? 'Stolen!' : 'Correct!', sub: pts ? `+${pts} points${extras}` : undefined }
          : { id: f.id, tone: 'other', title: `${who} got it!`, sub: turn.clueGiverId === myId && pts ? `+25 for you as clue giver` : undefined };
      } else if (f.kind === 'close' && mine) {
        next = { id: f.id, tone: 'close', title: 'So close!', sub: 'Almost there — try again' };
      } else if (f.kind === 'guess' && mine) {
        next = { id: f.id, tone: 'wrong', title: 'Wrong guess', sub: `“${f.text}” isn’t it — try again` };
      }
      if (next) setFlash(next);
    }
  }, [turn.feed, turn.index, turn.clueGiverId, players, myId]);

  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), flash.tone === 'right' || flash.tone === 'other' ? 2200 : 1500);
    return () => clearTimeout(id);
  }, [flash]);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-[14%] z-40 flex justify-center px-4 sm:top-[28%]">
      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash.id}
            initial={{ scale: 0.3, opacity: 0, rotate: -6 }}
            animate={
              flash.tone === 'wrong'
                ? { scale: 1, opacity: 1, rotate: 0, x: [0, -14, 14, -10, 10, -5, 0] } // head-shake
                : { scale: [0.3, 1.15, 1], opacity: 1, rotate: 0 }
            }
            exit={{ scale: 0.8, opacity: 0, y: -20 }}
            transition={{ duration: flash.tone === 'wrong' ? 0.45 : 0.5, ease: 'easeOut' }}
            className="max-w-full rounded-[1.6rem] px-5 py-2 text-center shadow-pop sm:rounded-[2rem] sm:px-8 sm:py-4"
            style={{ background: TONES[flash.tone].bg, border: '4px solid #fff', textShadow: '0 3px 0 rgba(0,0,0,.25)' }}
          >
            <div className="mb-1 hidden place-items-center sm:grid"><span className="grid h-14 w-14 place-items-center rounded-full bg-white/25"><Icon name={TONES[flash.tone].icon} size={34} strokeWidth={2.75} /></span></div>
            <div className="flex items-center justify-center gap-2 text-xl font-bold sm:text-4xl"><Icon name={TONES[flash.tone].icon} size={24} strokeWidth={2.75} className="sm:hidden" />{flash.title}</div>
            {flash.sub && <div className="text-xs font-semibold text-white/95 sm:text-lg">{flash.sub}</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
