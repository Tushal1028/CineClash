'use client';
import { useState } from 'react';
import { EMOJI_GROUPS, graphemes, isAllowedEmoji } from '@shared/emoji';

/**
 * Emoji palette for the clue giver: category tabs, a grid, and a box to type or paste any picture emoji.
 * Letters, numbers and flags are refused here for instant feedback; the server checks again.
 */
export function EmojiPicker({ onPick, disabled, className = '' }: { onPick: (e: string) => void; disabled?: boolean; className?: string }) {
  const [group, setGroup] = useState(EMOJI_GROUPS[0].id);
  const [error, setError] = useState('');
  const g = EMOJI_GROUPS.find((x) => x.id === group) ?? EMOJI_GROUPS[0];

  const typed = (text: string) => {
    setError('');
    for (const ch of graphemes(text)) {
      if (!ch.trim()) continue;
      if (isAllowedEmoji(ch)) onPick(ch);
      else setError('Only picture emojis — no letters, numbers or flags');
    }
  };

  return (
    <div className={`flex min-h-0 flex-col gap-1.5 ${className}`}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
      <div className="flex min-w-0 gap-1 overflow-x-auto pb-0.5 sm:flex-1" role="tablist" aria-label="Emoji categories">
        {EMOJI_GROUPS.map((x) => (
          <button
            key={x.id} role="tab" aria-selected={x.id === group} title={x.label} onClick={() => setGroup(x.id)}
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xl transition ${x.id === group ? 'bg-white shadow-[0_3px_0_rgba(27,17,64,.3)]' : 'bg-white/15 hover:bg-white/25'}`}
          >
            {x.icon}
          </button>
        ))}
      </div>
      <input
        className="field !w-full shrink-0 !rounded-xl !border-2 !px-3 !py-1 text-sm sm:!w-48" placeholder="Type or paste an emoji" disabled={disabled}
        value="" onChange={(e) => typed(e.target.value)} aria-label="Type or paste an emoji"
      />
      </div>
      {error && <div className="rounded-lg bg-red-500/80 px-2 py-0.5 text-center text-xs font-bold">{error}</div>}
      <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-8 content-start gap-1 overflow-y-auto rounded-2xl bg-black/20 p-1.5 sm:grid-cols-10 lg:grid-cols-12">
        {g.emojis.map((e) => (
          <button
            key={e} disabled={disabled} onClick={() => { setError(''); onPick(e); }} aria-label={`Add ${e}`}
            className="grid aspect-square place-items-center rounded-xl text-2xl transition hover:scale-110 hover:bg-white/25 active:scale-90 disabled:opacity-40 sm:text-3xl"
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
