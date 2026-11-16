// src/games/road-rally/logic.test.ts
import { describe, it, expect } from 'vitest';
import { RoadRallyLogic, MAX_LIVES, type RoadRallyEvent } from './logic';

function makeLogic(
  words = ['cat', 'dog', 'fox'],
  opts: { rivalSpeed?: number; spawnObstacleMs?: number; rivalDist?: number } = {},
) {
  const events: RoadRallyEvent[] = [];
  const logic = new RoadRallyLogic(
    {
      words,
      // Long spawn gaps by default: each test drives its own traffic.
      spawnObstacleMs: opts.spawnObstacleMs ?? 60_000,
      spawnRivalMs: 60_000,
      rivalSpeedFor: () => opts.rivalSpeed ?? 10,
      obstacleDistFor: () => 100,
      rivalDistFor: () => opts.rivalDist ?? 150,
    },
    (e) => events.push(e),
  );
  return { logic, events };
}

function typeWord(logic: RoadRallyLogic, word: string) {
  for (const ch of word) logic.handleKey(ch);
}

describe('speed and distance', () => {
  it('speed decays toward idle when you stop typing, and never below idle', () => {
    const { logic } = makeLogic();
    logic.tick(100); // release the first obstacle
    typeWord(logic, 'cat'); // floor it: 3 correct keys
    const floored = logic.getSnapshot().speedMps;
    expect(floored).toBeGreaterThan(20);
    for (let i = 0; i < 200; i++) logic.tick(250);
    const coasted = logic.getSnapshot().speedMps;
    expect(coasted).toBeLessThan(floored);
    expect(coasted).toBeGreaterThanOrEqual(8); // idle crawl, never a full stop
  });

  it('each correct key accelerates; distance accumulates with speed', () => {
    const { logic } = makeLogic();
    logic.tick(100); // obstacle 'cat' at 100m
    const before = logic.getSnapshot().speedMps;
    logic.handleKey('c');
    expect(logic.getSnapshot().speedMps).toBeGreaterThan(before);
    const d1 = logic.getSnapshot().distanceM;
    logic.tick(1000);
    const d2 = logic.getSnapshot().distanceM;
    expect(d2 - d1).toBeGreaterThan(8); // at least idle speed for a second
  });

  it('a mistyped key brakes a little; empty-road typing is not an attempt', () => {
    const { logic } = makeLogic();
    logic.handleKey('z'); // nothing ahead: not an attempt
    expect(logic.getSnapshot().accuracy).toBe(1);
    logic.tick(100); // obstacle 'cat' released
    logic.handleKey('c');
    const atSpeed = logic.getSnapshot().speedMps;
    logic.handleKey('z'); // locked on 'cat', expected 'a'
    const braked = logic.getSnapshot().speedMps;
    expect(braked).toBeLessThan(atSpeed);
    expect(logic.getSnapshot().accuracy).toBeLessThan(1);
  });
});

describe('obstacles', () => {
  it('an untyped obstacle word crashes: a life lost, speed slashed, word removed', () => {
    const { logic, events } = makeLogic(['cat']);
    logic.tick(100); // release at 100m
    // Cruise into it without typing (idle speed 8 m/s).
    for (let i = 0; i < 100; i++) logic.tick(250);
    const s = logic.getSnapshot();
    expect(s.lives).toBe(MAX_LIVES - 1);
    expect(s.status).toBe('playing');
    expect(s.obstacles.some((o) => o.word === 'cat')).toBe(false);
    expect(events.some((e) => e.type === 'crash')).toBe(true);
    // The crash slashed the speed back toward idle.
    expect(s.speedMps).toBeLessThanOrEqual(10);
  });

  it('typing the obstacle word clears it for 10 points', () => {
    const { logic, events } = makeLogic(['cat']);
    logic.tick(100);
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    expect(s.cleared).toBe(1);
    expect(s.score).toBe(10);
    expect(s.obstacles.length).toBe(0);
    expect(events.some((e) => e.type === 'cleared' && e.word === 'cat')).toBe(true);
  });

  it('the lock targets the closest obstacle matching the first key', () => {
    const { logic } = makeLogic(['cat', 'cow'], { spawnObstacleMs: 100 });
    logic.tick(100); // cat at 100m
    logic.tick(100); // cow at 100m — one tick farther away
    logic.handleKey('c');
    expect(logic.getSnapshot().target?.word).toBe('cat');
  });

  it('three crashes end the run', () => {
    const { logic, events } = makeLogic(['cat', 'dog', 'fox', 'owl', 'pig'], { spawnObstacleMs: 3000 });
    for (let i = 0; i < 400; i++) logic.tick(250);
    const s = logic.getSnapshot();
    expect(s.status).toBe('over');
    expect(s.lives).toBe(0);
    expect(events.some((e) => e.type === 'over')).toBe(true);
  });
});

describe('rivals', () => {
  it('a slower rival is overtaken for 15 points and never crashes you', () => {
    // Rival close by, cruising slower than even the idle crawl.
    const { logic, events } = makeLogic(['cat'], { rivalSpeed: 6, rivalDist: 40 });
    logic.tick(100); // obstacle + rival released
    // Clear the obstacle so it cannot crash the run.
    typeWord(logic, 'cat');
    for (let i = 0; i < 100; i++) logic.tick(250);
    const s = logic.getSnapshot();
    expect(s.overtaken).toBeGreaterThanOrEqual(1);
    expect(s.lives).toBe(MAX_LIVES); // rivals pass harmlessly
    expect(s.score).toBeGreaterThanOrEqual(10 + 15);
    expect(events.some((e) => e.type === 'overtake')).toBe(true);
  });

  it('a faster rival pulls away and is never overtaken', () => {
    const { logic } = makeLogic(['cat'], { rivalSpeed: 40 });
    logic.tick(100);
    typeWord(logic, 'cat');
    for (let i = 0; i < 100; i++) logic.tick(250);
    expect(logic.getSnapshot().overtaken).toBe(0);
    expect(logic.getSnapshot().status).toBe('playing');
  });
});

describe('stats and snapshots', () => {
  it('wpm and accuracy track correct characters over elapsed time', () => {
    const { logic } = makeLogic(['cat']);
    logic.tick(1000); // 1/60 minute
    typeWord(logic, 'cat');
    const s = logic.getSnapshot();
    expect(s.wpm).toBeCloseTo(36, 0);
    expect(s.accuracy).toBe(1);
  });

  it('ticks after the run ends are ignored', () => {
    const { logic } = makeLogic(['cat', 'dog', 'fox', 'owl', 'pig'], { spawnObstacleMs: 3000 });
    for (let i = 0; i < 400; i++) logic.tick(250);
    const settled = logic.getSnapshot();
    logic.tick(50_000);
    expect(logic.getSnapshot()).toEqual(settled);
  });

  it('snapshots are frozen copies — mutating them cannot corrupt the sim', () => {
    const { logic } = makeLogic(['cat']);
    logic.tick(100);
    const s = logic.getSnapshot();
    expect(() => {
      s.speedMps = 999;
    }).toThrow();
    expect(logic.getSnapshot().speedMps).not.toBe(999);
  });
});
