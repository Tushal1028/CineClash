'use client';
import { STAGE_MS } from '@shared/constants';
import { useCountdown } from '@/hooks/useCountdown';

/** Big circular countdown. Reads the server-provided end time, so every client agrees. */
export function RingTimer({ endsAt, size = 92 }: { endsAt: number; size?: number }) {
  const left = useCountdown(endsAt);
  const frac = Math.min(1, left / (STAGE_MS / 1000));
  const r = size / 2 - 8;
  const circ = 2 * Math.PI * r;
  const urgent = left <= 8;
  const color = urgent ? '#ff4f4f' : left <= 15 ? '#ffb020' : '#7ddc3c';
  return (
    <div className="relative grid place-items-center rounded-full bg-ink/70" style={{ width: size, height: size, animation: urgent ? 'pulseGlow 1s infinite' : undefined }}>
      <svg width={size} height={size} className="absolute -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={9} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={9} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - frac)} style={{ transition: 'stroke .3s' }}
        />
      </svg>
      <span className="text-3xl font-bold tabular-nums" style={{ color: urgent ? '#ffb3b3' : '#fff' }}>{Math.ceil(left)}</span>
    </div>
  );
}
