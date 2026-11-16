// src/curriculum/passages.test.ts
import { describe, it, expect } from 'vitest';
import { PASSAGES, getPassage, PASSAGE_CATEGORY_ORDER } from './passages';
import type { PassageCategory } from './types';

describe('passage library', () => {
  it('has unique ids', () => {
    const ids = PASSAGES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('uses only known categories', () => {
    for (const p of PASSAGES) {
      expect(PASSAGE_CATEGORY_ORDER).toContain(p.category);
    }
  });
  it('every passage has a title and a substantial text', () => {
    for (const p of PASSAGES) {
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.text.length).toBeGreaterThan(30);
    }
  });
  it('every category has at least one passage', () => {
    for (const cat of PASSAGE_CATEGORY_ORDER) {
      expect(PASSAGES.some((p) => p.category === cat)).toBe(true);
    }
  });
  it('getPassage finds by id, tolerates null, and rejects unknown', () => {
    expect(getPassage('humpty-dumpty')?.category).toBe<PassageCategory>('rhymes');
    expect(getPassage(null)).toBeUndefined();
    expect(getPassage('nope')).toBeUndefined();
  });
});
