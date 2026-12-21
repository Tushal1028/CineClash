import {
  EMOJI_MAX, FEWER_EMOJI_BONUS, FIRST_BONUS, STAGE_MS, STAGE_POINTS, STEAL_BONUS, STREAK_BONUS, STREAK_MAX_STEPS, TEAM_BONUS, TIME_BONUS_MAX,
} from './constants';
import type { ScoreTag, Stage } from './types';

/** Base points for the stage plus a bonus that decays over the guessing phase. */
export function pointsFor(stage: Stage, msLeftInStage: number, stageMs: number = STAGE_MS): number {
  const frac = Math.max(0, Math.min(1, msLeftInStage / stageMs));
  return STAGE_POINTS[stage] + Math.round(TIME_BONUS_MAX * frac);
}

export interface ScoreInput {
  stage: Stage;
  /** Time left in the guessing phase, measured against its nominal length so a host extension never pays extra. */
  msLeft: number;
  guessMs: number;
  /** Emojis visible to the guessers right now (tray + bonus). Only used in the emoji stage. */
  emojiCount?: number;
  /** First correct guess of this movie. */
  first: boolean;
  /** The guesser's streak counting this movie (1 = first in a row). */
  streak: number;
  /** Guessed correctly while another player's wrong guess was still hot. */
  steal: boolean;
  /** Team mode: the guesser is on the clue giver's team. */
  teammate?: boolean;
}

export interface ScoreResult {
  points: number;
  base: number;
  time: number;
  bonus: Partial<Record<ScoreTag, number>>;
  tags: ScoreTag[];
}

/** Everything one correct guess earns. Pure, so the server, the mock and the tests all agree. */
export function scoreGuess(i: ScoreInput): ScoreResult {
  const base = STAGE_POINTS[i.stage];
  const time = pointsFor(i.stage, i.msLeft, i.guessMs) - base;
  const bonus: Partial<Record<ScoreTag, number>> = {};
  if (i.first) bonus.first = FIRST_BONUS;
  if (i.streak >= 2) bonus.streak = STREAK_BONUS * Math.min(i.streak - 1, STREAK_MAX_STEPS);
  if (i.steal) bonus.steal = STEAL_BONUS;
  if (i.stage === 'emoji' && i.emojiCount !== undefined) {
    const unused = Math.max(0, EMOJI_MAX - i.emojiCount);
    if (unused > 0) bonus.fewer = FEWER_EMOJI_BONUS * unused;
  }
  if (i.teammate) bonus.team = TEAM_BONUS;
  const tags = Object.keys(bonus) as ScoreTag[];
  const points = base + time + tags.reduce((n, t) => n + (bonus[t] ?? 0), 0);
  return { points, base, time, bonus, tags };
}
