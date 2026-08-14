// src/games/finger-drills/FingerDrillsGame.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { FingerDrillsGame, randomTargets } from './FingerDrillsGame';

function typeKeys(keys: string[]) {
  for (const k of keys) {
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: k })));
  }
}

function renderGame(targets: string[]) {
  return render(
    <MemoryRouter>
      <ProgressProvider><FingerDrillsGame targets={targets} /></ProgressProvider>
    </MemoryRouter>,
  );
}

describe('randomTargets', () => {
  it('draws from the provided pool with the requested count', () => {
    const targets = randomTargets(['a', 's']);
    expect(targets).toHaveLength(20);
    expect(targets.every((t) => t === 'a' || t === 's')).toBe(true);
  });
});

describe('FingerDrillsGame', () => {
  beforeEach(() => localStorage.clear());

  it('advances through targets and awards first-try points at round end', () => {
    renderGame(['a', 's']);
    expect(screen.getByText(/1 \/ 2/)).toBeInTheDocument();
    typeKeys(['a']);
    expect(screen.getByText(/2 \/ 2/)).toBeInTheDocument();
    typeKeys(['s']);
    expect(screen.getByText(/Round complete/i)).toBeInTheDocument();
    // both first-try: 5 + 5 points + streak bonus 2 * 2 = 14
    // (query within the summary — the HUD also shows "14 points")
    const summary = within(screen.getByRole('status'));
    expect(summary.getByText(/14 points/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(14);
  });

  it('resets streak on a wrong key and awards fewer points', () => {
    renderGame(['a', 's']);
    typeKeys(['x', 'a']); // wrong then right on target 1
    typeKeys(['s']);
    expect(screen.getByText(/Round complete/i)).toBeInTheDocument();
    // first-try = 1 target (5) + best streak 1 (2) = 7
    // (query within the summary — the HUD also shows "7 points")
    const summary = within(screen.getByRole('status'));
    expect(summary.getByText(/7 points/i)).toBeInTheDocument();
  });
});
