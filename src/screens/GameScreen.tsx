'use client';
import { useGame } from '@/lib/store';
import { PlayersStage } from '@/components/three/Stages';
import { Board } from '@/components/game/Board';
import { Feed } from '@/components/game/Feed';
import { GuessFlash } from '@/components/game/GuessFlash';
import { Icon } from '@/components/ui/Icon';
import { GuessBar } from '@/components/game/GuessBar';
import { RingTimer } from '@/components/game/RingTimer';
import { Scoreboard } from '@/components/game/Scoreboard';
import { GameMenu } from '@/components/game/GameMenu';
import { StageSwoosh, StageTrack } from '@/components/game/StageBanner';

export function GameScreen() {
  const room = useGame((s) => s.room);
  const turn = useGame((s) => s.turn);
  const myId = useGame((s) => s.myId);
  if (!room || !turn) return null;

  const drawing = turn.stage === 'draw';
  const compact = typeof window !== 'undefined' && window.innerHeight < 720;
  const giver = room.players.find((p) => p.id === turn.clueGiverId);
  const isGiver = turn.clueGiverId === myId;
  const solvedTag = (p: { id: string }) =>
    turn.correct.some((c) => c.playerId === p.id) ? (
      <div className="flex items-center gap-1 rounded-full bg-green-500 px-2 py-0.5 text-[10px] font-bold" style={{ border: '2px solid #fff' }}><Icon name="check" size={11} strokeWidth={3} /> GOT IT</div>
    ) : null;

  return (
    <div className="relative flex h-full flex-col">
      <StageSwoosh turnKey={turn.index} stage={turn.stage} />
      <GuessFlash turn={turn} players={room.players} myId={myId} />

      <header className="relative flex items-center justify-between gap-2 px-3 pt-2 sm:px-5">
        <div className="glass rounded-2xl px-3 py-1.5 text-xs font-bold sm:text-sm">
          Round {turn.round}
          <div className="flex items-center gap-1 text-[11px] font-medium text-white/85"><Icon name="clapper" size={12} className="text-mango" />{giver?.name}{isGiver ? ' (you)' : ''}</div>
        </div>
        <RingTimer endsAt={turn.stageEndsAt} size={compact ? 64 : 88} />
        <div className="flex flex-col items-end gap-1.5"><GameMenu /><div className="hidden sm:block"><StageTrack stage={turn.stage} /></div></div>
      </header>
      <div className="flex justify-center px-3 pt-1 sm:hidden"><StageTrack stage={turn.stage} /></div>

      <div className="md:hidden pt-1"><Scoreboard players={room.players} turn={turn} myId={myId} horizontal /></div>

      <div className="flex min-h-0 flex-1 gap-3 px-3 pb-1 pt-2 sm:px-5">
        <aside className="hidden shrink-0 md:block"><Scoreboard players={room.players} turn={turn} myId={myId} /></aside>
        <section className="flex min-w-0 flex-1 flex-col gap-1">
          <div className={`min-h-0 ${drawing ? 'flex-[3]' : 'flex-[1.35]'}`}><Board turn={turn} isGiver={isGiver} /></div>
          {/* While drawing, shrink the 3D audience so the canvas gets the room. */}
          <div className={`relative ${drawing ? 'min-h-[120px] flex-1' : 'min-h-[210px] flex-1'}`}>
            <div className="absolute inset-0" style={{ WebkitMaskImage: 'linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)', maskImage: 'linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)' }}><PlayersStage players={room.players} clueGiverId={turn.clueGiverId} myId={myId} tagFor={solvedTag} /></div>
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 md:hidden"><Feed turn={turn} players={room.players} limit={2} /></div>
          </div>
        </section>
        <aside className="hidden w-72 shrink-0 pb-2 md:block">
          <div className="glass h-full rounded-3xl p-3"><Feed turn={turn} players={room.players} /></div>
        </aside>
      </div>

      <GuessBar turn={turn} myId={myId} />
    </div>
  );
}
