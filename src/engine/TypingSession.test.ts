// src/engine/TypingSession.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TypingSession } from './TypingSession';

describe('TypingSession', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts idle with a referentially-stable snapshot', () => {
    const s = new TypingSession({ target: 'hi' });
    expect(s.getSnapshot().status).toBe('idle');
    expect(s.getSnapshot()).toBe(s.getSnapshot());
  });

  it('force-correct: a wrong key does not advance the cursor', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('x');
    const snap = s.getSnapshot();
    expect(snap.cursor).toBe(0);
    expect(snap.totalAttempts).toBe(1);
    expect(snap.correctChars).toBe(0);
    expect(snap.accuracy).toBeCloseTo(0, 5);
    expect(snap.lastKey?.correct).toBe(false);
  });

  it('advances the cursor and counts a correct key', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    const snap = s.getSnapshot();
    expect(snap.cursor).toBe(1);
    expect(snap.correctChars).toBe(1);
    expect(snap.status).toBe('running');
    expect(snap.lastKey?.correct).toBe(true);
  });

  it('starts the clock on first keypress and reports elapsed time', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    vi.advanceTimersByTime(1000);
    expect(s.getSnapshot().elapsedMs).toBeGreaterThanOrEqual(1000);
    expect(s.getSnapshot().status).toBe('running');
  });

  it('completes when the whole target is typed correctly', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    s.handleKey('b');
    const snap = s.getSnapshot();
    expect(snap.status).toBe('complete');
    expect(snap.cursor).toBe(2);
  });

  it('ignores input after completion', () => {
    const s = new TypingSession({ target: 'a' });
    s.handleKey('a');
    s.handleKey('a');
    expect(s.getSnapshot().totalAttempts).toBe(1);
  });

  it('notifies subscribers on state changes', () => {
    const s = new TypingSession({ target: 'a' });
    let calls = 0;
    const unsub = s.subscribe(() => calls++);
    s.handleKey('a');
    expect(calls).toBeGreaterThan(0);
    unsub();
    s.handleKey('a'); // ignored (complete) and unsubscribed anyway
  });

  it('stops its clock on dispose', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    s.dispose();
    const before = s.getSnapshot().elapsedMs;
    vi.advanceTimersByTime(5000);
    expect(s.getSnapshot().elapsedMs).toBe(before); // no more ticking
  });

  it('ignores keys after dispose: no clock restarts (hardened dispose guard)', () => {
    const s = new TypingSession({ target: 'ab' });
    s.dispose();
    expect(() => s.handleKey('a')).not.toThrow();
    vi.advanceTimersByTime(5000);
    expect(s.getSnapshot().status).toBe('idle'); // clock never started
    expect(s.getSnapshot().elapsedMs).toBe(0);
  });

  it('ignores non-single-character input', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('ab'); // multi-char: ignored by the normalizer contract
    s.handleKey('');   // empty: ignored
    expect(s.getSnapshot().totalAttempts).toBe(0);
    expect(s.getSnapshot().status).toBe('idle');
  });

  it('stops notifying an unsubscribed listener', () => {
    const s = new TypingSession({ target: 'ab' });
    let calls = 0;
    const unsub = s.subscribe(() => calls++);
    s.handleKey('a');
    const afterKey = calls;
    unsub();
    s.handleKey('b');
    expect(calls).toBe(afterKey); // the removed listener heard nothing more
  });

  it('pause() freezes the clock and resume() continues without the gap', () => {
    const s = new TypingSession({ target: 'hi', clockIntervalMs: 100 });
    s.handleKey('h'); // starts the clock
    vi.advanceTimersByTime(300);
    s.pause();
    const frozen = s.getSnapshot().elapsedMs;
    vi.advanceTimersByTime(5000);
    expect(s.getSnapshot().elapsedMs).toBe(frozen); // no ticking while paused
    s.resume();
    vi.advanceTimersByTime(200);
    expect(s.getSnapshot().elapsedMs).toBeGreaterThanOrEqual(frozen + 200);
    // The 5s paused gap is not counted.
    expect(s.getSnapshot().elapsedMs).toBeLessThan(frozen + 2000);
  });

  it('pause()/resume() are safe no-ops on idle and completed sessions', () => {
    const s = new TypingSession({ target: 'a' });
    expect(() => { s.pause(); s.resume(); }).not.toThrow();
    expect(s.getSnapshot().status).toBe('idle');
    s.handleKey('a'); // completes
    expect(() => { s.pause(); s.resume(); }).not.toThrow();
    expect(s.getSnapshot().status).toBe('complete');
  });

  it('typing while paused restarts the clock (startClockIfNeeded path)', () => {
    const s = new TypingSession({ target: 'ab', clockIntervalMs: 100 });
    s.handleKey('a');
    s.pause();
    s.handleKey('b'); // completes; startClockIfNeeded re-arms startTime
    expect(s.getSnapshot().status).toBe('complete');
    vi.advanceTimersByTime(5000);
    const done = s.getSnapshot().elapsedMs;
    vi.advanceTimersByTime(1000);
    expect(s.getSnapshot().elapsedMs).toBe(done); // clock stopped at completion
  });

  it('publishes frozen snapshots (read-only contract)', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    const snap = s.getSnapshot() as { cursor: number };
    expect(() => { snap.cursor = 9; }).toThrow(TypeError);
    expect(() => { (s.getSnapshot().keyStats as Record<string, unknown>).a = {}; }).toThrow(TypeError);
  });
});
