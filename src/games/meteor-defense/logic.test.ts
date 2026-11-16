// src/games/meteor-defense/logic.test.ts
import { describe, it, expect, vi } from 'vitest';
import {
  MeteorDefenseLogic, waveConfig, wordScore, MAX_SHIELDS, type MeteorDefenseEvent,
} from './logic';

function makeLogic(words = ['cat', 'dog', 'fox'], onEvent?: (e: MeteorDefenseEvent) => void) {
  return new MeteorDefenseLogic({ words, tier: 1, rand: () => 0 }, onEvent);
}

describe('waveConfig', () => {
  it('grows the wave and clamps to sane bounds', () => {
    const w1 = waveConfig(1);
    const w9 = waveConfig(9);
    expect(w9.count).toBeGreaterThan(w1.count);
    expect(w9.fallMs).toBeLessThan(w1.fallMs);
    expect(w9.spawnMs).toBeLessThan(w1.spawnMs);
    expect(waveConfig(50).count).toBe(12);
    expect(waveConfig(50).fallMs).toBe(5000);
    expect(waveConfig(50).spawnMs).toBe(1500);
  });
});

describe('wordScore', () => {
  it('rewards longer words and combos, capped at 5', () => {
    expect(wordScore(3, 1)).toBe(10);
    expect(wordScore(6, 1)).toBe(16);
    expect(wordScore(3, 2)).toBe(15);
    expect(wordScore(3, 5)).toBe(30);
    expect(wordScore(3, 9)).toBe(30); // capped
  });
});

describe('MeteorDefenseLogic', () => {
  it('spawns the first meteor on the first tick', () => {
    const logic = makeLogic();
    logic.tick(100);
    expect(logic.getSnapshot().meteors).toHaveLength(1);
    expect(logic.getSnapshot().meteors[0].word).toBe('cat');
    expect(logic.getSnapshot().wave).toBe(1);
  });

  it('locks a target on the first matching key and scores the word', () => {
    const events: string[] = [];
    const logic = makeLogic(['cat'], (e) => { events.push(e.type); });
    logic.tick(100);
    logic.handleKey('c');
    let snap = logic.getSnapshot();
    expect(snap.target).toMatchObject({ word: 'cat', typed: 1 });
    logic.handleKey('a');
    logic.handleKey('t');
    snap = logic.getSnapshot();
    expect(snap.target).toBeNull();
    expect(snap.destroyed).toBe(1);
    expect(snap.score).toBe(wordScore(3, 1));
    expect(snap.combo).toBe(1);
    expect(events).toContain('destroyed');
  });

  it('a wrong key resets the combo but keeps the lock', () => {
    const logic = makeLogic(['cat']);
    logic.tick(100);
    logic.handleKey('c');
    logic.handleKey('x'); // wrong
    const snap = logic.getSnapshot();
    expect(snap.target).toMatchObject({ word: 'cat', typed: 1 });
    expect(snap.combo).toBe(0);
    expect(snap.accuracy).toBeCloseTo(0.5, 5); // 1 of 2 attempts correct
    logic.handleKey('a');
    logic.handleKey('t');
    expect(logic.getSnapshot().destroyed).toBe(1);
    expect(logic.getSnapshot().combo).toBe(1); // fresh combo counts from this word
  });

  it('keys into an empty sky are ignored (no accuracy penalty)', () => {
    const logic = makeLogic();
    logic.handleKey('c');
    const snap = logic.getSnapshot();
    expect(snap.meteors).toHaveLength(0);
    expect(snap.accuracy).toBe(1);
    expect(snap.status).toBe('playing');
  });

  it('a landed meteor costs a shield and unlocks its target', () => {
    const logic = makeLogic(['cat']);
    logic.tick(100);
    logic.handleKey('c');
    // wave-1 fall time is 16s; walk the whole way.
    logic.tick(16_000);
    const snap = logic.getSnapshot();
    expect(snap.shields).toBe(MAX_SHIELDS - 1);
    expect(snap.target).toBeNull();
    expect(snap.missed).toBe(1);
    expect(snap.combo).toBe(0);
  });

  it('ends the game at zero shields and reports the round', () => {
    const over = vi.fn();
    const logic = makeLogic(['cat', 'dog'], over);
    for (let i = 0; i < 3; i++) {
      logic.tick(100);            // spawn
      logic.tick(16_000);         // land
    }
    const snap = logic.getSnapshot();
    expect(snap.status).toBe('over');
    expect(snap.shields).toBe(0);
    expect(snap.missed).toBe(3);
    expect(over).toHaveBeenCalledWith(expect.objectContaining({ type: 'over', missed: 3 }));
    // Dead rounds ignore input and ticks.
    logic.handleKey('c');
    logic.tick(100);
    expect(logic.getSnapshot().missed).toBe(3);
  });

  it('clearing a wave advances to the next with more meteors', () => {
    const waves: number[] = [];
    const logic = makeLogic(['cat'], (e) => { if (e.type === 'wave') waves.push(e.wave); });
    // Wave 1 spawns 5 meteors (4 + wave), one per spawn interval.
    const { spawnMs } = waveConfig(1);
    for (let i = 0; i < 5; i++) {
      logic.tick(spawnMs); // spawn next meteor of the wave
      logic.handleKey('c');
      logic.handleKey('a');
      logic.handleKey('t');
      expect(logic.getSnapshot().meteors).toHaveLength(0);
    }
    logic.tick(100); // wave-clear check sees an empty sky
    const snap = logic.getSnapshot();
    expect(snap.wave).toBe(2);
    expect(waves).toContain(2);
  });

  it('falls slower with fallTimeScale (reduced motion)', () => {
    const slow = new MeteorDefenseLogic({ words: ['cat'], tier: 1, rand: () => 0, fallTimeScale: 2 });
    slow.tick(100);
    slow.tick(16_000); // normal pace would land it; half speed leaves it flying
    expect(slow.getSnapshot().missed).toBe(0);
    slow.tick(16_000); // 32s total at half speed = 16s effective
    expect(slow.getSnapshot().missed).toBe(1);
  });

  it('reports wpm and accuracy from typed characters', () => {
    const logic = makeLogic(['cat', 'dog']);
    logic.tick(100); // 'cat' spawns
    logic.tick(100);
    logic.handleKey('c');
    logic.handleKey('a');
    logic.handleKey('t');
    logic.tick(100); // 'dog' spawns
    logic.tick(100);
    logic.handleKey('d');
    logic.handleKey('o');
    logic.handleKey('g');
    // 6 correct chars in 400ms = 900 wpm — extreme but exact.
    expect(logic.getSnapshot().wpm).toBeCloseTo(6 / 5 / (400 / 60_000), 5);
    expect(logic.getSnapshot().accuracy).toBe(1);
  });

  it('notifies subscribers on discrete changes', () => {
    const logic = makeLogic();
    let calls = 0;
    logic.subscribe(() => calls++);
    logic.tick(100);   // spawn: notify
    const afterSpawn = calls;
    logic.handleKey('c'); // key: notify
    expect(calls).toBeGreaterThan(afterSpawn);
  });
});
