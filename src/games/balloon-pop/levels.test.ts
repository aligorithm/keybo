// src/games/balloon-pop/levels.test.ts
import { describe, it, expect } from 'vitest';
import { balloonLevel, MAX_LEVEL } from './levels';
import { ROUND_MS } from './BalloonPopGame';

describe('balloonLevel', () => {
  it('ramps goal, rise and spawn pacing monotonically up the ladder', () => {
    for (let l = 1; l < MAX_LEVEL; l++) {
      const a = balloonLevel(l);
      const b = balloonLevel(l + 1);
      expect(b.popGoal).toBeGreaterThan(a.popGoal);
      expect(b.riseMs).toBeLessThan(a.riseMs);
      expect(b.spawnMs).toBeLessThan(a.spawnMs);
    }
  });

  it('clamps out-of-range levels onto the ladder', () => {
    expect(balloonLevel(0)).toEqual(balloonLevel(1));
    expect(balloonLevel(42)).toEqual(balloonLevel(MAX_LEVEL));
  });

  it('steps word tiers up through the ladder', () => {
    expect(balloonLevel(1).tier).toBe(1);
    expect(balloonLevel(4).tier).toBe(2);
    expect(balloonLevel(8).tier).toBe(3);
  });

  it('keeps the goal reachable: spawns available in a round exceed the goal', () => {
    for (let l = 1; l <= MAX_LEVEL; l++) {
      const { popGoal, spawnMs } = balloonLevel(l);
      expect(Math.floor(ROUND_MS / spawnMs)).toBeGreaterThan(popGoal);
    }
  });
});
