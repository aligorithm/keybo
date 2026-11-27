// src/games/shared/word-banks.ts
// Child-friendly word pools shared by the games, in three difficulty tiers.
// Tier 1: short, home-row-friendly words. Tier 2: everyday nouns.
// Tier 3: longer words with trickier letter runs. Every game draws its
// prompts from here so difficulty scales with lesson progress.

export type WordTier = 1 | 2 | 3;

const WORDS: Record<WordTier, readonly string[]> = {
  1: ['cat', 'dog', 'sun', 'map', 'pen', 'box', 'jet', 'fox', 'owl', 'key',
    'cup', 'hat', 'bug', 'ant', 'bee', 'egg', 'pie', 'sea', 'toe', 'zip'],
  2: ['star', 'moon', 'fish', 'bird', 'tree', 'book', 'rain', 'snow', 'wind',
    'frog', 'lamp', 'desk', 'ship', 'gold', 'king', 'cake', 'milk', 'farm',
    'road', 'town', 'game', 'jump', 'swing', 'plant'],
  3: ['rocket', 'planet', 'monkey', 'garden', 'castle', 'dragon', 'wonder',
    'breeze', 'silver', 'jungle', 'magnet', 'penguin', 'dolphin', 'rainbow',
    'treasure', 'dinosaur', 'sandwich', 'umbrella', 'volcano', 'harmonica'],
};

/** Every word in a tier, in authoring order (handy for tests and previews). */
export function wordsInTier(tier: WordTier): readonly string[] {
  return WORDS[tier];
}

/** Pick `count` words from the tier. Never repeats the immediately previous
 *  word; the injected `rand` keeps it deterministic under test. */
export function wordsForTier(tier: WordTier, count: number, rand: () => number = Math.random): string[] {
  const pool = WORDS[tier];
  const out: string[] = [];
  let last = -1;
  for (let i = 0; i < count; i++) {
    let idx = Math.floor(rand() * pool.length) % pool.length;
    if (idx === last) idx = (idx + 1) % pool.length;
    last = idx;
    out.push(pool[idx]);
  }
  return out;
}

/** Pool for the timed round games (balloon pop): the current tier plus the
 *  next one (tier 3 tops up with the tier below), sorted short → long.
 *  Games that walk the pool in order get a within-round length ramp, and
 *  ~45+ entries means a 60-second round never repeats a word. */
export function gamePoolForTier(tier: WordTier): string[] {
  const upper: WordTier = tier < 3 ? ((tier + 1) as WordTier) : 2;
  return [...WORDS[tier], ...WORDS[upper]].sort((a, b) => a.length - b.length);
}

/** Difficulty tier from lesson progress: three lessons in gets tier 2,
 *  six in gets tier 3. Pure so screens can precompute it for display. */
export function tierForLessons(completedLessonIds: string[]): WordTier {
  if (completedLessonIds.length >= 6) return 3;
  if (completedLessonIds.length >= 3) return 2;
  return 1;
}
