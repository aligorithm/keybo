// src/engine/stats.test.ts
import { describe, it, expect } from 'vitest';
import { emptyKeyStats, recordAttempt, keyAccuracy, weakestKeys } from './stats';

describe('per-key stats', () => {
  it('counts attempts and correct presses per key', () => {
    let s = emptyKeyStats();
    s = recordAttempt(s, 'a', true);
    s = recordAttempt(s, 'a', false);
    s = recordAttempt(s, 'a', true);
    expect(s['a']).toEqual({ attempts: 3, correct: 2 });
  });
  it('reports per-key accuracy, defaulting to 1 for unseen keys', () => {
    let s = emptyKeyStats();
    s = recordAttempt(s, 'a', true);
    s = recordAttempt(s, 'a', false);
    expect(keyAccuracy(s, 'a')).toBeCloseTo(0.5, 5);
    expect(keyAccuracy(s, 'z')).toBe(1);
  });
  it('lists the least-accurate keys first', () => {
    let s = emptyKeyStats();
    s = recordAttempt(s, 'a', true);   // 1.0
    s = recordAttempt(s, 'b', false);  // 0.0
    s = recordAttempt(s, 'c', true);
    s = recordAttempt(s, 'c', false);  // 0.5
    expect(weakestKeys(s, 2)).toEqual(['b', 'c']);
  });
  it('is immutable — recordAttempt returns a new map', () => {
    const s = emptyKeyStats();
    const s2 = recordAttempt(s, 'a', true);
    expect(s).not.toBe(s2);
    expect(s2['a']).toBeDefined();
  });
});
