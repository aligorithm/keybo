// src/games/speed-race/levels.ts
// Passage banks and level tuning for speed race. Pure data + pure functions;
// the component stays a thin shell over these.
//
// Levels 1-2: short lowercase home/top-row friendly sentences.
// Levels 3-4: longer lowercase with fuller alphabet reach.
// Levels 5-6: capitals (Shift work).
// Levels 7-8: numbers and light punctuation.
// Levels 9-10: mixed, longer, heavier punctuation.

import { MAX_GAME_LEVEL } from '../../storage/progress';

export const MAX_LEVEL = MAX_GAME_LEVEL;

export interface RaceLevel {
  level: number;
  /** Rival speed; ramps from 18 to 54 WPM across the ladder. */
  rivalWpm: number;
  /** Idle crawl: the car always creeps, so a race never stalls. Always
   *  strictly below rivalWpm — coasting can never beat the rival. */
  crawlWpm: number;
  /** Passage bank for the level; one is drawn per race. */
  passages: readonly string[];
}

const PASSAGES: readonly (readonly string[])[] = [
  // Level 1
  ['the quick brown fox jumps over the lazy dog',
    'a big red hen sat on the mat in the sun',
    'we can all run and jump and play all day'],
  // Level 2
  ['the five brave ducks swim in the cold pond',
    'my green kite flew over the quiet lake',
    'seven small birds sang on the old oak tree'],
  // Level 3
  ['pack my box with five dozen glass jars',
    'how vexingly quick daft zebras jump near town',
    'the jovial wizard mixed two bright elixirs fast'],
  // Level 4
  ['every morning the curious fox explores twelve grassy fields',
    'kind visitors brought warm bread and sweet honey to the valley',
    'the young pilot checked her compass before the long flight home'],
  // Level 5
  ['Sam and Rita walked to the Old Mill by the Blue River.',
    'Monday began with Bright Sun and a Long Walk to School.',
    'The Quick Fox met Daisy near the Red Barn at Noon.'],
  // Level 6
  ['Professor Patel opened her Notebook and wrote Three New Ideas.',
    'Captain Rivera sailed the Silver Star across Two Cold Seas.',
    'The Baker on Elm Street makes Fifty Warm Loaves every Friday.'],
  // Level 7
  ['We planted 12 tulips, 8 daisies, and 3 rose bushes in May.',
    'The fair opens at 9:30 and closes at 6:00 every day.',
    'Tickets cost 5 coins for kids and 10 coins for adults.'],
  // Level 8
    ['Wait - did the comet pass at 21:45 or 22:15 last night?',
    'Mix 2 cups of flour, 1 egg, and a pinch of salt; stir well.',
    'The score was 3-2 when the whistle blew (what a finish!).'],
  // Level 9
  ['In 1920, the town built its first radio tower; by 1935, thousands listened nightly.',
    'Dr. Chen measured 4.7 grams - twice the expected weight - and smiled.',
    'The guidebook says: arrive at 06:15, find Platform 4, and keep your ticket handy.'],
  // Level 10
  ['On 12/04/1987, Ada typed 96 wpm with 99% accuracy - a club record!',
    'The recipe (serves 6-8): whisk 3 eggs, add 250g flour & 120ml milk; bake 25 min.',
    'Flight KX-204 departs at 06:45 from Gate B12; arrive 2 hours early, please!'],
];

/** Level tuning; out-of-range levels clamp onto the ladder. */
export function raceLevel(level: number): RaceLevel {
  const l = Math.min(MAX_LEVEL, Math.max(1, Math.round(level)));
  return {
    level: l,
    rivalWpm: 14 + 4 * l,
    crawlWpm: 5 + l,
    passages: PASSAGES[l - 1],
  };
}

/** Draw a passage for the level; the injected rand keeps tests deterministic. */
export function pickPassage(level: number, rand: () => number = Math.random): string {
  const { passages } = raceLevel(level);
  return passages[Math.floor(rand() * passages.length) % passages.length];
}
