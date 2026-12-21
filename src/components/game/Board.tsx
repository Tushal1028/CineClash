'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { EMOJI_MAX } from '@shared/constants';
import { EMOJI_SEP, emojiCount } from '@shared/emoji';
import { HINT_OPTIONS, hintText, type HintCount } from '@shared/hints';
import type { Hints, Movie, Stage, Turn } from '@shared/types';
import { transport } from '@/lib/store';
import { useCountdown } from '@/hooks/useCountdown';
import { DrawTools, DrawingCanvas } from '@/components/drawing/DrawingCanvas';
import { EmojiPicker } from '@/components/emoji/EmojiPicker';
import { EmojiPayHint, EmojiTray } from '@/components/emoji/EmojiTray';
import { BigButton } from '@/components/ui/BigButton';
import { Icon, IconBadge } from '@/components/ui/Icon';

const CARDS: { key: keyof Hints; label: string; icon: string; bg: string }[] = [
  { key: 'firstWord', label: 'Movie title', icon: 'type', bg: 'linear-gradient(160deg,#2fb7ff,#2a5bff)' },
  { key: 'actor', label: 'Actor', icon: 'user', bg: 'linear-gradient(160deg,#ff7ac0,#d9319a)' },
  { key: 'actress', label: 'Actress', icon: 'user', bg: 'linear-gradient(160deg,#ffb020,#ff6a1a)' },
];

const STAGE_GLOW: Record<Stage, string> = {
  hints: 'rgba(47,183,255,.55)', draw: 'rgba(255,79,163,.55)', emoji: 'rgba(255,210,63,.6)', story: 'rgba(255,176,32,.55)',
};

const COUNT_LABEL = (c: HintCount | null) => (c === null ? 'None' : c === 'all' ? 'Full' : String(c));

/** Clue-giver editor for one hint: pick how many words to reveal (or none) and see exactly what players will get. */
function HintEditor({ card, secret, value }: { card: (typeof CARDS)[number]; secret?: Movie; value: HintCount | null }) {
  const preview = secret && value !== null ? hintText(card.key, secret, value) : '';
  const options: (HintCount | null)[] = [null, ...HINT_OPTIONS[card.key]];
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl p-2 sm:p-3" style={{ background: card.bg, border: '3px solid rgba(255,255,255,.8)', boxShadow: '0 5px 0 rgba(27,17,64,.3)' }}>
      <div className="flex items-center justify-between gap-2 sm:flex-col sm:justify-start sm:gap-1.5">
        <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-white/90"><Icon name={card.icon} size={13} />{card.label}</div>
        <div className="flex flex-wrap justify-end gap-1 sm:justify-center" role="radiogroup" aria-label={`How much of the ${card.label.toLowerCase()} to reveal`}>
          {options.map((o) => (
            <button
              key={String(o)} role="radio" aria-checked={value === o} onClick={() => transport.setHint(card.key, o)}
              className={`h-7 min-w-7 rounded-full px-2 text-xs font-bold transition sm:h-8 sm:text-sm ${value === o ? 'bg-white text-ink shadow-[0_3px_0_rgba(27,17,64,.35)]' : 'bg-black/25 text-white hover:bg-black/35'}`}
            >
              {COUNT_LABEL(o)}
            </button>
          ))}
        </div>
      </div>
      <div className={`min-h-[1.6rem] max-w-full break-words rounded-xl bg-black/25 px-2 py-1 text-center text-sm font-bold leading-tight sm:min-h-[2.4rem] sm:text-base ${preview ? '' : 'text-white/60'}`}>
        {preview ? preview.replace(/ {3}/g, ' · ') : 'Not sending this one'}
      </div>
    </div>
  );
}

/** A revealed hint (or a "?" while the giver is still choosing). */
function HintCard({ card, value, pending, small }: { card: (typeof CARDS)[number]; value?: string; pending: boolean; small?: boolean }) {
  return (
    <motion.div
      layout className={`flex min-w-0 flex-col items-center justify-center rounded-2xl text-center sm:rounded-3xl ${small ? 'gap-0 px-1.5 py-1' : 'gap-0.5 p-2 sm:gap-1 sm:p-3'}`}
      style={{ background: card.bg, border: '3px solid rgba(255,255,255,.8)', boxShadow: '0 5px 0 rgba(27,17,64,.3)', opacity: !value && !pending ? 0.55 : 1 }}
    >
      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-white/90 sm:text-[11px]"><Icon name={card.icon} size={small ? 11 : 14} />{card.label}</div>
      <AnimatePresence mode="wait">
        {value ? (
          <motion.div key="v" initial={{ scale: 0.3, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} className={`max-w-full whitespace-pre-line font-bold leading-tight [overflow-wrap:anywhere] ${small ? 'text-sm sm:text-lg' : value.length > 14 ? 'text-base sm:text-xl' : value.length > 8 ? 'text-lg sm:text-2xl' : 'text-xl sm:text-3xl'}`}>
            {value.replace(/ {3}/g, '\n')}
          </motion.div>
        ) : pending ? (
          <motion.div key="q" className={`font-bold tracking-widest text-white/60 ${small ? 'text-lg' : 'animate-bob text-2xl sm:text-4xl'}`}>? ? ?</motion.div>
        ) : (
          <motion.div key="n" className={`font-bold text-white/70 ${small ? 'text-lg' : 'text-2xl sm:text-3xl'}`}>—</motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** What guessers see while the clue giver is still building: no guessing yet. */
function Choosing({ icon, tone, title, sub }: { icon: string; tone: string; title: string; sub: string }) {
  return (
    <div className="grid h-full place-items-center px-2 text-center">
      <div className="flex flex-col items-center gap-1.5">
        <IconBadge name={icon} size={30} tone={tone} className="animate-bob" />
        <div className="flex items-baseline text-lg font-bold sm:text-2xl">
          {title}
          <span className="ml-0.5 inline-flex" aria-hidden>
            {[0, 1, 2].map((i) => <motion.span key={i} animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.25 }}>.</motion.span>)}
          </span>
        </div>
        <div className="text-xs font-semibold text-white/80 sm:text-sm">{sub}</div>
      </div>
    </div>
  );
}

/** Clue giver, hints build phase: pick hints in private, then Send reveals them all at once. */
function HintBuilder({ turn, compact }: { turn: Turn; compact?: boolean }) {
  const draft = turn.draft?.hints ?? {};
  const any = Object.keys(draft).length > 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {!compact && <p className="text-center text-xs font-bold sm:text-sm">Choose what to reveal. Everyone sees it all at once when you press Send.</p>}
      <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto pb-1 sm:grid-cols-3">
        {CARDS.map((c) => <HintEditor key={c.key} card={c} secret={turn.secret} value={draft[c.key] ?? null} />)}
      </div>
      <BigButton tone="green" icon="send" disabled={!any} onClick={() => transport.sendStage()}>Send hints</BigButton>
    </div>
  );
}

/** The emoji stage: a private builder for the giver, a "choosing…" screen for guessers, then the revealed tray. */
function EmojiStage({ turn, isGiver, compact }: { turn: Turn; isGiver: boolean; compact?: boolean }) {
  const build = turn.phase === 'build';
  const left = useCountdown(turn.bonusUnlockAt, 250);
  const [local, setLocal] = useState<string[] | null>(null);
  const [bonusOpen, setBonusOpen] = useState(false);
  useEffect(() => setLocal(null), [turn]); // any fresh server snapshot is the truth again

  if (build && isGiver) {
    const tray = local ?? turn.draft?.emojis ?? [];
    const used = emojiCount(tray);
    const set = (t: string[]) => { setLocal(t); transport.setEmojis(t); };
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        <EmojiTray tray={tray} showEmpty compact={compact} />
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button className="pill inline-flex items-center gap-1" disabled={!tray.length} onClick={() => set(tray.slice(0, -1))} aria-label="Undo"><Icon name="undo" size={14} /><span className="hidden sm:inline">Undo</span></button>
          <button className="pill inline-flex items-center gap-1" disabled={!tray.length} onClick={() => set([])} aria-label="Clear"><Icon name="trash" size={14} /><span className="hidden sm:inline">Clear</span></button>
          <button
            className="pill inline-flex items-center gap-1" title="Separate words: Star | Wars" aria-label="Word break"
            disabled={!tray.length || tray[tray.length - 1] === EMOJI_SEP} onClick={() => set([...tray, EMOJI_SEP])}
          >
            <span className="font-bold">|</span> Word <span className="hidden sm:inline">break</span>
          </button>
          <span className="pill !cursor-default tabular-nums">{used}/{EMOJI_MAX}</span>
        </div>
        <EmojiPicker className="flex-1" disabled={used >= EMOJI_MAX} onPick={(e) => used < EMOJI_MAX && set([...tray, e])} />
        <BigButton tone="green" icon="send" disabled={!used} onClick={() => transport.sendStage()}>Send emojis</BigButton>
      </div>
    );
  }

  if (build) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <Choosing icon="smile" tone="linear-gradient(135deg,#ffd23f,#ff8a1a)" title="Choosing emojis" sub="You can guess as soon as they hit Send." />
        <EmojiTray tray={[]} showEmpty compact={compact} />
      </div>
    );
  }

  const unlocked = turn.bonusUnlockAt !== undefined && left <= 0;
  const bonusState = turn.bonusEmoji ? 'set' : !unlocked ? 'locked' : isGiver ? 'open' : 'waiting';
  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-2 overflow-y-auto">
      <EmojiTray tray={turn.emojis} bonus={turn.bonusEmoji} bonusState={bonusState} compact={compact} />
      <div className="text-center text-xs font-bold sm:text-sm">
        {bonusState === 'locked' && <span className="inline-flex items-center gap-1 text-yellow-200"><Icon name="locked" size={14} />Bonus emoji unlocks in {Math.ceil(left)}s</span>}
        {bonusState === 'waiting' && <span className="text-yellow-200">A bonus emoji is on its way…</span>}
        {bonusState === 'open' && !bonusOpen && (
          <BigButton size="sm" tone="yellow" icon="sparkles" onClick={() => setBonusOpen(true)}>Add the bonus emoji</BigButton>
        )}
        {bonusState === 'set' && <span className="text-yellow-200">Bonus emoji revealed</span>}
      </div>
      {bonusState === 'open' && bonusOpen && (
        <EmojiPicker className="h-44 w-full" onPick={(e) => { transport.setBonusEmoji(e); setBonusOpen(false); }} />
      )}
      <EmojiPayHint />
    </div>
  );
}

function StoryPanel({ turn, isGiver }: { turn: Turn; isGiver: boolean }) {
  const [text, setText] = useState('');
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {turn.story ? (
        <motion.div
          initial={{ rotate: -3, scale: 0.8, opacity: 0 }} animate={{ rotate: -1, scale: 1, opacity: 1 }}
          className="sticker min-h-0 flex-1 overflow-y-auto p-4 text-base font-semibold leading-snug sm:p-7 sm:text-2xl"
          style={{ background: 'repeating-linear-gradient(#fffdf6 0 31px,#dbe8ff 31px 32px)' }}
        >
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-ink/50"><Icon name="book" size={14} /> The story so far</div>
          “{turn.story}”
        </motion.div>
      ) : isGiver ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <p className="text-center text-xs font-bold sm:text-sm">Describe a scene or situation — without saying the title!</p>
          <textarea className="field min-h-[4rem] flex-1 resize-none text-base sm:text-lg" maxLength={280} placeholder="Describe a scene, a character, a twist…" value={text} onChange={(e) => setText(e.target.value)} />
          <BigButton tone="yellow" icon="book" disabled={!text.trim()} onClick={() => transport.submitStory(text)}>Share story</BigButton>
        </div>
      ) : (
        <div className="grid flex-1 place-items-center text-center">
          <div className="flex flex-col items-center gap-2"><IconBadge name="pen" size={26} tone="linear-gradient(135deg,#ffd23f,#ff8a1a)" className="animate-bob" /><div className="text-lg font-bold sm:text-xl">The clue giver is writing a story…</div></div>
        </div>
      )}
    </div>
  );
}

export function Board({ turn, isGiver, giverName, compact }: { turn: Turn; isGiver: boolean; giverName?: string; compact?: boolean }) {
  const [color, setColor] = useState('#1b1140');
  const [size, setSize] = useState(8);
  const hintsBuild = turn.stage === 'hints' && turn.phase === 'build';
  // On a phone the giver's emoji builder needs every pixel, so the (already sent) hint cards step aside.
  const emojiBuilding = isGiver && turn.stage === 'emoji' && turn.phase === 'build';
  const who = giverName ?? 'The clue giver';

  return (
    <div
      className="glass flex h-full min-h-0 flex-col gap-2 rounded-[1.6rem] p-2 transition-shadow duration-500 sm:gap-3 sm:rounded-[2rem] sm:p-4"
      style={{ boxShadow: `0 12px 40px rgba(20,8,60,.38), 0 0 0 3px ${STAGE_GLOW[turn.stage]}, 0 0 40px ${STAGE_GLOW[turn.stage]}` }}
    >
      {hintsBuild && isGiver ? (
        <HintBuilder turn={turn} compact={compact} />
      ) : (
        <>
          <div className={`shrink-0 grid-cols-3 gap-1.5 sm:gap-3 ${emojiBuilding ? (compact ? 'hidden' : 'hidden sm:grid') : 'grid'}`}>
            {CARDS.map((c) => <HintCard key={c.key} card={c} small={turn.stage !== 'hints'} value={turn.hints[c.key]} pending={hintsBuild} />)}
          </div>
          <div className="min-h-0 flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${turn.stage}-${turn.phase}`} className="h-full min-h-0" initial={{ opacity: 0, y: 30, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -30 }} transition={{ duration: 0.3 }}
              >
                {turn.stage === 'hints' && hintsBuild && <Choosing icon="search" tone="linear-gradient(135deg,#ff7ac0,#d9319a)" title={`${who} is choosing hints`} sub="Guessing opens the moment they hit Send." />}
                {turn.stage === 'hints' && !hintsBuild && (
                  <div className="grid h-full place-items-center text-center">
                    <div className="flex flex-col items-center">
                      <IconBadge name={isGiver ? 'megaphone' : 'search'} size={isGiver ? 26 : 34} tone={isGiver ? 'linear-gradient(135deg,#2fb7ff,#2a5bff)' : 'linear-gradient(135deg,#ff7ac0,#d9319a)'} className="animate-bob" />
                      <div className="mt-2 text-base font-bold sm:text-2xl">{isGiver ? 'Hints sent — watch them guess!' : 'Which movie is it? Type your guess below!'}</div>
                    </div>
                  </div>
                )}
                {turn.stage === 'emoji' && <EmojiStage turn={turn} isGiver={isGiver} compact={compact} />}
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
        </>
      )}
    </div>
  );
}
