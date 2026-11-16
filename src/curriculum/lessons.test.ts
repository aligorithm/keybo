// src/curriculum/lessons.test.ts
import { describe, it, expect } from 'vitest';
import { LESSONS, getLesson, starsForTime, starDisplay } from './lessons';
import type { LessonGroup } from './types';

const GROUP_ORDER: LessonGroup[] = ['foundations', 'fluency', 'reach', 'passages', 'challenge'];

describe('curriculum', () => {
  it('lists groups in the fixed learning order', () => {
    const groups = [...new Set(LESSONS.map((l) => l.group))];
    expect(groups).toEqual(GROUP_ORDER);
  });
  it('has unique ids', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('keeps the original lesson ids so saved progress stays valid', () => {
    const ids = LESSONS.map((l) => l.id);
    for (const legacy of ['home', 'top', 'bottom', 'numbers', 'punctuation']) {
      expect(ids).toContain(legacy);
    }
  });
  it('every lesson has at least three non-empty drills', () => {
    for (const l of LESSONS) {
      expect(l.drills.length).toBeGreaterThanOrEqual(3);
      expect(l.drills.every((d) => d.length > 0)).toBe(true);
    }
  });

  // The core authoring invariant: a lesson may never drill a key that earlier
  // lessons have not introduced, so learners only meet keys they were taught.
  it('never drills a key before it is introduced', () => {
    const allowed = new Set(' ');
    const violations: string[] = [];
    for (const lesson of LESSONS) {
      if (lesson.focusKeys) for (const ch of lesson.focusKeys) allowed.add(ch);
      for (const drill of lesson.drills) {
        for (const ch of drill) {
          if (!allowed.has(ch)) {
            violations.push(`lesson "${lesson.id}" drills "${ch}" before it is introduced (drill: "${drill}")`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('timed lessons have ordered star thresholds (bronze > silver > gold)', () => {
    for (const l of LESSONS) {
      if (!l.timed) continue;
      expect(l.timed.bronzeSec).toBeGreaterThan(l.timed.silverSec);
      expect(l.timed.silverSec).toBeGreaterThan(l.timed.goldSec);
    }
  });
  it('getLesson finds by id and returns undefined for unknown', () => {
    expect(getLesson('home')?.group).toBe('foundations');
    expect(getLesson('nope')).toBeUndefined();
  });
});

describe('starsForTime', () => {
  const t = { bronzeSec: 300, silverSec: 180, goldSec: 120 };
  it('awards 3 stars at or under the gold threshold', () => {
    expect(starsForTime(120, t)).toBe(3);
    expect(starsForTime(60, t)).toBe(3);
  });
  it('awards 2 stars up to silver, 1 up to bronze, 0 beyond', () => {
    expect(starsForTime(121, t)).toBe(2);
    expect(starsForTime(180, t)).toBe(2);
    expect(starsForTime(181, t)).toBe(1);
    expect(starsForTime(300, t)).toBe(1);
    expect(starsForTime(301, t)).toBe(0);
  });
});

describe('starDisplay', () => {
  it('pads to three stars and clamps', () => {
    expect(starDisplay(0)).toBe('☆☆☆');
    expect(starDisplay(1)).toBe('★☆☆');
    expect(starDisplay(2)).toBe('★★☆');
    expect(starDisplay(3)).toBe('★★★');
    expect(starDisplay(7)).toBe('★★★');
    expect(starDisplay(-1)).toBe('☆☆☆');
  });
});
