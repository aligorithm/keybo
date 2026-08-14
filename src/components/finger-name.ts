// src/components/finger-name.ts
import { KEYBOARD_ROWS, type Finger } from './keyboard-layout';

const FINGER_NAMES: Record<Finger, string> = {
  'L-pinky': 'Left pinky',
  'L-ring': 'Left ring',
  'L-middle': 'Left middle',
  'L-index': 'Left index',
  'R-index': 'Right index',
  'R-middle': 'Right middle',
  'R-ring': 'Right ring',
  'R-pinky': 'Right pinky',
  'thumbs': 'Thumbs (space)',
};

// Build a char -> Finger lookup from the layout (lowercased labels).
const CHAR_FINGER: Record<string, Finger> = {};
for (const row of KEYBOARD_ROWS) {
  for (const k of row) {
    CHAR_FINGER[k.label.toLowerCase()] = k.finger;
  }
}

/** Friendly finger name for a character, or null if it is not a rendered key. */
export function fingerNameForChar(ch: string | null): string | null {
  if (ch == null) return null;
  const finger = CHAR_FINGER[ch.toLowerCase()];
  return finger ? FINGER_NAMES[finger] : null;
}
