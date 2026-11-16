// src/curriculum/lessons.ts
import type { Lesson, LessonGroup, StarThresholds } from './types';

export const LESSON_GROUP_ORDER: LessonGroup[] = ['foundations', 'fluency', 'reach', 'passages', 'challenge'];

export const LESSON_GROUP_TITLES: Record<LessonGroup, string> = {
  foundations: 'Foundations',
  fluency: 'Fluency',
  reach: 'Reach',
  passages: 'Passages',
  challenge: 'Challenge',
};

// The course is sequential: each lesson may only drill keys that earlier
// lessons' focusKeys introduced (plus space). lessons.test.ts enforces this,
// so authoring a drill with an untaught key fails the build, not the learner.
export const LESSONS: Lesson[] = [
  {
    id: 'home', group: 'foundations', title: 'Home row', difficulty: 1,
    description: 'Meet the home row keys: A S D F J K L and ;',
    focusKeys: 'asdfjkl;',
    drills: [
      'asdf jkl; asdf jkl;',
      'fff jjj ddd kkk sss lll aaa ;;;',
      'fdsa ;lkj fdsa ;lkj',
      'sad lad dad jak; fall asks',
      'a lass adds salsa; alas',
    ],
  },
  {
    id: 'home-gh', group: 'foundations', title: 'Home row: G and H', difficulty: 1,
    description: 'Reach left and right from F and J to G and H.',
    focusKeys: 'gh',
    drills: [
      'ggg hhh ghh hgg',
      'gh hg gh hg',
      'had has half hall flag',
      'gash flash lash; a glad lad',
      'dad had a flash; a glad lad asks all',
    ],
  },
  {
    id: 'top', group: 'foundations', title: 'Top row', difficulty: 1,
    description: 'Stretch up from the home row to Q W E R T Y U I O P.',
    focusKeys: 'qwertyuiop',
    drills: [
      'qwer tyui op qwertyuiop',
      'qqq www eee rrr ttt yyy uuu iii ooo ppp',
      'power quite write type',
      'your trip report; quiet output',
      'typewriter; pretty rooftop power',
    ],
  },
  {
    id: 'bottom', group: 'foundations', title: 'Bottom row', difficulty: 1,
    description: 'Drop down from the home row to Z X C V B N M.',
    focusKeys: 'zxcvbnm',
    drills: [
      'zxcv bnm zxcvbnm',
      'zzz xxx ccc vvv bbb nnn mmm',
      'zinc fox cub',
      'monitor buzz civic',
      'move back from the cave',
      'zebra man; brave nomad',
    ],
  },
  {
    id: 'capitals', group: 'fluency', title: 'Shift and capitals', difficulty: 2,
    description: 'Hold Shift to type names and sentence starts.',
    focusKeys: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ.,',
    drills: [
      'Anna asks Dad; Dad adds salsa.',
      'Tom, Nan, and Bill ran fast.',
      'Zebras jump quickly. Quick zebras jump.',
      'Farmer Ben has forty cows.',
      'Hello Keybo. Hello Keybo.',
    ],
  },
  {
    id: 'common-words', group: 'fluency', title: 'Common words', difficulty: 2,
    description: 'The small words you will type most often.',
    focusKeys: 'ther',
    drills: [
      'the there other these',
      'and that with from this',
      'he she they here there where',
      'of to in it is was were be been',
      'time like make take after over under',
      'The other day they were here together.',
    ],
  },
  {
    id: 'full-alphabet', group: 'fluency', title: 'Full alphabet', difficulty: 2,
    description: 'Every letter, in silly pangram sentences.',
    focusKeys: 'abcdefghijklmnopqrstuvwxyz',
    drills: [
      'the quick brown fox jumps over the lazy dog',
      'pack my box with five dozen liquor jugs',
      'how vexingly quick daft zebras jump',
      'sphinx of black quartz judge my vow',
      'jackdaws love my big sphinx of quartz',
    ],
  },
  {
    id: 'numbers', group: 'reach', title: 'Number row', difficulty: 2,
    description: 'Reach up from the home row to the numbers.',
    focusKeys: '0123456789',
    drills: [
      '1234 5678 890',
      '111 222 333 444 555 666 777 888 999 000',
      '1029 3847 56 65',
      '10 20 30 40 50 60',
      'room 42 has 20 cats',
      '365 days; 24 hours; 60 minutes',
    ],
  },
  {
    id: 'symbols', group: 'reach', title: 'Symbols and brackets', difficulty: 3,
    description: 'Brackets, math signs and their friends.',
    focusKeys: '!@#$%^&*()-_=+[]{}\\|/:?"\'`~<>',
    drills: [
      '! @ # $ % ^ & * ( )',
      '- _ = + [ ] { } \\ |',
      '` ~ < > / ? : " \'',
      '(3 + 4) * 2 = 14',
      '[a] {b} (c) <d> {e}',
      'user@keybo.dev',
      '50% #1 no_3 x_y',
    ],
  },
  {
    id: 'punctuation', group: 'reach', title: 'Punctuation practice', difficulty: 2,
    description: 'Commas, question marks and friends in real sentences.',
    focusKeys: ';:!?.,\'"-',
    drills: [
      'hello, world. it\'s a test; ok?',
      'Yes! No. Maybe? So?',
      'Wait, stop; look, listen.',
      '"Quack," said the duck.',
      'first, second; third, fourth.',
      'don\'t stop; won\'t quit: keep going!',
    ],
  },
  {
    id: 'fables', group: 'passages', title: 'Story corner: fables', difficulty: 2,
    description: 'Short Aesop fables, typed as little stories.',
    drills: [
      'A boy watched sheep on a hill. "Wolf!" he cried, just for fun. The townsfolk ran up the hill, but no wolf was there, and the boy laughed. He did it again, and they ran again. At last a real wolf came. "Wolf!" cried the boy. But no one came, and the wolf chased the sheep away. Liars are not believed, even when they tell the truth.',
      'A hare made fun of a tortoise for being slow. "Let us race," said the tortoise. They started together. The hare ran far ahead, then lay down for a nap. The tortoise kept going, step by step, and passed the sleeping hare. The hare woke too late. Slow and steady wins the race.',
      'A thirsty crow found a pitcher with a little water at the bottom. She could not reach it. Then she had an idea: she dropped pebbles in, one by one. The water rose to the top, and she drank. Little by little does the trick.',
      'One summer day a grasshopper hopped and sang. An ant walked by, carrying corn. "Why work?" asked the grasshopper. "Winter is coming," said the ant. When winter came, the grasshopper was cold and hungry, and the ants had food.',
    ],
  },
  {
    id: 'paragraphs', group: 'passages', title: 'Longer stories', difficulty: 3,
    description: 'Full paragraphs for steady, patient practice.',
    drills: [
      'The north wind and the sun argued about which of them was stronger. Just then a traveler came along, wrapped in a warm cloak. They agreed that the one who could make the traveler take off his cloak first would win. The north wind blew as hard as he could, but the harder he blew, the tighter the traveler held his cloak. Then the sun shone warmly, and the traveler soon took it off. Kindness beats force.',
      'A dog found a big bone and trotted home with it. On the way he crossed a bridge over a stream. He looked down and saw another dog with a bone in the water. "That bone looks bigger than mine!" he thought, and he barked to grab it. His own bone fell into the stream and sank. Be happy with what you have.',
      'A little mouse ran over a sleeping lion. The lion woke and caught her. "Please let me go," squeaked the mouse. "One day I may help you." The lion laughed but let her go. Soon after, hunters caught the lion in a rope net. The mouse heard him roar, ran to him, and gnawed through the ropes. "You laughed at me," she said, "but a little friend can be a great friend."',
    ],
  },
  {
    id: 'speed-mix', group: 'passages', title: 'Speed mix', difficulty: 3,
    description: 'Everything at once: letters, numbers and symbols.',
    drills: [
      'The 3 quick foxes ran 20 miles in 5 hours.',
      'Send 2 emails: hello@keybo.dev, hi@keybo.dev.',
      '99 bottles of pop, 98 bottles of pop.',
      'Question #1: (2 + 6) / 4 = 2?',
      'Type fast: 60 wpm at 95% is great!',
    ],
  },
  {
    id: 'timed', group: 'challenge', title: 'Timed challenge', difficulty: 3,
    description: 'Type all three passages before the clock beats you!',
    timed: { bronzeSec: 300, silverSec: 180, goldSec: 120 },
    drills: [
      'The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs.',
      'Anna asks Dad for help with 3 things: 2 cats, 1 dog, and 0 chores.',
      'Slow and steady wins the race; fast and sloppy loses it. Type on!',
    ],
  },
];

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

/** Stars (0-3) for a total completion time; faster typing earns more stars. */
export function starsForTime(totalSec: number, t: StarThresholds): 0 | 1 | 2 | 3 {
  if (totalSec <= t.goldSec) return 3;
  if (totalSec <= t.silverSec) return 2;
  if (totalSec <= t.bronzeSec) return 1;
  return 0;
}

/** Filled stars padded with outline stars, e.g. starDisplay(2) === '★★☆'. */
export function starDisplay(count: number): string {
  return '★★★'.slice(0, Math.max(0, Math.min(3, count))) + '☆☆☆'.slice(0, Math.max(0, 3 - Math.min(3, count)));
}
