// src/games/shared/word-banks.ts
// Child-friendly word pools shared by the games, in three difficulty tiers.
// Tier 1: short, home-row-friendly words (3-4 letters). Tier 2: everyday
// words (4-6 letters). Tier 3: longer words with trickier letter runs (6-9).
//
// The master lists are globally unique and partitioned deterministically
// per game (every third word), so no two games ever serve the same word.
// Round pools are shuffled per round, so replaying a level never deals the
// same words in the same order.

export type WordTier = 1 | 2 | 3;

/** Games that draw from the master word lists (speed race types passages;
 *  finger drills drill single keys). */
export type WordGameId = 'word-rain' | 'balloon-pop' | 'meteor-defense';

const WORDS: Record<WordTier, readonly string[]> = {
  1: [
    'cat', 'dog', 'sun', 'map', 'pen', 'box', 'jet', 'fox', 'owl', 'key',
    'cup', 'hat', 'bug', 'ant', 'bee', 'egg', 'pie', 'sea', 'toe', 'zip',
    'bus', 'cow', 'pig', 'hen', 'jam', 'nut', 'rug', 'web', 'van', 'yak',
    'zoo', 'bat', 'car', 'dot', 'elf', 'fin', 'gum', 'hop', 'ink', 'jug',
    'kid', 'leg', 'mud', 'net', 'oak', 'pot', 'rat', 'sit',
    'ball', 'bell', 'boat', 'camp', 'card', 'clap', 'club', 'coat', 'coin',
    'comb', 'crab', 'crow', 'cube', 'dice', 'dime', 'dish', 'dove', 'drum',
    'duck', 'fern', 'flag', 'fork', 'goat', 'kite',
  ],
  2: [
    'star', 'moon', 'fish', 'bird', 'tree', 'book', 'rain', 'snow', 'wind',
    'frog', 'lamp', 'desk', 'ship', 'gold', 'king', 'cake', 'milk', 'farm',
    'road', 'town', 'game', 'jump', 'swing', 'plant',
    'apple', 'beach', 'berry', 'brave', 'bread', 'brick', 'broom', 'brush',
    'cabin', 'camel', 'candy', 'cedar', 'chair', 'chalk', 'chase', 'cheer',
    'cloud', 'clown', 'coach', 'coast', 'coral', 'couch', 'crane', 'crisp',
    'crown', 'dance', 'daisy', 'dream', 'dress', 'drift', 'eagle', 'earth',
    'ember', 'fairy', 'feast', 'fence', 'fever', 'field', 'flame', 'flash',
    'flute', 'frost', 'giant', 'glove', 'goose', 'grain', 'grape', 'grass',
    'grill', 'grove',
  ],
  3: [
    'rocket', 'planet', 'monkey', 'garden', 'castle', 'dragon', 'wonder',
    'breeze', 'silver', 'jungle', 'magnet', 'penguin', 'dolphin', 'rainbow',
    'treasure', 'dinosaur', 'sandwich', 'umbrella', 'volcano', 'harmonica',
    'acrobat', 'airport', 'athlete', 'avocado', 'badger', 'bakery', 'bandit',
    'bassoon', 'barrel', 'basket', 'beaver', 'bicycle', 'blanket', 'blizzard',
    'blossom', 'bonfire', 'bottle', 'boulder', 'bucket', 'buffalo', 'button',
    'cabbage', 'cactus', 'camera', 'canyon', 'canvas', 'captain', 'caramel',
    'carrot', 'cheetah', 'chimney', 'cinnamon', 'circle', 'circus',
    'clarinet', 'cobweb', 'coconut', 'compass', 'concert', 'confetti',
    'copper', 'cottage', 'cricket', 'crystal', 'cupcake', 'daffodil',
    'daydream', 'emerald', 'falcon',
  ],
};

/** Space-themed pack for meteor defense. Deliberately kept OUT of the
 *  master lists so the meteor pool never duplicates its generic slice. */
const SPACE_WORDS: readonly string[] = [
  'mars', 'nova', 'orbit', 'lunar', 'solar', 'comet', 'venus', 'pluto',
  'radar', 'beacon', 'cosmos', 'crater', 'eclipse', 'galaxy', 'gravity',
  'helmet', 'horizon', 'landing', 'launch', 'meteor', 'module', 'nebula',
  'oxygen', 'pulsar', 'quasar', 'saturn', 'uranus', 'vacuum', 'zenith',
  'asteroid', 'astronaut', 'booster', 'capsule', 'docking', 'jupiter',
  'mercury', 'neptune', 'payload', 'satellite', 'shuttle', 'signal',
  'stardust', 'starlight', 'spacewalk', 'thruster', 'voyager',
];

/** Slice index per game: game g takes every 3rd word of a tier. */
const GAME_SLICE: Record<WordGameId, number> = {
  'word-rain': 0,
  'balloon-pop': 1,
  'meteor-defense': 2,
};

/** Every word in a tier, in authoring order (handy for tests and previews). */
export function wordsInTier(tier: WordTier): readonly string[] {
  return WORDS[tier];
}

/** The space-themed pack (meteor defense sprinkles these into its pool). */
export function spaceWords(): readonly string[] {
  return SPACE_WORDS;
}

/** This game's deterministic slice of a tier — disjoint from every other
 *  game's slice, so games never share words. */
export function gameWords(game: WordGameId, tier: WordTier): readonly string[] {
  const slice = GAME_SLICE[game];
  return WORDS[tier].filter((_, i) => i % 3 === slice);
}

/** Fisher-Yates copy. The injected rand keeps tests deterministic. */
export function shuffle<T>(list: readonly T[], rand: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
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

/** This game's slice of a tier, shuffled fresh for one round — replaying a
 *  level never deals the same words in the same order. */
export function roundPool(game: WordGameId, tier: WordTier, rand: () => number = Math.random): string[] {
  return shuffle(gameWords(game, tier), rand);
}

/** Length-ramped round pool: the game's slices of this tier and the next
 *  (tier 3 tops up with tier 2), shuffled within equal lengths then sorted
 *  short → long. A sequential walk ramps word length through the round and
 *  never repeats, while each round deals a fresh order within a length. */
export function gamePoolForTier(game: WordGameId, tier: WordTier, rand: () => number = Math.random): string[] {
  const upper: WordTier = tier < 3 ? ((tier + 1) as WordTier) : 2;
  return shuffle([...gameWords(game, tier), ...gameWords(game, upper)], rand)
    .sort((a, b) => a.length - b.length);
}

/** Difficulty tier from lesson progress: three lessons in gets tier 2,
 *  six in gets tier 3. Pure so screens can precompute it for display. */
export function tierForLessons(completedLessonIds: string[]): WordTier {
  if (completedLessonIds.length >= 6) return 3;
  if (completedLessonIds.length >= 3) return 2;
  return 1;
}
