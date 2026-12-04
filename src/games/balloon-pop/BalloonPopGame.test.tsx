// src/games/balloon-pop/BalloonPopGame.test.tsx
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { SettingsProvider } from '../../a11y/settings-context';
import { BalloonPopGame } from './BalloonPopGame';
import { sfx } from '../../audio/sfx';

const TICK = 100; // fixed-tick mode: one sim step per 100ms, like the tests
const ROUND_MS = 30_000; // long enough that the timer never interferes

function renderGame(
  words: string[] = ['cat', 'dog', 'fox'],
  opts: { level?: number; goalPops?: number } = {},
) {
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider>
          <BalloonPopGame
            words={words}
            fixedTickMs={TICK}
            roundMs={ROUND_MS}
            level={opts.level}
            goalPops={opts.goalPops}
          />
        </ProgressProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

function typeWord(word: string) {
  for (const ch of word) act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
}

/** The HUD splits "★ {n} points" across nested spans; read the container. */
function hudPointsText(): string {
  return document.querySelector('.game-hud-points')?.textContent ?? '';
}

describe('BalloonPopGame', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('renders the HUD and the DOM fallback when WebGL is unavailable', () => {
    renderGame();
    expect(screen.getByText('Balloon pop')).toBeInTheDocument();
    expect(screen.getByTestId('balloon-fallback')).toBeInTheDocument();
    expect(screen.getByText(/Waiting for the next balloon/i)).toBeInTheDocument();
  });

  it('releases a balloon, pops the typed word, and banks points immediately', () => {
    const play = vi.spyOn(sfx, 'play').mockImplementation(() => {});
    try {
      renderGame(['cat']);
      act(() => { vi.advanceTimersByTime(400); }); // release + rise
      expect(screen.getByText('cat')).toBeInTheDocument();

      typeWord('cat');
      expect(screen.getByText(/1\/8 popped/i)).toBeInTheDocument();
      // 3-letter word, first of the round: 10 points banked immediately.
      expect(hudPointsText()).toContain('10');
      expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(10);
      expect(play).toHaveBeenCalledWith('pop');
    } finally {
      play.mockRestore();
    }
  });

  it('shows typed progress inside the locked word', () => {
    renderGame(['cat']);
    act(() => { vi.advanceTimersByTime(400); });
    typeWord('c');
    const prompt = document.querySelector('.meteor-prompt');
    expect(prompt).not.toBeNull();
    const chars = within(prompt as HTMLElement).getAllByText(/c|a|t/);
    expect(chars[0].className).toContain('char-done');
    expect(chars[1].className).toContain('char-current');
  });

  it('ends when the timer runs out and offers play again', () => {
    renderGame(['cat', 'dog']);
    act(() => { vi.advanceTimersByTime(ROUND_MS + 1000); });
    expect(screen.getByRole('heading', { level: 2, name: /time!|try again/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();

    act(() => screen.getByRole('button', { name: /play again/i }).click());
    expect(screen.getByText(/0\/8 popped/i)).toBeInTheDocument();
    expect(document.querySelector('.balloon-stage')).not.toBeNull();
    // The fresh round starts unbanked.
    expect(hudPointsText()).toContain('0');
  });

  it('announces pops and escapes in the live region', () => {
    renderGame(['cat']);
    act(() => { vi.advanceTimersByTime(400); });
    typeWord('cat');
    expect(screen.getByText(/Popped cat/i)).toBeInTheDocument();
  });

  it('winning the pop goal clears the level and unlocks the next', () => {
    renderGame(['cat'], { level: 1, goalPops: 2 });
    expect(screen.getByText(/Lv 1/)).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(400); });
    typeWord('cat');
    act(() => { vi.advanceTimersByTime(2500); }); // level-1 spawn cadence ≈ 2.1s
    typeWord('cat');
    expect(screen.getByRole('heading', { level: 2, name: /Level 1 cleared/i })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').levels?.['balloon-pop']).toBe(2);
    expect(screen.getByRole('link', { name: /next level/i })).toHaveAttribute('href', '/game/balloon-pop?level=2');
  });

  it('running out of time short of the goal is a loss, not a clear', () => {
    renderGame(['cat'], { level: 1, goalPops: 5 });
    act(() => { vi.advanceTimersByTime(ROUND_MS + 1000); });
    expect(screen.getByRole('heading', { level: 2, name: /time!|try again/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /next level/i })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').levels?.['balloon-pop']).toBeUndefined();
  });
});
