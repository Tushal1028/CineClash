'use client';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { COLOR_HEX, randomAvatar } from '@shared/avatar';
import type { Player } from '@shared/types';
import { transport, useGame } from '@/lib/store';
import { LobbyStage } from '@/components/three/Stages';
import { AvatarCustomizer } from '@/components/lobby/AvatarCustomizer';
import { BigButton } from '@/components/ui/BigButton';
import { Icon } from '@/components/ui/Icon';

export function SetupScreen() {
  const { name, avatar, setupMode, setProfile, setScreen, setNotice } = useGame();
  const [mode, setMode] = useState(setupMode);
  const [roomCode, setRoomCode] = useState('');

  // Preview room: you plus a few friendly bots so you can see the multiplayer vibe.
  const friends = useMemo(() => {
    const used: string[] = [];
    return ['Pixel', 'Mochi', 'Zazu', 'Juno'].map((n, i): Player => {
      const a = randomAvatar([...used, avatar.color]);
      used.push(a.color);
      return { id: `p${i}`, name: n, avatar: a, ready: true, score: 0, connected: true };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const previewPlayers: Player[] = [
    { id: 'me', name: name || 'You', avatar, ready: true, score: 0, connected: true, reaction: 'wave' },
    ...friends.map((f) => (f.avatar.color === avatar.color ? { ...f, avatar: { ...f.avatar, color: COLOR_HEX[(COLOR_HEX.indexOf(avatar.color) + 3) % COLOR_HEX.length] } } : f)),
  ];

  const go = () => {
    const n = name.trim();
    if (!n) return setNotice('Pick a name first');
    if (mode === 'join' && roomCode.trim().length < 4) return setNotice('Room codes have 4 letters');
    if (mode === 'create') transport.createRoom(n, avatar);
    else transport.joinRoom(roomCode.trim(), n, avatar);
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="flex shrink-0 flex-col gap-4 p-4 sm:p-6 lg:w-[460px] lg:overflow-y-auto">
        <button className="pill inline-flex items-center gap-1 self-start" onClick={() => setScreen('home')}><Icon name="arrow" size={14} className="rotate-180" /> Back</button>
        <motion.div className="glass flex flex-col gap-4 rounded-[2rem] p-5" initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-black/20 p-1">
            {(['create', 'join'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={`rounded-xl py-2 font-bold transition ${mode === m ? 'bg-white text-ink shadow-[0_3px_0_rgba(27,17,64,.3)]' : 'text-white/80'}`}>
                <span className="inline-flex items-center justify-center gap-2"><Icon name={m === 'create' ? 'plus' : 'door'} size={18} />{m === 'create' ? 'Create room' : 'Join room'}</span>
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-white/80">Your name</span>
            <input className="field" maxLength={14} placeholder="e.g. Popcorn Pete" value={name} onChange={(e) => setProfile({ name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && go()} />
          </label>
          {mode === 'join' && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-wider text-white/80">Room code</span>
              <input
                className="field text-center text-3xl font-bold uppercase tracking-[.5em]" maxLength={4} placeholder="ABCD" value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && go()}
              />
            </label>
          )}
          <AvatarCustomizer value={avatar} onChange={(a) => setProfile({ avatar: a })} />
          <BigButton tone={mode === 'create' ? 'pink' : 'blue'} size="lg" icon={mode === 'create' ? 'plus' : 'login'} onClick={go}>
            {mode === 'create' ? 'Create room' : 'Join room'}
          </BigButton>
        </motion.div>
      </div>
      <div className="relative min-h-[320px] flex-1">
        <div className="absolute left-0 right-0 top-4 z-10 text-center text-sm font-bold uppercase tracking-widest text-white/90">Your party preview</div>
        <LobbyStage players={previewPlayers} hostId="me" myId="me" mini />
      </div>
    </div>
  );
}
