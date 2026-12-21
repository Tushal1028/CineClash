'use client';
import { ACCESSORIES, COLORS, FACES, HAIRS, HAIR_COLORS, OUTFITS, randomAvatar } from '@shared/avatar';
import type { AvatarConfig } from '@shared/types';
import { Icon } from '@/components/ui/Icon';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs font-bold uppercase tracking-wider text-white/80">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Swatch({ hex, on, onClick, label }: { hex: string; on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button" aria-label={label} title={label} onClick={onClick}
      className="h-8 w-8 rounded-full transition-transform hover:scale-110"
      style={{ background: hex, border: on ? '4px solid #fff' : '3px solid rgba(255,255,255,.3)', boxShadow: on ? '0 0 0 3px rgba(27,17,64,.5)' : undefined, transform: on ? 'scale(1.15)' : undefined }}
    />
  );
}

function Chips<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <>
      {items.map((i) => (
        <button key={i.id} type="button" data-on={value === i.id} className="pill" onClick={() => onChange(i.id)}>
          {i.label}
        </button>
      ))}
    </>
  );
}

export function AvatarCustomizer({ value, onChange }: { value: AvatarConfig; onChange: (a: AvatarConfig) => void }) {
  const set = (p: Partial<AvatarConfig>) => onChange({ ...value, ...p });
  return (
    <div className="flex flex-col gap-3">
      <Row label="Body colour">
        {COLORS.map((c) => <Swatch key={c.hex} hex={c.hex} label={c.name} on={value.color === c.hex} onClick={() => set({ color: c.hex })} />)}
      </Row>
      <Row label="Hair"><Chips items={HAIRS} value={value.hair} onChange={(hair) => set({ hair })} /></Row>
      {value.hair !== 'none' && (
        <Row label="Hair colour">
          {HAIR_COLORS.map((h) => <Swatch key={h} hex={h} label={h} on={value.hairColor === h} onClick={() => set({ hairColor: h })} />)}
        </Row>
      )}
      <Row label="Outfit"><Chips items={OUTFITS} value={value.outfit} onChange={(outfit) => set({ outfit })} /></Row>
      <Row label="Outfit colour">
        {COLORS.map((c) => <Swatch key={c.hex} hex={c.hex} label={c.name} on={value.outfitColor === c.hex} onClick={() => set({ outfitColor: c.hex })} />)}
      </Row>
      <Row label="Accessory"><Chips items={ACCESSORIES} value={value.accessory} onChange={(accessory) => set({ accessory })} /></Row>
      <Row label="Face"><Chips items={FACES} value={value.face} onChange={(face) => set({ face })} /></Row>
      <button type="button" className="pill self-start" onClick={() => onChange(randomAvatar())}><Icon name="dice" size={14} className="mr-1 -mt-0.5" />Surprise me</button>
    </div>
  );
}
