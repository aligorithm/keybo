// src/storage/progress.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import {
  emptyProgress, loadProgress, saveProgress,
  markOnboarded, completeLesson, recordKeyStats, setBaseline, setLessonStars,
} from './progress';

describe('progress storage', () => {
  beforeEach(() => localStorage.clear());

  it('emptyProgress has the default shape', () => {
    expect(emptyProgress()).toEqual({
      onboarded: false, completedLessonIds: [], keyStats: {}, baseline: null, points: 0,
      lessonStars: {},
    });
  });

  it('loadProgress returns empty when nothing is stored', () => {
    expect(loadProgress()).toEqual(emptyProgress());
  });

  it('save then load round-trips', () => {
    saveProgress(markOnboarded(emptyProgress()));
    expect(loadProgress().onboarded).toBe(true);
  });

  it('completeLesson marks the id (idempotently) without touching stats', () => {
    let p = emptyProgress();
    p = completeLesson(p, 'home');
    p = completeLesson(p, 'home');
    expect(p.completedLessonIds).toEqual(['home']);
  });

  it('recordKeyStats accumulates per-key stats', () => {
    let p = emptyProgress();
    p = recordKeyStats(p, { a: { attempts: 2, correct: 1 } });
    p = recordKeyStats(p, { a: { attempts: 1, correct: 1 } });
    expect(p.keyStats.a).toEqual({ attempts: 3, correct: 2 });
  });

  it('setBaseline stores the baseline', () => {
    const p = setBaseline(emptyProgress(), { wpm: 25, accuracy: 0.9 });
    expect(p.baseline).toEqual({ wpm: 25, accuracy: 0.9 });
  });

  it('falls back to empty when completedLessonIds is parseable but null', () => {
    localStorage.setItem('keybo:progress', JSON.stringify({ completedLessonIds: null }));
    expect(loadProgress()).toEqual(emptyProgress());
  });

  it('keeps a valid partial payload (missing fields take defaults)', () => {
    localStorage.setItem('keybo:progress', JSON.stringify({ onboarded: true }));
    const p = loadProgress();
    expect(p.onboarded).toBe(true);
    expect(p.completedLessonIds).toEqual([]);
    expect(p.keyStats).toEqual({});
    expect(p.baseline).toBeNull();
  });

  it('falls back to empty when baseline has wrong-typed fields', () => {
    localStorage.setItem('keybo:progress', JSON.stringify({ baseline: { wpm: 'fast' } }));
    expect(loadProgress()).toEqual(emptyProgress());
  });

  it('falls back to empty when points has the wrong type', () => {
    localStorage.setItem('keybo:progress', JSON.stringify({ points: 'lots' }));
    expect(loadProgress().points).toBe(0);
  });

  it('emptyProgress includes points: 0', () => {
    expect(emptyProgress().points).toBe(0);
  });

  it('setLessonStars keeps the best rating and is idempotent', () => {
    let p = emptyProgress();
    p = setLessonStars(p, 'timed', 2);
    p = setLessonStars(p, 'timed', 1); // lower rating: ignored
    expect(p.lessonStars['timed']).toBe(2);
    p = setLessonStars(p, 'timed', 3); // higher rating: kept
    expect(p.lessonStars['timed']).toBe(3);
  });

  it('rejects star payloads with out-of-range values', () => {
    localStorage.setItem('keybo:progress', JSON.stringify({ lessonStars: { timed: 5 } }));
    expect(loadProgress()).toEqual(emptyProgress());
  });
});

import { addPoints } from './progress';

describe('addPoints', () => {
  it('accumulates points', () => {
    let p = emptyProgress();
    p = addPoints(p, 25);
    p = addPoints(p, 100);
    expect(p.points).toBe(125);
  });
  it('rejects non-positive amounts without changing state', () => {
    const p = addPoints(emptyProgress(), 10);
    expect(addPoints(p, 0)).toBe(p);
    expect(addPoints(p, -5)).toBe(p);
  });
});
