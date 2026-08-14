// src/app/GamesScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from './progress-context';
import { GamesScreen } from './GamesScreen';

function renderWith(progressJson: string) {
  localStorage.setItem('keybo:progress', progressJson);
  return render(
    <MemoryRouter>
      <ProgressProvider><GamesScreen /></ProgressProvider>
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

  it('locks word rain and speed race before the curriculum gates them', () => {
    renderWith(EMPTY);
    expect(screen.getByText(/Finger drills/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Locked/i).length).toBe(2);
    expect(screen.getByRole('link', { name: /Finger drills/i })).toBeInTheDocument();
  });

  it('unlocks word rain after home', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: ['home'], keyStats: {}, baseline: null, points: 0 }));
    expect(screen.getAllByText(/Locked/i).length).toBe(1); // only speed race
  });
});
