// src/engine/stats.ts

export interface KeyStat {
  attempts: number;
  correct: number;
}

export type KeyStatsMap = Record<string, KeyStat>;

export function emptyKeyStats(): KeyStatsMap {
  return {};
}

export function recordAttempt(stats: KeyStatsMap, key: string, correct: boolean): KeyStatsMap {
  const prev = stats[key] ?? { attempts: 0, correct: 0 };
  return {
    ...stats,
    [key]: {
      attempts: prev.attempts + 1,
      correct: prev.correct + (correct ? 1 : 0),
    },
  };
}

export function keyAccuracy(stats: KeyStatsMap, key: string): number {
  const s = stats[key];
  if (!s || s.attempts === 0) return 1;
  return s.correct / s.attempts;
}

/** Up to `n` keys with the lowest accuracy, ignoring keys never attempted. */
export function weakestKeys(stats: KeyStatsMap, n: number): string[] {
  return Object.keys(stats)
    .filter((k) => stats[k].attempts > 0)
    .sort((a, b) => keyAccuracy(stats, a) - keyAccuracy(stats, b))
    .slice(0, n);
}

/** Sum two per-key stat maps into a new map (inputs unchanged). */
export function mergeKeyStats(a: KeyStatsMap, b: KeyStatsMap): KeyStatsMap {
  const out: KeyStatsMap = { ...a };
  for (const key of Object.keys(b)) {
    const av = out[key] ?? { attempts: 0, correct: 0 };
    const bv = b[key];
    out[key] = { attempts: av.attempts + bv.attempts, correct: av.correct + bv.correct };
  }
  return out;
}
