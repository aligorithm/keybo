// src/components/FingerHint.tsx
import { fingerNameForChar } from './finger-name';

export function FingerHint({ char }: { char: string | null }) {
  const name = fingerNameForChar(char);
  if (!name) return null;
  return (
    <div className="finger-hint" aria-live="polite">Use {name}</div>
  );
}
