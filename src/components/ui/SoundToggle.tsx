'use client';
import { useMuted } from '@/lib/sfx';
import { Icon } from './Icon';

/** Mute / unmute all sound effects and music. */
export function SoundToggle({ className = '' }: { className?: string }) {
  const [muted, toggle] = useMuted();
  return (
    <button
      className={`pill inline-flex items-center gap-1 !px-2.5 ${className}`} onClick={toggle}
      aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={muted} title={muted ? 'Sound is off' : 'Sound is on'}
    >
      <Icon name={muted ? 'mute' : 'volume'} size={15} />
    </button>
  );
}
