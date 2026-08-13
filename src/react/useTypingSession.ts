// src/react/useTypingSession.ts
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { TypingSession } from '../engine/TypingSession';
import type { SessionConfig, SessionSnapshot } from '../engine/types';

export function useTypingSession(config: SessionConfig): {
  session: TypingSession;
  snapshot: SessionSnapshot;
} {
  // Recreate the session only when the target text changes.
  const session = useMemo(() => new TypingSession(config), [config.target]);
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  useEffect(() => () => session.dispose(), [session]);
  return { session, snapshot };
}
