// src/engine/scoring.test.ts
import { describe, it, expect } from 'vitest';
import { computeWPM, computeAccuracy } from './scoring';

describe('computeWPM', () => {
  it('returns 0 before any time has elapsed', () => {
    expect(computeWPM(50, 0)).toBe(0);
  });
  it('computes WPM from correct chars and elapsed ms (5 chars = 1 word)', () => {
    // 200 correct chars in 4 minutes -> (200/5)/4 = 10 WPM
    expect(computeWPM(200, 4 * 60_000)).toBeCloseTo(10, 5);
  });
  it('scales up when the same chars are typed faster', () => {
    expect(computeWPM(200, 2 * 60_000)).toBeCloseTo(20, 5);
  });
});

describe('computeAccuracy', () => {
  it('is 1.0 when there have been no attempts', () => {
    expect(computeAccuracy(0, 0)).toBe(1);
  });
  it('is the fraction of attempts that were correct', () => {
    expect(computeAccuracy(9, 10)).toBeCloseTo(0.9, 5);
  });
});
