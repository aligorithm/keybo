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

function renderGame(
  words: string[],
  powerUpFor?: (word: string, spawnIndex: number) => 'freeze' | 'burst' | null,
  powerWords?: string[],
  level?: number,
) {
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider><WordRainGame words={words} powerUpFor={powerUpFor} powerWords={powerWords} level={level} /></ProgressProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

/** The HUD splits "★ {n} points" across nested spans; read the container. */
function hudPointsText(): string {
  return document.querySelector('.game-hud-points')?.textContent ?? '';
}

describe('constants', () => {
  it('the shared word bank provides the default pools (see word-banks.test.ts)', () => {
    expect(FALL_MS).toBeGreaterThan(0);
  });
});

describe('WordRainGame', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  it('shows a falling word, catches it when typed, and banks points immediately', () => {
    renderGame(['cat', 'dog']);
    act(() => { vi.advanceTimersByTime(100); }); // first drop spawns
    expect(screen.getByText('cat')).toBeInTheDocument();
    typeWord('cat');
    expect(screen.getByText(/1\/6 cleared/i)).toBeInTheDocument();
    expect(hudPointsText()).toContain('10');
    // Banked per word: the round is still running.
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(10);
  });

  it('locks the typed word and shows per-character progress', () => {
    renderGame(['cat', 'dog']);
    act(() => { vi.advanceTimersByTime(100); });
    typeWord('c');
    const locked = document.querySelector('.rain-word.locked');
    expect(locked).not.toBeNull();
    expect(locked?.textContent).toBe('cat');
    expect(locked?.querySelector('.char-done')?.textContent).toBe('c');
    expect(locked?.querySelector('.char-current')?.textContent).toBe('a');
  });

  it('plays an error tone on a mistyped key (no more silent misses)', () => {
    const play = vi.spyOn(sfx, 'play').mockImplementation(() => {});
    try {
      renderGame(['cat']);
      act(() => { vi.advanceTimersByTime(100); });
      act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' })));
      expect(play).toHaveBeenCalledWith('error');
    } finally {
      play.mockRestore();
    }
  });

  it('golden words carry power-ups: a freeze word holds the rain', () => {
    // Power-up drops draw from the harder pool; pin it to 'cat' so the
    // word-matching tagger and the assertions stay in sync.
    renderGame(['cat', 'dog'], (w) => (w === 'cat' ? 'freeze' : null), ['cat']);
    act(() => { vi.advanceTimersByTime(2300); }); // both drops spawned
    const golden = document.querySelector('.rain-word.golden[data-power="freeze"]');
    expect(golden?.textContent).toContain('cat');

    typeWord('cat');
    // HUD stat badge shows the freeze; the aria-hidden overlay also says it.
    expect(document.querySelector('.game-hud-stat')?.textContent).toContain('frozen');
    expect(screen.getByText(/Freeze!/i)).toBeInTheDocument(); // live region
    // The held drop stays put while frozen.
    const dogTop = () => document.querySelector('.rain-word:not(.golden)')?.getAttribute('style');
    const held = dogTop();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(dogTop()).toBe(held);
  });

  it('ends after three landed words and offers play again', () => {
    renderGame(['cat', 'dog', 'fox', 'owl']);
    // Nothing typed: spawns land one by one until the third miss ends it.
    act(() => { vi.advanceTimersByTime(FALL_MS * 3 + 10_000); });
    expect(screen.getByRole('heading', { level: 2, name: /Round over/i })).toBeInTheDocument();
    // The live region also has role="status" — scope to the summary card.
    const summary = within(document.querySelector('section.summary') as HTMLElement);
    expect(summary.getByText(/0 points/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(0);

    act(() => screen.getByRole('button', { name: /play again/i }).click());
    expect(screen.getByText(/0\/6 cleared/i)).toBeInTheDocument();
    expect(document.querySelector('.rain-area')).not.toBeNull();
  });

  it('announces round events in the live region', () => {
    renderGame(['cat']);
    act(() => { vi.advanceTimersByTime(100); });
    typeWord('cat');
    expect(screen.getByText(/Caught cat/i)).toBeInTheDocument();
  });

  it('power-up words come from the harder pool, not the regular rain', () => {
    renderGame(['cat'], () => 'freeze', ['jungle']);
    act(() => { vi.advanceTimersByTime(100); }); // first spawn is tagged
    const golden = document.querySelector('.rain-word.golden[data-power="freeze"]');
    expect(golden?.textContent).toContain('jungle');
    expect(screen.queryByText('cat')).not.toBeInTheDocument();
  });

  it('a golden word that lands drifts away without costing a miss', () => {
    renderGame(['cat'], () => 'freeze', ['cat']);
    act(() => { vi.advanceTimersByTime(FALL_MS + 5000); }); // spawns land, unpenalized
    expect(screen.getByText(/0\/6 cleared · 0\/3 missed/i)).toBeInTheDocument();
    expect(screen.getByText(/drifted away/i)).toBeInTheDocument(); // live region
    // The round is still running — no summary card.
    expect(screen.queryByRole('heading', { name: /Round over/i })).not.toBeInTheDocument();
  });

  it('catching the level goal wins the round and unlocks the next level', () => {
    // No power-ups here: a golden long word would land as a miss risk.
    renderGame(['cat'], () => null, undefined, 1); // level 1 goal: 6 words
    expect(screen.getByText(/Lv 1/)).toBeInTheDocument();
    for (let i = 0; i < 6; i++) {
      act(() => { vi.advanceTimersByTime(2400); }); // level-1 spawn cadence ≈ 2.19s
      typeWord('cat');
    }
    expect(screen.getByRole('heading', { level: 2, name: /Level 1 cleared/i })).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem('keybo:progress') ?? '{}');
    expect(stored.levels?.['word-rain']).toBe(2);
    // The round score is recorded as the game's best.
    expect(stored.bests?.['word-rain']).toBe(60);
    expect(screen.getByText(/New best/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /next level/i })).toHaveAttribute('href', '/game/word-rain?level=2');
  });
});
