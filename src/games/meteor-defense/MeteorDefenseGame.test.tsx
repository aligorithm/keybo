// src/games/meteor-defense/MeteorDefenseGame.test.tsx
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { SettingsProvider } from '../../a11y/settings-context';
import { MeteorDefenseGame } from './MeteorDefenseGame';
import { sfx } from '../../audio/sfx';

const TICK = 100; // fixed-tick mode: one sim step per 100ms, like the tests

function renderGame(words: string[] = ['cat', 'dog', 'fox']) {
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider>
          <MeteorDefenseGame words={words} fixedTickMs={TICK} />
        </ProgressProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );
}

function typeWord(word: string) {
  for (const ch of word) act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
}

/** The HUD splits "★ {n} points" across nested spans; read the container text. */
function hudPointsText(): string {
  return document.querySelector('.game-hud-points')?.textContent ?? '';
}

describe('MeteorDefenseGame', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('renders the HUD and the DOM fallback when WebGL is unavailable', () => {
    renderGame();
    expect(screen.getByText('Meteor defense')).toBeInTheDocument();
    expect(screen.getByText(/Wave 1/i)).toBeInTheDocument();
    expect(screen.getByTestId('meteor-fallback')).toBeInTheDocument();
    expect(screen.getByText(/Scanning the sky/i)).toBeInTheDocument();
  });

  it('spawns meteors, locks a target, and awards banked points per word', () => {
    const play = vi.spyOn(sfx, 'play').mockImplementation(() => {});
    try {
      renderGame(['cat']);
      act(() => { vi.advanceTimersByTime(400); }); // spawn + approach
      expect(screen.getByText('cat')).toBeInTheDocument();

      typeWord('cat');
      expect(within(screen.getByTestId('meteor-fallback')).getByText(/Scanning the sky/i)).toBeInTheDocument();
      // 3-letter word, first of the round: 10 points banked immediately.
      expect(hudPointsText()).toContain('10');
      expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(10);
      expect(play).toHaveBeenCalledWith('boom');
    } finally {
      play.mockRestore();
    }
  });

  it('shows typed progress inside the locked target word', () => {
    renderGame(['cat']);
    act(() => { vi.advanceTimersByTime(400); });
    typeWord('c');
    const prompt = document.querySelector('.meteor-prompt');
    expect(prompt).not.toBeNull();
    const chars = within(prompt as HTMLElement).getAllByText(/c|a|t/);
    expect(chars[0].className).toContain('char-done');
    expect(chars[1].className).toContain('char-current');
  });

  it('ends after three landings and offers play again', () => {
    renderGame(['cat', 'dog', 'fox']);
    // Wave 1: 16s fall per meteor, 3.5s between spawns. Walk all of wave 1.
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByRole('heading', { level: 2, name: /base needs you|base defended/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();

    act(() => screen.getByRole('button', { name: /play again/i }).click());
    expect(screen.getByText(/Wave 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Scanning the sky/i)).toBeInTheDocument();
    // The fresh round starts unbanked.
    expect(hudPointsText()).toContain('0');
  });

  it('announces round events in the live region', () => {
    renderGame(['cat']);
    act(() => { vi.advanceTimersByTime(400); });
    typeWord('cat');
    expect(screen.getByText(/Blasted cat/i)).toBeInTheDocument();
  });
});
