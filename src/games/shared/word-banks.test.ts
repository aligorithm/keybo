// src/games/shared/word-banks.test.ts
import { describe, it, expect } from 'vitest';
import { wordsInTier, wordsForTier, gamePoolForTier, tierForLessons } from './word-banks';

describe('word banks', () => {
  it('tiers hold 20+ child-friendly lowercase words', () => {
    for (const tier of [1, 2, 3] as const) {
      const words = wordsInTier(tier);
      expect(words.length).toBeGreaterThanOrEqual(20);
      for (const w of words) {
        expect(w).toMatch(/^[a-z]+$/);
        expect(w.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('draws the requested count from the tier', () => {
    const words = wordsForTier(2, 12, () => 0);
    expect(words).toHaveLength(12);
    for (const w of words) expect(wordsInTier(2)).toContain(w);
  });

  it('never repeats the immediately previous word', () => {
    // Constant rand would normally pin one index; the no-repeat nudge walks the pool.
    const words = wordsForTier(1, 10, () => 0.999);
    for (let i = 1; i < words.length; i++) {
      expect(words[i]).not.toBe(words[i - 1]);
    }
  });

  it('tierForLessons climbs with completed lessons', () => {
    expect(tierForLessons([])).toBe(1);
    expect(tierForLessons(['home', 'top'])).toBe(1);
    expect(tierForLessons(['home', 'top', 'bottom'])).toBe(2);
    expect(tierForLessons(['home', 'top', 'bottom', 'capitals', 'common-words', 'full-alphabet'])).toBe(3);
  });

  describe('gamePoolForTier', () => {
    it('builds a big pool: current tier plus the next, so rounds never repeat', () => {
      for (const tier of [1, 2, 3] as const) {
        const pool = gamePoolForTier(tier);
        // A 60s round at 2s spawn cadence releases at most ~30 balloons.
        expect(pool.length).toBeGreaterThanOrEqual(40);
        for (const w of wordsInTier(tier)) expect(pool).toContain(w);
        // No duplicate entries: a full round can run without repeating a word.
        expect(new Set(pool).size).toBe(pool.length);
      }
    });

    it('is sorted short → long, so sequential spawns ramp word length', () => {
      for (const tier of [1, 2, 3] as const) {
        const pool = gamePoolForTier(tier);
        for (let i = 1; i < pool.length; i++) {
          expect(pool[i].length).toBeGreaterThanOrEqual(pool[i - 1].length);
        }
        // The ramp actually climbs: last words are longer than first words.
        expect(pool[pool.length - 1].length).toBeGreaterThan(pool[0].length);
      }
    });

    it('tier 3 tops up with the tier below (no higher tier exists)', () => {
      const pool = gamePoolForTier(3);
      expect(pool).toContain('swing'); // a tier-2 word pads the pool
    });
  });
});
