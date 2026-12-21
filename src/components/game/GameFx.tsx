'use client';
import { useEffect, useRef, useState } from 'react';
import { isTwoPhase } from '@shared/constants';
import type { Player, Turn } from '@shared/types';
import { useCountdown } from '@/hooks/useCountdown';
import { useFeedEvents } from '@/hooks/useFeedEvents';
import { sfx } from '@/lib/sfx';
import { Confetti } from '@/components/ui/Confetti';

interface Floating { id: string; emoji: string; left: number; name: string }

/**
 * Everything you hear and the extras you see around a turn:
 *  - wrong guess → a short laugh for everyone (sound only; "close!" guesses stay private and silent)
 *  - correct guess → ding + cheer + fanfare and a confetti burst (the avatar's cheer comes from the server's reaction)
 *  - everything revealed → a pop; the last 5 seconds → ticks
 *  - emoji reactions from any player float up the screen
 */
export function GameFx({ turn, players }: { turn: Turn; players: Player[] }) {
  const [burst, setBurst] = useState<string | null>(null);
  const [floating, setFloating] = useState<Floating[]>([]);
  const lastLaugh = useRef(0);
  const seenReactions = useRef<Set<string> | null>(null);

  useFeedEvents(turn, (f) => {
    if (f.kind === 'guess') {
      // Wrong guesses only: "close" guesses arrive as their own kind, privately, and never laugh.
      const now = Date.now();
      if (now - lastLaugh.current > 500) { lastLaugh.current = now; sfx.laugh(); }
    } else if (f.kind === 'correct') {
      sfx.ding(); sfx.fanfare(); sfx.cheer();
      setBurst(f.id);
    }
  });

  useEffect(() => {
    if (!burst) return;
    const id = setTimeout(() => setBurst(null), 4200);
    return () => clearTimeout(id);
  }, [burst]);

  // Everything appears at once when the clue giver sends.
  const phaseKey = `${turn.index}:${turn.stage}`;
  const prev = useRef({ key: phaseKey, phase: turn.phase });
  useEffect(() => {
    if (prev.current.key === phaseKey && prev.current.phase === 'build' && turn.phase === 'guess' && isTwoPhase(turn.stage)) sfx.pop();
    prev.current = { key: phaseKey, phase: turn.phase };
  }, [phaseKey, turn.phase, turn.stage]);

  // Ticking clock in the last five seconds of any phase.
  const left = useCountdown(turn.stageEndsAt, 200);
  const sec = Math.ceil(left);
  const lastTick = useRef(-1);
  useEffect(() => {
    if (sec > 0 && sec <= 5 && lastTick.current !== sec) { lastTick.current = sec; sfx.tick(sec <= 2); }
    if (sec > 5) lastTick.current = -1;
  }, [sec]);

  // Floating emoji reactions: show each new one once.
  useEffect(() => {
    if (!seenReactions.current) { seenReactions.current = new Set(turn.reactions.map((r) => r.id)); return; }
    const fresh = turn.reactions.filter((r) => !seenReactions.current!.has(r.id));
    if (!fresh.length) return;
    fresh.forEach((r) => seenReactions.current!.add(r.id));
    sfx.blip();
    const items = fresh.map((r): Floating => ({ id: r.id, emoji: r.emoji, left: 8 + Math.random() * 80, name: players.find((p) => p.id === r.playerId)?.name ?? '' }));
    setFloating((f) => [...f, ...items]);
    const ids = new Set(items.map((i) => i.id));
    setTimeout(() => setFloating((f) => f.filter((x) => !ids.has(x.id))), 2400);
  }, [turn.reactions, players]);

  return (
    <>
      {burst && <Confetti key={burst} count={55} />}
      <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
        {floating.map((f) => (
          <div key={f.id} className="absolute bottom-24 flex flex-col items-center" style={{ left: `${f.left}%` }}>
            <span className="emoji-rise">{f.emoji}</span>
            {f.name && <span className="-mt-1 rounded-full bg-black/40 px-1.5 text-[10px] font-bold">{f.name}</span>}
          </div>
        ))}
      </div>
    </>
  );
}
