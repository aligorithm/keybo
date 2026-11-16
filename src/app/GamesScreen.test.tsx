// src/app/GamesScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from './progress-context';
import { SettingsProvider } from '../a11y/settings-context';
import { GamesScreen } from './GamesScreen';

function renderWith(progressJson: string) {
  localStorage.setItem('keybo:progress', progressJson);
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider><GamesScreen /></ProgressProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

const EMPTY = JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null, points: 0 });

describe('GamesScreen', () => {
  beforeEach(() => localStorage.clear());

  it('shows total points', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null, points: 240 }));
    expect(screen.getByText(/240/)).toBeInTheDocument();
  });

  it('locks the curriculum-gated games before their lessons are done', () => {
    renderWith(EMPTY);
    expect(screen.getByText(/Finger drills/i)).toBeInTheDocument();
    // word rain, speed race, balloon pop, road rally, and meteor defense are locked
    expect(screen.getAllByText(/Locked/i).length).toBe(5);
    expect(screen.getByRole('link', { name: /Finger drills/i })).toBeInTheDocument();
  });

  it('unlocks word rain after home', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: ['home'], keyStats: {}, baseline: null, points: 0 }));
    // speed race, balloon pop, road rally, and meteor defense remain locked
    expect(screen.getAllByText(/Locked/i).length).toBe(4);
  });
});
