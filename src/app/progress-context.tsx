// src/app/progress-context.tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { KeyStatsMap } from '../engine/stats';
import {
  loadProgress, saveProgress, markOnboarded, completeLesson, recordKeyStats, setBaseline,
  addPoints as addPointsFn, setLessonStars as setLessonStarsFn, completeLevel as completeLevelFn,
  recordGameScore as recordGameScoreFn,
  type Progress,
} from '../storage/progress';

interface ProgressContextValue {
  progress: Progress;
  onboard: () => void;
  finishLesson: (id: string) => void;
  addKeyStats: (stats: KeyStatsMap) => void;
  saveBaseline: (baseline: { wpm: number; accuracy: number }) => void;
  addPoints: (n: number) => void;
  saveLessonStars: (id: string, stars: number) => void;
  completeLevel: (gameId: string, level: number) => void;
  recordGameScore: (gameId: string, score: number) => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(loadProgress);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const value: ProgressContextValue = {
    progress,
    onboard: () => setProgress((p) => markOnboarded(p)),
    finishLesson: (id) => setProgress((p) => completeLesson(p, id)),
    addKeyStats: (stats) => setProgress((p) => recordKeyStats(p, stats)),
    saveBaseline: (baseline) => setProgress((p) => setBaseline(p, baseline)),
    addPoints: (n) => setProgress((p) => addPointsFn(p, n)),
    saveLessonStars: (id, stars) => setProgress((p) => setLessonStarsFn(p, id, stars)),
    completeLevel: (gameId, level) => setProgress((p) => completeLevelFn(p, gameId, level)),
    recordGameScore: (gameId, score) => setProgress((p) => recordGameScoreFn(p, gameId, score)),
  };

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used within a ProgressProvider');
  return ctx;
}
