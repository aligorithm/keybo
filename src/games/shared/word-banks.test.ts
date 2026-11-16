// src/games/shared/word-banks.test.ts
import { describe, it, expect } from 'vitest';
import { wordsInTier, wordsForTier, tierForLessons } from './word-banks';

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
});
