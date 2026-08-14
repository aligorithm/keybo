// src/a11y/useSettings.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSettings } from './useSettings';

describe('useSettings', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
  });

  it('defaults reduced motion off and toggles it on', () => {
    const { result } = renderHook(() => useSettings());
    expect(result.current.settings.reducedMotion).toBe(false);
    act(() => result.current.toggleReducedMotion());
    expect(result.current.settings.reducedMotion).toBe(true);
    expect(document.documentElement.className).toContain('reduced-motion');
  });

  it('persists to localStorage', () => {
    const { result } = renderHook(() => useSettings());
    act(() => result.current.toggleReducedMotion());
    const stored = JSON.parse(localStorage.getItem('keybo:settings') ?? '{}');
    expect(stored.reducedMotion).toBe(true);
  });

  it('defaults muted off and toggles + persists it', () => {
    const { result } = renderHook(() => useSettings());
    expect(result.current.settings.muted).toBe(false);
    act(() => result.current.toggleMuted());
    expect(result.current.settings.muted).toBe(true);
    const stored = JSON.parse(localStorage.getItem('keybo:settings') ?? '{}');
    expect(stored.muted).toBe(true);
  });
});
