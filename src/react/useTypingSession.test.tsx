// src/react/useTypingSession.test.tsx
import { StrictMode } from 'react';
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTypingSession } from './useTypingSession';

describe('useTypingSession', () => {
  it('returns an idle snapshot and a working session', () => {
    const { result } = renderHook(() => useTypingSession({ target: 'hi' }));
    expect(result.current.snapshot.status).toBe('idle');
    expect(result.current.snapshot.cursor).toBe(0);
    act(() => result.current.session.handleKey('h'));
    expect(result.current.snapshot.cursor).toBe(1);
    expect(result.current.snapshot.status).toBe('running');
  });

  it('stays live under StrictMode: the dev double-effect must not kill the session', () => {
    // StrictMode mounts → fake-unmounts → remounts effects. A terminal
    // dispose() in the cleanup leaves the memoized session permanently inert
    // (every typed key silently ignored) — this is the dev-mode input bug.
    const { result } = renderHook(() => useTypingSession({ target: 'hi' }), { wrapper: StrictMode });
    act(() => result.current.session.handleKey('h'));
    expect(result.current.snapshot.cursor).toBe(1);
    expect(result.current.snapshot.status).toBe('running');
  });

  it('pauses the session on unmount instead of killing it (no clock leak)', () => {
    const { result, unmount } = renderHook(() => useTypingSession({ target: 'hi' }));
    const session = result.current.session;
    act(() => session.handleKey('h'));
    unmount();
    // Unmount pauses rather than disposes, so feeding the detached session is
    // a safe no-throw — and its clock is stopped (asserted in engine tests).
    expect(() => act(() => session.handleKey('i'))).not.toThrow();
  });

  it('recreates the session when the clock interval changes (full-config deps)', () => {
    const { result, rerender } = renderHook(
      ({ interval }: { interval: number }) => useTypingSession({ target: 'hi', clockIntervalMs: interval }),
      { initialProps: { interval: 250 } },
    );
    const first = result.current.session;
    act(() => first.handleKey('h'));
    rerender({ interval: 500 });
    expect(result.current.session).not.toBe(first); // fresh session, fresh clock
    expect(result.current.snapshot.status).toBe('idle'); // new session starts idle
  });
});
