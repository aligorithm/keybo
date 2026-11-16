// src/curriculum/types.ts
/** Lesson groups, in the fixed order shown on the lessons screen. */
export type LessonGroup = 'foundations' | 'fluency' | 'reach' | 'passages' | 'challenge';

/** Star tiers for a timed lesson, in seconds summed across all drills. */
export interface StarThresholds {
  bronzeSec: number;
  silverSec: number;
  goldSec: number;
}

export interface Lesson {
  id: string;
  group: LessonGroup;
  title: string;
  /** One-line blurb shown on the lesson card. */
  description?: string;
  /** Rough effort: 1 = gentle, 2 = steady, 3 = tricky. */
  difficulty: 1 | 2 | 3;
  /** Characters this lesson introduces or drills most; space is always allowed. Omitted for review lessons. */
  focusKeys?: string;
  /** Ordered drill passages; completing all drills completes the lesson. */
  drills: string[];
  /** Timed lesson: star tiers for total completion time. */
  timed?: StarThresholds;
}

export interface Passage {
  id: string;
  title: string;
  category: PassageCategory;
  /** Public-domain, child-friendly text for free play. */
  text: string;
}

export type PassageCategory = 'rhymes' | 'fables' | 'tales' | 'gauntlets';
