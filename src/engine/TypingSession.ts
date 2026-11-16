// src/engine/TypingSession.ts
import { computeWPM, computeAccuracy } from './scoring';
import { recordAttempt, type KeyStatsMap } from './stats';
import type { SessionConfig, SessionSnapshot, SessionStatus, LastKey } from './types';

export class TypingSession {
  private readonly target: string;
  private readonly clockIntervalMs: number;
  private cursor = 0;
  private correctChars = 0;
  private totalAttempts = 0;
  private keyStats: KeyStatsMap = {};
  private status: SessionStatus = 'idle';
  private startTime: number | null = null;
  private elapsedMs = 0;
  private lastKey: LastKey | null = null;
  private seq = 0;
  private clockHandle: ReturnType<typeof setInterval> | null = null;
  private disposed = false;
  private readonly listeners = new Set<() => void>();
  private cachedSnapshot: SessionSnapshot;

  constructor(config: SessionConfig) {
    this.target = config.target;
    this.clockIntervalMs = config.clockIntervalMs ?? 250;
    this.cachedSnapshot = this.buildSnapshot();
  }

  /** useSyncExternalStore integration. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SessionSnapshot => this.cachedSnapshot;

  /** Feed one normalized character to the session. */
  handleKey(char: string): void {
    if (this.disposed) return; // disposed sessions stay inert — no clock leaks
    if (this.status === 'complete') return;
    if (char.length !== 1) return;
    if (this.cursor >= this.target.length) return;

    this.startClockIfNeeded();
    const expected = this.target[this.cursor];
    const correct = char === expected;

    this.totalAttempts += 1;
    this.keyStats = recordAttempt(this.keyStats, expected, correct);
    this.lastKey = { char: expected, correct, seq: ++this.seq };

    if (correct) {
      this.correctChars += 1;
      this.cursor += 1;
      if (this.cursor >= this.target.length) {
        this.status = 'complete';
        this.stopClock();
      }
    }
    this.notify();
  }

  /** Release the clock timer and drop subscribers. Call on unmount. */
  dispose(): void {
    this.disposed = true;
    this.stopClock();
    this.listeners.clear();
  }

  private startClockIfNeeded(): void {
    if (this.startTime === null) {
      this.startTime = Date.now();
      this.status = 'running';
      this.clockHandle = setInterval(() => this.tick(), this.clockIntervalMs);
    }
  }

  private tick(): void {
    if (this.startTime !== null) {
      this.elapsedMs = Date.now() - this.startTime;
      this.notify();
    }
  }

  private stopClock(): void {
    if (this.startTime !== null) {
      this.elapsedMs = Date.now() - this.startTime;
    }
    if (this.clockHandle !== null) {
      clearInterval(this.clockHandle);
      this.clockHandle = null;
    }
  }

  private notify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  private buildSnapshot(): SessionSnapshot {
    // Snapshots are read-only: recordAttempt always allocates a fresh
    // keyStats map, so freezing the published one can never break the engine.
    return Object.freeze({
      target: this.target,
      cursor: this.cursor,
      correctChars: this.correctChars,
      totalAttempts: this.totalAttempts,
      keyStats: Object.freeze(this.keyStats),
      elapsedMs: this.elapsedMs,
      wpm: computeWPM(this.correctChars, this.elapsedMs),
      accuracy: computeAccuracy(this.correctChars, this.totalAttempts),
      status: this.status,
      lastKey: this.lastKey,
    });
  }
}
