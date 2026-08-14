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

import { mergeKeyStats } from './stats';

describe('mergeKeyStats', () => {
  it('sums attempts and correct per key across two maps', () => {
    const a = { a: { attempts: 2, correct: 1 }, s: { attempts: 1, correct: 1 } };
    const b = { a: { attempts: 3, correct: 3 }, d: { attempts: 1, correct: 0 } };
    expect(mergeKeyStats(a, b)).toEqual({
      a: { attempts: 5, correct: 4 },
      s: { attempts: 1, correct: 1 },
      d: { attempts: 1, correct: 0 },
    });
  });
  it('returns a new map and does not mutate inputs', () => {
    const a = { a: { attempts: 1, correct: 1 } };
    const b = { a: { attempts: 1, correct: 0 } };
    const merged = mergeKeyStats(a, b);
    expect(merged).not.toBe(a);
    expect(a.a).toEqual({ attempts: 1, correct: 1 }); // unchanged
  });
  it('handles empty maps', () => {
    expect(mergeKeyStats({}, { a: { attempts: 1, correct: 1 } })).toEqual({
      a: { attempts: 1, correct: 1 },
    });
  });
});
