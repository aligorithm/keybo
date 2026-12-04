// src/games/word-rain/logic.test.ts
import { describe, it, expect } from 'vitest';
import { WordRainLogic, MAX_MISSES, type WordRainEvent } from './logic';

const FAST = { fallMs: 1000, spawnMs: 100 };

function makeLogic(
  words: string[],
  opts: {
    powerUpFor?: (word: string, spawnIndex: number) => 'freeze' | 'burst' | null;
    powerWords?: string[];
    concurrencyFor?: (cleared: number) => number;
    goalWords?: number;
    fallMs?: number;
    spawnMs?: number;
  } = {},
) {
  const events: WordRainEvent[] = [];
  const logic = new WordRainLogic(
    {
      words,
      fallMs: opts.fallMs ?? FAST.fallMs,
      spawnMs: opts.spawnMs ?? FAST.spawnMs,
      minFallMs: 400,
      columnFor: (free) => free[0],
      concurrencyFor: opts.concurrencyFor,
      powerUpFor: opts.powerUpFor,
      powerWords: opts.powerWords,
      goalWords: opts.goalWords,
    },
    (e) => events.push(e),
  );
  return { logic, events };
}

function typeWord(logic: WordRainLogic, word: string) {
  for (const ch of word) logic.handleKey(ch);
}

describe('spawning and falling', () => {
  it('spawns the first drop on the first tick and never exceeds max concurrency', () => {
    const { logic } = makeLogic(['cat', 'dog', 'fox', 'owl', 'pig', 'cow']);
    logic.tick(FAST.spawnMs);
    expect(logic.getSnapshot().drops.length).toBe(1);
    for (let i = 0; i < 40; i++) logic.tick(FAST.spawnMs);
    const count = logic.getSnapshot().drops.length;
    expect(count).toBeLessThanOrEqual(4);
    expect(count).toBeGreaterThanOrEqual(1);
  });

  it('a drop lands after its fall time, counts as a miss, and respawns fresh', () => {
    const { logic, events } = makeLogic(['cat']);
    logic.tick(FAST.spawnMs); // spawn
    logic.tick(FAST.fallMs + 1); // fall to the ground
    const s = logic.getSnapshot();
    expect(s.misses).toBe(1);
    expect(s.drops.some((d) => d.progress >= 1)).toBe(false);
    expect(events.some((e) => e.type === 'landed')).toBe(true);
  });

  it('fall time ramps down as words are cleared, with a floor', () => {
    const { logic } = makeLogic(['cat']);
    for (let i = 0; i < 3; i++) {
      logic.tick(FAST.spawnMs);
      typeWord(logic, 'cat');
    }
    // 3 cleared: 1000 - 3*300 = 100 → clamped to the 400ms floor.
    expect(logic.getSnapshot().cleared).toBe(3);
    expect(logic.fallMsFor()).toBe(400);
  });
});

describe('typing', () => {
  it('locks the drop closest to the ground among first-letter matches and clears it for 10 points', () => {
    const { logic, events } = makeLogic(['cat', 'cow']);
    logic.tick(FAST.spawnMs); // cat spawns
    logic.tick(FAST.spawnMs); // cow spawns; cat has fallen further
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    expect(s.cleared).toBe(1);
    expect(s.score).toBe(10);
    expect(events.some((e) => e.type === 'cleared' && e.word === 'cat')).toBe(true);
    // 'cow' is untouched and still falling.
    expect(s.drops.some((d) => d.word === 'cow')).toBe(true);
  });

  it('a wrong key records an attempt but typing into an empty sky does not', () => {
    const { logic } = makeLogic(['cat']);
    logic.handleKey('z'); // empty sky: not an attempt
    expect(logic.getSnapshot().accuracy).toBe(1);
    logic.tick(FAST.spawnMs);
    logic.handleKey('z'); // drops present, no match: an attempt
    expect(logic.getSnapshot().accuracy).toBeLessThan(1);
  });

  it('the locked target survives another drop landing', () => {
    // Long fall times so the older word lands while the locked one is mid-air.
    const { logic } = makeLogic(['cat', 'dog'], { fallMs: 3000, spawnMs: 100 });
    logic.tick(100); // cat spawns (older — will land first)
    logic.tick(100); // dog spawns
    typeWord(logic, 'd'); // lock the dog (don't finish it)
    // One big step: cat has fallen past 100%, dog is still mid-air.
    logic.tick(2900);
    const s = logic.getSnapshot();
    expect(s.misses).toBe(1);
    expect(s.target?.word).toBe('dog');
    expect(s.drops.some((d) => d.word === 'dog')).toBe(true);
    // And the lock can still be finished.
    typeWord(logic, 'og');
    expect(logic.getSnapshot().cleared).toBe(1);
  });
});

describe('power-ups', () => {
  it('clearing a freeze word pauses falling and spawning until the freeze wears off', () => {
    const { logic, events } = makeLogic(['cat', 'dog'], {
      powerUpFor: (w) => (w === 'cat' ? 'freeze' : null),
    });
    logic.tick(FAST.spawnMs); // cat spawns
    logic.tick(FAST.spawnMs); // dog spawns
    typeWord(logic, 'cat'); // freeze!
    expect(logic.getSnapshot().frozenMs).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'powerup' && e.kind === 'freeze')).toBe(true);

    // Progress and spawning are held while frozen.
    const heldAt = logic.getSnapshot().drops.map((d) => d.progress);
    for (let i = 0; i < 10; i++) logic.tick(100);
    const frozen = logic.getSnapshot();
    expect(frozen.drops.map((d) => d.progress)).toEqual(heldAt);
    expect(frozen.drops.length).toBe(heldAt.length);

    // Once the freeze expires, drops move again.
    for (let i = 0; i < 40; i++) logic.tick(100);
    const after = logic.getSnapshot();
    expect(after.frozenMs).toBe(0);
    expect(after.drops.length).toBeGreaterThan(0);
    expect(after.drops.every((d) => d.progress >= heldAt[0])).toBe(true);
  });

  it('clearing a burst word pops every other drop for 5 points each', () => {
    const { logic, events } = makeLogic(['cat', 'dog', 'fox'], {
      powerUpFor: (w) => (w === 'cat' ? 'burst' : null),
      concurrencyFor: () => 3,
    });
    logic.tick(FAST.spawnMs);
    logic.tick(FAST.spawnMs);
    logic.tick(FAST.spawnMs); // three drops on screen
    expect(logic.getSnapshot().drops.length).toBe(3);
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    expect(s.drops.length).toBe(0);
    expect(s.cleared).toBe(1);
    expect(s.score).toBe(10 + 5 * 2);
    expect(events.some((e) => e.type === 'powerup' && e.kind === 'burst')).toBe(true);
  });

  it('power-ups appear on a gentle default cadence', () => {
    // Play through 40 spawns, clearing each word the moment it appears so
    // the round never ends; the default cadence tags spawn indices 3, 6,
    // 13, 16, 23, 26, 33, 36 (a burst, then a freeze, every ten spawns).
    const { logic, events } = makeLogic(['cat']);
    let spawned = 0;
    let ticks = 0;
    while (spawned < 40 && ticks < 1000) {
      ticks += 1;
      const before = logic.getSnapshot().drops.length;
      logic.tick(FAST.spawnMs);
      if (logic.getSnapshot().drops.length > before) {
        spawned += 1;
        typeWord(logic, 'cat');
      }
    }
    expect(spawned).toBe(40);
    expect(events.filter((e) => e.type === 'cleared').length).toBe(40);
    expect(events.filter((e) => e.type === 'powerup').length).toBe(8);
  });

  it('a power-up word that lands expires harmlessly — no miss, round continues', () => {
    const { logic, events } = makeLogic(['cat'], { powerUpFor: () => 'burst' });
    logic.tick(FAST.spawnMs); // first (golden) spawn
    for (let i = 0; i < 15; i++) logic.tick(250); // it lands, and more spawn/land
    const s = logic.getSnapshot();
    expect(s.misses).toBe(0);
    expect(s.status).toBe('playing');
    expect(events.some((e) => e.type === 'expired' && e.word === 'cat')).toBe(true);
    expect(events.some((e) => e.type === 'landed')).toBe(false);
  });

  it('power-up drops draw from the harder power-words pool; normal drops do not', () => {
    const { logic } = makeLogic(['cat', 'dog'], {
      powerWords: ['jungle', 'volcano'],
      powerUpFor: (_w, i) => (i === 1 ? 'freeze' : null),
    });
    logic.tick(FAST.spawnMs); // spawn 0: normal
    logic.tick(FAST.spawnMs); // spawn 1: power-up
    const drops = logic.getSnapshot().drops;
    expect(drops.map((d) => d.word)).toEqual(['cat', 'jungle']);
    expect(drops[0].powerUp).toBeNull();
    expect(drops[1].powerUp).toBe('freeze');
  });

  it('power words cycle independently of the main pool', () => {
    const { logic } = makeLogic(['cat'], {
      powerWords: ['jungle', 'volcano'],
      powerUpFor: () => 'burst',
      concurrencyFor: () => 4,
    });
    logic.tick(FAST.spawnMs);
    logic.tick(FAST.spawnMs);
    logic.tick(FAST.spawnMs);
    expect(logic.getSnapshot().drops.map((d) => d.word)).toEqual(['jungle', 'volcano', 'jungle']);
  });
});

describe('level goal', () => {
  it('catching the goal number of words wins the round', () => {
    const { logic, events } = makeLogic(['cat'], { goalWords: 2 });
    logic.tick(FAST.spawnMs); // spawn
    typeWord(logic, 'cat');
    logic.tick(FAST.spawnMs); // next spawn
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    expect(s.status).toBe('won');
    expect(s.cleared).toBe(2);
    expect(events.some((e) => e.type === 'won' && e.cleared === 2)).toBe(true);
    // The round is settled: ticks and keys are inert.
    logic.tick(10_000);
    typeWord(logic, 'cat');
    expect(logic.getSnapshot().status).toBe('won');
    expect(logic.getSnapshot().cleared).toBe(2);
  });

  it('without a goal the round ends only on misses (status over)', () => {
    const { logic } = makeLogic(['cat']);
    logic.tick(FAST.spawnMs);
    typeWord(logic, 'cat');
    for (let i = 0; i < 300; i++) logic.tick(FAST.spawnMs);
    expect(logic.getSnapshot().status).toBe('over');
  });
});

describe('round end and stats', () => {
  it('ends after three landings', () => {
    const { logic, events } = makeLogic(['cat', 'dog', 'fox', 'owl', 'pig']);
    for (let i = 0; i < 200; i++) logic.tick(FAST.spawnMs);
    expect(logic.getSnapshot().status).toBe('over');
    expect(logic.getSnapshot().misses).toBe(MAX_MISSES);
    expect(events.some((e) => e.type === 'over')).toBe(true);
  });

  it('ticks after game over are ignored', () => {
    const { logic } = makeLogic(['cat']);
    for (let i = 0; i < 200; i++) logic.tick(FAST.spawnMs);
    const settled = logic.getSnapshot();
    logic.tick(10_000);
    expect(logic.getSnapshot()).toEqual(settled);
  });

  it('wpm and accuracy track correct characters over elapsed time', () => {
    const { logic } = makeLogic(['cat']);
    logic.tick(1000); // 1/60 minute
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    // 3 chars / 5 = 0.6 words in 1/60 min = 36 wpm.
    expect(s.wpm).toBeCloseTo(36, 0);
    expect(s.accuracy).toBe(1);
  });

  it('snapshots are frozen copies — mutating them cannot corrupt the sim', () => {
    const { logic } = makeLogic(['cat']);
    logic.tick(FAST.spawnMs);
    const s = logic.getSnapshot();
    const before = s.drops[0].progress;
    expect(() => {
      s.drops[0].progress = 0.5;
    }).toThrow();
    expect(logic.getSnapshot().drops[0].progress).toBe(before);
  });
});
