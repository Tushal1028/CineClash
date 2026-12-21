'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { TEAMS } from '@shared/constants';
import type { Room } from '@shared/types';
import { transport, useGame } from '@/lib/store';
import { PodiumStage } from '@/components/three/Stages';
import { HistoryList } from '@/components/game/HistoryPanel';
import { BigButton } from '@/components/ui/BigButton';
import { Confetti } from '@/components/ui/Confetti';
import { Icon } from '@/components/ui/Icon';
import { SoundToggle } from '@/components/ui/SoundToggle';

const MEDAL = ['#ffd23f', '#d7dde8', '#e0925a'];
const WHY: Record<NonNullable<Room['endedBy']>, string> = {
  host: 'The host stopped the game',
  rounds: 'All rounds played',
  players: 'Not enough players left to continue',
  movies: 'The movie list ran out of fresh films',
};

export function FinalScreen() {
  const room = useGame((s) => s.room);
  const myId = useGame((s) => s.myId);
  const [recap, setRecap] = useState(false);
  if (!room) return null;
  const ranked = [...room.players].sort((a, b) => b.score - a.score);
  const winner = ranked[0];
  const iWon = winner?.id === myId;
  const teamMode = room.settings.mode === 'team';
  const teams = TEAMS.map((t) => ({ ...t, score: room.players.filter((p) => p.team === t.id).reduce((n, p) => n + p.score, 0), members: room.players.filter((p) => p.team === t.id) }));
  const teamWin = teamMode ? (teams[0].score === teams[1].score ? null : teams[0].score > teams[1].score ? teams[0] : teams[1]) : null;
  const myTeam = room.players.find((p) => p.id === myId)?.team;
  const guessed = (id: string) => room.history.filter((h) => h.solvers.some((s) => s.playerId === id)).length;

  return (
    <div className="relative flex h-full flex-col">
      <Confetti count={140} />
      <div className="absolute right-3 top-2 z-20"><SoundToggle /></div>
      <motion.div className="relative z-10 shrink-0 px-3 pt-8 text-center sm:pt-6" initial={{ y: -80, opacity: 0, scale: 0.5 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.6 }}>
        <div className="text-xs font-bold uppercase tracking-[.3em] text-white/90 sm:tracking-[.4em]">{teamMode ? (teamWin ? 'The winning team is' : 'It\'s a tie!') : 'And the winner is'}</div>
        <h1 className="shiny-text flex items-center justify-center gap-2 text-3xl font-bold sm:gap-3 sm:text-7xl" style={{ filter: 'drop-shadow(0 6px 0 rgba(27,17,64,.4))' }}>
          <Icon name="crown" size={34} className="shrink-0 text-yellow-300" /><span className="truncate">{teamMode ? (teamWin?.name ?? 'Blue & Pink') : winner?.name}</span><Icon name="crown" size={34} className="shrink-0 text-yellow-300" />
        </h1>
        <div className="mt-1 text-base font-bold sm:text-lg">
          {teamMode ? (myTeam === teamWin?.id ? 'That\'s your team! Congratulations' : teamWin ? `with ${teamWin.score} points` : `${teams[0].score} points each`) : iWon ? 'That\'s you! Congratulations' : `with ${winner?.score} points`}
        </div>
        {room.endedBy && <div className="text-xs font-semibold text-white/70">{WHY[room.endedBy]}</div>}
      </motion.div>

      <div className="relative min-h-[8.5rem] flex-1" style={{ WebkitMaskImage: 'linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)', maskImage: 'linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)' }}><PodiumStage ranked={ranked} /></div>

      <div className="relative z-10 flex shrink-0 flex-col items-center gap-3 px-3 pb-3 sm:px-6 sm:pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="glass flex max-h-[34dvh] w-full max-w-xl flex-col gap-1.5 overflow-y-auto rounded-3xl p-3 lg:max-h-[40dvh]">
          <div className="flex items-center justify-between px-1 text-[11px] font-bold uppercase tracking-widest text-white/70">
            <span className="inline-flex items-center gap-1.5"><Icon name="trophy" size={13} className="text-yellow-300" />Final scoreboard</span>
            <span className="flex gap-4"><span className="w-12 text-right">Guessed</span><span className="w-14 text-right">Points</span></span>
          </div>
          {teamMode && (
            <div className="grid grid-cols-2 gap-1.5">
              {teams.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-xl px-3 py-1 text-sm font-bold" style={{ background: `${t.color}dd`, border: teamWin?.id === t.id ? '3px solid #fff' : '3px solid transparent' }}>
                  <span className="inline-flex items-center gap-1">{teamWin?.id === t.id && <Icon name="crown" size={13} className="text-yellow-200" />}{t.name}</span><span className="tabular-nums">{t.score}</span>
                </div>
              ))}
            </div>
          )}
          {ranked.map((p, i) => (
            <motion.div
              key={p.id} initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.5 + i * 0.08 }}
              className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold" style={{ background: `${p.avatar.color}cc`, border: p.id === myId ? '2px solid #fff' : '2px solid transparent' }}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-ink" style={{ background: MEDAL[i] ?? 'rgba(255,255,255,.85)' }}>{i + 1}</span>
              {teamMode && p.team !== undefined && <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-white" style={{ background: TEAMS[p.team].color }} />}
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {!!p.cheats && <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold"><Icon name="siren" size={11} />cheater</span>}
              <span className="w-12 shrink-0 text-right tabular-nums text-white/85">{guessed(p.id)}</span>
              <span className="w-14 shrink-0 text-right tabular-nums">{p.score}</span>
            </motion.div>
          ))}
          <button className="pill mt-0.5 inline-flex items-center justify-center gap-1.5 self-center !py-1 text-xs" onClick={() => setRecap((r) => !r)} aria-expanded={recap}>
            <Icon name="history" size={13} />{recap ? 'Hide' : 'Show'} match history ({room.history.length})
          </button>
          {recap && <HistoryList history={room.history} players={room.players} newestFirst={false} />}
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
