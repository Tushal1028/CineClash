'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { transport, useGame } from '@/lib/store';
import { BigButton } from '@/components/ui/BigButton';
import { Icon } from '@/components/ui/Icon';
import { SoundToggle } from '@/components/ui/SoundToggle';
import { HistoryButton } from './HistoryPanel';

type Ask = 'leave' | 'end' | null;

/** Sound, match history, Stop game (host only) and Leave. Stop and Leave each ask for a quick confirmation. */
export function GameMenu({ compact }: { compact?: boolean }) {
  const isHost = useGame((s) => s.room?.hostId === s.myId);
  const [ask, setAsk] = useState<Ask>(null);

  return (
    <>
      <div className="flex gap-1.5">
        <SoundToggle />
        <HistoryButton compact={compact} />
        {isHost && (
          <button className="pill inline-flex items-center gap-1 !px-2.5 sm:!px-3.5" onClick={() => setAsk('end')} aria-label="Stop game">
            <Icon name="flag" size={14} /><span className={compact ? 'hidden' : 'hidden sm:inline'}>Stop game</span>
          </button>
        )}
        <button className="pill inline-flex items-center gap-1 !px-2.5 sm:!px-3.5" onClick={() => setAsk('leave')} aria-label="Leave game">
          <Icon name="logout" size={14} /><span className={compact ? 'hidden' : 'hidden sm:inline'}>Leave</span>
        </button>
      </div>

      <AnimatePresence>
        {ask && (
          <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAsk(null)}>
            <motion.div className="glass w-full max-w-sm rounded-[2rem] p-5 text-center" initial={{ scale: 0.85, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-white/20"><Icon name={ask === 'end' ? 'flag' : 'logout'} size={28} /></div>
              <h3 className="mt-2 text-xl font-bold">{ask === 'end' ? 'Stop the game for everyone?' : 'Leave this game?'}</h3>
              <p className="mt-1 text-sm text-white/80">
                {ask === 'end' ? 'The game ends right now and everyone sees the winners podium with the scores so far.' : 'You\'ll lose your seat and score. The game carries on without you.'}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <BigButton tone="ghost" size="sm" onClick={() => setAsk(null)}>Keep playing</BigButton>
                <BigButton tone={ask === 'end' ? 'yellow' : 'pink'} size="sm" icon={ask === 'end' ? 'flag' : 'logout'} onClick={() => { setAsk(null); ask === 'end' ? transport.endGame() : transport.leaveRoom(); }}>
                  {ask === 'end' ? 'Stop game' : 'Leave'}
                </BigButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
