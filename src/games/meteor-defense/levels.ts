// src/games/meteor-defense/levels.ts
// Level tuning for meteor defense: more waves to survive, brisker meteors,
// and word tiers that step up every few rungs. Pure data + pure functions.

import { MAX_GAME_LEVEL } from '../../storage/progress';
import type { WordTier } from '../shared/word-banks';

export const MAX_LEVEL = MAX_GAME_LEVEL;

export interface MeteorLevel {
  level: number;
  /** Survive this many waves to save the sector. */
  wavesToWin: number;
  /** Multiplies every wave's fall time: >1 calmer, <1 brisker. */
  fallScale: number;
  /** Word tier band the pool draws from. */
  tier: WordTier;
}

/** Level tuning; out-of-range levels clamp onto the ladder. */
export function meteorLevel(level: number): MeteorLevel {
  const l = Math.min(MAX_LEVEL, Math.max(1, Math.round(level)));
  return {
    level: l,
    wavesToWin: 1 + Math.ceil(l / 2), // 2 waves at L1-2 .. 6 at L9-10
    fallScale: 1.2 - 0.07 * l,        // 1.13 (calmer) .. 0.5 (brisk)
    tier: l <= 3 ? 1 : l <= 7 ? 2 : 3,
  };
}
