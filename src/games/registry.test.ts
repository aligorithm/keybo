// src/games/registry.test.ts
import { describe, it, expect } from 'vitest';
import { GAME_META, getGameMeta, isGameUnlocked } from './registry';

describe('game registry', () => {
  it('has the three core games with unique ids', () => {
    expect(GAME_META.map((g) => g.id)).toEqual(['finger-drills', 'word-rain', 'speed-race']);
    expect(new Set(GAME_META.map((g) => g.id)).size).toBe(3);
  });
  it('finger drills are always unlocked', () => {
    expect(isGameUnlocked('finger-drills', [])).toBe(true);
  });
  it('word rain unlocks after home; speed race after top', () => {
    expect(isGameUnlocked('word-rain', [])).toBe(false);
    expect(isGameUnlocked('word-rain', ['home'])).toBe(true);
    expect(isGameUnlocked('speed-race', ['home'])).toBe(false);
    expect(isGameUnlocked('speed-race', ['home', 'top'])).toBe(true);
  });
  it('unknown ids are not unlockable', () => {
    expect(isGameUnlocked('nope', ['home', 'top'])).toBe(false);
    expect(getGameMeta('nope')).toBeUndefined();
  });
});
