'use client';
import { Icon } from './Icon';
import { LogoMark } from './LogoMark';

const LETTERS = [
  ['C', '#ffe135'], ['I', '#2ee6a8'], ['N', '#33b8ff'], ['E', '#ff5fa8'],
  ['C', '#ffab2e'], ['L', '#b18cff'], ['A', '#7ddc3c'], ['S', '#ff5448'], ['H', '#33b8ff'],
] as const;

/** Bouncy multi-colour wordmark. */
export function Logo({ size = 'lg' }: { size?: 'md' | 'lg' }) {
  return (
    <div className="select-none text-center" aria-label="CineClash">
      {size === 'lg' && <LogoMark size={96} className="mx-auto mb-2 animate-bob sm:mb-3" />}
      <div className={`flex justify-center ${size === 'lg' ? 'gap-0.5 text-6xl sm:text-8xl' : 'text-4xl'} font-bold leading-none`}>
        {LETTERS.map(([ch, color], i) => (
          <span
            key={i}
            className="animate-bob inline-block"
            style={{
              color, animationDelay: `${i * 0.12}s`, rotate: `${(i % 2 ? 1 : -1) * 3}deg`,
              WebkitTextStroke: '3px #1b1140', paintOrder: 'stroke fill', textShadow: '0 6px 0 #1b1140, 0 10px 20px rgba(0,0,0,.35)',
            }}
          >
            {ch}
          </span>
        ))}
      </div>
      {size === 'lg' && (
        <div className="mt-4 inline-flex -rotate-1 items-center gap-2 rounded-full bg-white px-5 py-1.5 text-sm font-bold uppercase tracking-widest text-ink shadow-[0_4px_0_rgba(27,17,64,.35)] sm:text-base">
          <Icon name="clapper" size={18} className="text-grape" />
          Hint it <span className="text-ink/30">/</span> Draw it <span className="text-ink/30">/</span> Tell it
          <Icon name="clapper" size={18} className="text-bubblegum" />
        </div>
      )}
    </div>
  );
}
