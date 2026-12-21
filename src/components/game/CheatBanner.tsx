'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { CHEAT_PENALTY } from '@shared/constants';
import { transport, useGame } from '@/lib/store';
import { useCountdown } from '@/hooks/useCountdown';
import { Icon } from '@/components/ui/Icon';

const ACCUSE = [
  'went on a suspicious little tab adventure',
  'vanished into another tab for 6+ seconds',
  'is suspiciously fluent in Google right now',
  'left the chat… to "check the weather"',
];
const GUILTY = [
  'got caught with the popcorn in the other tab!',
  'is a certified CHEATER. Shame bell rings!',
  'peeked, and the jury saw everything.',
];
const INNOCENT = [
  'is innocent. Just doomscrolling, probably.',
  'walks free. The court regrets the inconvenience.',
  'was only answering a very important meme.',
];
const pick = (list: string[], id: string) => list[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % list.length];

/** Floating "did they cheat?" vote. Lives above every screen so it shows during reveals too. */
export function CheatBanner() {
  const vote = useGame((s) => s.room?.cheatVote ?? null);
  const players = useGame((s) => s.room?.players ?? []);
  const myId = useGame((s) => s.myId);
  const left = useCountdown(vote?.endsAt, 250);
  const accused = players.find((p) => p.id === vote?.accusedId);
  const iAmAccused = vote?.accusedId === myId;
  const canVote = !!vote && !iAmAccused && !vote.myVote && !vote.verdict;
  const guilty = vote?.verdict?.guilty;

  return (
    <AnimatePresence>
      {vote && accused && (
        <motion.div
          key={vote.id} className="pointer-events-none fixed inset-x-0 top-2 z-40 flex justify-center px-3"
          initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -120, opacity: 0 }} transition={{ type: 'spring', damping: 18 }}
        >
          <div
            className="glass pointer-events-auto w-full max-w-md rounded-3xl p-3 sm:p-4"
            style={{ borderColor: vote.verdict ? (guilty ? '#ff5448' : '#7ddc3c') : '#ffd23f' }}
          >
            <div className="flex items-start gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: vote.verdict ? (guilty ? '#ff5448' : '#33c24a') : '#ffb020' }}>
                <Icon name={vote.verdict ? (guilty ? 'siren' : 'smile') : 'eye'} size={24} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold leading-snug sm:text-base">
                  <span style={{ color: accused.avatar.color === '#ffe135' ? '#ffe135' : '#fff' }}>{iAmAccused ? 'You' : accused.name}</span>{' '}
                  {vote.verdict
                    ? (iAmAccused ? pick(guilty ? GUILTY : INNOCENT, vote.id).replace(/^is /, 'are ').replace(/^was /, 'were ') : pick(guilty ? GUILTY : INNOCENT, vote.id))
                    : pick(ACCUSE, vote.id)}
                </div>
                {vote.verdict ? (
                  <div className="mt-0.5 text-xs font-semibold text-white/85">
                    Jury: {vote.verdict.yes} guilty · {vote.verdict.no} innocent{guilty ? ` · −${CHEAT_PENALTY} points` : ''}
                  </div>
                ) : iAmAccused ? (
                  <div className="mt-0.5 text-xs font-semibold text-white/85">Everyone is voting on you. Stay on this tab!</div>
                ) : (
                  <div className="mt-0.5 text-xs font-semibold text-white/85">Is this cheating? Majority decides · {vote.voted}/{vote.voters} voted · {Math.ceil(left)}s</div>
                )}
              </div>
            </div>

            {canVote && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button className="chunky flex items-center justify-center gap-1.5 !px-3 !py-2 text-sm" style={{ background: 'linear-gradient(#ff7a6b,#ff3f2e)', ['--edge' as string]: '#a31d12' } as React.CSSProperties} onClick={() => transport.voteCheat(vote.id, true)}>
                  <Icon name="siren" size={18} /> Cheater!
                </button>
                <button className="chunky flex items-center justify-center gap-1.5 !px-3 !py-2 text-sm" style={{ background: 'linear-gradient(#8ff04a,#33c24a)', ['--edge' as string]: '#1c7a2c' } as React.CSSProperties} onClick={() => transport.voteCheat(vote.id, false)}>
                  <Icon name="smile" size={18} /> Innocent
                </button>
              </div>
            )}
            {!vote.verdict && vote.myVote && (
              <div className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-black/20 py-1.5 text-xs font-bold"><Icon name="check" size={14} /> Vote locked in ({vote.myVote === 'yes' ? 'cheater' : 'innocent'})</div>
            )}
            {!vote.verdict && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-yellow-300" style={{ width: `${Math.min(100, (left / 15) * 100)}%`, transition: 'width .25s linear' }} /></div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
