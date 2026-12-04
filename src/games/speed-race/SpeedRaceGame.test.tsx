// src/games/speed-race/SpeedRaceGame.test.tsx
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { SettingsProvider } from '../../a11y/settings-context';
import { SpeedRaceGame, RACE_PASSAGE } from './SpeedRaceGame';

function typeText(text: string) {
  for (const ch of text) act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
}

function renderGame(
  rivalWpm: number,
  opts: { passage?: string; level?: number } = {},
) {
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider>
          <SpeedRaceGame rivalWpm={rivalWpm} passage={opts.passage ?? RACE_PASSAGE} level={opts.level ?? 1} />
        </ProgressProvider>
      </SettingsProvider>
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

  it('renders the 3D stage with the progress-bar fallback when WebGL is unavailable', () => {
    renderGame(20);
    // jsdom has no WebGL, so the scene layer must never mount and the DOM
    // fallback (the classic progress bars) carries the same state instead.
    expect(screen.getByTestId('race-stage')).toBeInTheDocument();
    const fallback = screen.getByTestId('race-fallback');
    expect(within(fallback).getByText('You')).toBeInTheDocument();
    expect(within(fallback).getByText('Rival')).toBeInTheDocument();
    const fills = fallback.querySelectorAll('.race-fill');
    expect(fills).toHaveLength(2);
    expect(fills[0] instanceof HTMLElement && fills[0].style.width).toBe('0%'); // you: nothing typed yet
  });

  it('creeps forward on its own even without typing (base speed)', () => {
    vi.useFakeTimers();
    renderGame(0.1); // glacial rival: the race stays open for ages
    const label = () => screen.getByTestId('race-stage').getAttribute('aria-label') ?? '';
    expect(label()).toMatch(/You are 0 percent/);
    act(() => { vi.advanceTimersByTime(10_000); });
    // Level-1 crawl: 6 WPM = 0.5 chars/s → 5 chars of 43 ≈ 11% after 10s.
    expect(label()).toMatch(/You are (1[0-2]) percent/);
    expect(label()).toMatch(/rival is 0 percent/); // a 1 WPM rival has barely moved
  });

  it('shows the level in the HUD and unlocks the next level on a win', () => {
    renderGame(20, { level: 2 });
    expect(screen.getByText(/Lv 2/)).toBeInTheDocument();
    typeText(RACE_PASSAGE);
    expect(screen.getByText(/You win/i)).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem('keybo:progress') ?? '{}');
    expect(stored.levels?.['speed-race']).toBe(3);
    // The 100-point win is recorded as the game's best round.
    expect(stored.bests?.['speed-race']).toBe(100);
    expect(screen.getByText(/New best/i)).toBeInTheDocument();
    // A beaten ladder rung offers the next one.
    expect(screen.getByRole('link', { name: /next level/i })).toHaveAttribute('href', '/game/speed-race?level=3');
  });

  it('no next-level link after beating the top level', () => {
    renderGame(20, { level: 10 });
    typeText(RACE_PASSAGE);
    expect(screen.getByText(/You win/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /next level/i })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').levels?.['speed-race']).toBe(10);
  });
});
