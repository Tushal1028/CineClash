'use client';
import { DIFFICULTIES, GENRES, INDUSTRIES, YEAR_PRESETS } from '@shared/constants';
import type { Filters } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 flex items-baseline gap-2 text-xs font-bold uppercase tracking-wider text-white/85">
        {title} {hint && <span className="font-medium normal-case tracking-normal text-white/60">{hint}</span>}
      </h3>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </section>
  );
}

const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

/** Movie filters. Editable by the host only; everyone else sees the same settings read-only. */
export function FilterPanel({ filters, editable, onChange }: { filters: Filters; editable: boolean; onChange: (f: Filters) => void }) {
  const set = (p: Partial<Filters>) => editable && onChange({ ...filters, ...p });
  const thisYear = new Date().getFullYear();
  return (
    <div className="flex flex-col gap-4">
      {!editable && <p className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-xs font-semibold text-white/80"><Icon name="lock" size={14} /> Only the host can change the rules.</p>}
      <Group title="Industry" hint="pick any">
        {INDUSTRIES.map((i) => (
          <button key={i.id} disabled={!editable} data-on={filters.industries.includes(i.id)} className="pill"
            onClick={() => { const next = toggle(filters.industries, i.id); if (next.length) set({ industries: next }); }}>
            <Icon name={i.icon} size={14} className="mr-1 -mt-0.5" />{i.label}
          </button>
        ))}
      </Group>
      <Group title="Release year">
        {YEAR_PRESETS.map((y) => (
          <button key={y.id} disabled={!editable} data-on={filters.yearPreset === y.id} className="pill" onClick={() => set({ yearPreset: y.id })}>{y.label}</button>
        ))}
        {filters.yearPreset === 'custom' && (
          <div className="mt-1 flex w-full items-center gap-2">
            {(['yearFrom', 'yearTo'] as const).map((k, i) => (
              <label key={k} className="flex flex-1 items-center gap-2 text-xs font-bold">
                {i === 0 ? 'From' : 'To'}
                <input
                  type="number" disabled={!editable} min={1900} max={thisYear} value={filters[k]} className="field !py-1.5"
                  onChange={(e) => set({ [k]: Math.max(1900, Math.min(thisYear, Number(e.target.value) || 1900)) } as Partial<Filters>)}
                />
              </label>
            ))}
          </div>
        )}
      </Group>
      <Group title="Difficulty">
        {DIFFICULTIES.map((d) => (
          <button key={d.id} disabled={!editable} data-on={filters.difficulty === d.id} className="pill" onClick={() => set({ difficulty: d.id })}><Icon name={d.icon} size={14} className="mr-1 -mt-0.5" />{d.label}</button>
        ))}
      </Group>
      <Group title="Genre" hint="optional">
        {GENRES.map((g) => (
          <button key={g.id} disabled={!editable} data-on={filters.genres.includes(g.id)} className="pill" onClick={() => set({ genres: toggle(filters.genres, g.id) })}><Icon name={g.icon} size={14} className="mr-1 -mt-0.5" />{g.label}</button>
        ))}
      </Group>
    </div>
  );
}
