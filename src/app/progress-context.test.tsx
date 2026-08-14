// src/app/progress-context.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ProgressProvider, useProgress } from './progress-context';

describe('useProgress', () => {
  beforeEach(() => localStorage.clear());

  it('starts empty and onboards', () => {
    const { result } = renderHook(() => useProgress(), { wrapper: ProgressProvider });
    expect(result.current.progress.onboarded).toBe(false);
    act(() => result.current.onboard());
    expect(result.current.progress.onboarded).toBe(true);
  });

  it('completes a lesson (idempotent) and accumulates key stats separately', () => {
    const { result } = renderHook(() => useProgress(), { wrapper: ProgressProvider });
    act(() => result.current.addKeyStats({ a: { attempts: 2, correct: 1 } }));
    act(() => result.current.finishLesson('home'));
    act(() => result.current.finishLesson('home')); // idempotent
    expect(result.current.progress.completedLessonIds).toEqual(['home']);
    expect(result.current.progress.keyStats.a).toEqual({ attempts: 2, correct: 1 });
  });

  it('persists to localStorage', () => {
    const { result } = renderHook(() => useProgress(), { wrapper: ProgressProvider });
    act(() => result.current.saveBaseline({ wpm: 25, accuracy: 0.9 }));
    const stored = JSON.parse(localStorage.getItem('keybo:progress') ?? '{}');
    expect(stored.baseline).toEqual({ wpm: 25, accuracy: 0.9 });
  });

  it('addPoints persists points', () => {
    const { result } = renderHook(() => useProgress(), { wrapper: ProgressProvider });
    act(() => result.current.addPoints(75));
    expect(result.current.progress.points).toBe(75);
    act(() => result.current.addPoints(25));
    expect(result.current.progress.points).toBe(100);
  });
});
