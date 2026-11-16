// src/engine/types.ts
import type { KeyStatsMap } from './stats';

export type SessionStatus = 'idle' | 'running' | 'complete';

export interface SessionConfig {
  /** The text the learner must type. */
  target: string;
  /** How often the live-WPM clock ticks. Default 250ms. */
  clockIntervalMs?: number;
}

export interface LastKey {
  char: string;
  correct: boolean;
  /** Monotonic counter so two identical presses still trigger a re-render. */
  seq: number;
}

export interface SessionSnapshot {
  /** Read-only: published snapshots are frozen (shallowly, including keyStats). */
  target: string;
  cursor: number;            // index of the next expected character
  correctChars: number;
  totalAttempts: number;     // every keypress aimed at a target position
  keyStats: KeyStatsMap;     // per-target-key attempt accuracy
  elapsedMs: number;
  wpm: number;
  accuracy: number;          // 0..1
  status: SessionStatus;
  lastKey: LastKey | null;   // for keyboard success/error flash
}
