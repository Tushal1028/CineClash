import type { Accessory, AvatarConfig, Face, HairStyle, OutfitStyle } from './types';

export const COLORS = [
  { name: 'Bubblegum', hex: '#ff5fa8' },
  { name: 'Mango', hex: '#ffab2e' },
  { name: 'Lemon', hex: '#ffe135' },
  { name: 'Lime', hex: '#7ddc3c' },
  { name: 'Mint', hex: '#2ee6a8' },
  { name: 'Sky', hex: '#33b8ff' },
  { name: 'Grape', hex: '#9b6bff' },
  { name: 'Tomato', hex: '#ff5448' },
  { name: 'Peach', hex: '#ffa07a' },
  { name: 'Ocean', hex: '#2a7bff' },
  { name: 'Orchid', hex: '#d86cff' },
  { name: 'Teal', hex: '#17c3c3' },
];
export const COLOR_HEX = COLORS.map((c) => c.hex);

export const HAIR_COLORS = ['#2b1b17', '#5a3825', '#e8c15a', '#ff5fa8', '#33b8ff', '#9b6bff', '#f4f4f4', '#ff6a3d'];

export const HAIRS: { id: HairStyle; label: string }[] = [
  { id: 'none', label: 'Bald' },
  { id: 'tuft', label: 'Tuft' },
  { id: 'spikes', label: 'Spikes' },
  { id: 'bob', label: 'Bob' },
  { id: 'mohawk', label: 'Mohawk' },
  { id: 'afro', label: 'Afro' },
];
export const OUTFITS: { id: OutfitStyle; label: string }[] = [
  { id: 'tee', label: 'Tee' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'overalls', label: 'Overalls' },
];
export const ACCESSORIES: { id: Accessory; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'shades', label: 'Shades' },
  { id: 'crown', label: 'Crown' },
  { id: 'cap', label: 'Cap' },
  { id: 'headphones', label: 'Phones' },
  { id: 'bowtie', label: 'Bowtie' },
  { id: 'antenna', label: 'Antenna' },
];
export const FACES: { id: Face; label: string }[] = [
  { id: 'happy', label: 'Happy' },
  { id: 'wink', label: 'Wink' },
  { id: 'cool', label: 'Chill' },
  { id: 'goofy', label: 'Goofy' },
];

const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Random avatar whose body colour is not in `usedColors` (so every player looks distinct). */
export function randomAvatar(usedColors: string[] = []): AvatarConfig {
  const free = COLOR_HEX.filter((c) => !usedColors.includes(c));
  const color = pick(free.length ? free : COLOR_HEX);
  const outfitPool = COLOR_HEX.filter((c) => c !== color);
  return {
    color,
    hair: pick(HAIRS).id,
    hairColor: pick(HAIR_COLORS),
    outfit: pick(OUTFITS).id,
    outfitColor: pick(outfitPool),
    accessory: pick(ACCESSORIES).id,
    face: pick(FACES).id,
  };
}
