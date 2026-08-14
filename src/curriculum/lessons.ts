// src/curriculum/lessons.ts
import type { Lesson } from './types';

export const LESSONS: Lesson[] = [
  {
    id: 'home', group: 'home', title: 'Home row',
    drills: ['asdf jkl;', 'asdf jkl; ;lkj fdsa', 'sad lad dad jak; fall asks'],
  },
  {
    id: 'top', group: 'top', title: 'Top row',
    drills: ['qwer tyui op', 'power quite write', 'type quote retry'],
  },
  {
    id: 'bottom', group: 'bottom', title: 'Bottom row',
    drills: ['zxcv bnm', 'zinc fox cub', 'monitor buzz civic'],
  },
  {
    id: 'numbers', group: 'numbers', title: 'Numbers',
    drills: ['1234 5678 90', '1029 3847 56', '1 2 3 4 5 6 7 8 9 0'],
  },
  {
    id: 'punctuation', group: 'punctuation', title: 'Punctuation',
    drills: ['hello, world.', "it's a test; ok?", 'yes! no. maybe?'],
  },
];

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}
