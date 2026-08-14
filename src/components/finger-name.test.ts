// src/components/finger-name.test.ts
import { describe, it, expect } from 'vitest';
import { fingerNameForChar } from './finger-name';

describe('fingerNameForChar', () => {
  it('maps home-row letters to their finger', () => {
    expect(fingerNameForChar('a')).toBe('Left pinky');
    expect(fingerNameForChar('j')).toBe('Right index');
  });
  it('maps space to thumbs', () => {
    expect(fingerNameForChar(' ')).toBe('Thumbs (space)');
  });
  it('is case-insensitive', () => {
    expect(fingerNameForChar('A')).toBe('Left pinky');
  });
  it('returns null for keys not on the rendered keyboard (digits, symbols) and for null', () => {
    expect(fingerNameForChar('1')).toBeNull();
    expect(fingerNameForChar('.')).toBeNull();
    expect(fingerNameForChar(null)).toBeNull();
  });
});
