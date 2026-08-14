// src/curriculum/lessons.test.ts
import { describe, it, expect } from 'vitest';
import { LESSONS, getLesson } from './lessons';

describe('curriculum', () => {
  it('has the 5 groups in the fixed learning order', () => {
    expect(LESSONS.map((l) => l.group)).toEqual([
      'home', 'top', 'bottom', 'numbers', 'punctuation',
    ]);
  });
  it('has unique ids', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('every lesson has at least one non-empty drill', () => {
    for (const l of LESSONS) {
      expect(l.drills.length).toBeGreaterThan(0);
      expect(l.drills.every((d) => d.length > 0)).toBe(true);
    }
  });
  it('getLesson finds by id and returns undefined for unknown', () => {
    expect(getLesson('home')?.group).toBe('home');
    expect(getLesson('nope')).toBeUndefined();
  });
});
