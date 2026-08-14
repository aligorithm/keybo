// src/storage/progress.ts
import type { KeyStatsMap } from '../engine/stats';
import { mergeKeyStats } from '../engine/stats';

export interface Progress {
  onboarded: boolean;
  completedLessonIds: string[];
  keyStats: KeyStatsMap;
  baseline: { wpm: number; accuracy: number } | null;
}

const STORAGE_KEY = 'keybo:progress';

export function emptyProgress(): Progress {
  return { onboarded: false, completedLessonIds: [], keyStats: {}, baseline: null };
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...emptyProgress(), ...JSON.parse(raw) };
  } catch {
    /* corrupt storage — fall back to empty */
  }
  return emptyProgress();
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* storage may be unavailable */
  }
}

// --- pure transforms (each returns a new Progress) ---

export function markOnboarded(p: Progress): Progress {
  return { ...p, onboarded: true };
}

export function completeLesson(p: Progress, id: string): Progress {
  if (p.completedLessonIds.includes(id)) return p;
  return { ...p, completedLessonIds: [...p.completedLessonIds, id] };
}

export function recordKeyStats(p: Progress, stats: KeyStatsMap): Progress {
  return { ...p, keyStats: mergeKeyStats(p.keyStats, stats) };
}

export function setBaseline(p: Progress, baseline: { wpm: number; accuracy: number }): Progress {
  return { ...p, baseline };
}
