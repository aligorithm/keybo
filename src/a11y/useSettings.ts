// src/a11y/useSettings.ts
// Read the app-wide a11y settings (see settings-context.tsx). Must be used
// under <SettingsProvider> — App mounts it at the root; tests wrap renders
// in it. A missing provider throws instead of silently forking state.
import { useContext } from 'react';
import { SettingsContext } from './settings-context';

export interface A11ySettings {
  reducedMotion: boolean;
  muted: boolean;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings requires <SettingsProvider> at the root');
  return ctx;
}
