import { useEffect, useRef } from 'react';
import type { FeedItem, Turn } from '@shared/types';

/**
 * Calls `onItem` once for every NEW feed item of the current turn (never for what was already there when the turn
 * or the screen mounted). Works the same with the mock and the real server, because it only watches the feed.
 */
export function useFeedEvents(turn: Turn | null, onItem: (f: FeedItem) => void) {
  const seen = useRef<string | null>(null);
  const turnKey = useRef<string>('');
  const cb = useRef(onItem);
  cb.current = onItem;

  useEffect(() => {
    if (!turn) return;
    const feed = turn.feed;
    const key = `${turn.index}`;
    if (turnKey.current !== key) {
      turnKey.current = key;
      seen.current = feed.length ? feed[feed.length - 1].id : null;
      return;
    }
    const lastSeen = feed.findIndex((f) => f.id === seen.current);
    const fresh = feed.slice(lastSeen + 1);
    if (!fresh.length) return;
    seen.current = feed[feed.length - 1].id;
    fresh.forEach((f) => cb.current(f));
  }, [turn]);
}
