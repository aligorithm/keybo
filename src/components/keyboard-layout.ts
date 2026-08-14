// src/components/keyboard-layout.ts
export type Finger =
  | 'L-pinky' | 'L-ring' | 'L-middle' | 'L-index'
  | 'R-index' | 'R-middle' | 'R-ring' | 'R-pinky'
  | 'thumbs';

export interface KeyDef {
  label: string; // single character; ' ' for space
  finger: Finger;
}

// QWERTY layout, each key mapped to its touch-typing finger.
export const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { label: 'q', finger: 'L-pinky' }, { label: 'w', finger: 'L-ring' },
    { label: 'e', finger: 'L-middle' }, { label: 'r', finger: 'L-index' },
    { label: 't', finger: 'L-index' }, { label: 'y', finger: 'R-index' },
    { label: 'u', finger: 'R-index' }, { label: 'i', finger: 'R-middle' },
    { label: 'o', finger: 'R-ring' },  { label: 'p', finger: 'R-pinky' },
  ],
  [
    { label: 'a', finger: 'L-pinky' }, { label: 's', finger: 'L-ring' },
    { label: 'd', finger: 'L-middle' }, { label: 'f', finger: 'L-index' },
    { label: 'g', finger: 'L-index' }, { label: 'h', finger: 'R-index' },
    { label: 'j', finger: 'R-index' }, { label: 'k', finger: 'R-middle' },
    { label: 'l', finger: 'R-ring' },
  ],
  [
    { label: 'z', finger: 'L-pinky' }, { label: 'x', finger: 'L-ring' },
    { label: 'c', finger: 'L-middle' }, { label: 'v', finger: 'L-index' },
    { label: 'b', finger: 'L-index' }, { label: 'n', finger: 'R-index' },
    { label: 'm', finger: 'R-middle' },
  ],
  [
    { label: ' ', finger: 'thumbs' },
  ],
];
