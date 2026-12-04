// src/games/speed-race/levels.test.ts
import { describe, it, expect } from 'vitest';
import { raceLevel, pickPassage, MAX_LEVEL } from './levels';

describe('raceLevel', () => {
  it('ramps the rival from gentle to fast across 10 levels', () => {
    expect(raceLevel(1).rivalWpm).toBeLessThan(raceLevel(5).rivalWpm);
    expect(raceLevel(5).rivalWpm).toBeLessThan(raceLevel(MAX_LEVEL).rivalWpm);
    expect(raceLevel(1).rivalWpm).toBe(18);
    expect(raceLevel(MAX_LEVEL).rivalWpm).toBe(54);
  });

  it('the idle crawl is always slower than the rival (coasting never wins)', () => {
    for (let l = 1; l <= MAX_LEVEL; l++) {
      expect(raceLevel(l).crawlWpm).toBeLessThan(raceLevel(l).rivalWpm);
      expect(raceLevel(l).crawlWpm).toBeGreaterThan(0);
    }
  });

  it('clamps out-of-range levels onto the ladder', () => {
    expect(raceLevel(0)).toEqual(raceLevel(1));
    expect(raceLevel(99)).toEqual(raceLevel(MAX_LEVEL));
  });

  it('every level has a bank of distinct passages, longer up the ladder', () => {
    for (let l = 1; l <= MAX_LEVEL; l++) {
      const { passages } = raceLevel(l);
      expect(passages.length).toBeGreaterThanOrEqual(3);
      expect(new Set(passages).size).toBe(passages.length);
    }
    const avg = (l: number) => raceLevel(l).passages.join('').length / raceLevel(l).passages.length;
    expect(avg(9)).toBeGreaterThan(avg(2));
  });
});

describe('pickPassage', () => {
  it('draws from the level bank deterministically under an injected rand', () => {
    expect(raceLevel(1).passages).toContain(pickPassage(1, () => 0));
    expect(raceLevel(7).passages).toContain(pickPassage(7, () => 0.99));
    expect(pickPassage(1, () => 0)).not.toBe(pickPassage(1, () => 0.99)); // variety
  });
});
