'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { STAGE_LABEL, isTwoPhase } from '@shared/constants';
import type { Stage, StagePhase, Turn } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

const TONES: Record<Stage, string> = {
  hints: 'linear-gradient(90deg,#2fb7ff,#2a7bff)',
  draw: 'linear-gradient(90deg,#ff7ac0,#ff3f9a)',
  emoji: 'linear-gradient(90deg,#ffd23f,#ff9d1a)',
  story: 'linear-gradient(90deg,#ffb020,#ff6a1a)',
};

/** One pill per stage of this turn, showing progress (and which ones were skipped). */
export function StageTrack({ turn, compact }: { turn: Pick<Turn, 'stages' | 'stage' | 'skipped' | 'phase'>; compact?: boolean }) {
  const cur = turn.stages.indexOf(turn.stage);
  return (
    <div className="flex items-center gap-1.5">
      {turn.stages.map((s, i) => {
        const skipped = turn.skipped.includes(s);
        return (
          <div
            key={s}
            className="rounded-full px-2.5 py-1 text-xs font-bold transition-all sm:px-3 sm:text-sm"
            style={{
              background: i === cur ? TONES[s] : 'rgba(255,255,255,.15)', opacity: i < cur ? 0.55 : 1,
              transform: i === cur ? 'scale(1.1)' : undefined, boxShadow: i === cur ? '0 4px 0 rgba(27,17,64,.4)' : undefined,
              border: '2px solid rgba(255,255,255,.5)', textDecoration: skipped ? 'line-through' : undefined,
            }}
            title={skipped ? `${STAGE_LABEL[s].title} (skipped)` : STAGE_LABEL[s].title}
          >
            <span className="inline-flex items-center gap-1.5"><Icon name={i < cur && !skipped ? 'check' : STAGE_LABEL[s].icon} size={14} strokeWidth={3} /><span className={compact ? 'hidden' : 'hidden sm:inline'}>{STAGE_LABEL[s].title}</span><span className={compact ? '' : 'sm:hidden'}>{i + 1}</span></span>
          </div>
        );
      })}
    </div>
  );
}

/** Full-width swoosh whenever a stage opens, and again when its guessing phase starts. */
export function StageSwoosh({ turnKey, stage, phase, position }: { turnKey: number; stage: Stage; phase: StagePhase; position: number }) {
  const l = STAGE_LABEL[stage];
  const go = isTwoPhase(stage) && phase === 'guess';
  return (
    <AnimatePresence>
      <motion.div
        key={`${turnKey}-${stage}-${phase}`}
        className="pointer-events-none absolute inset-x-0 top-1/4 z-30 flex justify-center px-2"
        initial={{ x: '-120%', rotate: -4 }} animate={{ x: ['-120%', '0%', '0%', '120%'], rotate: [-4, 0, 0, 4] }}
        transition={{ duration: go ? 1.5 : 2, times: [0, 0.2, 0.75, 1], ease: 'easeInOut' }}
      >
        <div className="rounded-3xl px-5 py-2 text-2xl font-bold shadow-pop sm:px-8 sm:py-3 sm:text-5xl" style={{ background: go ? 'linear-gradient(90deg,#34d65a,#12a04a)' : TONES[stage], border: '4px solid #fff', textShadow: '0 3px 0 rgba(0,0,0,.25)' }}>
          <span className="inline-flex items-center gap-2 sm:gap-3"><Icon name={go ? 'zap' : l.icon} size={30} />{go ? 'Guess now!' : `Stage ${position}: ${l.cta}`}</span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
