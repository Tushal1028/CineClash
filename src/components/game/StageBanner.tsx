'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { STAGES, STAGE_LABEL } from '@shared/constants';
import type { Stage } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

const TONES: Record<Stage, string> = {
  hints: 'linear-gradient(90deg,#2fb7ff,#2a7bff)',
  draw: 'linear-gradient(90deg,#ff7ac0,#ff3f9a)',
  story: 'linear-gradient(90deg,#ffd23f,#ff8a1a)',
};

/** Three pills showing progress through the stages. */
export function StageTrack({ stage }: { stage: Stage }) {
  const cur = STAGES.indexOf(stage);
  return (
    <div className="flex items-center gap-1.5">
      {STAGES.map((s, i) => (
        <div
          key={s}
          className="rounded-full px-3 py-1 text-xs font-bold transition-all sm:text-sm"
          style={{
            background: i === cur ? TONES[s] : 'rgba(255,255,255,.15)', opacity: i < cur ? 0.55 : 1,
            transform: i === cur ? 'scale(1.12)' : undefined, boxShadow: i === cur ? '0 4px 0 rgba(27,17,64,.4)' : undefined,
            border: '2px solid rgba(255,255,255,.5)',
          }}
        >
          <span className="inline-flex items-center gap-1.5"><Icon name={i < cur ? 'check' : STAGE_LABEL[s].icon} size={14} strokeWidth={3} /><span className="hidden sm:inline">{STAGE_LABEL[s].title}</span><span className="sm:hidden">{STAGE_LABEL[s].n}</span></span>
        </div>
      ))}
    </div>
  );
}

/** Full-width swoosh whenever a new stage starts. */
export function StageSwoosh({ turnKey, stage }: { turnKey: number; stage: Stage }) {
  const l = STAGE_LABEL[stage];
  return (
    <AnimatePresence>
      <motion.div
        key={`${turnKey}-${stage}`}
        className="pointer-events-none absolute inset-x-0 top-1/3 z-30 flex justify-center"
        initial={{ x: '-120%', rotate: -4 }} animate={{ x: ['-120%', '0%', '0%', '120%'], rotate: [-4, 0, 0, 4] }}
        transition={{ duration: 2, times: [0, 0.2, 0.75, 1], ease: 'easeInOut' }}
      >
        <div className="rounded-3xl px-8 py-3 text-3xl font-bold shadow-pop sm:text-5xl" style={{ background: TONES[stage], border: '4px solid #fff', textShadow: '0 3px 0 rgba(0,0,0,.25)' }}>
          <span className="inline-flex items-center gap-3"><Icon name={l.icon} size={36} />Stage {l.n}: {l.cta}</span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
