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
  useEffect(() => () => session.dispose(), [session]);
  return { session, snapshot };
}
