// src/games/meteor-defense/levels.test.ts
import { describe, it, expect } from 'vitest';
import { meteorLevel, MAX_LEVEL } from './levels';

describe('meteorLevel', () => {
  it('ramps wave count up and fall time down through the ladder', () => {
    expect(meteorLevel(1).wavesToWin).toBe(2);
    expect(meteorLevel(MAX_LEVEL).wavesToWin).toBe(6);
    for (let l = 1; l < MAX_LEVEL; l++) {
      expect(meteorLevel(l + 1).wavesToWin).toBeGreaterThanOrEqual(meteorLevel(l).wavesToWin);
      expect(meteorLevel(l + 1).fallScale).toBeLessThan(meteorLevel(l).fallScale);
    }
    expect(meteorLevel(1).fallScale).toBeGreaterThan(1); // calmer than base
    expect(meteorLevel(MAX_LEVEL).fallScale).toBeLessThan(1); // brisker than base
  });

  it('clamps out-of-range levels onto the ladder', () => {
    expect(meteorLevel(0)).toEqual(meteorLevel(1));
    expect(meteorLevel(99)).toEqual(meteorLevel(MAX_LEVEL));
  });

  it('steps word tiers up through the ladder', () => {
    expect(meteorLevel(1).tier).toBe(1);
    expect(meteorLevel(5).tier).toBe(2);
    expect(meteorLevel(9).tier).toBe(3);
  });
});
