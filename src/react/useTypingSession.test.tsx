// src/react/useTypingSession.test.tsx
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

  it('disposes the session on unmount (no clock leak)', () => {
    const { result, unmount } = renderHook(() => useTypingSession({ target: 'hi' }));
    act(() => result.current.session.handleKey('h'));
    unmount();
    // After unmount, the session is disposed; feeding it is a safe no-op.
    expect(() => act(() => result.current.session.handleKey('i'))).not.toThrow();
  });
});
