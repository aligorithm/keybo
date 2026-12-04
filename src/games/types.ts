// src/games/types.ts
import type { Lesson } from '../curriculum/types';

export type GameTheme = 'tutorial' | 'playful' | 'racing' | 'space' | 'carnival';

export interface GameMeta {
  id: string;
  name: string;
  theme: GameTheme;
  /** CSS-variable accent from the design tokens, e.g. 'var(--brand)'. */
  accent: string;
  /** Lesson id whose completion unlocks this game; null = always unlocked. */
  unlocksAfterLesson: Lesson['id'] | null;
  /** Leveled games climb a 10-rung ladder (win-to-unlock, ?level=N routes). */
  leveled?: boolean;
}
