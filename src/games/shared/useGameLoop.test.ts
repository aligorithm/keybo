// src/games/shared/useGameLoop.test.ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { clampedDelta, useGameLoop } from './useGameLoop';

describe('clampedDelta', () => {
  it('returns the elapsed delta for normal frames', () => {
    expect(clampedDelta(1016, 1000)).toBe(16);
  });
  it('clamps long gaps (tab switches) to 100ms', () => {
    expect(clampedDelta(10_000, 0)).toBe(100);
  });
  it('never returns a negative delta', () => {
    expect(clampedDelta(900, 1000)).toBe(0);
  });
});

describe('useGameLoop', () => {
  it('runs steps while active and stops when deactivated', async () => {
    let steps = 0;
    const { rerender } = renderHook(
      ({ active }: { active: boolean }) => useGameLoop(() => { steps++; }, active),
      { initialProps: { active: true } },
    );
    await vi.waitFor(() => expect(steps).toBeGreaterThan(3), { timeout: 1000 });
    rerender({ active: false });
    const after = steps;
    await new Promise((r) => setTimeout(r, 80));
    expect(steps).toBe(after);
  });
});
