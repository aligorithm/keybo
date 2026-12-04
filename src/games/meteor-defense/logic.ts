// src/games/meteor-defense/logic.ts
// Pure simulation for the meteor defense game: no DOM, no three.js, no
// timers. The component feeds real frame deltas via tick(); tests feed
// explicit deltas so every rule below is deterministic.

import { wordsForTier, type WordTier } from '../shared/word-banks';

export interface MeteorConfig {
  /** Word pool; consumed short words first (the pool is stably sorted by
   *  length in the constructor, so shuffling within a length survives). */
  words: string[];
  /** Difficulty tier (also used to weight spawn pacing). */
  tier: WordTier;
  /** Harder pool that power-up-tagged meteors draw from. */
  powerWords?: string[];
  /** Multiplies each wave's fall time (>1 = slower); reduced motion uses ~1.5. */
  fallTimeScale?: number;
  /** Random source for lane placement; injectable for tests. */
  rand?: () => number;
  /** Survive this many waves to win; default null = endless defense. */
  wavesToWin?: number | null;
  /** Tags spawned meteors with power-ups; default: gentle fixed cadence. */
  powerUpFor?: (word: string, spawnIndex: number) => PowerKind | null;
}

export type PowerKind = 'repair' | 'burst' | 'slow';

export interface Meteor {
  id: number;
  word: string;
  /** Horizontal lane, -1..1 (mapped to 3D x by the scene). */
  lane: number;
  /** 0 = just spawned, 1 = reached the station. */
  progress: number;
  /** Power-up this meteor carries; golden meteors expire harmlessly. */
  powerUp: PowerKind | null;
}

export interface TargetState {
  id: number;
  word: string;
  /** Number of correctly typed characters of the word. */
  typed: number;
}

export interface MeteorDefenseSnapshot {
  status: 'playing' | 'won' | 'over';
  score: number;
  shields: number;
  wave: number;
  /** Waves to survive for a win (null = endless). */
  wavesToWin: number | null;
  combo: number;
  bestCombo: number;
  destroyed: number;
  missed: number;
  target: TargetState | null;
  /** Remaining tractor-beam slow time in ms (0 = normal speed). */
  slowMs: number;
  /** Copy of the live meteors; the scene reads the live array instead. */
  meteors: readonly Meteor[];
  wpm: number;
  accuracy: number;
  elapsedMs: number;
}

/** Where a meteor is, in logic space; scenes map this to 3D. */
export interface MeteorPos {
  lane: number;
  progress: number;
}

/** Distance model: a meteor spawns this many km out and reaches the station
 *  at 0. Presentation layers (3D labels, DOM fallback) share this so the
 *  readout matches everywhere. */
export const METEOR_KM_AT_SPAWN = 12;

export type MeteorDefenseEvent =
  | { type: 'key'; correct: boolean; at: MeteorPos | null }
  | { type: 'destroyed'; id: number; word: string; at: MeteorPos; scoreGained: number; combo: number }
  | { type: 'landed'; id: number; word: string; at: MeteorPos; shieldsLeft: number }
  | { type: 'expired'; word: string }
  | { type: 'powerup'; kind: PowerKind; popped: number; scoreGained: number; shields: number }
  | { type: 'wave'; wave: number }
  | { type: 'won'; score: number; destroyed: number; missed: number }
  | { type: 'over'; score: number; destroyed: number; missed: number };

export const MAX_SHIELDS = 3;
export const MAX_COMBO = 5;
/** Tractor beam duration and factor: half speed while the beam lasts. */
export const SLOW_MS = 4000;
export const SLOW_FACTOR = 2;
/** Flat points per meteor popped by an ion burst. */
export const POINTS_PER_BURST_POP = 5;
const WPM_NOTIFY_MS = 500;

/** Wave pacing: more, faster meteors each wave, clamped so it stays fair. */
export function waveConfig(wave: number): { count: number; fallMs: number; spawnMs: number } {
  return {
    count: Math.min(4 + wave, 12),
    fallMs: Math.max(5000, 16_000 - 1200 * (wave - 1)),
    spawnMs: Math.max(1500, 3500 - 250 * (wave - 1)),
  };
}

/** Word-length band per wave: the pool is length-sorted, and each wave
 *  widens the window of spawnable (longer) words. Early waves deal the
 *  short end; late waves reach the whole pool. */
export function waveWordCap(poolLen: number, wave: number): number {
  return Math.min(poolLen, Math.max(6, 10 + 6 * (wave - 1)));
}

/** Default power-up cadence: 3 in 12 spawns, spread out so they feel lucky. */
function defaultPowerUpFor(_word: string, spawnIndex: number): PowerKind | null {
  if (spawnIndex % 12 === 4) return 'repair';
  if (spawnIndex % 12 === 8) return 'slow';
  if (spawnIndex % 12 === 11) return 'burst';
  return null;
}

/** Points for a destroyed word: flat reward plus a combo bonus. */
export function wordScore(wordLength: number, combo: number): number {
  return 10 + 2 * (wordLength - 3) + 5 * Math.max(0, Math.min(combo, MAX_COMBO) - 1);
}

export class MeteorDefenseLogic {
  private readonly words: string[];
  private readonly powerWords: string[];
  /** Multiplies each wave's fall time; >1 slows the fall (reduced motion). */
  private readonly fallTimeScale: number;
  private readonly rand: () => number;
  private readonly wavesToWin: number | null;
  private readonly powerUpFor: (word: string, spawnIndex: number) => PowerKind | null;

  private status: 'playing' | 'won' | 'over' = 'playing';
  private score = 0;
  private shields = MAX_SHIELDS;
  private wave = 1;
  private combo = 0;
  private bestCombo = 0;
  private destroyed = 0;
  private missed = 0;
  private target: TargetState | null = null;
  private slowLeftMs = 0;
  private correctChars = 0;
  private totalAttempts = 0;
  private elapsedMs = 0;
  private sinceNotifyMs = 0;

  private meteors: Meteor[] = [];
  private nextId = 1;
  private wordIndex = 0;
  private powerWordIndex = 0;
  private spawnedThisWave = 0;
  private spawnCountdownMs = 0;
  private cachedSnapshot: MeteorDefenseSnapshot;

  private readonly listeners = new Set<() => void>();
  private readonly onEvent: (e: MeteorDefenseEvent) => void;

  constructor(config: MeteorConfig, onEvent: (e: MeteorDefenseEvent) => void = () => {}) {
    // Stable length sort: waves open with short words and reach longer ones
    // as the band widens; a shuffle within a length survives the sort.
    const pool = config.words.length > 0 ? config.words : wordsForTier(config.tier, 12);
    this.words = [...pool].sort((a, b) => a.length - b.length);
    this.powerWords = config.powerWords ?? [];
    this.fallTimeScale = config.fallTimeScale ?? 1;
    this.rand = config.rand ?? Math.random;
    this.wavesToWin = config.wavesToWin ?? null;
    this.powerUpFor = config.powerUpFor ?? defaultPowerUpFor;
    this.onEvent = onEvent;
    this.cachedSnapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): MeteorDefenseSnapshot => this.cachedSnapshot;

  /** Live meteors for the renderer (fresh positions; never mutated by callers). */
  liveMeteors(): readonly Meteor[] {
    return this.meteors;
  }

  handleKey(char: string): void {
    if (this.status !== 'playing' || char.length !== 1) return;
    // Typing into an empty sky is not a mistake — no attempt recorded.
    if (!this.target && this.meteors.length === 0) return;
    this.totalAttempts += 1;

    if (!this.target) {
      // Lock the closest-to-landing meteor whose word starts with this key.
      const candidates = this.meteors.filter((m) => m.word[0] === char);
      const pick = candidates.sort((a, b) => b.progress - a.progress)[0];
      if (!pick) {
        this.combo = 0;
        this.onEvent({ type: 'key', correct: false, at: null });
        this.notify();
        return;
      }
      this.target = { id: pick.id, word: pick.word, typed: 1 };
      this.correctChars += 1;
      this.onEvent({ type: 'key', correct: true, at: { lane: pick.lane, progress: pick.progress } });
      this.notify();
      return;
    }

    const expected = this.target.word[this.target.typed];
    if (char === expected) {
      this.correctChars += 1;
      this.target = { ...this.target, typed: this.target.typed + 1 };
      const at = this.meteorPos(this.target.id);
      this.onEvent({ type: 'key', correct: true, at });
      if (this.target.typed >= this.target.word.length) {
        this.destroyTarget();
      }
      this.notify();
    } else {
      this.combo = 0;
      this.onEvent({ type: 'key', correct: false, at: null });
      this.notify();
    }
  }

  private meteorPos(id: number): MeteorPos | null {
    const m = this.meteors.find((x) => x.id === id);
    return m ? { lane: m.lane, progress: m.progress } : null;
  }

  /** Advance the simulation by dtMs. Safe to call with any non-negative delta. */
  tick(dtMs: number): void {
    if (this.status !== 'playing' || dtMs <= 0) return;
    this.elapsedMs += dtMs;
    this.sinceNotifyMs += dtMs;

    const cfg = waveConfig(this.wave);
    const wasSlow = this.slowLeftMs > 0;
    this.slowLeftMs = Math.max(0, this.slowLeftMs - dtMs);
    const fallMs = cfg.fallMs * this.fallTimeScale * (this.slowLeftMs > 0 ? SLOW_FACTOR : 1);

    // 1. Move the meteors that existed at the start of this tick; a meteor
    //    spawned below starts at progress 0 and moves on the next tick.
    for (const m of this.meteors) m.progress += dtMs / fallMs;

    // 2. Handle landings. Normal meteors cost a shield and break the combo;
    //    golden power-up meteors just burn out in the atmosphere — a bonus
    //    you failed to grab should never punish you.
    const landed = this.meteors.filter((m) => m.progress >= 1);
    if (landed.length > 0) {
      let shieldHit = false;
      for (const m of landed) {
        this.meteors = this.meteors.filter((x) => x.id !== m.id);
        if (this.target?.id === m.id) this.target = null;
        if (m.powerUp) {
          this.onEvent({ type: 'expired', word: m.word });
        } else {
          shieldHit = true;
          this.missed += 1;
          this.shields -= 1;
          this.onEvent({
            type: 'landed', id: m.id, word: m.word,
            at: { lane: m.lane, progress: 1 }, shieldsLeft: this.shields,
          });
        }
      }
      if (shieldHit) this.combo = 0;
    }

    // 3. Game over short-circuits everything else.
    if (this.shields <= 0) {
      this.status = 'over';
      this.onEvent({
        type: 'over', score: this.score, destroyed: this.destroyed, missed: this.missed,
      });
      this.notify();
      return;
    }

    // 4. Maybe spawn the next meteor of this wave.
    let discreteChange = false;
    this.spawnCountdownMs -= dtMs;
    if (this.spawnCountdownMs <= 0 && this.spawnedThisWave < cfg.count) {
      this.spawn();
      this.spawnCountdownMs = cfg.spawnMs;
      discreteChange = true;
    }

    // 5. Wave cleared: everything spawned and nothing left in the sky.
    //    Clearing the final wave wins the round (when wavesToWin is set).
    if (this.spawnedThisWave >= cfg.count && this.meteors.length === 0) {
      if (this.wavesToWin !== null && this.wave >= this.wavesToWin) {
        this.status = 'won';
        this.onEvent({
          type: 'won', score: this.score, destroyed: this.destroyed, missed: this.missed,
        });
      } else {
        this.wave += 1;
        this.spawnedThisWave = 0;
        this.spawnCountdownMs = 0;
        this.onEvent({ type: 'wave', wave: this.wave });
      }
      discreteChange = true;
    }

    // The tractor beam publishes every tick so the HUD beam badge (and its
    // expiry) stay live.
    if (discreteChange || landed.length > 0 || wasSlow || this.sinceNotifyMs >= WPM_NOTIFY_MS) {
      this.sinceNotifyMs = 0;
      this.notify();
    }
  }

  private spawn(): void {
    // The word band widens with the wave: short words first, longer later.
    const cap = waveWordCap(this.words.length, this.wave);
    let word = this.words[this.wordIndex % cap];
    const powerUp = this.powerUpFor(word, this.wordIndex);
    if (powerUp && this.powerWords.length > 0) {
      // Golden meteors pull from the harder pool: a bonus should cost a
      // trickier word than the regular sky.
      word = this.powerWords[this.powerWordIndex % this.powerWords.length];
      this.powerWordIndex += 1;
    }
    this.wordIndex += 1;
    this.meteors = [...this.meteors, {
      id: this.nextId++,
      word,
      lane: this.rand() * 2 - 1,
      progress: 0,
      powerUp,
    }];
    this.spawnedThisWave += 1;
  }

  private destroyTarget(): void {
    const t = this.target!;
    const meteor = this.meteors.find((m) => m.id === t.id);
    this.meteors = this.meteors.filter((m) => m.id !== t.id);
    this.destroyed += 1;
    this.combo = Math.min(this.combo + 1, MAX_COMBO);
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const gained = wordScore(t.word.length, this.combo);
    this.score += gained;
    this.target = null;
    // The destroyed event fires first (per-word banking); the power-up
    // event follows so its announcement isn't overwritten.
    this.onEvent({
      type: 'destroyed', id: t.id, word: t.word,
      at: { lane: meteor?.lane ?? 0, progress: meteor?.progress ?? 0.5 },
      scoreGained: gained, combo: this.combo,
    });

    const kind = meteor?.powerUp ?? null;
    if (kind === 'repair') {
      this.shields = Math.min(MAX_SHIELDS, this.shields + 1);
      this.onEvent({ type: 'powerup', kind, popped: 0, scoreGained: 0, shields: this.shields });
    } else if (kind === 'burst') {
      // Ion burst: every other meteor pops for a reduced, flat reward.
      const popped = this.meteors.length;
      this.meteors = [];
      const bonus = POINTS_PER_BURST_POP * popped;
      this.score += bonus;
      this.onEvent({ type: 'powerup', kind, popped, scoreGained: bonus, shields: this.shields });
    } else if (kind === 'slow') {
      this.slowLeftMs = SLOW_MS;
      this.onEvent({ type: 'powerup', kind, popped: 0, scoreGained: 0, shields: this.shields });
    }
  }

  private notify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  private buildSnapshot(): MeteorDefenseSnapshot {
    const minutes = this.elapsedMs / 60_000;
    return {
      status: this.status,
      score: this.score,
      shields: this.shields,
      wave: this.wave,
      wavesToWin: this.wavesToWin,
      combo: this.combo,
      bestCombo: this.bestCombo,
      destroyed: this.destroyed,
      missed: this.missed,
      target: this.target,
      slowMs: this.slowLeftMs,
      meteors: this.meteors.map((m) => ({ ...m })),
      wpm: minutes > 0 ? this.correctChars / 5 / minutes : 0,
      accuracy: this.totalAttempts > 0 ? this.correctChars / this.totalAttempts : 1,
      elapsedMs: this.elapsedMs,
    };
  }
}
