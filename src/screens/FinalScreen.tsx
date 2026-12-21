'use client';
import { motion } from 'framer-motion';
import { transport, useGame } from '@/lib/store';
import { PodiumStage } from '@/components/three/Stages';
import { BigButton } from '@/components/ui/BigButton';
import { Confetti } from '@/components/ui/Confetti';
import { Icon } from '@/components/ui/Icon';

export function FinalScreen() {
  const room = useGame((s) => s.room);
  const myId = useGame((s) => s.myId);
  if (!room) return null;
  const ranked = [...room.players].sort((a, b) => b.score - a.score);
  const winner = ranked[0];
  const iWon = winner?.id === myId;

  return (
    <div className="relative flex h-full flex-col">
      <Confetti count={140} />
      <motion.div className="relative z-10 pt-8 text-center sm:pt-6" initial={{ y: -80, opacity: 0, scale: 0.5 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.6 }}>
        <div className="text-xs font-bold uppercase tracking-[.4em] text-white/90">And the winner is</div>
        <h1 className="shiny-text flex items-center justify-center gap-3 text-4xl font-bold sm:text-7xl" style={{ filter: 'drop-shadow(0 6px 0 rgba(27,17,64,.4))' }}><Icon name="crown" size={40} className="shrink-0 text-yellow-300" /><span className="truncate">{winner?.name}</span><Icon name="crown" size={40} className="shrink-0 text-yellow-300" /></h1>
        <div className="mt-1 text-lg font-bold">{iWon ? 'That\'s you! Congratulations' : `with ${winner?.score} points`}</div>
      </motion.div>

      <div className="relative min-h-0 flex-1" style={{ WebkitMaskImage: 'linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)', maskImage: 'linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)' }}><PodiumStage ranked={ranked} /></div>

      <div className="relative z-10 flex flex-col items-center gap-3 px-3 pb-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div className="glass max-h-40 w-full max-w-md overflow-y-auto rounded-3xl p-3 sm:w-auto sm:min-w-[320px]">
          {ranked.map((p, i) => (
            <motion.div
              key={p.id} initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6 + i * 0.1 }}
              className="mb-1 flex items-center gap-2 rounded-xl px-3 py-1 text-sm font-bold" style={{ background: `${p.avatar.color}cc`, border: p.id === myId ? '2px solid #fff' : '2px solid transparent' }}
            >
              <span className="grid h-6 w-6 place-items-center rounded-full text-xs font-bold text-ink" style={{ background: ['#ffd23f', '#d7dde8', '#e0925a'][i] ?? 'rgba(255,255,255,.85)' }}>{i + 1}</span>
              <span className="flex-1 truncate">{p.name}</span>
              {!!p.cheats && <span className="inline-flex items-center gap-0.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold"><Icon name="siren" size={11} />cheater</span>}
              <span className="tabular-nums">{p.score} pts</span>
            </motion.div>
          ))}
        </div>
        {room.hostId === myId ? (
          <div className="flex flex-wrap justify-center gap-3">
            <BigButton tone="yellow" size="lg" icon="redo" onClick={() => transport.playAgain()}>Play again</BigButton>
            <BigButton tone="blue" size="lg" icon="home" onClick={() => transport.backToLobby()}>Back to lobby</BigButton>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="sticker flex items-center gap-2 px-5 py-3 text-sm font-bold"><Icon name="hourglass" size={16} /> Waiting for the host…</div>
            <BigButton tone="ghost" icon="logout" onClick={() => transport.leaveRoom()}>Leave</BigButton>
          </div>
        )}
      </div>
    </div>
  );
}
