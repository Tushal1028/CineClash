'use client';
import { useMemo } from 'react';

export type BackdropVariant = 'home' | 'lobby' | 'game' | 'reveal' | 'final';

const GRADIENTS: Record<BackdropVariant, string> = {
  home: 'linear-gradient(160deg,#ff7a59 0%,#ff4fa3 30%,#7c3aed 65%,#2a1a8a 100%)',
  lobby: 'linear-gradient(160deg,#2fb7ff 0%,#6a5cff 45%,#b23aed 100%)',
  game: 'linear-gradient(170deg,#3b2aa8 0%,#6a2fd0 50%,#ff4fa3 130%)',
  reveal: 'linear-gradient(160deg,#ffb020 0%,#ff4f7a 45%,#7c3aed 100%)',
  final: 'linear-gradient(160deg,#ffd23f 0%,#ff8a3d 30%,#d9319a 65%,#4a1d96 100%)',
};

const SHAPE_COLORS = ['#ffe135', '#2ee6a8', '#33b8ff', '#ff5fa8', '#ffab2e', '#b18cff'];

/** Animated game-room background: gradient sky, floating candy shapes, spotlight beams and a dotted floor. */
export function Backdrop({ variant = 'home' }: { variant?: BackdropVariant }) {
  const shapes = useMemo(
    () => Array.from({ length: 16 }, (_, i) => ({
      left: (i * 37 + 11) % 100,
      top: (i * 53 + 7) % 90,
      size: 18 + ((i * 29) % 46),
      color: SHAPE_COLORS[i % SHAPE_COLORS.length],
      kind: i % 3,
      dur: 7 + (i % 5) * 2,
      delay: -(i % 7),
      rot: (i * 47) % 90,
    })),
    [],
  );
  return (
    <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" style={{ background: GRADIENTS[variant] }}>
      <div className="absolute -top-1/4 left-1/2 h-[140%] w-[70%] -translate-x-1/2 opacity-30"
        style={{ background: 'conic-gradient(from 160deg at 50% 0%, transparent 0 40deg, rgba(255,255,255,.55) 60deg, transparent 80deg 100deg, rgba(255,255,255,.4) 120deg, transparent 140deg)', filter: 'blur(18px)' }} />
      {shapes.map((s, i) => (
        <span
          key={i}
          className="animate-float absolute opacity-60"
          style={{
            left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, background: s.color,
            borderRadius: s.kind === 0 ? '50%' : s.kind === 1 ? '28%' : '0',
            clipPath: s.kind === 2 ? 'polygon(50% 0, 100% 100%, 0 100%)' : undefined,
            ['--d' as string]: `${s.dur}s`, ['--r' as string]: `${s.rot}deg`, animationDelay: `${s.delay}s`,
            boxShadow: '0 0 30px rgba(255,255,255,.4)',
          } as React.CSSProperties}
        />
      ))}
      <div className="absolute inset-x-0 bottom-0 h-1/2"
        style={{ background: 'radial-gradient(ellipse at 50% 100%, rgba(255,255,255,.28), transparent 65%)' }} />
      <div className="absolute inset-0 opacity-[.12]"
        style={{ backgroundImage: 'radial-gradient(#fff 1.5px, transparent 1.5px)', backgroundSize: '26px 26px' }} />
    </div>
  );
}
