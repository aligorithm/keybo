// src/games/registry.ts
import type { GameMeta } from './types';

export const GAME_META: GameMeta[] = [
  { id: 'finger-drills', name: 'Finger drills', theme: 'tutorial', accent: 'var(--brand)', unlocksAfterLesson: null },
  { id: 'word-rain', name: 'Word rain', theme: 'playful', accent: 'var(--streak)', unlocksAfterLesson: 'home' },
  { id: 'speed-race', name: 'Speed race', theme: 'racing', accent: 'var(--robot)', unlocksAfterLesson: 'top' },
  { id: 'balloon-pop', name: 'Balloon pop', theme: 'playful', accent: 'var(--brand)', unlocksAfterLesson: 'capitals' },
  { id: 'road-rally', name: 'Road rally', theme: 'racing', accent: 'var(--robot)', unlocksAfterLesson: 'common-words' },
  { id: 'meteor-defense', name: 'Meteor defense', theme: 'space', accent: 'var(--space)', unlocksAfterLesson: 'full-alphabet' },
];

export function getGameMeta(id: string): GameMeta | undefined {
  return GAME_META.find((g) => g.id === id);
}

export function isGameUnlocked(id: string, completedLessonIds: string[]): boolean {
  const meta = getGameMeta(id);
  if (!meta) return false;
  return meta.unlocksAfterLesson === null || completedLessonIds.includes(meta.unlocksAfterLesson);
}

/** Every registry id must map to a component in App's GAME_COMPONENTS. */
export type GameId = (typeof GAME_META)[number]['id'];
