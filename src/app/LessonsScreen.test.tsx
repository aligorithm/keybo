// src/app/LessonsScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from './progress-context';
import { SettingsProvider } from '../a11y/settings-context';
import { LessonsScreen, isLessonUnlocked } from './LessonsScreen';
import { LESSONS } from '../curriculum/lessons';

function renderWith(progressJson: string) {
  localStorage.setItem('keybo:progress', progressJson);
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider><LessonsScreen /></ProgressProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

describe('isLessonUnlocked', () => {
  it('unlocks lesson 0 always; later lessons only when the previous is completed', () => {
    expect(isLessonUnlocked(0, [])).toBe(true);
    expect(isLessonUnlocked(1, [])).toBe(false);
    expect(isLessonUnlocked(1, [LESSONS[0].id])).toBe(true);
    expect(isLessonUnlocked(2, [LESSONS[0].id])).toBe(false);
    expect(isLessonUnlocked(2, [LESSONS[0].id, LESSONS[1].id])).toBe(true);
  });
});

describe('LessonsScreen', () => {
  beforeEach(() => localStorage.clear());

  it('locks all but the first lesson at the start', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null }));
    expect(screen.getAllByText(/Locked/i).length).toBe(LESSONS.length - 1);
    expect(screen.getAllByText(/Start/i).length).toBe(1);
  });

  it('unlocks the next lesson after the first is completed', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: ['home'], keyStats: {}, baseline: null }));
    expect(screen.getAllByText(/Start/i).length).toBe(1); // 'top' now startable
    expect(screen.getByText(/Done/i)).toBeInTheDocument(); // 'home' done
  });
});
