import { useEffect, useState } from 'react';

/** Seconds (fractional) remaining until `endsAt` (epoch ms). */
export function useCountdown(endsAt: number | undefined, tickMs = 100): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return endsAt ? Math.max(0, (endsAt - now) / 1000) : 0;
}
