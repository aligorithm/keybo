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
    // word rain, speed race, balloon pop, and meteor defense are locked
    expect(screen.getAllByText(/Locked/i).length).toBe(4);
    expect(screen.getByRole('link', { name: /Finger drills/i })).toBeInTheDocument();
  });

  it('unlocks word rain after home', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: ['home'], keyStats: {}, baseline: null, points: 0 }));
    // speed race, balloon pop, and meteor defense remain locked
    expect(screen.getAllByText(/Locked/i).length).toBe(3);
  });

  it('offers level picks for unlocked leveled games, up to the highest unlocked', () => {
    renderWith(JSON.stringify({
      onboarded: true, completedLessonIds: ['home'], keyStats: {}, baseline: null, points: 0,
      levels: { 'word-rain': 3 },
    }));
    expect(screen.getByRole('link', { name: /word rain level 1/i })).toHaveAttribute('href', '/game/word-rain?level=1');
    expect(screen.getByRole('link', { name: /word rain level 3/i })).toHaveAttribute('href', '/game/word-rain?level=3');
    expect(screen.queryByRole('link', { name: /word rain level 4/i })).not.toBeInTheDocument();
    // Finger drills is not leveled: no level dots.
    expect(screen.queryByRole('link', { name: /finger drills level/i })).not.toBeInTheDocument();
  });

  it('shows per-game bests and the overall best round', () => {
    renderWith(JSON.stringify({
      onboarded: true, completedLessonIds: ['home'], keyStats: {}, baseline: null, points: 240,
      bests: { 'word-rain': 40, 'speed-race': 100 },
    }));
    expect(screen.getByText(/best round 100/i)).toBeInTheDocument(); // header line
    const rainCard = screen.getAllByRole('link', { name: /word rain/i })
      .find((l) => l.className.includes('lesson-btn'));
    expect(rainCard).toHaveTextContent('best ★40');
    // Speed race is still locked: its best stays hidden.
    expect(screen.queryByText(/best ★100/i)).not.toBeInTheDocument();
  });
});
