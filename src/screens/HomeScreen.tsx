'use client';
import { motion } from 'framer-motion';
import { useGame } from '@/lib/store';
import { HomeStage } from '@/components/three/Stages';
import { BigButton } from '@/components/ui/BigButton';
import { Logo } from '@/components/ui/Logo';

export function HomeScreen() {
  const setScreen = useGame((s) => s.setScreen);
  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-x-0 bottom-0 h-[62%]"><HomeStage /></div>
      <div className="relative z-10 flex h-[62%] flex-col items-center justify-center gap-6 px-4 sm:gap-8">
        <motion.div initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', bounce: 0.5 }}>
          <Logo />
        </motion.div>
        <motion.div
          className="flex flex-col items-center gap-4" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3, type: 'spring', bounce: 0.6 }}
        >
          <BigButton tone="yellow" size="lg" icon="play" onClick={() => setScreen('setup', 'create')}>Play</BigButton>
          <div className="flex flex-wrap justify-center gap-3">
            <BigButton tone="pink" icon="plus" onClick={() => setScreen('setup', 'create')}>Create Room</BigButton>
            <BigButton tone="blue" icon="door" onClick={() => setScreen('setup', 'join')}>Join Room</BigButton>
          </div>
        </motion.div>
      </div>
      <p className="absolute bottom-3 left-0 right-0 z-10 text-center text-xs font-semibold text-white/80">
        2–10 players  ·  hint it, draw it, tell it  ·  guess the movie
      </p>
    </div>
  );
}
