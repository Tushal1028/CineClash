import { useEffect, useState } from 'react';

export interface Viewport {
  w: number;
  h: number;
  landscape: boolean;
  /** A phone held sideways: wide but very short. Gets the two-column layout. */
  phoneLandscape: boolean;
  /** A phone held upright with too little room for the full layout. Gets a "rotate" hint. */
  tightPortrait: boolean;
  /** Short screens: smaller timer, fewer decorations. */
  short: boolean;
}

const read = (): Viewport => {
  const w = typeof window === 'undefined' ? 1024 : window.innerWidth;
  const h = typeof window === 'undefined' ? 768 : window.innerHeight;
  const landscape = w > h;
  return { w, h, landscape, phoneLandscape: landscape && h < 520, tightPortrait: !landscape && w < 640 && (w < 350 || h < 600), short: h < 720 };
};

/** Live window size plus the layout flags the game screen uses to adapt to phones. */
export function useViewport(): Viewport {
  const [v, setV] = useState<Viewport>(read);
  useEffect(() => {
    const on = () => setV(read());
    on();
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on); };
  }, []);
  return v;
}
