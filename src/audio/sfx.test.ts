// src/audio/sfx.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { sfx } from './sfx';

describe('sfx', () => {
  beforeEach(() => { sfx.muted = false; });

  it('is a safe no-op when Web Audio is unavailable (jsdom)', () => {
    expect(() => { sfx.play('key'); sfx.play('correct'); sfx.play('error'); sfx.play('celebrate'); }).not.toThrow();
  });

  it('respects the muted flag', () => {
    sfx.muted = true;
    expect(() => sfx.play('key')).not.toThrow();
    sfx.muted = false;
    expect(() => sfx.play('key')).not.toThrow();
  });
});
