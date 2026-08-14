// src/a11y/useSettings.ts
import { useEffect, useState } from 'react';

export interface A11ySettings {
  reducedMotion: boolean;
}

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
    if (raw) return { reducedMotion: false, ...JSON.parse(raw) };
  } catch {
    /* ignore corrupt storage */
  }
  return { reducedMotion: prefersReducedMotion() };
}

export function useSettings() {
  const [settings, setSettings] = useState<A11ySettings>(load);

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage may be unavailable */
    }
  }, [settings]);

  const toggleReducedMotion = () =>
    setSettings((s) => ({ ...s, reducedMotion: !s.reducedMotion }));

  return { settings, toggleReducedMotion };
}
