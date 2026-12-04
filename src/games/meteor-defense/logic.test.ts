// src/games/meteor-defense/logic.test.ts
import { describe, it, expect, vi } from 'vitest';
import {
  MeteorDefenseLogic, waveConfig, waveWordCap, wordScore, MAX_SHIELDS,
  SLOW_MS, POINTS_PER_BURST_POP, type MeteorDefenseEvent,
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

describe('waveWordCap', () => {
  it('opens a short-word window that widens with the wave, clamped to the pool', () => {
    expect(waveWordCap(70, 1)).toBe(10);
    expect(waveWordCap(70, 2)).toBe(16);
    expect(waveWordCap(70, 11)).toBe(70);
    expect(waveWordCap(3, 1)).toBe(3); // tiny pools never overflow
  });

  it('wave 1 spawns only from the short end of a length-sorted pool', () => {
    const pool = ['cat', 'dog', 'fox', 'owl', 'pig', 'cow', 'bat', 'ant', 'bee', 'egg', 'wolf', 'dinosaur'];
    const logic = new MeteorDefenseLogic({ words: pool, tier: 1, rand: () => 0 });
    const { spawnMs } = waveConfig(1);
    for (let i = 0; i < 5; i++) logic.tick(spawnMs);
    const words = logic.getSnapshot().meteors.map((m) => m.word);
    expect(words.every((w) => w.length === 3)).toBe(true);
  });
});

describe('meteor power-ups', () => {
  it('golden meteors draw from the harder power pool and keep their tag', () => {
    const logic = new MeteorDefenseLogic({
      words: ['cat', 'dog', 'fox', 'owl', 'pig', 'cow'],
      powerWords: ['nebula', 'stardust'],
      tier: 1,
      rand: () => 0,
      powerUpFor: (_w, i) => (i === 2 ? 'repair' : null),
    });
    const { spawnMs } = waveConfig(1);
    for (let i = 0; i < 3; i++) logic.tick(spawnMs);
    const meteors = logic.getSnapshot().meteors;
    expect(meteors.map((m) => m.word)).toEqual(['cat', 'dog', 'nebula']);
    expect(meteors[2].powerUp).toBe('repair');
    expect(meteors[0].powerUp).toBeNull();
  });

  it('clearing a repair meteor restores a lost shield', () => {
    const events: MeteorDefenseEvent[] = [];
    const logic = new MeteorDefenseLogic({
      words: ['dog', 'cat'],
      tier: 1,
      rand: () => 0,
      powerUpFor: (w) => (w === 'cat' ? 'repair' : null),
    }, (e) => events.push(e));
    logic.tick(100);      // dog spawns
    logic.tick(16_000);   // dog lands (shields 2); cat (repair) spawns in this tick
    expect(logic.getSnapshot().shields).toBe(MAX_SHIELDS - 1);
    for (const ch of 'cat') logic.handleKey(ch);
    expect(logic.getSnapshot().shields).toBe(MAX_SHIELDS);
    expect(events.some((e) => e.type === 'powerup' && e.kind === 'repair')).toBe(true);
  });

  it('clearing a burst meteor pops every other meteor for reduced points', () => {
    const logic = new MeteorDefenseLogic({
      words: ['cat', 'dog', 'fox'],
      tier: 1,
      rand: () => 0,
      powerUpFor: (w) => (w === 'fox' ? 'burst' : null),
    });
    const { spawnMs } = waveConfig(1);
    for (let i = 0; i < 3; i++) logic.tick(spawnMs); // cat, dog, fox(burst)
    const before = logic.getSnapshot().score;
    for (const ch of 'fox') logic.handleKey(ch);
    const s = logic.getSnapshot();
    expect(s.meteors).toHaveLength(0);
    expect(s.score).toBe(before + wordScore(3, 1) + POINTS_PER_BURST_POP * 2);
    // Only typed words count as destroyed; pops are a bonus, not a combo feed.
    expect(s.destroyed).toBe(1);
  });

  it('clearing a slow meteor halves the fall speed while the beam lasts', () => {
    const logic = new MeteorDefenseLogic({
      words: ['cat', 'dog'],
      tier: 1,
      rand: () => 0,
      powerUpFor: (w) => (w === 'cat' ? 'slow' : null),
    });
    logic.tick(100); // cat spawns
    for (const ch of 'cat') logic.handleKey(ch); // beam on
    expect(logic.getSnapshot().slowMs).toBe(SLOW_MS);
    logic.tick(waveConfig(1).spawnMs); // beam drains to 500ms; dog spawns, unmoved
    logic.tick(400); // the beam covers this tick: 400ms at half of the 16s fall
    // Positions live in liveMeteors() (the snapshot only republishes on
    // discrete changes or the wpm tick).
    expect(logic.liveMeteors()[0].progress).toBeCloseTo(400 / 32_000, 5);
    expect(logic.getSnapshot().slowMs).toBe(100);
    // The beam runs out at the top of the next tick -> that tick is full rate.
    logic.tick(400);
    expect(logic.getSnapshot().slowMs).toBe(0);
    expect(logic.liveMeteors()[0].progress).toBeCloseTo(400 / 32_000 + 400 / 16_000, 5);
  });

  it('a golden meteor that reaches the station expires without shield damage', () => {
    const events: MeteorDefenseEvent[] = [];
    const logic = new MeteorDefenseLogic({
      words: ['cat'],
      powerWords: ['nebula'],
      tier: 1,
      rand: () => 0,
      powerUpFor: () => 'repair',
    }, (e) => events.push(e));
    logic.tick(100);
    logic.tick(16_000); // it gets through — and just fades out
    const s = logic.getSnapshot();
    expect(s.shields).toBe(MAX_SHIELDS);
    expect(s.missed).toBe(0);
    expect(s.status).toBe('playing');
    expect(events.some((e) => e.type === 'expired' && e.word === 'nebula')).toBe(true);
    expect(events.some((e) => e.type === 'landed')).toBe(false);
  });

  it('surviving wavesToWin waves wins the round', () => {
    const events: MeteorDefenseEvent[] = [];
    const logic = new MeteorDefenseLogic({
      words: ['cat'], tier: 1, rand: () => 0, wavesToWin: 1,
      powerUpFor: () => null,
    }, (e) => events.push(e));
    const { spawnMs } = waveConfig(1);
    for (let i = 0; i < 5; i++) { // wave 1 has 5 meteors
      logic.tick(spawnMs);
      for (const ch of 'cat') logic.handleKey(ch);
    }
    logic.tick(100); // wave-clear check on an empty sky
    const s = logic.getSnapshot();
    expect(s.status).toBe('won');
    expect(events.some((e) => e.type === 'won')).toBe(true);
    expect(events.some((e) => e.type === 'wave' && e.wave === 2)).toBe(false);
  });
});
