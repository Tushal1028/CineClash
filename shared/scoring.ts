import { STAGE_MS, STAGE_POINTS, TIME_BONUS_MAX } from './constants';
import type { Stage } from './types';

/** Base points for the stage plus a bonus that decays over the stage. */
export function pointsFor(stage: Stage, msLeftInStage: number, stageMs: number = STAGE_MS): number {
  const frac = Math.max(0, Math.min(1, msLeftInStage / stageMs));
  return STAGE_POINTS[stage] + Math.round(TIME_BONUS_MAX * frac);
}
