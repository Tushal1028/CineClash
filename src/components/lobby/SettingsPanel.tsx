'use client';
import { DEFAULT_SETTINGS, MAX_ROUNDS, MIN_ROUNDS, MODES, STAGE_LABEL } from '@shared/constants';
import type { GameSettings } from '@shared/types';
import { transport } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

/** Game mode, number of rounds and which stages run. Editable by the host only; everyone else sees the same settings. */
export function SettingsPanel({ settings, editable }: { settings: GameSettings; editable: boolean }) {
  const set = (p: Partial<GameSettings>) => editable && transport.updateSettings({ ...settings, ...p });
  const stageOn = (k: keyof GameSettings['stages']) => settings.stages[k];
  const onCount = Object.values(settings.stages).filter(Boolean).length;
  const toggle = (k: keyof GameSettings['stages']) => {
    if (stageOn(k) && onCount === 1) return; // at least one stage must stay on
    set({ stages: { ...settings.stages, [k]: !stageOn(k) } });
  };
  const middle = settings.mode === 'draw' ? STAGE_LABEL.draw : STAGE_LABEL.emoji;
  const stages: { key: keyof GameSettings['stages']; label: string; icon: string }[] = [
    { key: 'hints', label: STAGE_LABEL.hints.title, icon: STAGE_LABEL.hints.icon },
    { key: 'emoji', label: middle.title, icon: middle.icon },
    { key: 'story', label: STAGE_LABEL.story.title, icon: STAGE_LABEL.story.icon },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section>
        <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-white/85">Game mode</h3>
        <div className="grid gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id} disabled={!editable} data-on={settings.mode === m.id} onClick={() => set({ mode: m.id })}
              className="pill flex items-center gap-2 !rounded-2xl !px-3 !py-2 text-left" aria-pressed={settings.mode === m.id}
            >
              <Icon name={m.icon} size={18} />
              <span className="min-w-0"><span className="block font-bold leading-tight">{m.label}</span><span className="block text-[11px] font-medium leading-tight opacity-75">{m.blurb}</span></span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-white/85">Rounds <span className="font-medium normal-case tracking-normal text-white/60">everyone gives clues once per round</span></h3>
        <div className="flex items-center gap-2">
          <button className="pill grid h-9 w-9 place-items-center !p-0" disabled={!editable || settings.rounds <= MIN_ROUNDS} onClick={() => set({ rounds: settings.rounds - 1 })} aria-label="Fewer rounds"><Icon name="minus" size={16} /></button>
          <div className="min-w-[4.5rem] text-center text-2xl font-bold tabular-nums" aria-live="polite">{settings.rounds}</div>
          <button className="pill grid h-9 w-9 place-items-center !p-0" disabled={!editable || settings.rounds >= MAX_ROUNDS} onClick={() => set({ rounds: settings.rounds + 1 })} aria-label="More rounds"><Icon name="add" size={16} /></button>
          {editable && settings.rounds !== DEFAULT_SETTINGS.rounds && <button className="pill !py-0.5 text-xs" onClick={() => set({ rounds: DEFAULT_SETTINGS.rounds })}>Reset</button>}
        </div>
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-white/85">Stages <span className="font-medium normal-case tracking-normal text-white/60">turn any off</span></h3>
        <div className="flex flex-wrap gap-1.5">
          {stages.map((s) => (
            <button key={s.key} disabled={!editable} data-on={stageOn(s.key)} className="pill" aria-pressed={stageOn(s.key)} onClick={() => toggle(s.key)}>
              <Icon name={s.icon} size={14} className="mr-1 -mt-0.5" />{s.label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
