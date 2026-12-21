'use client';
import { useState } from 'react';
import type { Reaction, Turn } from '@shared/types';
import { transport } from '@/lib/store';
import { BigButton } from '@/components/ui/BigButton';
import { Icon } from '@/components/ui/Icon';

const REACTIONS: { r: Reaction; icon: string; label: string; color: string }[] = [
  { r: 'laugh', icon: 'laugh', label: 'Laugh', color: '#ffd23f' },
  { r: 'cheer', icon: 'party', label: 'Cheer', color: '#ff7ac0' },
  { r: 'think', icon: 'brain', label: 'Thinking', color: '#b18cff' },
  { r: 'surprise', icon: 'alert', label: 'Surprised', color: '#ff9a4d' },
  { r: 'wave', icon: 'hand', label: 'Wave', color: '#5ccaff' },
];

export function GuessBar({ turn, myId }: { turn: Turn; myId: string }) {
  const [text, setText] = useState('');
  const isGiver = turn.clueGiverId === myId;
  const mine = turn.correct.find((c) => c.playerId === myId);

  const submit = () => {
    if (!text.trim()) return;
    transport.guess(text);
    setText('');
  };

  return (
    <div className="flex items-center gap-2 p-2 sm:p-3">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
        {isGiver ? (
          <div className="glass flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3 text-center font-bold">
            <Icon name="clapper" size={20} className="text-mango" />
            <span>You&apos;re the clue giver</span>
            {turn.secret && <span className="hidden sm:inline">— your movie:</span>}
            {turn.secret && <span className="shiny-text">{turn.secret.title}</span>}
            {turn.secret && <span className="text-white/70">({turn.secret.year})</span>}
          </div>
        ) : mine ? (
          <div className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-green-400 to-emerald-600 px-4 py-3 text-center font-bold shadow-pop">
            <Icon name="ok" size={22} /> You got it! +{mine.points} points — keep it secret until the reveal
          </div>
        ) : (
          <>
            <div className="relative flex-1">
              <Icon name="search" size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" />
              <input
                className="field !rounded-2xl !py-3 !pl-11 text-lg" placeholder="Type your movie guess…" value={text} maxLength={80} autoComplete="off"
                onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()}
              />
            </div>
            <BigButton tone="green" icon="check" onClick={submit} disabled={!text.trim()}>Guess</BigButton>
          </>
        )}
        <div className="hidden gap-1.5 sm:flex">
          {REACTIONS.map((x) => (
            <button
              key={x.r} title={x.label} aria-label={x.label} onClick={() => transport.react(x.r)}
              className="grid h-11 w-11 place-items-center rounded-full bg-white/15 transition hover:-translate-y-1 hover:scale-110 hover:bg-white/30 active:scale-95"
              style={{ color: x.color, border: '2px solid rgba(255,255,255,.25)' }}
            >
              <Icon name={x.icon} size={22} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
