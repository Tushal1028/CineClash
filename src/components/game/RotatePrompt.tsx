'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';

const KEY = 'cineclash:rotate-dismissed';

/** Shown on small portrait screens where the full game layout would be cramped; landscape gets a roomier two-column layout. */
export function RotatePrompt({ show }: { show: boolean }) {
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => { try { setDismissed(sessionStorage.getItem(KEY) === '1'); } catch { setDismissed(false); } }, []);
  const hide = () => { setDismissed(true); try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ } };
  return (
    <AnimatePresence>
      {show && !dismissed && (
        <motion.div
          className="glass fixed inset-x-3 top-2 z-50 flex items-center gap-3 rounded-2xl p-2.5" initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -60, opacity: 0 }}
          role="status"
        >
          <Icon name="phone" size={26} className="shrink-0 -rotate-90 animate-wiggle" />
          <div className="min-w-0 flex-1 text-xs font-bold leading-tight sm:text-sm">Rotate to landscape for a roomier view of the clues and your guess bar.</div>
          <button className="pill shrink-0 !px-3 !py-1 text-xs" onClick={hide}>Keep portrait</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
