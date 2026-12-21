'use client';
import { useCountdown } from '@/hooks/useCountdown';

/**
 * Big circular countdown. Reads the server-provided end time, so every client agrees.
 * `totalMs` is the nominal length of the phase (the ring drains against it); a blue ring means the clue giver
 * is still building, a coloured one means guessing is open.
 */
export function RingTimer({ endsAt, totalMs, size = 92, building }: { endsAt: number; totalMs: number; size?: number; building?: boolean }) {
  const left = useCountdown(endsAt);
  const frac = Math.min(1, left / Math.max(1, totalMs / 1000));
  const sw = size < 70 ? 7 : 9;
  const r = size / 2 - sw + 1;
  const circ = 2 * Math.PI * r;
  const urgent = left > 0 && left <= Math.min(8, totalMs / 1000 / 3);
  const color = building ? (urgent ? '#ffb020' : '#5ccaff') : urgent ? '#ff4f4f' : frac <= 0.5 ? '#ffb020' : '#7ddc3c';
  return (
    <div className="relative grid place-items-center rounded-full bg-ink/70" style={{ width: size, height: size, animation: urgent && !building ? 'pulseGlow 1s infinite' : undefined }} role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
      <svg width={size} height={size} className="absolute -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={sw} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - frac)} style={{ transition: 'stroke .3s' }}
        />
      </svg>
      <span className={`font-bold tabular-nums ${size < 70 ? 'text-xl' : 'text-3xl'}`} style={{ color: urgent ? '#ffd0d0' : '#fff' }}>{Math.ceil(left)}</span>
    </div>
  );
}
