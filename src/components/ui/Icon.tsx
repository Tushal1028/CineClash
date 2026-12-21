'use client';
import {
  ArrowRight, BookOpen, Brain, CaseSensitive, Calendar, CircleAlert, CircleCheck, CirclePlus, CircleX, Clapperboard, Clock, Copy, Crown,
  Dices, DoorOpen, Drama, Eraser, Eye, Film, Flag, Flame, Frown, Gauge, Ghost, Globe, Hand, Heart, Hourglass, House, Landmark, Laugh,
  Lock, LogIn, LogOut, Medal, Megaphone, MessageCircle, MessageSquareText, Music, Palette, PartyPopper, PenLine, Play, RotateCcw, Rocket,
  Search, Siren, Skull, Smile, Sparkles, Star, SlidersHorizontal, Swords, Target, Timer, Trash2, Trophy, TriangleAlert, Undo2, UserRound,
  Users, WifiOff, Zap, Check, Volume2, VolumeX, History, SkipForward, Send, Smartphone, Minus, Plus, Delete, Split, TimerReset, Footprints,
  type LucideIcon,
} from 'lucide-react';

/**
 * One place that maps short string keys (also used by shared/ data, which can't import React) to SVG icons.
 * Swap the icon set here and the whole UI follows.
 */
const ICONS = {
  play: Play, plus: CirclePlus, door: DoorOpen, login: LogIn, logout: LogOut, users: Users, check: Check, ok: CircleCheck, no: CircleX,
  crown: Crown, clock: Clock, hourglass: Hourglass, sliders: SlidersHorizontal, rocket: Rocket, star: Star, music: Music, flame: Flame,
  landmark: Landmark, globe: Globe, smile: Smile, gauge: Gauge, skull: Skull, dice: Dices, swords: Swords, laugh: Laugh, heart: Heart,
  siren: Siren, ghost: Ghost, drama: Drama, hints: MessageSquareText, palette: Palette, book: BookOpen, clapper: Clapperboard,
  wifioff: WifiOff, chat: MessageCircle, type: CaseSensitive, user: UserRound, megaphone: Megaphone, search: Search, pen: PenLine,
  eraser: Eraser, undo: Undo2, trash: Trash2, calendar: Calendar, timer: Timer, target: Target, frown: Frown, trophy: Trophy,
  medal: Medal, redo: RotateCcw, home: House, lock: Lock, copy: Copy, party: PartyPopper, brain: Brain, alert: CircleAlert,
  hand: Hand, warn: TriangleAlert, sparkles: Sparkles, film: Film, arrow: ArrowRight, flag: Flag, zap: Zap, eye: Eye,
  volume: Volume2, mute: VolumeX, history: History, skip: SkipForward, send: Send, phone: Smartphone, minus: Minus, add: Plus,
  backspace: Delete, split: Split, locked: Lock, addtime: TimerReset, steps: Footprints,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name, size = 18, className = '', strokeWidth = 2.5, style,
}: { name: string; size?: number; className?: string; strokeWidth?: number; style?: React.CSSProperties }) {
  const C = (ICONS as Record<string, LucideIcon>)[name] ?? Film;
  return <C size={size} strokeWidth={strokeWidth} className={`inline-block shrink-0 ${className}`} style={style} aria-hidden />;
}

/** A coloured rounded-square badge around an icon — used for stage pills, hint cards, empty states. */
export function IconBadge({
  name, size = 20, tone = 'rgba(255,255,255,.2)', className = '',
}: { name: string; size?: number; tone?: string; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${className}`} style={{ width: size + 14, height: size + 14, background: tone, boxShadow: 'inset 0 1px 0 rgba(255,255,255,.35)' }}>
      <Icon name={name} size={size} />
    </span>
  );
}
