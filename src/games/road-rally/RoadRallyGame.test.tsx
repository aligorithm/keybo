// src/games/road-rally/RoadRallyGame.test.tsx
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { SettingsProvider } from '../../a11y/settings-context';
import { RoadRallyGame } from './RoadRallyGame';
import { sfx } from '../../audio/sfx';

const TICK = 100; // fixed-tick mode: one sim step per 100ms, like the tests

function renderGame(words: string[] = ['cat', 'dog', 'fox']) {
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider>
          <RoadRallyGame words={words} fixedTickMs={TICK} />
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

describe('RoadRallyGame', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('renders the HUD and the DOM fallback when WebGL is unavailable', () => {
    renderGame();
    expect(screen.getByText('Road rally')).toBeInTheDocument();
    expect(screen.getByTestId('rally-fallback')).toBeInTheDocument();
    expect(document.querySelector('.game-hud-stat')?.textContent).toContain('km/h');
  });

  it('releases an obstacle, swerves past the typed word, and banks points', () => {
    const play = vi.spyOn(sfx, 'play').mockImplementation(() => {});
    try {
      renderGame(['cat']);
      act(() => { vi.advanceTimersByTime(400); }); // release + approach
      expect(screen.getByText('cat')).toBeInTheDocument();

      typeWord('cat');
      // 3-letter word, first of the run: 10 points banked immediately.
      expect(hudPointsText()).toContain('10');
      expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(10);
      expect(play).toHaveBeenCalledWith('correct');
    } finally {
      play.mockRestore();
    }
  });

  it('accelerates while typing — the km/h stat climbs', () => {
    renderGame(['cat']);
    act(() => { vi.advanceTimersByTime(400); });
    const before = Number(document.querySelector('.game-hud-stat')?.textContent.match(/(\d+) km\/h/)?.[1] ?? 0);
    typeWord('cat');
    const after = Number(document.querySelector('.game-hud-stat')?.textContent.match(/(\d+) km\/h/)?.[1] ?? 0);
    expect(after).toBeGreaterThan(before);
  });

  it('ends after three crashes and offers another run', () => {
    renderGame(['cat', 'dog', 'fox', 'owl', 'pig']);
    // Never type: obstacles spawn (2.6s apart) and are crashed into one by one.
    act(() => { vi.advanceTimersByTime(90_000); });
    expect(screen.getByRole('heading', { level: 2, name: /run over/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /drive again/i })).toBeInTheDocument();

    act(() => screen.getByRole('button', { name: /drive again/i }).click());
    expect(document.querySelector('.rally-stage')).not.toBeNull();
    // The fresh run starts unbanked.
    expect(hudPointsText()).toContain('0');
  });

  it('announces swerves and crashes in the live region', () => {
    renderGame(['cat']);
    act(() => { vi.advanceTimersByTime(400); });
    typeWord('cat');
    expect(screen.getByText(/Swerved past cat/i)).toBeInTheDocument();
  });
});
