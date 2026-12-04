// src/games/shared/word-banks.test.ts
import { describe, it, expect } from 'vitest';
import {
  wordsInTier, wordsForTier, gameWords, roundPool, gamePoolForTier,
  spaceWords, shuffle, tierForLessons, type WordGameId,
} from './word-banks';

const GAMES: WordGameId[] = ['word-rain', 'balloon-pop', 'meteor-defense'];

describe('word banks', () => {
  it('tiers hold 60+ child-friendly lowercase words in their length bands', () => {
    const bands: Record<number, [number, number]> = { 1: [3, 4], 2: [4, 6], 3: [6, 9] };
    for (const tier of [1, 2, 3] as const) {
      const words = wordsInTier(tier);
      expect(words.length).toBeGreaterThanOrEqual(60);
      const [lo, hi] = bands[tier];
      for (const w of words) {
        expect(w).toMatch(/^[a-z]+$/);
        expect(w.length).toBeGreaterThanOrEqual(lo);
        expect(w.length).toBeLessThanOrEqual(hi);
      }
    }
  });

  it('no word appears twice anywhere: master tiers and the space pack are globally unique', () => {
    const all = [1, 2, 3].flatMap((t) => wordsInTier(t as 1 | 2 | 3)).concat([...spaceWords()]);
    expect(new Set(all).size).toBe(all.length);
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

describe('per-game slices', () => {
  it('partitions each tier: games never share a word', () => {
    for (const tier of [1, 2, 3] as const) {
      const slices = GAMES.map((g) => new Set(gameWords(g, tier)));
      const union = new Set([...slices[0], ...slices[1], ...slices[2]]);
      expect(union.size).toBe(slices[0].size + slices[1].size + slices[2].size);
      for (const g of GAMES) expect(gameWords(g, tier).length).toBeGreaterThanOrEqual(20);
    }
  });

  it('slices are drawn from the tier and deterministic', () => {
    for (const g of GAMES) {
      const a = gameWords(g, 1);
      expect(a).toEqual(gameWords(g, 1));
      for (const w of a) expect(wordsInTier(1)).toContain(w);
    }
  });

  it('the space pack is lowercase, space-flavored, and outside the master lists', () => {
    expect(spaceWords().length).toBeGreaterThanOrEqual(40);
    for (const w of spaceWords()) {
      expect(w).toMatch(/^[a-z]+$/);
      expect(w.length).toBeGreaterThanOrEqual(3);
      for (const tier of [1, 2, 3] as const) expect(wordsInTier(tier)).not.toContain(w);
    }
    expect(spaceWords()).toContain('nebula');
  });
});

describe('round pools', () => {
  it('roundPool is a shuffled copy of the game slice', () => {
    const pool = roundPool('word-rain', 1, () => 0.42);
    expect(pool).toHaveLength(gameWords('word-rain', 1).length);
    expect([...pool].sort()).toEqual([...gameWords('word-rain', 1)].sort());
  });

  it('different rand streams deal different orders (replay variety)', () => {
    let seed = 7;
    const randA = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const a = roundPool('balloon-pop', 2, randA);
    const b = roundPool('balloon-pop', 2, () => 0.5);
    expect(a).not.toEqual(b);
  });

  it('shuffle keeps every element exactly once', () => {
    const out = shuffle([1, 2, 3, 4, 5, 6, 7, 8], () => 0.99);
    expect([...out].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('gamePoolForTier', () => {
  it('builds a big pool from the game\'s own slices, so rounds never repeat', () => {
    for (const g of GAMES) {
      for (const tier of [1, 2, 3] as const) {
        const pool = gamePoolForTier(g, tier, () => 0.5);
        // A 60s round at 2s spawn cadence releases at most ~30 spawns.
        expect(pool.length).toBeGreaterThanOrEqual(40);
        for (const w of gameWords(g, tier)) expect(pool).toContain(w);
        expect(new Set(pool).size).toBe(pool.length);
      }
    }
  });

  it('is sorted short → long, so sequential spawns ramp word length', () => {
    for (const g of GAMES) {
      const pool = gamePoolForTier(g, 1, () => 0.5);
      for (let i = 1; i < pool.length; i++) {
        expect(pool[i].length).toBeGreaterThanOrEqual(pool[i - 1].length);
      }
      // The ramp actually climbs: last words are longer than first words.
      expect(pool[pool.length - 1].length).toBeGreaterThan(pool[0].length);
    }
  });

  it('never borrows another game\'s words', () => {
    const rain = new Set(gamePoolForTier('word-rain', 1, () => 0.5));
    for (const w of gamePoolForTier('balloon-pop', 1, () => 0.5)) {
      expect(rain.has(w)).toBe(false);
    }
  });
});
