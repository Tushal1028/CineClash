'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HINT_OPTIONS, hintText, type HintCount } from '@shared/hints';
import type { Hints, Movie, Turn } from '@shared/types';
import { transport } from '@/lib/store';
import { DrawTools, DrawingCanvas } from '@/components/drawing/DrawingCanvas';
import { BigButton } from '@/components/ui/BigButton';
import { Icon, IconBadge } from '@/components/ui/Icon';

const CARDS: { key: keyof Hints; label: string; icon: string; bg: string }[] = [
  { key: 'firstWord', label: 'Movie title', icon: 'type', bg: 'linear-gradient(160deg,#2fb7ff,#2a5bff)' },
  { key: 'actor', label: 'Actor', icon: 'user', bg: 'linear-gradient(160deg,#ff7ac0,#d9319a)' },
  { key: 'actress', label: 'Actress', icon: 'user', bg: 'linear-gradient(160deg,#ffb020,#ff6a1a)' },
];

const STAGE_GLOW = { hints: 'rgba(47,183,255,.55)', draw: 'rgba(255,79,163,.55)', story: 'rgba(255,176,32,.55)' } as const;

const COUNT_LABEL = (c: HintCount) => (c === 'all' ? 'Full' : String(c));

/** Clue-giver editor: pick how many words to reveal, see exactly what players will get, then send. */
function HintPicker({ card, secret }: { card: (typeof CARDS)[number]; secret?: Movie }) {
  const [count, setCount] = useState<HintCount>(1);
  const preview = secret ? hintText(card.key, secret, count) : '';
  const options = HINT_OPTIONS[card.key];
  const unit = card.key === 'firstWord' ? 'words' : 'words of the name';
  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-white/80">How much to reveal</div>
      <div className="flex flex-wrap justify-center gap-1" role="radiogroup" aria-label={`How many ${unit}`}>
        {options.map((o) => (
          <button
            key={String(o)} role="radio" aria-checked={count === o} onClick={() => setCount(o)}
            className={`h-7 min-w-7 rounded-full px-1.5 text-xs font-bold transition sm:h-8 sm:min-w-8 sm:px-2 sm:text-sm ${count === o ? 'bg-white text-ink shadow-[0_3px_0_rgba(27,17,64,.35)]' : 'bg-black/25 text-white hover:bg-black/35'}`}
          >
            {COUNT_LABEL(o)}
          </button>
        ))}
      </div>
      <div className="min-h-[2.2rem] max-w-full break-words rounded-xl bg-black/25 px-1.5 py-1 text-center text-xs font-bold leading-tight sm:px-2 sm:text-base">{preview || '…'}</div>
      <BigButton size="sm" tone="ghost" icon="check" onClick={() => transport.submitHint(card.key, count)}>Send</BigButton>
    </div>
  );
}

function HintCard({ card, value, editable, secret, small }: { card: (typeof CARDS)[number]; value?: string; editable: boolean; secret?: Movie; small?: boolean }) {
  return (
    <motion.div
      layout className={`flex min-w-0 flex-1 flex-col items-center justify-center rounded-3xl text-center ${small ? 'gap-0 px-2 py-1' : 'gap-1 p-3'}`}
      style={{ background: card.bg, border: '3px solid rgba(255,255,255,.8)', boxShadow: '0 6px 0 rgba(27,17,64,.3)' }}
    >
      <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-white/90"><Icon name={card.icon} size={small ? 12 : 14} />{card.label}</div>
      <AnimatePresence mode="wait">
        {value ? (
          <motion.div key="v" initial={{ scale: 0.3, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} className={`max-w-full whitespace-pre-line font-bold leading-tight [overflow-wrap:anywhere] ${small ? 'text-sm sm:text-lg' : value.length > 14 ? 'text-base sm:text-xl' : value.length > 8 ? 'text-lg sm:text-2xl' : 'text-xl sm:text-3xl'}`}>
            {value.replace(/ {3}/g, '\n')}
          </motion.div>
        ) : editable ? (
          <motion.div key="e" className="flex w-full flex-col gap-1.5"><HintPicker card={card} secret={secret} /></motion.div>
        ) : (
          <motion.div key="q" className={`font-bold tracking-widest text-white/60 ${small ? 'text-lg' : 'text-4xl animate-bob'}`}>? ? ?</motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function StoryPanel({ turn, isGiver }: { turn: Turn; isGiver: boolean }) {
  const [text, setText] = useState('');
  return (
    <div className="flex h-full flex-col gap-3">
      {turn.story ? (
        <motion.div
          initial={{ rotate: -3, scale: 0.8, opacity: 0 }} animate={{ rotate: -1, scale: 1, opacity: 1 }}
          className="sticker flex-1 overflow-y-auto p-5 text-lg font-semibold leading-snug sm:p-7 sm:text-2xl"
          style={{ background: 'repeating-linear-gradient(#fffdf6 0 31px,#dbe8ff 31px 32px)' }}
        >
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-ink/50"><Icon name="book" size={14} /> The story so far</div>
          “{turn.story}”
        </motion.div>
      ) : isGiver ? (
        <div className="flex flex-1 flex-col gap-2">
          <p className="text-center text-sm font-bold">Describe a scene or situation — without saying the title!</p>
          <textarea className="field flex-1 resize-none text-lg" maxLength={280} placeholder="Describe a scene, a character, a twist…" value={text} onChange={(e) => setText(e.target.value)} />
          <BigButton tone="yellow" icon="book" disabled={!text.trim()} onClick={() => transport.submitStory(text)}>Share story</BigButton>
        </div>
      ) : (
        <div className="grid flex-1 place-items-center text-center">
          <div className="flex flex-col items-center gap-3"><IconBadge name="pen" size={30} tone="linear-gradient(135deg,#ffd23f,#ff8a1a)" className="animate-bob" /><div className="text-xl font-bold">The clue giver is writing a story…</div></div>
        </div>
      )}
    </div>
  );
}

export function Board({ turn, isGiver }: { turn: Turn; isGiver: boolean }) {
  const [color, setColor] = useState('#1b1140');
  const [size, setSize] = useState(8);
  const secret = turn.secret;

  return (
    <div
      className="glass flex h-full min-h-0 flex-col gap-3 rounded-[2rem] p-3 transition-shadow duration-500 sm:p-4"
      style={{ boxShadow: `0 12px 40px rgba(20,8,60,.38), 0 0 0 3px ${STAGE_GLOW[turn.stage]}, 0 0 40px ${STAGE_GLOW[turn.stage]}` }}
    >
      <div className="flex gap-2 sm:gap-3">
        {CARDS.map((c) => (
          <HintCard
            key={c.key} card={c} small={turn.stage !== 'hints'} value={turn.hints[c.key]} editable={isGiver && turn.stage === 'hints'}
            secret={secret}
          />
        ))}
      </div>
      <div className="min-h-0 flex-1">
        <AnimatePresence mode="wait">
          <motion.div key={turn.stage} className="h-full" initial={{ opacity: 0, y: 30, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -30 }} transition={{ duration: 0.3 }}>
            {turn.stage === 'hints' && (
              <div className="grid h-full place-items-center text-center">
                <div className="flex flex-col items-center">
                  <IconBadge name={isGiver ? 'megaphone' : 'search'} size={isGiver ? 26 : 34} tone={isGiver ? 'linear-gradient(135deg,#2fb7ff,#2a5bff)' : 'linear-gradient(135deg,#ff7ac0,#d9319a)'} className="animate-bob" />
                  <div className="mt-2 text-base font-bold sm:text-2xl">
                    {isGiver ? 'Pick how much to reveal, then Send!' : 'Which movie is it? Type your guess below!'}
                  </div>
                </div>
              </div>
            )}
            {turn.stage === 'draw' && (
              <div className="flex h-full flex-col gap-2">
                <div className="min-h-0 flex-1">
                  <DrawingCanvas strokes={turn.strokes} editable={isGiver} color={color} size={size} onStroke={(s) => transport.addStroke(s)} />
                </div>
                {isGiver && <DrawTools color={color} size={size} onColor={setColor} onSize={setSize} onUndo={() => transport.undoStroke()} onClear={() => transport.clearStrokes()} />}
              </div>
            )}
            {turn.stage === 'story' && <StoryPanel turn={turn} isGiver={isGiver} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
