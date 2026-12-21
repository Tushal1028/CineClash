import { EMOJI_MAX, REACTION_EMOJIS } from './constants';

/** The word separator in an emoji tray. */
export const EMOJI_SEP = '|';
const MAX_TRAY_ITEMS = EMOJI_MAX * 2 + 2; // generous cap on raw input length before normalising

// Anything that spells a letter or a number: digits/#/* and keycaps, regional indicators (flags), the enclosed
// alphanumerics block (🅰 🅱 🆎 🆑 🆗 …), enclosed ideographs (🈁 …), input-symbol emojis (🔤 🔠 🔢), 🔟, 💯, Ⓜ, ℹ, ©, ®, ™
// and the tag characters that encode subdivision flags.
const LETTER_OR_NUMBER = /[0-9#*\u20E3\u24C2\u2139\u00A9\u00AE\u2122\u{1F170}-\u{1F1FF}\u{1F200}-\u{1F2FF}\u{1F520}-\u{1F524}\u{1F51F}\u{1F4AF}\u{E0020}-\u{E007F}]/u;
const ONLY_EMOJI_PARTS = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200D|\uFE0F)+$/u;
const STARTS_PICTOGRAPH = /^\p{Extended_Pictographic}/u;

type SegmenterCtor = new (l?: string, o?: { granularity: 'grapheme' }) => { segment(s: string): Iterable<{ segment: string }> };
const Segmenter = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter;

/** Splits a string into user-perceived characters (a family or flag emoji is one). */
export function graphemes(s: string): string[] {
  if (Segmenter) return Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment);
  return Array.from(s);
}

/** True for exactly one real pictograph emoji. Letters, numbers, keycaps and flags are all refused. */
export function isAllowedEmoji(e: unknown): e is string {
  if (typeof e !== 'string' || !e || e.length > 32) return false;
  if (graphemes(e).length !== 1) return false;
  return STARTS_PICTOGRAPH.test(e) && ONLY_EMOJI_PARTS.test(e) && !LETTER_OR_NUMBER.test(e);
}

export type TrayResult = { ok: true; tray: string[] } | { ok: false; error: string };

/**
 * Validates and tidies an emoji tray: only allowed emojis and "|" separators, at most EMOJI_MAX emojis,
 * no leading, trailing or doubled separators. Used by the server (authoritative) and the UI.
 */
export function normalizeTray(raw: unknown, max: number = EMOJI_MAX): TrayResult {
  if (!Array.isArray(raw) || raw.length > MAX_TRAY_ITEMS) return { ok: false, error: 'That tray is not valid' };
  const out: string[] = [];
  let count = 0;
  for (const item of raw) {
    if (item === EMOJI_SEP) {
      if (out.length && out[out.length - 1] !== EMOJI_SEP) out.push(EMOJI_SEP);
      continue;
    }
    if (!isAllowedEmoji(item)) return { ok: false, error: 'Letters, numbers and flags aren’t allowed — pick a picture emoji' };
    if (++count > max) return { ok: false, error: `Up to ${max} emojis` };
    out.push(item);
  }
  while (out[out.length - 1] === EMOJI_SEP) out.pop();
  return { ok: true, tray: out };
}

export const emojiCount = (tray: string[]) => tray.filter((e) => e !== EMOJI_SEP).length;

export const isReactionEmoji = (e: unknown): e is string => typeof e === 'string' && REACTION_EMOJIS.includes(e);

/** The picker's palette. Every entry passes `isAllowedEmoji` (a test enforces it). */
export const EMOJI_GROUPS: { id: string; label: string; icon: string; emojis: string[] }[] = [
  { id: 'faces', label: 'Faces', icon: '😀', emojis: Array.from('😀😂🥹😍🤩😎🥶🥵😱😭😡🤔🤫🤪😴🤮🤠🥳😈👻💀🤡👽🤖😇🤯🥺😏🙄😬🤑😷🤕🤧') },
  { id: 'people', label: 'People', icon: '🧑', emojis: ['👶', '🧒', '👩', '👨', '🧓', '👸', '🤴', '🦸', '🦹', '🧙', '🧛', '🧟', '🧞', '🧜', '🧚', '👮', '🕵️', '👷', '💂', '🥷', '🧑‍🚀', '🧑‍🎤', '🧑‍🍳', '🧑‍⚕️', '🧑‍🎓', '🤰', '👫', '👪', '💃', '🕺', '🏃', '🧗'] },
  { id: 'body', label: 'Hands', icon: '👍', emojis: ['👍', '👎', '👏', '🙌', '🤝', '🙏', '💪', '🦾', '👀', '👂', '👃', '👄', '🧠', '🫀', '🦷', '🦴', '💋', '✌️', '🤞', '👋', '🤟', '☝️', '👊', '🖐️'] },
  { id: 'animals', label: 'Animals', icon: '🐶', emojis: Array.from('🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🦅🦆🦉🦇🐺🐗🐴🦄🐝🐛🦋🐌🐞🦂🐢🐍🦖🦕🐙🦑🦀🐠🐬🐳🦈🐊🐅🐆🦓🦍🐘🦏🐪🦒🐕🐈🐀') },
  { id: 'nature', label: 'Nature', icon: '🌍', emojis: ['🌍', '🌙', '⭐', '🌟', '✨', '⚡', '🔥', '🌈', '☀️', '☁️', '🌧️', '⛈️', '❄️', '☃️', '🌊', '💧', '🌸', '🌹', '🌴', '🌵', '🍀', '🍁', '🌲', '🌋', '🏔️', '🏝️', '🌪️', '💥', '🪐', '☄️'] },
  { id: 'food', label: 'Food', icon: '🍕', emojis: Array.from('🍎🍌🍇🍓🍒🍑🥭🍍🥥🥑🍅🌽🥕🍞🧀🥚🍳🥓🍔🍟🍕🌭🌮🍿🍩🍪🎂🍰🍫🍬🍭☕🍺🍷🍸🥂🍾🔪') },
  { id: 'travel', label: 'Travel', icon: '🚀', emojis: ['🚗', '🚕', '🚌', '🚓', '🚑', '🚒', '🚜', '🏍️', '🚲', '🚂', '🚀', '✈️', '🛸', '🚁', '⛵', '🚢', '⚓', '🏠', '🏰', '🗼', '🗽', '🏟️', '🌉', '🏥', '🏫', '🎡', '🎢', '🏖️'] },
  { id: 'fun', label: 'Fun', icon: '🎬', emojis: Array.from('⚽🏀🏈⚾🎾🏐🎱🥊🥋🏆🥇🎯🎲🎮🎰🎭🎨🎬🎤🎧🎸🎹🥁🎺🎻🎪🎩🎣') },
  { id: 'things', label: 'Things', icon: '💡', emojis: ['📱', '💻', '⌨️', '📷', '📺', '📞', '💡', '🔦', '🔑', '🔒', '🔨', '🔧', '⚔️', '🛡️', '🔫', '💣', '🧨', '💰', '💎', '💍', '👑', '👓', '🕶️', '🎒', '☂️', '🧸', '🎁', '🎈', '📦', '📚', '✏️', '📝', '✉️', '💊', '💉', '🔬', '🔭', '🧲', '⏰', '⌛', '🪄', '🪓', '🛏️', '🚪', '🧳', '🕯️'] },
  { id: 'symbols', label: 'Symbols', icon: '❤️', emojis: ['❤️', '💔', '💕', '💘', '💤', '💢', '💫', '💦', '💨', '🚫', '⛔', '❗', '❓', '⚠️', '♻️', '🔔', '🔇', '🔊', '➕', '➖', '➡️', '⬅️', '⬆️', '⬇️', '🔴', '🟢', '🔵', '⚫', '⚪', '🟡', '🔺', '🔻', '☠️', '☢️', '☣️', '♾️', '🏁', '🚩'] },
];
