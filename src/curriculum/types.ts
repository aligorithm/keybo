// src/curriculum/types.ts
export type LessonGroup = 'home' | 'top' | 'bottom' | 'numbers' | 'punctuation';

export interface Lesson {
  id: string;
  group: LessonGroup;
  title: string;
  /** Ordered drill passages; completing all drills completes the lesson. */
  drills: string[];
}
