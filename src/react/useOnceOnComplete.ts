// src/react/useOnceOnComplete.ts
import { useEffect, useRef } from 'react';

/** Fire `onComplete` exactly once while `isComplete` stays true, re-arming
 *  whenever it goes false again (e.g. a fresh target resets a session).
 *  The callback may change identity between renders; the fired-ref guard
 *  makes re-runs safe either way. */
export function useOnceOnComplete(isComplete: boolean, onComplete: () => void): void {
  const firedRef = useRef(false);
  useEffect(() => {
    if (isComplete && !firedRef.current) {
      firedRef.current = true;
      onComplete();
    } else if (!isComplete) {
      firedRef.current = false;
    }
  }, [isComplete, onComplete]);
}
