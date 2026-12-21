'use client';
import dynamic from 'next/dynamic';

// The whole game is client-only (WebGL, sockets, randomness) — skip SSR.
const App = dynamic(() => import('@/screens/App'), {
  ssr: false,
  loading: () => (
    <div className="grid h-dvh place-items-center bg-ink text-2xl font-bold">Loading CineClash…</div>
  ),
});

export default function ClientApp() {
  return <App />;
}
