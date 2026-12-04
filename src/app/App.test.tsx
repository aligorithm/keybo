// src/app/App.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { App } from './App';

describe('App routing', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('shows onboarding at "/" when not yet onboarded', () => {
    render(<App />);
    expect(screen.getByText(/Welcome to Keybo/i)).toBeInTheDocument();
  });

  it('redirects to /lessons at "/" once onboarded', () => {
    localStorage.setItem(
      'keybo:progress',
      JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null }),
    );
    render(<App />);
    expect(screen.getByText('Lessons')).toBeInTheDocument();
  });

  it('routes /game/:id and blocks locked games', () => {
    // finger-drills is always unlocked
    window.history.replaceState({}, '', '/game/finger-drills');
    render(<App />);
    expect(screen.getByText(/Finger drills/i)).toBeInTheDocument();

    // word-rain locked with empty progress → bounced to /games
    cleanup();
    window.history.replaceState({}, '', '/game/word-rain');
    render(<App />);
    expect(screen.getByText('Games')).toBeInTheDocument();
  });

  it('clamps a requested ?level= to the highest unlocked level', async () => {
    localStorage.setItem(
      'keybo:progress',
      JSON.stringify({
        onboarded: true, completedLessonIds: ['home', 'top'], keyStats: {}, baseline: null,
        points: 0, levels: { 'speed-race': 2 },
      }),
    );
    window.history.replaceState({}, '', '/game/speed-race?level=9');
    render(<App />);
    expect(await screen.findByText(/Lv 2/)).toBeInTheDocument();
  });
});
