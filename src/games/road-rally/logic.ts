// src/games/road-rally/logic.ts
// Pure simulation for the road rally game: your typing IS the throttle.
// Correct keys accelerate the car, mistakes brake, and coasting decays to an
// idle crawl. Obstacle words block the road — type them to swerve past, or
// crash and lose an engine light. Rival cars cruise at their own speeds;
// pass them for bonus points. Three crashes end the run. No DOM, no
// three.js, no timers — the component feeds real deltas via tick().

export interface RoadRallyConfig {
  /** Word pool for obstacle words; cycled through as they spawn. */
  words: string[];
  /** Ms between obstacle spawns. */
  spawnObstacleMs: number;
  /** Ms between rival spawns. */
  spawnRivalMs: number;
  /** Distance ahead (m) for a new obstacle. */
  obstacleDistFor?: () => number;
  /** Distance ahead (m) for a new rival. */
  rivalDistFor?: () => number;
  /** Cruise speed (m/s) for a new rival. */
  rivalSpeedFor?: () => number;
}

export interface Obstacle {
  id: number;
  word: string;
  /** Metres ahead of the player. */
  distAhead: number;
}

export interface Rival {
  id: number;
  /** Metres ahead of the player. */
  distAhead: number;
  /** Cruise speed in m/s. */
  speed: number;
}

export interface TargetState {
  id: number;
  word: string;
  typed: number;
}

export interface RoadRallySnapshot {
  status: 'playing' | 'over';
  score: number;
  /** Current speed in m/s (the HUD shows km/h). */
  speedMps: number;
  distanceM: number;
  lives: number;
  cleared: number;
  overtaken: number;
  target: TargetState | null;
  obstacles: readonly Obstacle[];
  rivals: readonly Rival[];
  wpm: number;
  accuracy: number;
  elapsedMs: number;
}

export type RoadRallyEvent =
  | { type: 'key'; correct: boolean }
  | { type: 'cleared'; id: number; word: string; scoreGained: number }
  | { type: 'overtake'; rivalSpeed: number }
  | { type: 'crash'; livesLeft: number }
  | { type: 'over'; score: number; distanceM: number; cleared: number; overtaken: number };

export const MAX_LIVES = 3;
export const IDLE_MPS = 8;
export const MAX_MPS = 42;
/** Acceleration per correct key. */
export const ACCEL_PER_KEY = 4.5;
/** Braking per mistyped key. */
export const BRAKE_PER_MISS = 4;
/** Continuous deceleration while not accelerating (m/s²). */
export const DRAG_PER_S2 = 3.5;
/** Speed multiplier applied on a crash (never below idle). */
export const CRASH_SPEED_FACTOR = 0.4;
export const POINTS_PER_WORD = 10;
export const POINTS_PER_OVERTAKE = 15;

const MAX_OBSTACLES = 3;
const MAX_RIVALS = 3;
const WPM_NOTIFY_MS = 500;

export class RoadRallyLogic {
  private readonly words: string[];
  private readonly spawnObstacleMs: number;
  private readonly spawnRivalMs: number;
  private readonly obstacleDistFor: () => number;
  private readonly rivalDistFor: () => number;
  private readonly rivalSpeedFor: () => number;

  private status: 'playing' | 'over' = 'playing';
  private score = 0;
  private speedMps = IDLE_MPS;
  private distanceM = 0;
  private lives = MAX_LIVES;
  private cleared = 0;
  private overtaken = 0;
  private target: TargetState | null = null;
  private obstacles: Obstacle[] = [];
  private rivals: Rival[] = [];

  private correctChars = 0;
  private totalAttempts = 0;
  private elapsedMs = 0;
  private sinceNotifyMs = 0;

  private nextId = 1;
  private wordIndex = 0;
  private obstacleCountdownMs = 0;
  private rivalCountdownMs = 0;

  private cachedSnapshot: RoadRallySnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly onEvent: (e: RoadRallyEvent) => void;

  constructor(config: RoadRallyConfig, onEvent: (e: RoadRallyEvent) => void = () => {}) {
    this.words = config.words.length > 0 ? config.words : ['cat', 'dog', 'fox'];
    this.spawnObstacleMs = config.spawnObstacleMs;
    this.spawnRivalMs = config.spawnRivalMs;
    this.obstacleDistFor = config.obstacleDistFor ?? (() => 100 + Math.random() * 40);
    this.rivalDistFor = config.rivalDistFor ?? (() => 140 + Math.random() * 60);
    this.rivalSpeedFor = config.rivalSpeedFor ?? (() => 12 + Math.random() * 8);
    this.onEvent = onEvent;
    this.cachedSnapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): RoadRallySnapshot => this.cachedSnapshot;

  /** Advance the simulation by dtMs. Safe with any non-negative delta. */
  tick(dtMs: number): void {
    if (this.status !== 'playing' || dtMs <= 0) return;
    this.elapsedMs += dtMs;
    this.sinceNotifyMs += dtMs;
    const seconds = dtMs / 1000;
    let discreteChange = false;

    // 1. Physics: coasting decays toward the idle crawl; distance adds up.
    this.speedMps = Math.max(IDLE_MPS, Math.min(MAX_MPS, this.speedMps - DRAG_PER_S2 * seconds));
    this.distanceM += this.speedMps * seconds;

    // 2. Obstacles rush toward you at your own speed.
    for (const o of this.obstacles) o.distAhead -= this.speedMps * seconds;
    const crashed = this.obstacles.filter((o) => o.distAhead <= 0);
    if (crashed.length > 0) {
      this.obstacles = this.obstacles.filter((o) => o.distAhead > 0);
      for (const o of crashed) {
        this.lives -= 1;
        this.speedMps = Math.max(IDLE_MPS, this.speedMps * CRASH_SPEED_FACTOR);
        if (this.target?.id === o.id) this.target = null;
        this.onEvent({ type: 'crash', livesLeft: this.lives });
      }
    }
    if (this.lives <= 0) {
      this.status = 'over';
      this.onEvent({
        type: 'over', score: this.score, distanceM: this.distanceM,
        cleared: this.cleared, overtaken: this.overtaken,
      });
      this.notify();
      return;
    }

    // 3. Rivals drift by the speed difference — pass them for points.
    for (const r of this.rivals) r.distAhead -= (this.speedMps - r.speed) * seconds;
    const passed = this.rivals.filter((r) => r.distAhead <= 0);
    if (passed.length > 0) {
      this.rivals = this.rivals.filter((r) => r.distAhead > 0);
      for (const r of passed) {
        this.overtaken += 1;
        this.score += POINTS_PER_OVERTAKE;
        this.onEvent({ type: 'overtake', rivalSpeed: r.speed });
      }
      discreteChange = true;
    }

    // 4. Traffic control: keep the road interesting but never crowded.
    this.obstacleCountdownMs -= dtMs;
    if (this.obstacleCountdownMs <= 0 && this.obstacles.length < MAX_OBSTACLES) {
      this.obstacles = [...this.obstacles, {
        id: this.nextId++,
        word: this.words[this.wordIndex % this.words.length],
        distAhead: this.obstacleDistFor(),
      }];
      this.wordIndex += 1;
      this.obstacleCountdownMs = this.spawnObstacleMs;
      discreteChange = true;
    }
    this.rivalCountdownMs -= dtMs;
    if (this.rivalCountdownMs <= 0 && this.rivals.length < MAX_RIVALS) {
      this.rivals = [...this.rivals, {
        id: this.nextId++,
        distAhead: this.rivalDistFor(),
        speed: this.rivalSpeedFor(),
      }];
      this.rivalCountdownMs = this.spawnRivalMs;
      discreteChange = true;
    }

    if (discreteChange || crashed.length > 0 || this.sinceNotifyMs >= WPM_NOTIFY_MS) {
      this.sinceNotifyMs = 0;
      this.notify();
    }
  }

  handleKey(char: string): void {
    if (this.status !== 'playing' || char.length !== 1) return;
    // Typing on an open road is not a mistake — no attempt recorded.
    if (!this.target && this.obstacles.length === 0) return;
    this.totalAttempts += 1;

    if (!this.target) {
      // Lock the closest obstacle whose word starts with this key.
      const pick = this.obstacles
        .filter((o) => o.word[0] === char)
        .sort((a, b) => a.distAhead - b.distAhead)[0];
      if (!pick) {
        this.speedMps = Math.max(IDLE_MPS, this.speedMps - BRAKE_PER_MISS);
        this.onEvent({ type: 'key', correct: false });
        this.notify();
        return;
      }
      this.target = { id: pick.id, word: pick.word, typed: 1 };
      this.correctChars += 1;
      this.speedMps = Math.min(MAX_MPS, this.speedMps + ACCEL_PER_KEY);
      this.onEvent({ type: 'key', correct: true });
      if (this.target.typed >= pick.word.length) this.clearTarget();
      this.notify();
      return;
    }

    const expected = this.target.word[this.target.typed];
    if (char === expected) {
      this.correctChars += 1;
      this.speedMps = Math.min(MAX_MPS, this.speedMps + ACCEL_PER_KEY);
      this.target = { ...this.target, typed: this.target.typed + 1 };
      this.onEvent({ type: 'key', correct: true });
      if (this.target.typed >= this.target.word.length) this.clearTarget();
      this.notify();
    } else {
      this.speedMps = Math.max(IDLE_MPS, this.speedMps - BRAKE_PER_MISS);
      this.onEvent({ type: 'key', correct: false });
      this.notify();
    }
  }

  private clearTarget(): void {
    const t = this.target!;
    this.obstacles = this.obstacles.filter((o) => o.id !== t.id);
    this.cleared += 1;
    this.score += POINTS_PER_WORD;
    this.target = null;
    this.onEvent({ type: 'cleared', id: t.id, word: t.word, scoreGained: POINTS_PER_WORD });
  }

  private notify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  private buildSnapshot(): RoadRallySnapshot {
    const minutes = this.elapsedMs / 60_000;
    const snapshot: RoadRallySnapshot = {
      status: this.status,
      score: this.score,
      speedMps: this.speedMps,
      distanceM: this.distanceM,
      lives: this.lives,
      cleared: this.cleared,
      overtaken: this.overtaken,
      target: this.target ? Object.freeze({ ...this.target }) : null,
      obstacles: this.obstacles.map((o) => Object.freeze({ ...o })),
      rivals: this.rivals.map((r) => Object.freeze({ ...r })),
      wpm: minutes > 0 ? this.correctChars / 5 / minutes : 0,
      accuracy: this.totalAttempts > 0 ? this.correctChars / this.totalAttempts : 1,
      elapsedMs: this.elapsedMs,
    };
    return Object.freeze(snapshot);
  }
}
