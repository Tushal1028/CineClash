import { useEffect } from 'react';
import { transport } from '@/lib/store';

/**
 * While `active`, tell the server when this tab is hidden/visible. The server owns the 6-second
 * rule and the cheat vote; the client only reports what the browser says.
 */
export function useTabWatch(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const report = () => (document.visibilityState === 'hidden' ? transport.tabAway() : transport.tabBack());
    if (document.visibilityState === 'hidden') transport.tabAway();
    document.addEventListener('visibilitychange', report);
    return () => {
      document.removeEventListener('visibilitychange', report);
      transport.tabBack();
    };
  }, [active]);
}
