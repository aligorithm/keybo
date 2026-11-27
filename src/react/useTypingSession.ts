// src/react/useTypingSession.ts
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { TypingSession } from '../engine/TypingSession';
import type { SessionConfig, SessionSnapshot } from '../engine/types';

export function useTypingSession(config: SessionConfig): {
  session: TypingSession;
  snapshot: SessionSnapshot;
} {
  // Recreate the session only when its inputs change; a new target or clock
  // interval means a genuinely new session (the old one is disposed below).
  const { target, clockIntervalMs } = config;
  const session = useMemo(
    () => new TypingSession({ target, clockIntervalMs }),
    [target, clockIntervalMs],
  );
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  // Pause/resume instead of dispose: React StrictMode mounts, fake-unmounts
  // and remounts effects in dev — a terminal dispose() in this cleanup would
  // leave the memoized session permanently inert (typed keys silently
  // ignored). On a real unmount, pausing stops the clock interval and the
  // unsubscribed session is simply garbage-collected.
  useEffect(() => {
    session.resume();
    return () => session.pause();
  }, [session]);
  return { session, snapshot };
}
