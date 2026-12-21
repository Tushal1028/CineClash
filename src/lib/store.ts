import { create } from 'zustand';
import { randomAvatar } from '@shared/avatar';
import type { AvatarConfig, Reveal, Room, Turn } from '@shared/types';
import { MockTransport } from '@/mock/mockTransport';
import { SocketTransport } from './socketTransport';
import type { Transport } from './transport';

export type Screen = 'home' | 'setup' | 'lobby' | 'game' | 'reveal' | 'final';
export type SetupMode = 'create' | 'join';

export interface GameStore {
  screen: Screen;
  setupMode: SetupMode;
  myId: string;
  name: string;
  avatar: AvatarConfig;
  room: Room | null;
  turn: Turn | null;
  reveal: Reveal | null;
  notice: string | null;
  setScreen: (s: Screen, mode?: SetupMode) => void;
  setProfile: (p: Partial<Pick<GameStore, 'name' | 'avatar'>>) => void;
  setNotice: (n: string | null) => void;
}

function loadProfile(): { name: string; avatar: AvatarConfig } {
  try {
    const raw = localStorage.getItem('cineclash:profile');
    if (raw) return JSON.parse(raw);
  } catch {}
  return { name: '', avatar: randomAvatar() };
}

export const useGame = create<GameStore>((set, get) => ({
  screen: 'home',
  setupMode: 'create',
  myId: '',
  ...loadProfile(),
  room: null,
  turn: null,
  reveal: null,
  notice: null,
  setScreen: (screen, mode) => set({ screen, ...(mode ? { setupMode: mode } : {}) }),
  setProfile: (p) => {
    set(p);
    const { name, avatar } = get();
    try { localStorage.setItem('cineclash:profile', JSON.stringify({ name, avatar })); } catch {}
  },
  setNotice: (notice) => set({ notice }),
}));

/** Real multiplayer by default; add ?mock=1 to the URL to play offline against simulated bots. */
const useMock = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('mock');
export const transport: Transport = useMock ? new MockTransport(useGame) : new SocketTransport(useGame);

// Dev-only handle for poking at state from the console (e.g. __game.setState({ screen: 'final' })).
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  const w = window as unknown as { __game: typeof useGame; __transport: Transport };
  w.__game = useGame;
  w.__transport = transport;
}
