// src/games/speed-race/SpeedRaceGame.test.tsx
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { SpeedRaceGame, RACE_PASSAGE } from './SpeedRaceGame';

function typeText(text: string) {
  for (const ch of text) act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
}

function renderGame(rivalWpm: number) {
  return render(
    <MemoryRouter>
      <ProgressProvider><SpeedRaceGame rivalWpm={rivalWpm} /></ProgressProvider>
    </MemoryRouter>,
  );
}

describe('SpeedRaceGame', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('wins when you finish the passage and awards 100 points', () => {
    renderGame(20); // rival needs 43*60/(20*5) ms = 25800ms — typing is faster
    typeText(RACE_PASSAGE);
    expect(screen.getByText(/You win/i)).toBeInTheDocument();
    // The HUD also shows "★ 100 points" — scope to the summary.
    const summary = within(screen.getByRole('status'));
    expect(summary.getByText(/100 points/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(100);
  });

  it('loses when the rival finishes first', () => {
    vi.useFakeTimers();
    renderGame(600); // absurdly fast rival: 43/(600*5) minutes ≈ 860ms
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.getByText(/Rival wins/i)).toBeInTheDocument();
    const summary = within(screen.getByRole('status'));
    expect(summary.getByText(/0 points/i)).toBeInTheDocument();
  });

  it('still awards the 25-point finish tier when you complete the passage after the rival', () => {
    vi.useFakeTimers();
    renderGame(600); // rival wins in ~860ms
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.getByText(/Rival wins/i)).toBeInTheDocument();
    typeText(RACE_PASSAGE); // finishing after the loss still earns the finish tier
    expect(screen.getByText(/Rival wins/i)).toBeInTheDocument(); // outcome unchanged
    const summary = within(screen.getByRole('status'));
    expect(summary.getByText(/25 points/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(25);
  });
});
