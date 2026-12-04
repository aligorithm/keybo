// src/games/word-rain/levels.test.ts
import { describe, it, expect } from 'vitest';
import { rainLevel, MAX_LEVEL } from './levels';

describe('rainLevel', () => {
  it('ramps goal, fall and spawn pacing monotonically up the ladder', () => {
    for (let l = 1; l < MAX_LEVEL; l++) {
      const a = rainLevel(l);
      const b = rainLevel(l + 1);
      expect(b.goalWords).toBeGreaterThan(a.goalWords);
      expect(b.fallMs).toBeLessThan(a.fallMs);
      expect(b.spawnMs).toBeLessThan(a.spawnMs);
    }
  });

  it('clamps out-of-range levels onto the ladder', () => {
    expect(rainLevel(-3)).toEqual(rainLevel(1));
    expect(rainLevel(77)).toEqual(rainLevel(MAX_LEVEL));
  });

  it('steps word tiers up through the ladder', () => {
    expect(rainLevel(2).tier).toBe(1);
    expect(rainLevel(6).tier).toBe(2);
    expect(rainLevel(10).tier).toBe(3);
  });
});
