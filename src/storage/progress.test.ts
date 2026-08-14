// src/storage/progress.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import {
  emptyProgress, loadProgress, saveProgress,
  markOnboarded, completeLesson, recordKeyStats, setBaseline,
} from './progress';

describe('progress storage', () => {
  beforeEach(() => localStorage.clear());

  it('emptyProgress has the default shape', () => {
    expect(emptyProgress()).toEqual({
      onboarded: false, completedLessonIds: [], keyStats: {}, baseline: null,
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
});
