// src/games/balloon-pop/logic.test.ts
import { describe, it, expect } from 'vitest';
import { BalloonPopLogic, COLUMNS, type BalloonPopEvent } from './logic';

const FAST = { riseMs: 1000, spawnMs: 100, roundMs: 60_000 };

function makeLogic(
  words: string[],
  opts: {
    riseMs?: number; spawnMs?: number; roundMs?: number;
    concurrencyFor?: (popped: number) => number;
    goalPops?: number;
  } = {},
) {
  const events: BalloonPopEvent[] = [];
  const logic = new BalloonPopLogic(
    {
      words,
      riseMs: opts.riseMs ?? FAST.riseMs,
      spawnMs: opts.spawnMs ?? FAST.spawnMs,
      roundMs: opts.roundMs ?? FAST.roundMs,
      minRiseMs: 400,
      concurrencyFor: opts.concurrencyFor,
      columnFor: (free) => free[0],
      goalPops: opts.goalPops,
    },
    (e) => events.push(e),
  );
  return { logic, events };
}

function typeWord(logic: BalloonPopLogic, word: string) {
  for (const ch of word) logic.handleKey(ch);
}

describe('spawning and rising', () => {
  it('spawns on the first tick and never exceeds the concurrency cap', () => {
    const { logic } = makeLogic(['cat', 'dog', 'fox', 'owl', 'pig', 'cow']);
    logic.tick(FAST.spawnMs);
    expect(logic.getSnapshot().balloons.length).toBe(1);
    for (let i = 0; i < 40; i++) logic.tick(FAST.spawnMs);
    const count = logic.getSnapshot().balloons.length;
    expect(count).toBeLessThanOrEqual(4);
    expect(count).toBeGreaterThanOrEqual(1);
  });

  it('a balloon that reaches the top escapes: counted, combo broken, removed', () => {
    const { logic, events } = makeLogic(['cat', 'dog'], { spawnMs: 10_000 });
    logic.tick(FAST.spawnMs); // cat spawns (no second spawn: spawnMs is huge)
    logic.handleKey('c'); // lock it — a chain is building
    logic.handleKey('a');
    logic.tick(FAST.riseMs + 1); // cat floats away mid-lock
    const s = logic.getSnapshot();
    expect(s.escaped).toBe(1);
    expect(s.balloons.some((b) => b.word === 'cat')).toBe(false);
    expect(s.target).toBeNull(); // the lock went with it
    expect(events.some((e) => e.type === 'escaped' && e.word === 'cat')).toBe(true);
    // The escaped balloon broke the chain: the next pop scores combo 1.
    logic.tick(10_000); // dog spawns
    typeWord(logic, 'dog');
    expect(logic.getSnapshot().combo).toBe(1);
  });

  it('rise speed ramps up with every pop, with a floor', () => {
    const { logic } = makeLogic(['cat']);
    for (let i = 0; i < 3; i++) {
      logic.tick(FAST.spawnMs);
      typeWord(logic, 'cat');
    }
    expect(logic.getSnapshot().popped).toBe(3);
    expect(logic.riseMsFor()).toBe(400); // 1000 - 3*250 -> clamped at the floor
  });

  it('balloons occupy distinct columns', () => {
    const { logic } = makeLogic(['cat', 'dog', 'fox', 'owl'], { concurrencyFor: () => 4 });
    for (let i = 0; i < 4; i++) logic.tick(FAST.spawnMs);
    const cols = logic.getSnapshot().balloons.map((b) => b.column);
    expect(new Set(cols).size).toBe(4);
    expect(cols.every((c) => c >= 0 && c < COLUMNS)).toBe(true);
  });
});

describe('typing, popping, combos', () => {
  it('locks the highest first-letter match and pops it for base points', () => {
    const { logic, events } = makeLogic(['cat', 'cow']);
    logic.tick(FAST.spawnMs); // cat
    logic.tick(FAST.spawnMs); // cow (lower)
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    expect(s.popped).toBe(1);
    expect(s.combo).toBe(1);
    expect(s.score).toBe(10);
    expect(s.balloons.some((b) => b.word === 'cow')).toBe(true);
    expect(events.some((e) => e.type === 'popped' && e.word === 'cat' && !e.firework)).toBe(true);
  });

  it('a wrong key breaks the combo chain', () => {
    const { logic } = makeLogic(['cat', 'dog', 'fox', 'owl']);
    for (let i = 0; i < 2; i++) {
      logic.tick(FAST.spawnMs);
      typeWord(logic, i === 0 ? 'cat' : 'dog');
    }
    expect(logic.getSnapshot().combo).toBe(2);
    logic.tick(FAST.spawnMs); // fox on screen
    logic.handleKey('z'); // oops
    expect(logic.getSnapshot().combo).toBe(0);
    typeWord(logic, 'fox');
    const s = logic.getSnapshot();
    expect(s.combo).toBe(1);
    expect(s.score).toBe(10 + 13 + 10);
  });

  it('every fifth chained pop is a firework with a 25-point bonus', () => {
    const { logic, events } = makeLogic(['cat']);
    for (let i = 0; i < 5; i++) {
      logic.tick(FAST.spawnMs);
      typeWord(logic, 'cat');
    }
    const s = logic.getSnapshot();
    expect(s.combo).toBe(5);
    expect(s.bestCombo).toBe(5);
    // 10 + 13 + 16 + 19 + 22 + firework 25 = 105
    expect(s.score).toBe(105);
    expect(events.some((e) => e.type === 'popped' && e.firework)).toBe(true);
  });

  it('typing into an empty sky is not a mistake', () => {
    const { logic } = makeLogic(['cat']);
    logic.handleKey('z');
    expect(logic.getSnapshot().accuracy).toBe(1);
  });
});

describe('round timer', () => {
  it('the round ends when the time runs out', () => {
    const { logic, events } = makeLogic(['cat'], { roundMs: 1000 });
    logic.tick(500);
    expect(logic.getSnapshot().status).toBe('playing');
    logic.tick(600);
    const s = logic.getSnapshot();
    expect(s.status).toBe('over');
    expect(s.timeLeftMs).toBe(0);
    expect(events.some((e) => e.type === 'over')).toBe(true);
  });

  it('ticks after the round ends are ignored', () => {
    const { logic } = makeLogic(['cat'], { roundMs: 500 });
    logic.tick(1000);
    const settled = logic.getSnapshot();
    logic.tick(5000);
    expect(logic.getSnapshot()).toEqual(settled);
  });

  it('wpm and accuracy track correct characters over elapsed time', () => {
    const { logic } = makeLogic(['cat']);
    logic.tick(100); // cat spawns
    logic.tick(900); // total elapsed 1/60 minute; cat is at 90% and alive
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    expect(s.wpm).toBeCloseTo(36, 0);
    expect(s.accuracy).toBe(1);
  });

  it('snapshots are frozen copies — mutating them cannot corrupt the sim', () => {
    const { logic } = makeLogic(['cat']);
    logic.tick(FAST.spawnMs);
    const s = logic.getSnapshot();
    const before = s.balloons[0].progress;
    expect(() => {
      s.balloons[0].progress = 0.5;
    }).toThrow();
    expect(logic.getSnapshot().balloons[0].progress).toBe(before);
  });
});

describe('level goal', () => {
  it('reaching the pop goal wins the round before time runs out', () => {
    const { logic, events } = makeLogic(['cat'], { goalPops: 2 });
    logic.tick(100); // spawn
    typeWord(logic, 'cat');
    logic.tick(100); // next spawn
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    expect(s.status).toBe('won');
    expect(s.popped).toBe(2);
    expect(events.some((e) => e.type === 'won' && e.popped === 2)).toBe(true);
    // The horn never sounds after a win; ticks and keys are ignored.
    logic.tick(10_000);
    typeWord(logic, 'cat');
    expect(logic.getSnapshot().status).toBe('won');
    expect(logic.getSnapshot().popped).toBe(2);
  });

  it('without a goal the round ends only on the clock (status over)', () => {
    const { logic } = makeLogic(['cat']);
    logic.tick(100);
    typeWord(logic, 'cat');
    logic.tick(FAST.roundMs + 1000);
    expect(logic.getSnapshot().status).toBe('over');
  });
});
