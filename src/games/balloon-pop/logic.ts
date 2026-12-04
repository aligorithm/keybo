// src/games/balloon-pop/logic.ts
// Pure simulation for the balloon pop game: balloons rise carrying words;
// type the first letter to lock one, finish the word to pop it. Chained
// pops build a combo — every fifth lights a firework for bonus points. A
// balloon that floats away (or a mistyped key) breaks the chain. The round
// is timed. No DOM, no three.js, no timers — the component feeds real
// deltas via tick(), tests feed explicit ones.

export interface BalloonPopConfig {
  /** Word pool; cycled through as balloons spawn. */
  words: string[];
  /** Round length in ms. */
  roundMs: number;
  /** Base rise time in ms (bottom -> top); ramps down as pops accumulate. */
  riseMs: number;
  /** Rise-time floor the ramp never crosses. */
  minRiseMs?: number;
  /** Ms between spawns. */
  spawnMs: number;
  /** How many balloons may share the sky at a given popped count. */
  concurrencyFor?: (popped: number) => number;
  /** Pops needed to win the round before the horn; default: none. */
  goalPops?: number;
  /** Picks a free column for a spawn; default: uniform random. */
  columnFor?: (free: number[]) => number;
}

export interface Balloon {
  id: number;
  word: string;
  /** Column slot 0..COLUMNS-1; the view maps this to a horizontal position. */
  column: number;
  /** 0 = just released, 1 = floated away at the top. */
  progress: number;
  /** Color index; the view maps this to a palette entry. */
  hue: number;
}

export interface TargetState {
  id: number;
  word: string;
  typed: number;
}

export interface BalloonPopSnapshot {
  status: 'playing' | 'won' | 'over';
  score: number;
  popped: number;
  escaped: number;
  combo: number;
  bestCombo: number;
  target: TargetState | null;
  balloons: readonly Balloon[];
  timeLeftMs: number;
  /** Pops needed to win (null = play the clock). */
  goalPops: number | null;
  wpm: number;
  accuracy: number;
  elapsedMs: number;
}

export type BalloonPopEvent =
  | { type: 'key'; correct: boolean }
  | { type: 'popped'; id: number; word: string; scoreGained: number; combo: number; firework: boolean }
  | { type: 'escaped'; word: string }
  | { type: 'won'; score: number; popped: number; escaped: number }
  | { type: 'over'; score: number; popped: number; escaped: number };

export const COLUMNS = 5;
export const POINTS_PER_POP = 10;
export const COMBO_STEP = 3;
export const MAX_COMBO_BONUS = 8;
export const FIREWORK_BONUS = 25;
/** A firework lights every FIREWORK_EVERY chained pops. */
export const FIREWORK_EVERY = 5;

const RISE_RAMP_PER_POP = 250;
const WPM_NOTIFY_MS = 500;

/** Difficulty ramp: each pop shaves 250ms off the rise, never past the floor. */
export function rampedRiseMs(base: number, min: number, popped: number): number {
  return Math.max(min, base - RISE_RAMP_PER_POP * popped);
}

/** Default sky occupancy: two balloons to start, +1 every four pops, cap 4. */
export function defaultConcurrency(popped: number): number {
  return Math.min(4, 2 + Math.floor(popped / 4));
}

/** Points for a pop: flat reward plus a capped combo bonus. */
export function popScore(combo: number): number {
  return POINTS_PER_POP + COMBO_STEP * (Math.max(0, Math.min(combo, MAX_COMBO_BONUS)) - 1);
}

export class BalloonPopLogic {
  private readonly words: string[];
  private readonly roundMs: number;
  private readonly baseRiseMs: number;
  private readonly minRiseMs: number;
  private readonly spawnMs: number;
  private readonly concurrencyFor: (popped: number) => number;
  private readonly columnFor: (free: number[]) => number;
  private readonly goalPops: number | null;

  private status: 'playing' | 'won' | 'over' = 'playing';
  private score = 0;
  private popped = 0;
  private escaped = 0;
  private combo = 0;
  private bestCombo = 0;
  private target: TargetState | null = null;
  private balloons: Balloon[] = [];

  private correctChars = 0;
  private totalAttempts = 0;
  private elapsedMs = 0;
  private sinceNotifyMs = 0;

  private nextId = 1;
  private wordIndex = 0;
  private hueIndex = 0;
  private spawnCountdownMs = 0;

  private cachedSnapshot: BalloonPopSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly onEvent: (e: BalloonPopEvent) => void;

  constructor(config: BalloonPopConfig, onEvent: (e: BalloonPopEvent) => void = () => {}) {
    this.words = config.words.length > 0 ? config.words : ['cat', 'dog', 'fox'];
    this.roundMs = config.roundMs;
    this.baseRiseMs = config.riseMs;
    this.minRiseMs = config.minRiseMs ?? 3500;
    this.spawnMs = config.spawnMs;
    this.concurrencyFor = config.concurrencyFor ?? defaultConcurrency;
    this.columnFor = config.columnFor ?? ((free) => free[Math.floor(Math.random() * free.length)]);
    this.goalPops = config.goalPops ?? null;
    this.onEvent = onEvent;
    this.cachedSnapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): BalloonPopSnapshot => this.cachedSnapshot;

  /** Current rise time given the popped count (exposed for tests/HUD). */
  riseMsFor(): number {
    return rampedRiseMs(this.baseRiseMs, this.minRiseMs, this.popped);
  }

  /** Advance the simulation by dtMs. Safe with any non-negative delta. */
  tick(dtMs: number): void {
    if (this.status !== 'playing' || dtMs <= 0) return;
    this.elapsedMs += dtMs;
    this.sinceNotifyMs += dtMs;

    // 1. The clock rules everything: when time runs out, the round is over.
    if (this.elapsedMs >= this.roundMs) {
      this.status = 'over';
      this.onEvent({ type: 'over', score: this.score, popped: this.popped, escaped: this.escaped });
      this.notify();
      return;
    }

    const riseMs = this.riseMsFor();

    // 2. Move balloons that existed at the start of this tick.
    for (const b of this.balloons) b.progress += dtMs / riseMs;

    // 3. Escapes: the balloon drifts out of reach and the chain breaks.
    const gone = this.balloons.filter((b) => b.progress >= 1);
    if (gone.length > 0) {
      this.balloons = this.balloons.filter((b) => b.progress < 1);
      for (const b of gone) {
        this.escaped += 1;
        this.combo = 0;
        if (this.target?.id === b.id) this.target = null;
        this.onEvent({ type: 'escaped', word: b.word });
      }
    }

    // 4. Maybe release the next balloon.
    let discreteChange = false;
    this.spawnCountdownMs -= dtMs;
    if (this.spawnCountdownMs <= 0 && this.balloons.length < this.concurrencyFor(this.popped)) {
      this.spawn();
      this.spawnCountdownMs = this.spawnMs;
      discreteChange = true;
    }

    if (discreteChange || gone.length > 0 || this.sinceNotifyMs >= WPM_NOTIFY_MS) {
      this.sinceNotifyMs = 0;
      this.notify();
    }
  }

  handleKey(char: string): void {
    if (this.status !== 'playing' || char.length !== 1) return;
    // Typing into an empty sky is not a mistake — no attempt recorded.
    if (!this.target && this.balloons.length === 0) return;
    this.totalAttempts += 1;

    if (!this.target) {
      // Lock the balloon highest in the sky whose word starts with this key.
      const pick = this.balloons
        .filter((b) => b.word[0] === char)
        .sort((a, b) => b.progress - a.progress)[0];
      if (!pick) {
        this.combo = 0;
        this.onEvent({ type: 'key', correct: false });
        this.notify();
        return;
      }
      this.target = { id: pick.id, word: pick.word, typed: 1 };
      this.correctChars += 1;
      this.onEvent({ type: 'key', correct: true });
      if (this.target.typed >= pick.word.length) this.popTarget();
      this.notify();
      return;
    }

    const expected = this.target.word[this.target.typed];
    if (char === expected) {
      this.correctChars += 1;
      this.target = { ...this.target, typed: this.target.typed + 1 };
      this.onEvent({ type: 'key', correct: true });
      if (this.target.typed >= this.target.word.length) this.popTarget();
      this.notify();
    } else {
      this.combo = 0;
      this.onEvent({ type: 'key', correct: false });
      this.notify();
    }
  }

  private spawn(): void {
    const word = this.words[this.wordIndex % this.words.length];
    const occupied = new Set(this.balloons.map((b) => b.column));
    const free = [...Array(COLUMNS).keys()].filter((c) => !occupied.has(c));
    const column = free.length > 0 ? this.columnFor(free) : this.wordIndex % COLUMNS;
    this.balloons = [...this.balloons, {
      id: this.nextId++,
      word,
      column,
      progress: 0,
      hue: this.hueIndex++ % COLUMNS,
    }];
    this.wordIndex += 1;
  }

  private popTarget(): void {
    const t = this.target!;
    this.balloons = this.balloons.filter((b) => b.id !== t.id);
    this.popped += 1;
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const firework = this.combo % FIREWORK_EVERY === 0;
    const gained = popScore(this.combo) + (firework ? FIREWORK_BONUS : 0);
    this.score += gained;
    this.target = null;
    this.onEvent({
      type: 'popped', id: t.id, word: t.word,
      scoreGained: gained, combo: this.combo, firework,
    });
    // The level goal: pop enough before the horn and the round is won.
    if (this.goalPops !== null && this.popped >= this.goalPops) {
      this.status = 'won';
      this.onEvent({ type: 'won', score: this.score, popped: this.popped, escaped: this.escaped });
    }
  }

  private notify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  private buildSnapshot(): BalloonPopSnapshot {
    const minutes = this.elapsedMs / 60_000;
    const snapshot: BalloonPopSnapshot = {
      status: this.status,
      score: this.score,
      popped: this.popped,
      escaped: this.escaped,
      combo: this.combo,
      bestCombo: this.bestCombo,
      target: this.target ? Object.freeze({ ...this.target }) : null,
      balloons: this.balloons.map((b) => Object.freeze({ ...b })),
      timeLeftMs: Math.max(0, this.roundMs - this.elapsedMs),
      goalPops: this.goalPops,
      wpm: minutes > 0 ? this.correctChars / 5 / minutes : 0,
      accuracy: this.totalAttempts > 0 ? this.correctChars / this.totalAttempts : 1,
      elapsedMs: this.elapsedMs,
    };
    return Object.freeze(snapshot);
  }
}
