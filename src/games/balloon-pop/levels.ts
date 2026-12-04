// src/games/balloon-pop/levels.ts
// Level tuning for balloon pop: a pop goal per round, faster rises and
// spawns up the ladder, and word tiers that step up every few rungs.
// Pure data + pure functions; the component stays a thin shell.

import { MAX_GAME_LEVEL } from '../../storage/progress';
import type { WordTier } from '../shared/word-banks';

export const MAX_LEVEL = MAX_GAME_LEVEL;

export interface BalloonLevel {
  level: number;
  /** Pops before the horn to clear the level. */
  popGoal: number;
  /** Base rise time (bottom -> top); still ramps down per pop in the logic. */
  riseMs: number;
  /** Ms between balloon releases. */
  spawnMs: number;
  /** Word tier band the round's pool draws from. */
  tier: WordTier;
}

/** Level tuning; out-of-range levels clamp onto the ladder. */
export function balloonLevel(level: number): BalloonLevel {
  const l = Math.min(MAX_LEVEL, Math.max(1, Math.round(level)));
  return {
    level: l,
    popGoal: 6 + 2 * l,       // 8 at level 1 .. 26 at level 10
    riseMs: 9000 - 500 * l,   // 8.5s .. 4s
    spawnMs: 2200 - 120 * l,  // 2.08s .. 1s
    tier: l <= 3 ? 1 : l <= 7 ? 2 : 3,
  };
}
