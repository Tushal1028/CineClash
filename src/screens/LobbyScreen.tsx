'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MAX_PLAYERS, MIN_PLAYERS } from '@shared/constants';
import { transport, useGame } from '@/lib/store';
import { LobbyStage } from '@/components/three/Stages';
import { FilterPanel } from '@/components/lobby/FilterPanel';
import { RoomCode } from '@/components/lobby/RoomCode';
import { SettingsPanel } from '@/components/lobby/SettingsPanel';
import { SoundToggle } from '@/components/ui/SoundToggle';
import { BigButton } from '@/components/ui/BigButton';
import { Icon } from '@/components/ui/Icon';

export function LobbyScreen() {
  const room = useGame((s) => s.room);
  const myId = useGame((s) => s.myId);
  const [rulesOpen, setRulesOpen] = useState(false);
  if (!room) return null;

  const me = room.players.find((p) => p.id === myId);
  const isHost = room.hostId === myId;
  const allReady = room.players.every((p) => p.ready);
  const enough = room.players.length >= MIN_PLAYERS;
  const canStart = isHost && allReady && enough;
  const readyCount = room.players.filter((p) => p.ready).length;

  const panel = (
    <div className="glass flex max-h-full flex-col gap-3 overflow-y-auto rounded-[2rem] p-5">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Icon name="sliders" size={22} /> Game settings</h2>
      <SettingsPanel settings={room.settings} editable={isHost} />
      <h2 className="mt-1 flex items-center gap-2 border-t border-white/20 pt-3 text-xl font-bold"><Icon name="clapper" size={22} /> Movie rules</h2>
      <FilterPanel filters={room.filters} editable={isHost} onChange={transport.updateFilters.bind(transport)} />
    </div>
  );

  return (
    <div className="relative flex h-full flex-col lg:flex-row">
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0"><LobbyStage players={room.players} hostId={room.hostId} myId={myId} /></div>
        <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-5">
          <div className="pointer-events-auto flex flex-col items-start gap-2">
            <RoomCode code={room.code} />
            <div className="pill pointer-events-none inline-flex items-center gap-1.5"><Icon name="users" size={14} /> {room.players.length}/{MAX_PLAYERS} players · {readyCount} ready</div>
          </div>
          <div className="pointer-events-auto flex gap-2">
            <SoundToggle />
            <button className="pill inline-flex items-center gap-1 lg:hidden" onClick={() => setRulesOpen(true)}><Icon name="sliders" size={14} /> Rules</button>
            <button className="pill inline-flex items-center gap-1" onClick={() => transport.leaveRoom()}><Icon name="logout" size={14} /> Leave</button>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-3 sm:p-5">
          {!enough && <div className="sticker flex items-center gap-2 px-4 py-1 text-sm font-bold"><Icon name="hourglass" size={16} /> Waiting for friends — need {MIN_PLAYERS - room.players.length} more</div>}
          <div className="flex flex-wrap justify-center gap-3">
            <BigButton tone={me?.ready ? 'ghost' : 'green'} size="lg" icon={me?.ready ? 'no' : 'ok'} onClick={() => transport.setReady(!me?.ready)}>
              {me?.ready ? 'Not ready' : 'I\'m ready'}
            </BigButton>
            {isHost ? (
              <BigButton tone="yellow" size="lg" icon="rocket" disabled={!canStart} onClick={() => transport.startGame()}>Start game</BigButton>
            ) : (
              <div className="sticker flex items-center gap-2 px-5 text-sm font-bold">
                <Icon name="hourglass" size={16} />{allReady && enough ? 'Host is starting…' : 'Waiting for host to start'}
              </div>
            )}
          </div>
          {isHost && !canStart && enough && <div className="text-xs font-bold text-white/90">Everyone must be ready to start</div>}
        </div>
      </div>

      <aside className="hidden w-[380px] shrink-0 p-5 pl-0 lg:block">{panel}</aside>

      <AnimatePresence>
        {rulesOpen && (
          <motion.div className="fixed inset-0 z-30 flex items-end bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setRulesOpen(false)}>
            <motion.div
              className="max-h-[85%] w-full overflow-y-auto p-3" initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} transition={{ type: 'spring', damping: 24 }}
              onClick={(e) => e.stopPropagation()}
            >
              {panel}
              <BigButton tone="pink" className="mt-3 w-full" onClick={() => setRulesOpen(false)}>Done</BigButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
