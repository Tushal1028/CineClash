'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { REACTION_EMOJIS } from '@shared/constants';
import type { Reaction, Turn } from '@shared/types';
import { transport } from '@/lib/store';
import { useCountdown } from '@/hooks/useCountdown';
import { BigButton } from '@/components/ui/BigButton';
import { Icon } from '@/components/ui/Icon';

const REACTIONS: { r: Reaction; icon: string; label: string; color: string }[] = [
  { r: 'laugh', icon: 'laugh', label: 'Laugh', color: '#ffd23f' },
  { r: 'cheer', icon: 'party', label: 'Cheer', color: '#ff7ac0' },
  { r: 'think', icon: 'brain', label: 'Thinking', color: '#b18cff' },
  { r: 'surprise', icon: 'alert', label: 'Surprised', color: '#ff9a4d' },
  { r: 'wave', icon: 'hand', label: 'Wave', color: '#5ccaff' },
];

/** Emoji reactions that float up everyone's screen. The server rate-limits them, so a short local cooldown just keeps the UI honest. */
function EmojiReactions() {
  const [open, setOpen] = useState(false);
  const [cool, setCool] = useState(false);
  const send = (e: string) => {
    if (cool) return;
    transport.sendEmojiReaction(e);
    setCool(true);
    setTimeout(() => setCool(false), 700);
  };
  return (
    <div className="relative">
      <button
        className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-xl transition hover:bg-white/30 active:scale-95" style={{ border: '2px solid rgba(255,255,255,.25)' }}
        onClick={() => setOpen((o) => !o)} aria-label="Send an emoji reaction" aria-expanded={open}
      >
        🎉
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="glass absolute bottom-14 right-0 z-40 grid w-[13.5rem] grid-cols-4 gap-1 rounded-2xl p-2"
            initial={{ opacity: 0, y: 10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}
          >
            {REACTION_EMOJIS.map((e) => (
              <button key={e} className="grid aspect-square place-items-center rounded-xl text-2xl transition hover:scale-110 hover:bg-white/25 active:scale-90 disabled:opacity-50" disabled={cool} onClick={() => send(e)} aria-label={`React ${e}`}>{e}</button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function GuessBar({ turn, myId, compact }: { turn: Turn; myId: string; compact?: boolean }) {
  const [text, setText] = useState('');
  const isGiver = turn.clueGiverId === myId;
  const mine = turn.correct.find((c) => c.playerId === myId);
  const waiting = turn.phase === 'build';
  const stealLeft = useCountdown(turn.stealUntil, 250);
  const canSkip = isGiver && turn.correct.length === 0 && turn.skipsLeft > 0;

  const submit = () => {
    if (!text.trim() || waiting) return;
    transport.guess(text);
    setText('');
  };

  return (
    <div className={`flex shrink-0 flex-col gap-1 ${compact ? 'p-1.5' : 'p-2 sm:p-3'}`}>
      {!isGiver && !mine && !waiting && stealLeft > 0 && (
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mx-auto flex items-center gap-1.5 rounded-full bg-gradient-to-r from-fuchsia-500 to-orange-400 px-3 py-0.5 text-xs font-bold shadow-pop">
          <Icon name="zap" size={13} />Steal window! Guess now for a bonus
        </motion.div>
      )}
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
        {isGiver ? (
          <div className="glass flex min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl px-3 py-2 text-center text-sm font-bold sm:px-4 sm:py-3 sm:text-base">
            <Icon name="clapper" size={20} className="shrink-0 text-mango" />
            <span className="min-w-0 truncate">
              {turn.secret ? <><span className="hidden sm:inline">Your movie: </span><span className="shiny-text">{turn.secret.title}</span> <span className="text-white/70">({turn.secret.year})</span></> : 'You\'re the clue giver'}
            </span>
            {canSkip && (
              <button
                className="pill inline-flex shrink-0 items-center gap-1 !px-2.5 !py-1 text-xs" onClick={() => transport.skipMovie()}
                title="Don't know this movie? Swap it for another one" aria-label={`Skip this movie, ${turn.skipsLeft} left`}
              >
                <Icon name="skip" size={13} />Skip <span className="text-white/70">({turn.skipsLeft})</span>
              </button>
            )}
          </div>
        ) : mine ? (
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 truncate rounded-2xl bg-gradient-to-r from-green-400 to-emerald-600 px-3 py-2 text-center text-sm font-bold shadow-pop sm:px-4 sm:py-3 sm:text-base">
            <Icon name="ok" size={20} className="shrink-0" /><span className="truncate">You got it! +{mine.points}<span className="hidden sm:inline"> — keep it secret until the reveal</span></span>
          </div>
        ) : (
          <>
            <div className="relative min-w-0 flex-1">
              <Icon name={waiting ? 'hourglass' : 'search'} size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" />
              <input
                className="field !rounded-2xl !py-2.5 !pl-11 text-base sm:!py-3 sm:text-lg" disabled={waiting}
                placeholder={waiting ? 'Waiting for the clue giver…' : 'Type your movie guess…'} value={text} maxLength={80} autoComplete="off"
                onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()}
              />
            </div>
            <BigButton tone="green" icon="check" onClick={submit} disabled={!text.trim() || waiting} className="shrink-0 !px-4 sm:!px-6" aria-label="Guess"><span className="hidden sm:inline">Guess</span></BigButton>
          </>
        )}
        <EmojiReactions />
        <div className="hidden gap-1.5 lg:flex">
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
