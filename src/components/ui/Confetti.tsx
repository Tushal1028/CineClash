'use client';
import { useMemo } from 'react';

const COLORS = ['#ffe135', '#ff5fa8', '#33b8ff', '#7ddc3c', '#ffab2e', '#b18cff', '#fff'];

/** Pure-CSS confetti rain. Mount it to fire it. */
export function Confetti({ count = 70 }: { count?: number }) {
  const bits = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      dx: `${(Math.random() - 0.5) * 240}px`,
      delay: Math.random() * 1.8,
      dur: 2.8 + Math.random() * 2.4,
      w: 7 + Math.random() * 8,
      color: COLORS[i % COLORS.length],
      round: Math.random() > 0.6,
    })),
    [count],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className="absolute top-0 block"
          style={{
            left: `${b.left}%`, width: b.w, height: b.w * (b.round ? 1 : 1.8), background: b.color, borderRadius: b.round ? '50%' : 2,
            animation: `confetti ${b.dur}s ${b.delay}s linear both`, ['--dx' as string]: b.dx,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
}
