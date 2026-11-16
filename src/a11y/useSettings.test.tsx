// src/a11y/useSettings.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act, render, screen, fireEvent } from '@testing-library/react';
import { useSettings } from './useSettings';
import { SettingsProvider } from './settings-context';

describe('useSettings', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
  });

  it('defaults reduced motion off and toggles it on', () => {
    const { result } = renderHook(() => useSettings(), { wrapper: SettingsProvider });
    expect(result.current.settings.reducedMotion).toBe(false);
    act(() => result.current.toggleReducedMotion());
    expect(result.current.settings.reducedMotion).toBe(true);
    expect(document.documentElement.className).toContain('reduced-motion');
  });

  it('persists to localStorage', () => {
    const { result } = renderHook(() => useSettings(), { wrapper: SettingsProvider });
    act(() => result.current.toggleReducedMotion());
    const stored = JSON.parse(localStorage.getItem('keybo:settings') ?? '{}');
    expect(stored.reducedMotion).toBe(true);
  });

  it('defaults muted off and toggles + persists it', () => {
    const { result } = renderHook(() => useSettings(), { wrapper: SettingsProvider });
    expect(result.current.settings.muted).toBe(false);
    act(() => result.current.toggleMuted());
    expect(result.current.settings.muted).toBe(true);
    const stored = JSON.parse(localStorage.getItem('keybo:settings') ?? '{}');
    expect(stored.muted).toBe(true);
  });

  it('seeds from localStorage on first render', () => {
    localStorage.setItem('keybo:settings', JSON.stringify({ reducedMotion: false, muted: true }));
    const { result } = renderHook(() => useSettings(), { wrapper: SettingsProvider });
    expect(result.current.settings.muted).toBe(true);
  });

  it('shares one settings instance across sibling consumers (multi-instance overwrite hazard)', () => {
    // Sibling consumers under one provider must see the same state: a toggle
    // in one is visible in the other. This was the Phase-3 deferred hazard
    // when every consumer owned its own useState(load) copy and each write
    // clobbered sfx.muted / localStorage for the others.
    function MuteButton() {
      const { toggleMuted } = useSettings();
      return <button onClick={toggleMuted}>toggle</button>;
    }
    function MuteFlag() {
      const { settings } = useSettings();
      return <span>{settings.muted ? 'muted' : 'sound on'}</span>;
    }
    render(
      <SettingsProvider>
        <MuteButton />
        <MuteFlag />
      </SettingsProvider>,
    );
    expect(screen.getByText('sound on')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /toggle/i }));
    expect(screen.getByText('muted')).toBeInTheDocument();
  });
});
