// src/games/registry.test.ts
import { describe, it, expect } from 'vitest';
import { GAME_META, getGameMeta, isGameUnlocked } from './registry';

describe('game registry', () => {
  it('has the registered games with unique ids', () => {
    expect(GAME_META.map((g) => g.id)).toEqual([
      'finger-drills', 'word-rain', 'speed-race', 'balloon-pop', 'road-rally', 'meteor-defense',
    ]);
    expect(new Set(GAME_META.map((g) => g.id)).size).toBe(GAME_META.length);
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
  it('meteor defense unlocks after the full-alphabet lesson', () => {
    expect(isGameUnlocked('meteor-defense', [])).toBe(false);
    expect(isGameUnlocked('meteor-defense', ['home', 'top', 'bottom', 'capitals', 'common-words', 'full-alphabet'])).toBe(true);
  });
  it('balloon pop unlocks after the shift-and-capitals lesson', () => {
    expect(isGameUnlocked('balloon-pop', ['home', 'top'])).toBe(false);
    expect(isGameUnlocked('balloon-pop', ['home', 'top', 'bottom', 'capitals'])).toBe(true);
  });
  it('road rally unlocks after the common-words lesson', () => {
    expect(isGameUnlocked('road-rally', ['home', 'top', 'bottom', 'capitals'])).toBe(false);
    expect(isGameUnlocked('road-rally', ['home', 'top', 'bottom', 'capitals', 'common-words'])).toBe(true);
  });
  it('unknown ids are not unlockable', () => {
    expect(isGameUnlocked('nope', ['home', 'top'])).toBe(false);
    expect(getGameMeta('nope')).toBeUndefined();
  });
});
