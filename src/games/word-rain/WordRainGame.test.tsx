// src/games/word-rain/WordRainGame.test.tsx
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { SettingsProvider } from '../../a11y/settings-context';
import { WordRainGame, FALL_MS } from './WordRainGame';
import { sfx } from '../../audio/sfx';

function typeWord(word: string) {
  for (const ch of word) act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
}

function renderGame(words: string[]) {
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider><WordRainGame words={words} /></ProgressProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

describe('constants', () => {
  it('the shared word bank provides the default pools (see word-banks.test.ts)', () => {
    // Word rain now draws its pool from the tiered, progress-scaled bank;
    // pool-content assertions live with the bank.
    expect(FALL_MS).toBeGreaterThan(0);
  });
});

describe('WordRainGame', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  it('clears a typed word, scores it, and shows the next one', () => {
    renderGame(['cat', 'dog']);
    expect(screen.getByText('cat')).toBeInTheDocument();
    typeWord('cat');
    expect(screen.getByText('dog')).toBeInTheDocument();
    expect(screen.getByText(/1 cleared/i)).toBeInTheDocument();
  });

  it('plays an error tone on a mistyped key (no more silent misses)', () => {
    const play = vi.spyOn(sfx, 'play').mockImplementation(() => {});
    try {
      renderGame(['cat']);
      act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' })));
      expect(play).toHaveBeenCalledWith('error');
    } finally {
      play.mockRestore();
    }
  });

  it('ends gently after 3 missed words and awards points', () => {
    renderGame(['cat', 'dog', 'fox', 'owl']);
    // let four words hit the ground (don't type)
    act(() => { vi.advanceTimersByTime(FALL_MS * 4 + 1000); });
    expect(screen.getByText(/Round over/i)).toBeInTheDocument();
    // The HUD also shows "★ 0 points" — scope to the summary.
    const summary = within(screen.getByRole('status'));
    expect(summary.getByText(/0 points/i)).toBeInTheDocument();
  });

  it('awards 10 points per cleared word at round end', () => {
    renderGame(['cat', 'dog', 'fox', 'owl']);
    typeWord('cat');
    typeWord('dog');
    act(() => { vi.advanceTimersByTime(FALL_MS * 4 + 1000); });
    expect(screen.getByText(/Round over/i)).toBeInTheDocument();
    // The HUD also shows "★ 20 points" — scope to the summary.
    const summary = within(screen.getByRole('status'));
    expect(summary.getByText(/20 points/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(20);
  });
});
