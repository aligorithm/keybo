// src/react/useKeystrokeCapture.ts
import { useEffect } from 'react';

/** Normalize a KeyboardEvent to a single character, or null if it should be ignored.
 *  Pure function (no side effects) — exported for unit testing. */
export function eventToChar(e: KeyboardEvent): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.key.length !== 1) return null; // ignores Shift, Enter, Backspace, arrows, etc.
  return e.key;
}

/** Attach a window keydown listener that calls `onChar` with each printable character. */
export function useKeystrokeCapture(onChar: (char: string) => void, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => {
      const ch = eventToChar(e);
      if (ch !== null) {
        e.preventDefault();
        onChar(ch);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onChar, active]);
}
