'use client';
import { EXTEND_MS } from '@shared/constants';
import { transport, useGame } from '@/lib/store';
import { useViewport } from '@/hooks/useViewport';
import { PlayersStage } from '@/components/three/Stages';
import { Board } from '@/components/game/Board';
import { Feed } from '@/components/game/Feed';
import { GameFx } from '@/components/game/GameFx';
import { GuessFlash } from '@/components/game/GuessFlash';
import { Icon } from '@/components/ui/Icon';
import { GuessBar } from '@/components/game/GuessBar';
import { RingTimer } from '@/components/game/RingTimer';
import { RotatePrompt } from '@/components/game/RotatePrompt';
import { Scoreboard } from '@/components/game/Scoreboard';
import { GameMenu } from '@/components/game/GameMenu';
import { StageSwoosh, StageTrack } from '@/components/game/StageBanner';

const FADE = 'linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)';

export function GameScreen() {
  const room = useGame((s) => s.room);
  const turn = useGame((s) => s.turn);
  const myId = useGame((s) => s.myId);
  const vp = useViewport();
  if (!room || !turn) return null;

  const drawing = turn.stage === 'draw';
  const giver = room.players.find((p) => p.id === turn.clueGiverId);
  const isGiver = turn.clueGiverId === myId;
  const isHost = room.hostId === myId;
  const teamMode = room.settings.mode === 'team';
  const building = turn.phase === 'build';
  const solvedTag = (p: { id: string }) =>
    turn.correct.some((c) => c.playerId === p.id) ? (
      <div className="flex items-center gap-1 rounded-full bg-green-500 px-2 py-0.5 text-[10px] font-bold" style={{ border: '2px solid #fff' }}><Icon name="check" size={11} strokeWidth={3} /> GOT IT</div>
    ) : null;

  const ring = (
    <div className="relative shrink-0">
      <RingTimer endsAt={turn.stageEndsAt} totalMs={turn.phaseMs} size={vp.short || vp.phoneLandscape ? 56 : 88} building={building} />
      {isHost && turn.extendsLeft > 0 && (
        <button
          className="pill absolute -bottom-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap !px-2 !py-0 text-[11px]" onClick={() => transport.extendTimer()}
          aria-label={`Add ${EXTEND_MS / 1000} seconds to the timer, ${turn.extendsLeft} left`} title={`Add ${EXTEND_MS / 1000} seconds (${turn.extendsLeft} left)`}
        >
          <Icon name="addtime" size={11} />+{EXTEND_MS / 1000}s
        </button>
      )}
    </div>
  );

  const info = (
    <div className="glass min-w-0 rounded-2xl px-3 py-1.5 text-xs font-bold sm:text-sm">
      <div className="whitespace-nowrap">Round {turn.round}/{turn.rounds}</div>
      <div className="flex items-center gap-1 truncate text-[11px] font-medium text-white/85"><Icon name="clapper" size={12} className="shrink-0 text-mango" /><span className="truncate">{giver?.name}{isGiver ? ' (you)' : ''}</span></div>
    </div>
  );

  const fx = (
    <>
      <StageSwoosh turnKey={turn.index} stage={turn.stage} phase={turn.phase} position={turn.stages.indexOf(turn.stage) + 1} />
      <GuessFlash turn={turn} players={room.players} myId={myId} />
      <GameFx turn={turn} players={room.players} />
      <RotatePrompt show={vp.tightPortrait} />
    </>
  );

  // Phone held sideways: clue / tray on the left, feed and guess bar on the right.
  if (vp.phoneLandscape) {
    return (
      <div className="relative flex h-full flex-col">
        {fx}
        <header className="flex items-center justify-between gap-2 px-2 pt-1">
          <div className="min-w-0 max-w-[26%]">{info}</div>
          <div className="flex items-center gap-2"><StageTrack turn={turn} compact />{ring}</div>
          <GameMenu compact />
        </header>
        <div className="flex min-h-0 flex-1 gap-2 px-2 pb-1 pt-2">
          <section className="min-w-0 flex-[1.45]"><Board turn={turn} isGiver={isGiver} giverName={giver?.name} compact /></section>
          <aside className="flex min-w-0 flex-1 flex-col gap-1">
            <Scoreboard players={room.players} turn={turn} myId={myId} horizontal teamMode={teamMode} />
            <div className="glass min-h-0 flex-1 rounded-2xl p-2"><Feed turn={turn} players={room.players} /></div>
            <GuessBar turn={turn} myId={myId} compact />
          </aside>
        </div>
      </div>
    );
  }

  // The clue giver gets every pixel while building; the 3D audience also stays away on short phones.
  const showAudience = (vp.w >= 768 || vp.h >= 780) && !(isGiver && building && vp.w < 768);
  return (
    <div className="relative flex h-full flex-col">
      {fx}
      <header className="relative flex items-center justify-between gap-2 px-3 pt-2 sm:px-5">
        <div className="min-w-0 max-w-[36%] sm:max-w-none">{info}</div>
        {ring}
        <div className="flex flex-col items-end gap-1.5"><GameMenu /><div className="hidden sm:block"><StageTrack turn={turn} /></div></div>
      </header>
      <div className="flex justify-center px-3 pt-1.5 sm:hidden"><StageTrack turn={turn} /></div>

      <div className="pt-1 md:hidden"><Scoreboard players={room.players} turn={turn} myId={myId} horizontal teamMode={teamMode} /></div>

      <div className="flex min-h-0 flex-1 gap-3 px-3 pb-1 pt-2 sm:px-5">
        <aside className="hidden shrink-0 md:block"><Scoreboard players={room.players} turn={turn} myId={myId} teamMode={teamMode} /></aside>
        <section className="flex min-w-0 flex-1 flex-col gap-1">
          {/* The clue board always gets first call on the space, so the story / tray is never squeezed out by a guess banner. */}
          <div className={`min-h-[15rem] ${showAudience ? (drawing ? 'flex-[3]' : 'flex-[1.7]') : 'flex-1'}`}><Board turn={turn} isGiver={isGiver} giverName={giver?.name} /></div>
          {showAudience && (
            <div className={`relative min-h-[6rem] ${drawing ? 'flex-1' : 'flex-[0.8] md:min-h-[13rem]'}`}>
              <div className="absolute inset-0" style={{ WebkitMaskImage: FADE, maskImage: FADE }}><PlayersStage players={room.players} clueGiverId={turn.clueGiverId} myId={myId} tagFor={solvedTag} /></div>
            </div>
          )}
        </section>
        <aside className="hidden w-72 shrink-0 pb-2 md:block">
          <div className="glass h-full rounded-3xl p-3"><Feed turn={turn} players={room.players} /></div>
        </aside>
      </div>

      <div className="h-[3.6rem] shrink-0 overflow-hidden px-3 md:hidden"><Feed turn={turn} players={room.players} limit={2} /></div>
      <GuessBar turn={turn} myId={myId} />
    </div>
  );
}
