// src/engine/scoring.ts

/** Words per minute using the standard "5 characters = 1 word" convention,
 *  based on correctly-typed characters. Returns 0 before any time elapses. */
export function computeWPM(correctChars: number, elapsedMs: number): number {
  if (elapsedMs <= 0) return 0;
  const minutes = elapsedMs / 60_000;
  return correctChars / 5 / minutes;
}

/** Fraction of key attempts that were correct, in [0, 1].
 *  With no attempts yet, returns 1 (vacuously accurate). */
export function computeAccuracy(correctAttempts: number, totalAttempts: number): number {
  if (totalAttempts <= 0) return 1;
  return correctAttempts / totalAttempts;
}
