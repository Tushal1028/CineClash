'use client';
import { motion } from 'framer-motion';
import { EMOJI_MAX, STAGE_POINTS } from '@shared/constants';
import { EMOJI_SEP, emojiCount } from '@shared/emoji';
import { Icon } from '@/components/ui/Icon';

const SLOT = 'grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-2xl sm:h-16 sm:w-16 sm:text-4xl md:h-[4.5rem] md:w-[4.5rem] md:text-5xl';
const SLOT_COMPACT = 'grid h-10 w-10 shrink-0 place-items-center rounded-xl text-2xl';

/**
 * The emoji tray: up to six emojis with "|" word separators, plus the 7th bonus slot.
 * `showEmpty` draws the unfilled slots (clue giver while building); guessers only see what was sent.
 */
export function EmojiTray({
  tray, showEmpty, bonus, bonusState, compact,
}: {
  tray: string[];
  showEmpty?: boolean;
  /** Phone held sideways: small slots so the whole tray fits on one line. */
  compact?: boolean;
  bonus?: string;
  /** locked: not open yet · open: the giver may add it · waiting: open but not added yet · set: shown */
  bonusState?: 'locked' | 'open' | 'waiting' | 'set' | 'hidden';
}) {
  const used = emojiCount(tray);
  const empties = showEmpty ? Math.max(0, EMOJI_MAX - used) : 0;
  const SLOT_CLS = compact ? SLOT_COMPACT : SLOT;
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2" aria-label="Emoji clue">
      {tray.map((e, i) =>
        e === EMOJI_SEP ? (
          <span key={`s${i}`} className="mx-0.5 h-8 w-1 shrink-0 rounded-full bg-white/60 sm:h-12" aria-label="word break" />
        ) : (
          <motion.span
            key={`${i}${e}`} initial={{ scale: 0.2, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', bounce: 0.6, delay: showEmpty ? 0 : i * 0.08 }}
            className={`${SLOT_CLS} bg-white/90 shadow-[0_4px_0_rgba(27,17,64,.3)]`}
          >
            {e}
          </motion.span>
        ),
      )}
      {Array.from({ length: empties }, (_, i) => (
        <span key={`e${i}`} className={`${SLOT_CLS} border-2 border-dashed border-white/40 bg-white/5 text-white/30`}>
          <Icon name="add" size={16} />
        </span>
      ))}
      {bonusState && bonusState !== 'hidden' && (
        <>
          <span className="mx-0.5 h-8 w-0.5 shrink-0 rounded-full bg-yellow-300/60 sm:h-12" />
          <span
            className={`${SLOT_CLS} ${bonusState === 'set' ? 'bg-yellow-200 shadow-[0_4px_0_rgba(184,106,0,.5)]' : 'border-2 border-dashed border-yellow-300/70 bg-yellow-300/10 text-yellow-200'} ${bonusState === 'open' || bonusState === 'waiting' ? 'animate-pulse' : ''}`}
            title="Bonus emoji"
          >
            {bonusState === 'set' ? bonus : <Icon name={bonusState === 'locked' ? 'locked' : 'sparkles'} size={18} />}
          </span>
        </>
      )}
    </div>
  );
}

/** "Fewer emojis pays more": a tiny caption under the tray. */
export function EmojiPayHint() {
  return <div className="text-center text-[11px] font-semibold text-white/70">Base {STAGE_POINTS.emoji} pts · guess with fewer emojis for a bonus</div>;
}
