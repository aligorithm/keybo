// src/games/types.ts
export type GameTheme = 'tutorial' | 'playful' | 'racing';

export interface GameMeta {
  id: string;
  name: string;
  theme: GameTheme;
  /** CSS-variable accent from the design tokens, e.g. 'var(--brand)'. */
  accent: string;
  /** Lesson id whose completion unlocks this game; null = always unlocked. */
  unlocksAfterLesson: string | null;
}
