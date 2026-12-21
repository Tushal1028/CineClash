'use client';
import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useGame } from '@/lib/store';
import { Backdrop, type BackdropVariant } from '@/components/ui/Backdrop';
import { Toast } from '@/components/ui/Toast';
import { Icon } from '@/components/ui/Icon';
import { SoundToggle } from '@/components/ui/SoundToggle';
import { installAudioUnlock, music } from '@/lib/sfx';
import { CheatBanner } from '@/components/game/CheatBanner';
import { useTabWatch } from '@/hooks/useTabWatch';
import { HomeScreen } from './HomeScreen';
import { SetupScreen } from './SetupScreen';
import { LobbyScreen } from './LobbyScreen';
import { GameScreen } from './GameScreen';
import { RevealScreen } from './RevealScreen';
import { FinalScreen } from './FinalScreen';

const SCREENS = {
  home: HomeScreen, setup: SetupScreen, lobby: LobbyScreen, game: GameScreen, reveal: RevealScreen, final: FinalScreen,
} as const;
const BACKDROP: Record<keyof typeof SCREENS, BackdropVariant> = {
  home: 'home', setup: 'lobby', lobby: 'lobby', game: 'game', reveal: 'reveal', final: 'final',
};

/** If a screen ever throws, show a recoverable message instead of a blank page. */
class ScreenBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null; key: string }> {
  state = { error: null as Error | null, key: this.props.resetKey };
  static getDerivedStateFromError(error: Error) { return { error }; }
  static getDerivedStateFromProps(p: { resetKey: string }, s: { key: string }) {
    return p.resetKey !== s.key ? { error: null, key: p.resetKey } : null; // a new screen gets a fresh start
  }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('Screen crashed:', error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="glass max-w-md rounded-[2rem] p-6">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white/20"><Icon name="warn" size={34} /></div>
          <h2 className="mt-2 text-2xl font-bold">Oops, something broke</h2>
          <p className="mt-1 text-sm text-white/80">{this.state.error.message}</p>
          <button className="chunky mt-4" style={{ background: 'linear-gradient(#ffd23f,#ffa21a)', ['--edge' as string]: '#b86a00' } as React.CSSProperties} onClick={() => location.reload()}>
            Reload (you&apos;ll rejoin your seat)
          </button>
        </div>
      </div>
    );
  }
}

export default function App() {
  const screen = useGame((s) => s.screen);
  const Screen = SCREENS[screen];
  const isGuesser = useGame((s) => !!s.turn && s.turn.clueGiverId !== s.myId);
  // Background music starts with the first tap or key press (browsers block sound before that) and follows the mute switch.
  useEffect(() => { installAudioUnlock(); music.start(); return () => music.stop(); }, []);
  // Guessers who leave the tab during a turn get reported to the server (it runs the 6s rule and the vote).
  useTabWatch(screen === 'game' && isGuesser);
  return (
    <main className="relative h-dvh w-full overflow-hidden">
      <Backdrop variant={BACKDROP[screen]} />
      {/* Enter-only transition: an exit animation (AnimatePresence "wait") could hang and leave a blank screen. */}
      <motion.div
        key={screen}
        className="absolute inset-0 z-10"
        initial={{ opacity: 0, scale: 0.96, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
      >
        <ScreenBoundary resetKey={screen}><Screen /></ScreenBoundary>
      </motion.div>
      {(screen === 'home' || screen === 'setup') && <div className="absolute bottom-2 left-2 z-20"><SoundToggle /></div>}
      <CheatBanner />
      <Toast />
    </main>
  );
}
