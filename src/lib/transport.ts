import type { HintCount } from '@shared/hints';
import type { AvatarConfig, Filters, GameSettings, Hints, Reaction, Stroke } from '@shared/types';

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
  /** Host, lobby: game mode, number of rounds, which stages are on. */
  updateSettings(settings: GameSettings): void;
  startGame(): void;
  guess(text: string): void;
  /** Build phase: choose how many words of a hint to reveal (null removes it). Nothing is shown to guessers until `sendStage`. */
  setHint(field: keyof Hints, count: HintCount | null): void;
  /** Build phase of the emoji stage: the whole tray ("|" separates words). */
  setEmojis(tray: string[]): void;
  /** The 7th emoji, once the bonus slot has unlocked. */
  setBonusEmoji(emoji: string): void;
  /** "Send hints" / "Send emojis": reveal everything at once and start the guessing timer. */
  sendStage(): void;
  /** Clue giver: swap the movie for a new one. */
  skipMovie(): void;
  /** Host: add time to the current phase. */
  extendTimer(): void;
  /** A floating emoji reaction (rate-limited by the server). */
  sendEmojiReaction(emoji: string): void;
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
