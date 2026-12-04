// src/games/word-rain/logic.ts
// Pure simulation for the word rain game: no DOM, no timers, no sound. The
// component feeds real frame deltas via tick(); tests feed explicit deltas
// so every rule below is deterministic. Architecture mirrors meteor-defense.

export interface WordRainConfig {
  /** Word pool; cycled through as drops spawn. */
  words: string[];
  /** Base fall time in ms; ramps down as words are cleared. */
  fallMs: number;
  /** Fall-time floor the ramp never crosses. */
  minFallMs?: number;
  /** Ms between spawns. */
  spawnMs: number;
  /** Hard cap on drops on screen at once; default 4. */
  maxConcurrent?: number;
  /** Words to catch for a win; default: play until three misses. */
  goalWords?: number;
  /** How many drops may share the sky at a given cleared count. */
  concurrencyFor?: (cleared: number) => number;
  /** Picks a free column for a spawn; default: uniform random. */
  columnFor?: (free: number[]) => number;
  /** Tags spawned words with power-ups; default: gentle fixed cadence. */
  powerUpFor?: (word: string, spawnIndex: number) => 'freeze' | 'burst' | null;
  /** Harder pool that power-up-tagged spawns draw from (earning a bonus
   *  costs a trickier word than the regular rain). Cycled independently. */
  powerWords?: string[];
}

export interface Drop {
  id: number;
  word: string;
  /** Column slot 0..COLUMNS-1; the view maps this to a horizontal %. */
  column: number;
  /** 0 = just spawned, 1 = reached the ground. */
  progress: number;
  powerUp: 'freeze' | 'burst' | null;
}

export interface TargetState {
  id: number;
  word: string;
  typed: number;
}

export interface WordRainSnapshot {
  status: 'playing' | 'won' | 'over';
  score: number;
  cleared: number;
  misses: number;
  target: TargetState | null;
  drops: readonly Drop[];
  /** Remaining freeze time in ms (0 = not frozen). */
  frozenMs: number;
  /** Words to catch for a win (null = play until three misses). */
  goalWords: number | null;
  wpm: number;
  accuracy: number;
  elapsedMs: number;
}

export type WordRainEvent =
  | { type: 'key'; correct: boolean }
  | { type: 'cleared'; id: number; word: string; scoreGained: number }
  | { type: 'landed'; word: string; missesLeft: number }
  | { type: 'expired'; word: string }
  | { type: 'powerup'; kind: 'freeze' | 'burst'; popped: number }
  | { type: 'won'; score: number; cleared: number; misses: number }
  | { type: 'over'; score: number; cleared: number; misses: number };

export const MAX_MISSES = 3;
export const FREEZE_MS = 3000;
export const POINTS_PER_WORD = 10;
export const POINTS_PER_BURST_POP = 5;
export const COLUMNS = 5;

const FALL_RAMP_PER_WORD = 300;
const WPM_NOTIFY_MS = 500;

/**
 * Difficulty ramp: each cleared word shaves 300ms off the fall time, never
 * past the floor.
 */
export function rampedFallMs(base: number, min: number, cleared: number): number {
  return Math.max(min, base - FALL_RAMP_PER_WORD * cleared);
}

/** Default sky occupancy: two words to start, +1 every four clears, cap 4. */
export function defaultConcurrency(cleared: number): number {
  return Math.min(4, 2 + Math.floor(cleared / 4));
}

/** Default power-up cadence: ~2 in 10 spawns, spread out so they feel lucky. */
function defaultPowerUpFor(_word: string, spawnIndex: number): 'freeze' | 'burst' | null {
  if (spawnIndex % 10 === 3) return 'burst';
  if (spawnIndex % 10 === 6) return 'freeze';
  return null;
}

export class WordRainLogic {
  private readonly words: string[];
  private readonly baseFallMs: number;
  private readonly minFallMs: number;
  private readonly spawnMs: number;
  private readonly concurrencyFor: (cleared: number) => number;
  private readonly columnFor: (free: number[]) => number;
  private readonly powerUpFor: (word: string, spawnIndex: number) => 'freeze' | 'burst' | null;
  private readonly powerWords: string[];
  private readonly goalWords: number | null;

  private status: 'playing' | 'won' | 'over' = 'playing';
  private score = 0;
  private cleared = 0;
  private misses = 0;
  private target: TargetState | null = null;
  private drops: Drop[] = [];
  private frozenMs = 0;

  private correctChars = 0;
  private totalAttempts = 0;
  private elapsedMs = 0;
  private sinceNotifyMs = 0;

  private nextId = 1;
  private wordIndex = 0;
  private powerWordIndex = 0;
  private spawnCountdownMs = 0;

  private cachedSnapshot: WordRainSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly onEvent: (e: WordRainEvent) => void;

  constructor(config: WordRainConfig, onEvent: (e: WordRainEvent) => void = () => {}) {
    this.words = config.words.length > 0 ? config.words : ['cat', 'dog', 'fox'];
    this.baseFallMs = config.fallMs;
    this.minFallMs = config.minFallMs ?? 3500;
    this.spawnMs = config.spawnMs;
    this.concurrencyFor = config.concurrencyFor ?? defaultConcurrency;
    this.columnFor = config.columnFor ?? ((free) => free[Math.floor(Math.random() * free.length)]);
    this.powerUpFor = config.powerUpFor ?? defaultPowerUpFor;
    this.powerWords = config.powerWords ?? [];
    this.goalWords = config.goalWords ?? null;
    this.onEvent = onEvent;
    this.cachedSnapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): WordRainSnapshot => this.cachedSnapshot;

  /** Current fall time given the cleared count (exposed for tests/ HUD). */
  fallMsFor(): number {
    return rampedFallMs(this.baseFallMs, this.minFallMs, this.cleared);
  }

  /** Advance the simulation by dtMs. Safe with any non-negative delta. */
  tick(dtMs: number): void {
    if (this.status !== 'playing' || dtMs <= 0) return;
    this.elapsedMs += dtMs;
    this.sinceNotifyMs += dtMs;

    if (this.frozenMs > 0) {
      this.frozenMs = Math.max(0, this.frozenMs - dtMs);
      // The rain holds: nothing falls and nothing spawns until it thaws.
      this.notify();
      return;
    }

    const fallMs = this.fallMsFor();

    // 1. Move drops that existed at the start of this tick.
    for (const d of this.drops) d.progress += dtMs / fallMs;

    // 2. Landings: normal words count as misses. Golden power-up words just
    //    drift away — a bonus you failed to grab should never punish you.
    const landed = this.drops.filter((d) => d.progress >= 1);
    if (landed.length > 0) {
      this.drops = this.drops.filter((d) => d.progress < 1);
      for (const d of landed) {
        if (this.target?.id === d.id) this.target = null;
        if (d.powerUp) {
          this.onEvent({ type: 'expired', word: d.word });
        } else {
          this.misses += 1;
          this.onEvent({ type: 'landed', word: d.word, missesLeft: MAX_MISSES - this.misses });
        }
      }
    }

    // 3. Game over short-circuits the rest.
    if (this.misses >= MAX_MISSES) {
      this.status = 'over';
      this.onEvent({ type: 'over', score: this.score, cleared: this.cleared, misses: this.misses });
      this.notify();
      return;
    }

    // 4. Maybe spawn the next drop.
    let discreteChange = false;
    this.spawnCountdownMs -= dtMs;
    if (this.spawnCountdownMs <= 0 && this.drops.length < this.concurrencyFor(this.cleared)) {
      this.spawn();
      this.spawnCountdownMs = this.spawnMs;
      discreteChange = true;
    }

    if (discreteChange || landed.length > 0 || this.sinceNotifyMs >= WPM_NOTIFY_MS) {
      this.sinceNotifyMs = 0;
      this.notify();
    }
  }

  handleKey(char: string): void {
    if (this.status !== 'playing' || char.length !== 1) return;
    // Typing into an empty sky is not a mistake — no attempt recorded.
    if (!this.target && this.drops.length === 0) return;
    this.totalAttempts += 1;

    if (!this.target) {
      // Lock the drop closest to the ground whose word starts with this key.
      const pick = this.drops
        .filter((d) => d.word[0] === char)
        .sort((a, b) => b.progress - a.progress)[0];
      if (!pick) {
        this.onEvent({ type: 'key', correct: false });
        this.notify();
        return;
      }
      this.target = { id: pick.id, word: pick.word, typed: 1 };
      this.correctChars += 1;
      this.onEvent({ type: 'key', correct: true });
      if (this.target.typed >= pick.word.length) this.clearTarget();
      this.notify();
      return;
    }

    const expected = this.target.word[this.target.typed];
    if (char === expected) {
      this.correctChars += 1;
      this.target = { ...this.target, typed: this.target.typed + 1 };
      this.onEvent({ type: 'key', correct: true });
      if (this.target.typed >= this.target.word.length) this.clearTarget();
      this.notify();
    } else {
      this.onEvent({ type: 'key', correct: false });
      this.notify();
    }
  }

  private spawn(): void {
    let word = this.words[this.wordIndex % this.words.length];
    const powerUp = this.powerUpFor(word, this.wordIndex);
    if (powerUp && this.powerWords.length > 0) {
      // Power-ups pull from the harder pool: a bonus should cost a
      // trickier word than the regular rain.
      word = this.powerWords[this.powerWordIndex % this.powerWords.length];
      this.powerWordIndex += 1;
    }
    const occupied = new Set(this.drops.map((d) => d.column));
    const free = [...Array(COLUMNS).keys()].filter((c) => !occupied.has(c));
    const column = free.length > 0 ? this.columnFor(free) : this.wordIndex % COLUMNS;
    this.drops = [...this.drops, {
      id: this.nextId++,
      word,
      column,
      progress: 0,
      powerUp,
    }];
    this.wordIndex += 1;
  }

  private clearTarget(): void {
    const t = this.target!;
    const drop = this.drops.find((d) => d.id === t.id);
    this.drops = this.drops.filter((d) => d.id !== t.id);
    this.cleared += 1;

    let gained = POINTS_PER_WORD;
    const kind = drop?.powerUp ?? null;
    let popped = 0;
    if (kind === 'freeze') {
      this.frozenMs = FREEZE_MS;
    } else if (kind === 'burst') {
      // Every other drop pops at once for a reduced reward.
      popped = this.drops.length;
      this.drops = [];
      gained += POINTS_PER_BURST_POP * popped;
    }

    this.score += gained;
    this.target = null;
    // The cleared event carries the full gain (burst bonus included) so
    // consumers bank it in one place; the power-up event follows so its
    // announcement isn't overwritten by the per-word message.
    this.onEvent({ type: 'cleared', id: t.id, word: t.word, scoreGained: gained });
    if (kind) this.onEvent({ type: 'powerup', kind, popped });
    // The level goal: catch enough words before three land and it's a win.
    if (this.goalWords !== null && this.cleared >= this.goalWords) {
      this.status = 'won';
      this.onEvent({ type: 'won', score: this.score, cleared: this.cleared, misses: this.misses });
    }
  }

  private notify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  private buildSnapshot(): WordRainSnapshot {
    const minutes = this.elapsedMs / 60_000;
    const snapshot: WordRainSnapshot = {
      status: this.status,
      score: this.score,
      cleared: this.cleared,
      misses: this.misses,
      target: this.target ? Object.freeze({ ...this.target }) : null,
      drops: this.drops.map((d) => Object.freeze({ ...d })),
      frozenMs: this.frozenMs,
      goalWords: this.goalWords,
      wpm: minutes > 0 ? this.correctChars / 5 / minutes : 0,
      accuracy: this.totalAttempts > 0 ? this.correctChars / this.totalAttempts : 1,
      elapsedMs: this.elapsedMs,
    };
    return Object.freeze(snapshot);
  }
}
