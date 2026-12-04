// src/storage/progress.ts
import type { KeyStatsMap } from '../engine/stats';
import { mergeKeyStats } from '../engine/stats';

export interface Progress {
  onboarded: boolean;
  completedLessonIds: string[];
  keyStats: KeyStatsMap;
  baseline: { wpm: number; accuracy: number } | null;
  points: number;
  /** Best star rating (0-3) achieved per timed lesson id. */
  lessonStars: Record<string, number>;
  /** Highest unlocked level (1-based) per leveled game id; absent = level 1. */
  levels: Record<string, number>;
  /** Best single-round score per game id. */
  bests: Record<string, number>;
}

/** Levels per leveled game. */
export const MAX_GAME_LEVEL = 10;

const STORAGE_KEY = 'keybo:progress';

export function emptyProgress(): Progress {
  return {
    onboarded: false, completedLessonIds: [], keyStats: {}, baseline: null, points: 0,
    lessonStars: {}, levels: {}, bests: {},
  };
}

// Present fields must be sane; absent fields are fine — they fall back to the
// empty defaults when the parsed object is merged over emptyProgress().
function isProgressLike(v: unknown): v is Progress {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  const onboardedOk = p.onboarded === undefined || typeof p.onboarded === 'boolean';
  const lessonsOk = p.completedLessonIds === undefined
    || (Array.isArray(p.completedLessonIds)
      && p.completedLessonIds.every((x) => typeof x === 'string'));
  const statsOk = p.keyStats === undefined
    || (typeof p.keyStats === 'object' && p.keyStats !== null);
  const baselineOk = p.baseline === undefined || p.baseline === null
    || (typeof p.baseline === 'object' && p.baseline !== null
      && typeof (p.baseline as { wpm?: unknown }).wpm === 'number'
      && typeof (p.baseline as { accuracy?: unknown }).accuracy === 'number');
  const pointsOk = p.points === undefined || typeof p.points === 'number';
  const starsOk = p.lessonStars === undefined
    || (typeof p.lessonStars === 'object' && p.lessonStars !== null
      && Object.values(p.lessonStars).every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3));
  const levelsOk = p.levels === undefined
    || (typeof p.levels === 'object' && p.levels !== null
      && Object.values(p.levels).every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_GAME_LEVEL));
  const bestsOk = p.bests === undefined
    || (typeof p.bests === 'object' && p.bests !== null
      && Object.values(p.bests).every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0));
  return onboardedOk && lessonsOk && statsOk && baselineOk && pointsOk && starsOk && levelsOk && bestsOk;
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      // A parseable-but-wrong shape (e.g. {"completedLessonIds": null}) would
      // crash consumers later and persist in storage — fall back to empty.
      if (isProgressLike(parsed)) return { ...emptyProgress(), ...parsed };
    }
  } catch {
    /* corrupt storage — fall back to empty */
  }
  return emptyProgress();
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* storage may be unavailable */
  }
}

// --- pure transforms (each returns a new Progress) ---

export function markOnboarded(p: Progress): Progress {
  return { ...p, onboarded: true };
}

export function completeLesson(p: Progress, id: string): Progress {
  if (p.completedLessonIds.includes(id)) return p;
  return { ...p, completedLessonIds: [...p.completedLessonIds, id] };
}

export function recordKeyStats(p: Progress, stats: KeyStatsMap): Progress {
  return { ...p, keyStats: mergeKeyStats(p.keyStats, stats) };
}

export function setBaseline(p: Progress, baseline: { wpm: number; accuracy: number }): Progress {
  return { ...p, baseline };
}

export function addPoints(p: Progress, n: number): Progress {
  if (!Number.isFinite(n) || n <= 0) return p;
  return { ...p, points: p.points + Math.round(n) };
}

/** Keep the best star rating per lesson (idempotent; never lowers a rating). */
export function setLessonStars(p: Progress, id: string, stars: number): Progress {
  const prev = p.lessonStars[id] ?? 0;
  if (!Number.isInteger(stars) || stars <= prev) return p;
  return { ...p, lessonStars: { ...p.lessonStars, [id]: stars } };
}

/** Unlock the next level of a leveled game after a win. Idempotent:
 *  replaying a cleared level never re-unlocks or regresses progress. */
export function completeLevel(p: Progress, gameId: string, level: number): Progress {
  if (!Number.isInteger(level) || level < 1) return p;
  const current = p.levels[gameId] ?? 1;
  if (level < current) return p;
  const next = Math.min(MAX_GAME_LEVEL, level + 1);
  if (next === current) return p;
  return { ...p, levels: { ...p.levels, [gameId]: next } };
}

/** Record a finished round's score if it beats the game's best. */
export function recordGameScore(p: Progress, gameId: string, score: number): Progress {
  if (!Number.isFinite(score) || score <= 0) return p;
  const prev = p.bests[gameId] ?? 0;
  if (score <= prev) return p;
  return { ...p, bests: { ...p.bests, [gameId]: Math.round(score) } };
}
