// src/games/word-rain/levels.ts
// Level tuning for word rain: a catch goal per round, faster falls and
// spawns up the ladder, and word tiers that step up every few rungs.
// Pure data + pure functions; the component stays a thin shell.

import { MAX_GAME_LEVEL } from '../../storage/progress';
import type { WordTier } from '../shared/word-banks';

export const MAX_LEVEL = MAX_GAME_LEVEL;

export interface RainLevel {
  level: number;
  /** Words to catch before three land to clear the level. */
  goalWords: number;
  /** Base fall time; still ramps down per clear in the logic. */
  fallMs: number;
  /** Ms between spawns. */
  spawnMs: number;
  /** Word tier band the round's pool draws from. */
  tier: WordTier;
}

/** Level tuning; out-of-range levels clamp onto the ladder. */
export function rainLevel(level: number): RainLevel {
  const l = Math.min(MAX_LEVEL, Math.max(1, Math.round(level)));
  return {
    level: l,
    goalWords: 5 + l,        // 6 at level 1 .. 15 at level 10
    fallMs: 9500 - 500 * l,  // 9s .. 4.5s
    spawnMs: 2300 - 110 * l, // 2.19s .. 1.2s
    tier: l <= 3 ? 1 : l <= 7 ? 2 : 3,
  };
}
