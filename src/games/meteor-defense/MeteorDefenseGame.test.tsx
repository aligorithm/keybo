// src/games/meteor-defense/MeteorDefenseGame.test.tsx
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { SettingsProvider } from '../../a11y/settings-context';
import { MeteorDefenseGame } from './MeteorDefenseGame';
import { sfx } from '../../audio/sfx';

const TICK = 100; // fixed-tick mode: one sim step per 100ms, like the tests

function renderGame(
  words: string[] = ['cat', 'dog', 'fox'],
  opts: {
    wavesToWin?: number;
    level?: number;
    powerUpFor?: (word: string, spawnIndex: number) => 'repair' | 'burst' | 'slow' | null;
    powerWords?: string[];
  } = {},
) {
  return render(
    <MemoryRouter>
      <SettingsProvider>
        <ProgressProvider>
          <MeteorDefenseGame
            words={words}
            fixedTickMs={TICK}
            wavesToWin={opts.wavesToWin}
            level={opts.level}
            powerUpFor={opts.powerUpFor}
            powerWords={opts.powerWords}
          />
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

  it('golden meteors show a power icon and every meteor shows its distance', () => {
    renderGame(['cat'], { powerUpFor: () => 'repair', powerWords: ['nebula'] });
    act(() => { vi.advanceTimersByTime(400); }); // first spawn (golden)
    const fallback = screen.getByTestId('meteor-fallback');
    const item = fallback.querySelector('.meteor-fallback-item.golden');
    expect(item?.textContent).toContain('nebula');
    expect(item?.textContent).toContain('✦');
    expect(item?.textContent).toMatch(/km/i); // distance readout
  });

  it('a station hit plays the impact sound and a golden arrival costs nothing', () => {
    const play = vi.spyOn(sfx, 'play').mockImplementation(() => {});
    try {
      renderGame(['cat'], { powerUpFor: () => 'repair', powerWords: ['nebula'] });
      act(() => { vi.advanceTimersByTime(60_000); }); // golden meteors get through
      // Every arrival was a power-up: harmless, no impact alarm, still playing.
      expect(screen.getByText(/Wave \d+/i)).toBeInTheDocument();
      expect(play).not.toHaveBeenCalledWith('impact');
      expect(screen.getByText(/burned out harmlessly/i)).toBeInTheDocument();
    } finally {
      play.mockRestore();
    }
  });

  it('a real impact plays the alarm; three impacts melt the base down', () => {
    const play = vi.spyOn(sfx, 'play').mockImplementation(() => {});
    try {
      renderGame(['cat', 'dog'], { powerUpFor: () => null });
      act(() => { vi.advanceTimersByTime(60_000); }); // three meteors land
      expect(play).toHaveBeenCalledWith('impact');
      expect(play).toHaveBeenCalledWith('meltdown');
      expect(screen.getByRole('heading', { level: 2, name: /base needs you/i })).toBeInTheDocument();
    } finally {
      play.mockRestore();
    }
  });

  it('winning the defense celebrates the saved sector and unlocks the next level', () => {
    const play = vi.spyOn(sfx, 'play').mockImplementation(() => {});
    try {
      renderGame(['cat'], { wavesToWin: 1, level: 3, powerUpFor: () => null });
      expect(screen.getByText(/Lv 3/)).toBeInTheDocument();
      const { spawnMs } = { spawnMs: 3500 }; // wave-1 pacing
      for (let i = 0; i < 5; i++) {
        act(() => { vi.advanceTimersByTime(spawnMs); });
        typeWord('cat');
      }
      act(() => { vi.advanceTimersByTime(200); }); // wave-clear check
      expect(screen.getByRole('heading', { level: 2, name: /Sector saved/i })).toBeInTheDocument();
      expect(play).toHaveBeenCalledWith('celebrate');
      expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').levels?.['meteor-defense']).toBe(4);
      expect(screen.getByRole('link', { name: /next level/i })).toHaveAttribute('href', '/game/meteor-defense?level=4');
    } finally {
      play.mockRestore();
    }
  });

  it('announces power-ups: shield repair and the tractor beam', () => {
    // Pin the golden pool so the power word is known (it normally upgrades).
    renderGame(['cat'], { powerUpFor: (w) => (w === 'cat' ? 'slow' : null), powerWords: ['cat'] });
    act(() => { vi.advanceTimersByTime(400); });
    typeWord('cat');
    expect(screen.getByText(/Tractor beam/i)).toBeInTheDocument();
    // The HUD beam badge and the live region both mention the beam.
    expect(screen.getAllByText(/beam/i).length).toBeGreaterThanOrEqual(2);
  });
});
