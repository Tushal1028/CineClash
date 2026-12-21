import type { HintCount } from '@shared/hints';
import type { AvatarConfig, Filters, Hints, Reaction, Stroke } from '@shared/types';

/**
 * Everything the UI can ask the game to do. Phase 1 = MockTransport (simulated players),
 * Phase 2 = SocketTransport (Socket.IO). Screens only ever talk to this interface.
 */
export interface Transport {
  createRoom(name: string, avatar: AvatarConfig): void;
  joinRoom(code: string, name: string, avatar: AvatarConfig): void;
  leaveRoom(): void;
  setReady(ready: boolean): void;
  updateFilters(filters: Filters): void;
  startGame(): void;
  guess(text: string): void;
  submitHint(field: keyof Hints, count: HintCount): void;
  submitStory(text: string): void;
  addStroke(stroke: Stroke): void;
  undoStroke(): void;
  clearStrokes(): void;
  react(reaction: Reaction): void;
  playAgain(): void;
  backToLobby(): void;
  /** Host only: finish the game now and show the leaderboard. */
  endGame(): void;
  tabAway(): void;
  tabBack(): void;
  voteCheat(id: string, yes: boolean): void;
}
