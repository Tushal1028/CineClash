'use client';
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGame } from '@/lib/store';
import { Icon } from './Icon';

export function Toast() {
  const notice = useGame((s) => s.notice);
  const setNotice = useGame((s) => s.setNotice);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 2600);
    return () => clearTimeout(id);
  }, [notice, setNotice]);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-3 sm:bottom-auto sm:top-4">
      <AnimatePresence>
        {notice && (
          <motion.div
            key={notice}
            initial={{ y: -40, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -30, opacity: 0 }}
            className="sticker flex max-w-full items-center gap-2 px-4 py-2 text-sm font-bold shadow-pop sm:px-5 sm:text-base"
          >
            <Icon name="alert" size={18} className="text-bubblegum" />
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
