// src/a11y/settings-context.tsx
// Single owner of the a11y settings: one provider at the App root holds the
// state, persists it, and applies the side effects (reduced-motion class,
// sfx.muted). Consumers read via useSettings() so a toggle anywhere is
// visible everywhere — the Phase-3 multi-instance overwrite hazard.
import { createContext, useEffect, useState, type ReactNode } from 'react';
import { sfx } from '../audio/sfx';
import type { A11ySettings } from './useSettings';

const STORAGE_KEY = 'keybo:settings';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function load(): A11ySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      // Corrupt shapes fall back to the defaults below via the catch.
      const parsed = JSON.parse(raw) as Partial<A11ySettings>;
      return { reducedMotion: prefersReducedMotion(), muted: false, ...parsed };
    }
  } catch {
    /* ignore corrupt storage */
  }
  return { reducedMotion: prefersReducedMotion(), muted: false };
}

export interface SettingsContextValue {
  settings: A11ySettings;
  toggleReducedMotion: () => void;
  toggleMuted: () => void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<A11ySettings>(load);

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
    sfx.muted = settings.muted;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage may be unavailable */
    }
  }, [settings]);

  const value: SettingsContextValue = {
    settings,
    toggleReducedMotion: () => setSettings((s) => ({ ...s, reducedMotion: !s.reducedMotion })),
    toggleMuted: () => setSettings((s) => ({ ...s, muted: !s.muted })),
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
