# Keybo Phase 2 — Beginner Curriculum Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a complete beginner curriculum (home → punctuation) with a guided lesson screen, completion-based gating, first-run onboarding (incl. an optional baseline test), and persistent per-key stats — all built on the Phase 1 engine, keyboard, and hooks.

**Architecture:** New curriculum data (`src/curriculum/`) and a localStorage-backed progress layer (`src/storage/progress.ts`) exposed via a React Context (`ProgressProvider`). A shared **`TypingExercise`** component (extracted from Phase 1's PracticeScreen) renders the typing UI (HUD + prompt + keyboard + optional finger hint) and is reused by the lesson screen, onboarding baseline, and free practice. Lessons gate completion-only (finish a lesson → next unlocks).

**Tech Stack:** React 19, TypeScript 7 (strict), Vite 8, Vitest 4, React Router 7, pnpm (latest-stable). All Phase 1 code on `main` is reused as-is.

## Global Constraints

- **Reuse Phase 1, don't duplicate:** the engine (`src/engine/**`), `useTypingSession`, `useKeystrokeCapture`, and `Keyboard` already exist and pass tests — build on them. Do **not** re-implement typing/scoring.
- **Engine purity still holds:** `src/engine/**` must stay free of `react`/DOM globals. (Phase 2 only *adds* `mergeKeyStats` to `src/engine/stats.ts` — pure TS.)
- **Design tokens only:** colors via `src/theme/tokens.ts` / CSS variables in `src/index.css`. No hard-coded hex in components.
- **Physical-keyboard only:** input via `keydown`. No touch/tablet.
- **Package manager: pnpm**, latest-stable deps. English only. Conventional Commits. TDD per task.
- **Gating model (locked):** completion-based — finishing a lesson (all its drills) unlocks the next. No WPM/accuracy threshold to pass. Lesson 1 is always unlocked.
- **Balance quality attributes** (security/a11y/reliability/accuracy/maintainability); never rely on color alone for state (use icon + text, e.g. "✓ Done"/"🔒 Locked").
- **Security (project policy):** after implementation, run `snyk_code_scan` on `src/`; fix and rescan until clean. (Confirm with the user before any Snyk tool; never call `snyk_send_feedback`.)

**Phase 2 interfaces reused from Phase 1 (verified):**
- `useTypingSession(config: { target: string; clockIntervalMs?: number }): { session, snapshot }`
- `snapshot` fields: `target, cursor, correctChars, totalAttempts, keyStats, elapsedMs, wpm, accuracy, status, lastKey`; `lastKey: { char, correct, seq }`
- `useKeystrokeCapture(onChar: (c: string) => void, active: boolean)`
- `<Keyboard activeChar={string|null} lastKey={LastKey|null} />`
- `KEYBOARD_ROWS`, `Finger`, `KeyDef` (`src/components/keyboard-layout.ts`)
- stats: `KeyStatsMap`, `recordAttempt`, `keyAccuracy`, `weakestKeys` (`src/engine/stats.ts`)

**Known Phase-2 limitation (track, don't fix here):** the on-screen `Keyboard` renders only letters + space, so number/punctuation lessons still *work* (engine scores the prompt, stats record) but get no per-key highlight/finger hint for digits/symbols. Extending the keyboard layout is a follow-up (see `docs/phase-1-followups.md` style note).

---

## File Structure

```
src/
├── curriculum/
│   ├── types.ts            # Lesson, LessonGroup
│   ├── lessons.ts          # LESSONS data (5 groups) + getLesson
│   └── lessons.test.ts
├── engine/
│   └── stats.ts            # MODIFY: add mergeKeyStats (+ test)
├── storage/
│   ├── progress.ts         # pure localStorage load/save + transforms
│   └── progress.test.ts
├── components/
│   ├── finger-name.ts      # char -> friendly finger name (NEW)
│   ├── finger-name.test.ts
│   ├── FingerHint.tsx      # "Use Left index" badge (NEW)
│   ├── TypingExercise.tsx  # shared typing UI, extracted from PracticeScreen (NEW)
│   └── TypingExercise.test.tsx
└── app/
    ├── progress-context.tsx     # ProgressProvider + useProgress (NEW)
    ├── progress-context.test.tsx
    ├── PracticeScreen.tsx       # MODIFY: thin wrapper over TypingExercise
    ├── LessonScreen.tsx         # drill progression + completion (NEW)
    ├── LessonScreen.test.tsx
    ├── LessonsScreen.tsx        # list + gating + a11y toggle (NEW)
    ├── LessonsScreen.test.tsx
    ├── OnboardingScreen.tsx     # first-run intro + optional baseline (NEW)
    ├── OnboardingScreen.test.tsx
    └── App.tsx                  # MODIFY: ProgressProvider + new routes
```

---

### Task 1: Curriculum data model + 5 authored lessons

**Files:**
- Create: `src/curriculum/types.ts`, `src/curriculum/lessons.ts`
- Test: `src/curriculum/lessons.test.ts`

**Interfaces:**
- Produces: `LessonGroup`, `Lesson { id, group, title, drills: string[] }`, `LESSONS: Lesson[]`, `getLesson(id): Lesson | undefined`. Consumed by LessonsScreen, LessonScreen (Tasks 7–8).

- [ ] **Step 1: Create `src/curriculum/types.ts`**

```ts
// src/curriculum/types.ts
export type LessonGroup = 'home' | 'top' | 'bottom' | 'numbers' | 'punctuation';

export interface Lesson {
  id: string;
  group: LessonGroup;
  title: string;
  /** Ordered drill passages; completing all drills completes the lesson. */
  drills: string[];
}
```

- [ ] **Step 2: Write the failing test**

```ts
// src/curriculum/lessons.test.ts
import { describe, it, expect } from 'vitest';
import { LESSONS, getLesson } from './lessons';

describe('curriculum', () => {
  it('has the 5 groups in the fixed learning order', () => {
    expect(LESSONS.map((l) => l.group)).toEqual([
      'home', 'top', 'bottom', 'numbers', 'punctuation',
    ]);
  });
  it('has unique ids', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('every lesson has at least one non-empty drill', () => {
    for (const l of LESSONS) {
      expect(l.drills.length).toBeGreaterThan(0);
      expect(l.drills.every((d) => d.length > 0)).toBe(true);
    }
  });
  it('getLesson finds by id and returns undefined for unknown', () => {
    expect(getLesson('home')?.group).toBe('home');
    expect(getLesson('nope')).toBeUndefined();
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `pnpm test -- src/curriculum/lessons.test.ts`
Expected: FAIL — cannot resolve `./lessons`.

- [ ] **Step 4: Write the implementation**

```ts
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
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/curriculum/lessons.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 6: Commit**

```bash
git add src/curriculum/types.ts src/curriculum/lessons.ts src/curriculum/lessons.test.ts
git commit -m "feat(curriculum): add lesson data model and 5 row-group lessons"
```

---

### Task 2: `mergeKeyStats` (pure) in the engine

**Files:**
- Modify: `src/engine/stats.ts` (append one export)
- Test: `src/engine/stats.test.ts` (append cases)

**Interfaces:**
- Produces: `mergeKeyStats(a: KeyStatsMap, b: KeyStatsMap): KeyStatsMap` — sums attempts/correct per key, returns a new map. Consumed by `storage/progress.ts` (Task 3) to accumulate per-key stats across sessions.

- [ ] **Step 1: Write the failing test (append to `src/engine/stats.test.ts`)**

```ts
import { mergeKeyStats } from './stats';

describe('mergeKeyStats', () => {
  it('sums attempts and correct per key across two maps', () => {
    const a = { a: { attempts: 2, correct: 1 }, s: { attempts: 1, correct: 1 } };
    const b = { a: { attempts: 3, correct: 3 }, d: { attempts: 1, correct: 0 } };
    expect(mergeKeyStats(a, b)).toEqual({
      a: { attempts: 5, correct: 4 },
      s: { attempts: 1, correct: 1 },
      d: { attempts: 1, correct: 0 },
    });
  });
  it('returns a new map and does not mutate inputs', () => {
    const a = { a: { attempts: 1, correct: 1 } };
    const b = { a: { attempts: 1, correct: 0 } };
    const merged = mergeKeyStats(a, b);
    expect(merged).not.toBe(a);
    expect(a.a).toEqual({ attempts: 1, correct: 1 }); // unchanged
  });
  it('handles empty maps', () => {
    expect(mergeKeyStats({}, { a: { attempts: 1, correct: 1 } })).toEqual({
      a: { attempts: 1, correct: 1 },
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/engine/stats.test.ts`
Expected: FAIL — `mergeKeyStats` is not exported.

- [ ] **Step 3: Append the implementation to `src/engine/stats.ts`**

```ts
/** Sum two per-key stat maps into a new map (inputs unchanged). */
export function mergeKeyStats(a: KeyStatsMap, b: KeyStatsMap): KeyStatsMap {
  const out: KeyStatsMap = { ...a };
  for (const key of Object.keys(b)) {
    const av = out[key] ?? { attempts: 0, correct: 0 };
    const bv = b[key];
    out[key] = { attempts: av.attempts + bv.attempts, correct: av.correct + bv.correct };
  }
  return out;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/engine/stats.test.ts`
Expected: PASS (existing stats tests + 3 new).

- [ ] **Step 5: Confirm engine purity still holds**

Run: `grep -rnE "import .* from 'react'|window\.|document\." src/engine || echo "engine is pure"`
Expected: prints `engine is pure`.

- [ ] **Step 6: Commit**

```bash
git add src/engine/stats.ts src/engine/stats.test.ts
git commit -m "feat(engine): add pure mergeKeyStats for accumulating per-key stats"
```

---

### Task 3: Pure progress storage module

**Files:**
- Create: `src/storage/progress.ts`
- Test: `src/storage/progress.test.ts`

**Interfaces:**
- Consumes: `KeyStatsMap`, `mergeKeyStats` (Task 2).
- Produces: `Progress`, `emptyProgress`, `loadProgress`, `saveProgress`, `markOnboarded`, `completeLesson`, `recordKeyStats`, `setBaseline`. Consumed by the progress Context (Task 4).

- [ ] **Step 1: Write the failing test**

```ts
// src/storage/progress.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import {
  emptyProgress, loadProgress, saveProgress,
  markOnboarded, completeLesson, recordKeyStats, setBaseline,
} from './progress';

describe('progress storage', () => {
  beforeEach(() => localStorage.clear());

  it('emptyProgress has the default shape', () => {
    expect(emptyProgress()).toEqual({
      onboarded: false, completedLessonIds: [], keyStats: {}, baseline: null,
    });
  });

  it('loadProgress returns empty when nothing is stored', () => {
    expect(loadProgress()).toEqual(emptyProgress());
  });

  it('save then load round-trips', () => {
    saveProgress(markOnboarded(emptyProgress()));
    expect(loadProgress().onboarded).toBe(true);
  });

  it('completeLesson marks the id (idempotently) without touching stats', () => {
    let p = emptyProgress();
    p = completeLesson(p, 'home');
    p = completeLesson(p, 'home');
    expect(p.completedLessonIds).toEqual(['home']);
  });

  it('recordKeyStats accumulates per-key stats', () => {
    let p = emptyProgress();
    p = recordKeyStats(p, { a: { attempts: 2, correct: 1 } });
    p = recordKeyStats(p, { a: { attempts: 1, correct: 1 } });
    expect(p.keyStats.a).toEqual({ attempts: 3, correct: 2 });
  });

  it('setBaseline stores the baseline', () => {
    const p = setBaseline(emptyProgress(), { wpm: 25, accuracy: 0.9 });
    expect(p.baseline).toEqual({ wpm: 25, accuracy: 0.9 });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/storage/progress.test.ts`
Expected: FAIL — cannot resolve `./progress`.

- [ ] **Step 3: Write the implementation**

```ts
// src/storage/progress.ts
import type { KeyStatsMap } from '../engine/stats';
import { mergeKeyStats } from '../engine/stats';

export interface Progress {
  onboarded: boolean;
  completedLessonIds: string[];
  keyStats: KeyStatsMap;
  baseline: { wpm: number; accuracy: number } | null;
}

const STORAGE_KEY = 'keybo:progress';

export function emptyProgress(): Progress {
  return { onboarded: false, completedLessonIds: [], keyStats: {}, baseline: null };
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...emptyProgress(), ...JSON.parse(raw) };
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/storage/progress.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/storage/progress.ts src/storage/progress.test.ts
git commit -m "feat(storage): add pure localStorage-backed progress module"
```

---

### Task 4: ProgressProvider context + `useProgress` hook

**Files:**
- Create: `src/app/progress-context.tsx`
- Test: `src/app/progress-context.test.tsx`

**Interfaces:**
- Consumes: the pure progress module (Task 3), `KeyStatsMap`.
- Produces: `ProgressProvider` and `useProgress()` → `{ progress, onboard, finishLesson, addKeyStats, saveBaseline }`. Consumed by Lesson/Lessons/Onboarding screens (Tasks 7–9).

- [ ] **Step 1: Write the failing test**

```tsx
// src/app/progress-context.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ProgressProvider, useProgress } from './progress-context';

describe('useProgress', () => {
  beforeEach(() => localStorage.clear());

  it('starts empty and onboards', () => {
    const { result } = renderHook(() => useProgress(), { wrapper: ProgressProvider });
    expect(result.current.progress.onboarded).toBe(false);
    act(() => result.current.onboard());
    expect(result.current.progress.onboarded).toBe(true);
  });

  it('completes a lesson (idempotent) and accumulates key stats separately', () => {
    const { result } = renderHook(() => useProgress(), { wrapper: ProgressProvider });
    act(() => result.current.addKeyStats({ a: { attempts: 2, correct: 1 } }));
    act(() => result.current.finishLesson('home'));
    act(() => result.current.finishLesson('home')); // idempotent
    expect(result.current.progress.completedLessonIds).toEqual(['home']);
    expect(result.current.progress.keyStats.a).toEqual({ attempts: 2, correct: 1 });
  });

  it('persists to localStorage', () => {
    const { result } = renderHook(() => useProgress(), { wrapper: ProgressProvider });
    act(() => result.current.saveBaseline({ wpm: 25, accuracy: 0.9 }));
    const stored = JSON.parse(localStorage.getItem('keybo:progress') ?? '{}');
    expect(stored.baseline).toEqual({ wpm: 25, accuracy: 0.9 });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/app/progress-context.test.tsx`
Expected: FAIL — cannot resolve `./progress-context`.

- [ ] **Step 3: Write the implementation**

```tsx
// src/app/progress-context.tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { KeyStatsMap } from '../engine/stats';
import {
  loadProgress, saveProgress, markOnboarded, completeLesson, recordKeyStats, setBaseline,
  type Progress,
} from '../storage/progress';

interface ProgressContextValue {
  progress: Progress;
  onboard: () => void;
  finishLesson: (id: string) => void;
  addKeyStats: (stats: KeyStatsMap) => void;
  saveBaseline: (baseline: { wpm: number; accuracy: number }) => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(loadProgress);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const value: ProgressContextValue = {
    progress,
    onboard: () => setProgress((p) => markOnboarded(p)),
    finishLesson: (id) => setProgress((p) => completeLesson(p, id)),
    addKeyStats: (stats) => setProgress((p) => recordKeyStats(p, stats)),
    saveBaseline: (baseline) => setProgress((p) => setBaseline(p, baseline)),
  };

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used within a ProgressProvider');
  return ctx;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/app/progress-context.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/app/progress-context.tsx src/app/progress-context.test.tsx
git commit -m "feat(app): add ProgressProvider context and useProgress hook"
```

---

### Task 5: Finger-name utility + FingerHint component

**Files:**
- Create: `src/components/finger-name.ts`, `src/components/FingerHint.tsx`
- Test: `src/components/finger-name.test.ts`
- Modify: `src/index.css` (append `.finger-hint`)

**Interfaces:**
- Consumes: `KEYBOARD_ROWS`, `Finger` (`src/components/keyboard-layout.ts`).
- Produces: `fingerNameForChar(ch: string | null): string | null` and `<FingerHint char={string|null} />`. Consumed by TypingExercise (Task 6).

- [ ] **Step 1: Write the failing test for the utility**

```ts
// src/components/finger-name.test.ts
import { describe, it, expect } from 'vitest';
import { fingerNameForChar } from './finger-name';

describe('fingerNameForChar', () => {
  it('maps home-row letters to their finger', () => {
    expect(fingerNameForChar('a')).toBe('Left pinky');
    expect(fingerNameForChar('j')).toBe('Right index');
  });
  it('maps space to thumbs', () => {
    expect(fingerNameForChar(' ')).toBe('Thumbs (space)');
  });
  it('is case-insensitive', () => {
    expect(fingerNameForChar('A')).toBe('Left pinky');
  });
  it('returns null for keys not on the rendered keyboard (digits, symbols) and for null', () => {
    expect(fingerNameForChar('1')).toBeNull();
    expect(fingerNameForChar('.')).toBeNull();
    expect(fingerNameForChar(null)).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/components/finger-name.test.ts`
Expected: FAIL — cannot resolve `./finger-name`.

- [ ] **Step 3: Write the utility**

```ts
// src/components/finger-name.ts
import { KEYBOARD_ROWS, type Finger } from './keyboard-layout';

const FINGER_NAMES: Record<Finger, string> = {
  'L-pinky': 'Left pinky',
  'L-ring': 'Left ring',
  'L-middle': 'Left middle',
  'L-index': 'Left index',
  'R-index': 'Right index',
  'R-middle': 'Right middle',
  'R-ring': 'Right ring',
  'R-pinky': 'Right pinky',
  'thumbs': 'Thumbs (space)',
};

// Build a char -> Finger lookup from the layout (lowercased labels).
const CHAR_FINGER: Record<string, Finger> = {};
for (const row of KEYBOARD_ROWS) {
  for (const k of row) {
    CHAR_FINGER[k.label.toLowerCase()] = k.finger;
  }
}

/** Friendly finger name for a character, or null if it is not a rendered key. */
export function fingerNameForChar(ch: string | null): string | null {
  if (ch == null) return null;
  const finger = CHAR_FINGER[ch.toLowerCase()];
  return finger ? FINGER_NAMES[finger] : null;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/components/finger-name.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Create the `FingerHint` component**

```tsx
// src/components/FingerHint.tsx
import { fingerNameForChar } from './finger-name';

export function FingerHint({ char }: { char: string | null }) {
  const name = fingerNameForChar(char);
  if (!name) return null;
  return (
    <div className="finger-hint" aria-live="polite">Use {name}</div>
  );
}
```

- [ ] **Step 6: Append the style to `src/index.css`**

```css
.finger-hint {
  display: inline-block; margin: 8px 0; padding: 4px 10px;
  border-radius: var(--radius-button); background: var(--white); color: var(--brand);
  font-weight: 600; font-size: 14px;
}
.muted { color: var(--slate); }
.btn-link {
  background: none; border: none; color: var(--brand); cursor: pointer;
  text-decoration: underline; font-size: 14px; padding: 4px;
}
```

- [ ] **Step 7: Commit**

```bash
git add src/components/finger-name.ts src/components/finger-name.test.ts src/components/FingerHint.tsx src/index.css
git commit -m "feat(components): add finger-name utility and FingerHint badge"
```

---

### Task 6: Shared `TypingExercise` component (+ refactor PracticeScreen)

**Files:**
- Create: `src/components/TypingExercise.tsx`
- Test: `src/components/TypingExercise.test.tsx`
- Modify: `src/app/PracticeScreen.tsx` (becomes a thin wrapper)

**Interfaces:**
- Consumes: `useTypingSession`, `useKeystrokeCapture`, `Keyboard`, `FingerHint`, `SessionSnapshot`.
- Produces: `<TypingExercise target={string} onComplete={(snapshot) => void} showFingerHint?: boolean} />`. Renders HUD + prompt + keyboard (+ optional finger hint); calls `onComplete` **once** when the target is fully typed. Consumed by PracticeScreen (here), LessonScreen (Task 7), OnboardingScreen (Task 9).

**Correctness note:** `onComplete` must fire exactly once per target. Guard with a ref that resets when the snapshot returns to non-complete; remounting via `key` (used by the lesson drill progression) also resets it.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/TypingExercise.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { TypingExercise } from './TypingExercise';

function typeChars(text: string) {
  for (const ch of text) {
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ch }));
    });
  }
}

describe('TypingExercise', () => {
  it('renders the HUD and prompt, starts at 0 WPM / 100%', () => {
    render(<TypingExercise target="hi" />);
    expect(screen.getByText(/0 WPM/i)).toBeInTheDocument();
    expect(screen.getByText(/100%/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /on-screen keyboard/i })).toBeInTheDocument();
  });

  it('calls onComplete once with the final snapshot when the target is typed', () => {
    const onComplete = vi.fn();
    render(<TypingExercise target="hi" onComplete={onComplete} />);
    typeChars('hi');
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].status).toBe('complete');
  });

  it('shows the finger hint only when showFingerHint is set', () => {
    const { rerender } = render(<TypingExercise target="a" />);
    expect(screen.queryByText(/Use /i)).toBeNull();
    rerender(<TypingExercise target="a" showFingerHint />);
    expect(screen.getByText(/Left pinky/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/components/TypingExercise.test.tsx`
Expected: FAIL — cannot resolve `./TypingExercise`.

- [ ] **Step 3: Write the implementation**

```tsx
// src/components/TypingExercise.tsx
import { useCallback, useEffect, useRef } from 'react';
import { useTypingSession } from '../react/useTypingSession';
import { useKeystrokeCapture } from '../react/useKeystrokeCapture';
import { Keyboard } from './Keyboard';
import { FingerHint } from './FingerHint';
import type { SessionSnapshot } from '../engine/types';

interface TypingExerciseProps {
  target: string;
  onComplete?: (snapshot: SessionSnapshot) => void;
  showFingerHint?: boolean;
}

export function TypingExercise({ target, onComplete, showFingerHint = false }: TypingExerciseProps) {
  const { session, snapshot } = useTypingSession({ target });
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  // Fire onComplete exactly once per completion; reset when a new target resets to idle.
  const calledRef = useRef(false);
  useEffect(() => {
    if (snapshot.status === 'complete') {
      if (!calledRef.current) {
        calledRef.current = true;
        onComplete?.(snapshot);
      }
    } else {
      calledRef.current = false;
    }
  }, [snapshot, onComplete]);

  const activeChar = snapshot.status === 'complete' ? null : target[snapshot.cursor] ?? null;

  return (
    <div className="exercise">
      <header className="hud">
        <span className="hud-stat">{Math.round(snapshot.wpm)} WPM</span>
        <span className="hud-stat">{Math.round(snapshot.accuracy * 100)}%</span>
        <span className="hud-stat">{snapshot.cursor}/{snapshot.target.length}</span>
      </header>
      {showFingerHint && <FingerHint char={activeChar} />}
      <p className="prompt" aria-live="polite">
        {snapshot.target.split('').map((ch, i) => {
          const classes = ['char'];
          if (i < snapshot.cursor) classes.push('char-done');
          else if (i === snapshot.cursor && snapshot.status !== 'complete') classes.push('char-current');
          return <span className={classes.join(' ')} key={i}>{ch === ' ' ? ' ' : ch}</span>;
        })}
      </p>
      <Keyboard activeChar={activeChar} lastKey={snapshot.lastKey} />
    </div>
  );
}
```

- [ ] **Step 4: Refactor `src/app/PracticeScreen.tsx` to use it**

```tsx
// src/app/PracticeScreen.tsx
import { useState } from 'react';
import { TypingExercise } from '../components/TypingExercise';
import type { SessionSnapshot } from '../engine/types';

const TARGET = 'the quick brown fox jumps over the lazy dog';

export function PracticeScreen() {
  const [result, setResult] = useState<SessionSnapshot | null>(null);
  return (
    <main className="practice">
      <h1>Free play</h1>
      <TypingExercise target={TARGET} onComplete={setResult} />
      {result && (
        <p className="done" role="status">
          Done! {Math.round(result.wpm)} WPM · {Math.round(result.accuracy * 100)}% accuracy
        </p>
      )}
    </main>
  );
}
```

- [ ] **Step 5: Run the new test AND the existing PracticeScreen test**

Run: `pnpm test -- src/components/TypingExercise.test.tsx src/app/PracticeScreen.test.tsx`
Expected: both PASS (TypingExercise 3 tests; PracticeScreen's existing 2 tests still pass — same observable behavior).

- [ ] **Step 6: Commit**

```bash
git add src/components/TypingExercise.tsx src/components/TypingExercise.test.tsx src/app/PracticeScreen.tsx
git commit -m "feat(components): extract TypingExercise; refactor PracticeScreen to use it"
```

---

### Task 7: Lesson screen (drill progression + completion)

**Files:**
- Create: `src/app/LessonScreen.tsx`
- Test: `src/app/LessonScreen.test.tsx`

**Interfaces:**
- Consumes: `getLesson` (Task 1), `TypingExercise` (Task 6), `useProgress` (Task 4), `weakestKeys` (`src/engine/stats`), `LESSONS`, react-router `useParams`/`useNavigate`/`Navigate`.
- Produces: the `/lesson/:id` route — steps through a lesson's drills via `TypingExercise`, records each drill's per-key stats, marks the lesson complete at the end, and shows a summary (weakest keys + next lesson).

**Key behavior:** each drill is a `TypingExercise` with `key={drillIndex}` (fresh instance per drill → its `onComplete`-once guard resets). On drill complete → `addKeyStats(snapshot.keyStats)`; if not the last drill → advance; else → `finishLesson(id)` + show summary.

- [ ] **Step 1: Write the failing test**

```tsx
// src/app/LessonScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ProgressProvider } from './progress-context';
import { LessonScreen } from './LessonScreen';

function typeChars(text: string) {
  for (const ch of text) {
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
  }
}

function renderLesson(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/lesson/${id}`]}>
      <ProgressProvider>
        <Routes><Route path="/lesson/:id" element={<LessonScreen />} /></Routes>
      </ProgressProvider>
    </MemoryRouter>,
  );
}

describe('LessonScreen', () => {
  beforeEach(() => localStorage.clear());

  it('shows the first drill and advances through all drills to completion', () => {
    renderLesson('home'); // drills: 'asdf jkl;', 'asdf jkl; ;lkj fdsa', 'sad lad dad jak; fall asks'
    expect(screen.getByText(/Drill 1 of 3/i)).toBeInTheDocument();
    typeChars('asdf jkl;');
    expect(screen.getByText(/Drill 2 of 3/i)).toBeInTheDocument();
    typeChars('asdf jkl; ;lkj fdsa');
    expect(screen.getByText(/Drill 3 of 3/i)).toBeInTheDocument();
    typeChars('sad lad dad jak; fall asks');
    expect(screen.getByText(/Lesson complete/i)).toBeInTheDocument();
  });

  it('redirects to /lessons for an unknown lesson id', () => {
    render(
      <MemoryRouter initialEntries={['/lesson/nope']}>
        <ProgressProvider>
          <Routes>
            <Route path="/lesson/:id" element={<LessonScreen />} />
            <Route path="/lessons" element={<div>lessons list</div>} />
          </Routes>
        </ProgressProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('lessons list')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/app/LessonScreen.test.tsx`
Expected: FAIL — cannot resolve `./LessonScreen`.

- [ ] **Step 3: Write the implementation**

```tsx
// src/app/LessonScreen.tsx
import { useState } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { getLesson, LESSONS } from '../curriculum/lessons';
import { TypingExercise } from '../components/TypingExercise';
import { useProgress } from './progress-context';
import { weakestKeys } from '../engine/stats';
import type { SessionSnapshot } from '../engine/types';

export function LessonScreen() {
  const { id = '' } = useParams();
  const lesson = getLesson(id);
  const navigate = useNavigate();
  const { progress, finishLesson, addKeyStats } = useProgress();

  const [drillIndex, setDrillIndex] = useState(0);
  const [done, setDone] = useState(false);

  if (!lesson) return <Navigate to="/lessons" replace />;

  const isLast = drillIndex >= lesson.drills.length - 1;

  function handleComplete(snapshot: SessionSnapshot) {
    addKeyStats(snapshot.keyStats);
    if (!isLast) {
      setDrillIndex((i) => i + 1);
    } else {
      finishLesson(lesson.id);
      setDone(true);
    }
  }

  return (
    <main className="practice">
      <header className="lesson-header">
        <h1>{lesson.title}</h1>
        <p className="muted">Drill {drillIndex + 1} of {lesson.drills.length}</p>
      </header>

      {done ? (
        <LessonSummary lessonId={lesson.id} />
      ) : (
        <TypingExercise
          key={drillIndex}
          target={lesson.drills[drillIndex]}
          showFingerHint
          onComplete={handleComplete}
        />
      )}

      <p><button className="btn-link" onClick={() => navigate('/lessons')}>Back to lessons</button></p>
    </main>
  );
}

function LessonSummary({ lessonId }: { lessonId: string }) {
  const { progress } = useProgress();
  const navigate = useNavigate();
  const weak = weakestKeys(progress.keyStats, 3);
  const idx = LESSONS.findIndex((l) => l.id === lessonId);
  const next = idx >= 0 && idx < LESSONS.length - 1 ? LESSONS[idx + 1] : null;
  return (
    <section className="summary" role="status">
      <h2 className="done">Lesson complete!</h2>
      {weak.length > 0 && <p className="muted">Keys to practice: {weak.join(', ')}</p>}
      {next ? (
        <button className="btn" onClick={() => navigate(`/lesson/${next.id}`)}>
          Next: {next.title}
        </button>
      ) : (
        <p className="muted">You've finished every lesson — nice work!</p>
      )}
    </section>
  );
}
```

- [ ] **Step 4: Append `.lesson-header` and `.summary` styles to `src/index.css`**

```css
.lesson-header h1 { margin-bottom: 0; }
.lesson-header .muted { margin-top: 4px; }
.summary { margin: 16px 0; }
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/app/LessonScreen.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add src/app/LessonScreen.tsx src/app/LessonScreen.test.tsx src/index.css
git commit -m "feat(app): add lesson screen with drill progression and completion summary"
```

---

### Task 8: Lessons list screen (gating + a11y toggle)

**Files:**
- Create: `src/app/LessonsScreen.tsx`
- Test: `src/app/LessonsScreen.test.tsx`

**Interfaces:**
- Consumes: `LESSONS` (Task 1), `useProgress` (Task 4), `useSettings` (`src/a11y/useSettings`), react-router `useNavigate`/`Link`.
- Produces: the `/lessons` route — lists lessons with locked/unlocked/done status (completion-based gating) and hosts the reduced-motion toggle. Exports `isLessonUnlocked(index, completedIds)`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/app/LessonsScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from './progress-context';
import { LessonsScreen, isLessonUnlocked } from './LessonsScreen';
import { LESSONS } from '../curriculum/lessons';

function renderWith(progressJson: string) {
  localStorage.setItem('keybo:progress', progressJson);
  return render(
    <MemoryRouter>
      <ProgressProvider><LessonsScreen /></ProgressProvider>
    </MemoryRouter>,
  );
}

describe('isLessonUnlocked', () => {
  it('unlocks lesson 0 always; later lessons only when the previous is completed', () => {
    expect(isLessonUnlocked(0, [])).toBe(true);
    expect(isLessonUnlocked(1, [])).toBe(false);
    expect(isLessonUnlocked(1, [LESSONS[0].id])).toBe(true);
    expect(isLessonUnlocked(2, [LESSONS[0].id])).toBe(false);
    expect(isLessonUnlocked(2, [LESSONS[0].id, LESSONS[1].id])).toBe(true);
  });
});

describe('LessonsScreen', () => {
  beforeEach(() => localStorage.clear());

  it('locks all but the first lesson at the start', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null }));
    expect(screen.getAllByText(/Locked/i).length).toBe(LESSONS.length - 1);
    expect(screen.getAllByText(/Start/i).length).toBe(1);
  });

  it('unlocks the next lesson after the first is completed', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: ['home'], keyStats: {}, baseline: null }));
    expect(screen.getAllByText(/Start/i).length).toBe(1); // 'top' now startable
    expect(screen.getByText(/Done/i)).toBeInTheDocument(); // 'home' done
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/app/LessonsScreen.test.tsx`
Expected: FAIL — cannot resolve `./LessonsScreen`.

- [ ] **Step 3: Write the implementation**

```tsx
// src/app/LessonsScreen.tsx
import { useNavigate, Link } from 'react-router-dom';
import { LESSONS } from '../curriculum/lessons';
import { useProgress } from './progress-context';
import { useSettings } from '../a11y/useSettings';

export function isLessonUnlocked(index: number, completedIds: string[]): boolean {
  if (index === 0) return true;
  return completedIds.includes(LESSONS[index - 1].id);
}

export function LessonsScreen() {
  const { progress } = useProgress();
  const { settings, toggleReducedMotion } = useSettings();
  const navigate = useNavigate();

  return (
    <main className="practice">
      <img src="/keybo-logo.svg" alt="" width={80} />
      <h1>Lessons</h1>
      <ul className="lesson-list">
        {LESSONS.map((lesson, i) => {
          const done = progress.completedLessonIds.includes(lesson.id);
          const unlocked = isLessonUnlocked(i, progress.completedLessonIds);
          const status = done ? '✓ Done' : unlocked ? 'Start' : '🔒 Locked';
          return (
            <li key={lesson.id} className={`lesson-item ${unlocked ? 'unlocked' : 'locked'}`}>
              {unlocked ? (
                <button className="lesson-btn" onClick={() => navigate(`/lesson/${lesson.id}`)}>
                  <span>{lesson.title}</span>
                  <span className="lesson-status">{status}</span>
                </button>
              ) : (
                <div className="lesson-btn" aria-disabled="true">
                  <span>{lesson.title}</span>
                  <span className="lesson-status">{status}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p><Link className="btn-link" to="/practice">Free play</Link></p>
      <label className="toggle">
        <input type="checkbox" checked={settings.reducedMotion} onChange={toggleReducedMotion} />
        Reduced motion
      </label>
    </main>
  );
}
```

- [ ] **Step 4: Append list styles to `src/index.css`**

```css
.lesson-list { list-style: none; padding: 0; max-width: 420px; }
.lesson-item { margin: 8px 0; }
.lesson-btn {
  display: flex; justify-content: space-between; align-items: center; width: 100%;
  padding: 12px 16px; border-radius: var(--radius-button); border: 2px solid transparent;
  background: var(--white); color: var(--ink); font-weight: 600; cursor: pointer; text-align: left;
}
button.lesson-btn:hover { border-color: var(--brand); }
.lesson-item.locked .lesson-btn { background: var(--cloud); color: var(--locked); cursor: not-allowed; }
.lesson-status { font-size: 13px; font-weight: 500; }
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/app/LessonsScreen.test.tsx`
Expected: PASS (2 tests + 1 pure `isLessonUnlocked` group).

- [ ] **Step 6: Commit**

```bash
git add src/app/LessonsScreen.tsx src/app/LessonsScreen.test.tsx src/index.css
git commit -m "feat(app): add lessons list with completion-based gating"
```

---

### Task 9: Onboarding flow (intro + optional baseline test)

**Files:**
- Create: `src/app/OnboardingScreen.tsx`
- Test: `src/app/OnboardingScreen.test.tsx`

**Interfaces:**
- Consumes: `useProgress` (Task 4), `Keyboard`, `TypingExercise` (Task 6), react-router `useNavigate`.
- Produces: a 3-step first-run flow — (1) welcome + keyboard orientation, (2) home-row hand position, (3) optional baseline test (reuses `TypingExercise`; stores baseline). Completing or skipping calls `onboard()` and navigates to `/lessons`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/app/OnboardingScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from './progress-context';
import { OnboardingScreen } from './OnboardingScreen';

function renderOnboarding() {
  return render(
    <MemoryRouter>
      <ProgressProvider><OnboardingScreen /></ProgressProvider>
    </MemoryRouter>,
  );
}

describe('OnboardingScreen', () => {
  beforeEach(() => localStorage.clear());

  it('starts at the welcome step and advances through the intro', async () => {
    const user = userEvent.setup();
    renderOnboarding();
    expect(screen.getByText(/Welcome to Keybo/i)).toBeInTheDocument();
    await act(async () => { await user.click(screen.getByRole('button', { name: /Next/i })); });
    expect(screen.getByText(/Home row/i)).toBeInTheDocument();
    await act(async () => { await user.click(screen.getByRole('button', { name: /Next/i })); });
    expect(screen.getByText(/Baseline test/i)).toBeInTheDocument();
  });

  it('marks onboarded and navigates to lessons on Skip', async () => {
    const user = userEvent.setup();
    renderOnboarding();
    await act(async () => { await user.click(screen.getByRole('button', { name: /Skip/i })); });
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').onboarded).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/app/OnboardingScreen.test.tsx`
Expected: FAIL — cannot resolve `./OnboardingScreen`.

- [ ] **Step 3: Write the implementation**

```tsx
// src/app/OnboardingScreen.tsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Keyboard } from '../components/Keyboard';
import { TypingExercise } from '../components/TypingExercise';
import { useProgress } from './progress-context';
import type { SessionSnapshot } from '../engine/types';

const BASELINE_TARGET = 'the quick brown fox';

export function OnboardingScreen() {
  const { onboard, saveBaseline } = useProgress();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [baseline, setBaseline] = useState<SessionSnapshot | null>(null);

  function finish() {
    onboard();
    navigate('/lessons');
  }

  if (step === 0) {
    return (
      <main className="practice onboarding">
        <h1>Welcome to Keybo</h1>
        <p className="muted">Let's learn to type with all ten fingers.</p>
        <div className="keyboard-preview"><Keyboard activeChar="a" lastKey={null} /></div>
        <p className="muted">The colored keys show which finger presses each key.</p>
        <button className="btn" onClick={() => setStep(1)}>Next</button>
        <button className="btn-link" onClick={finish}>Skip</button>
      </main>
    );
  }

  if (step === 1) {
    return (
      <main className="practice onboarding">
        <h1>Home row</h1>
        <p className="muted">
          Rest your fingers on <strong>asdf</strong> (left hand) and <strong>jkl;</strong> (right hand). That's home row.
        </p>
        <div className="keyboard-preview"><Keyboard activeChar="a" lastKey={null} /></div>
        <button className="btn" onClick={() => setStep(2)}>Next</button>
        <button className="btn-link" onClick={finish}>Skip</button>
      </main>
    );
  }

  return (
    <main className="practice onboarding">
      <h1>Baseline test (optional)</h1>
      <p className="muted">Type this short sentence so Keybo knows your starting point.</p>
      {baseline ? (
        <section className="summary" role="status">
          <p className="done">
            {Math.round(baseline.wpm)} WPM · {Math.round(baseline.accuracy * 100)}% accuracy
          </p>
          <button className="btn" onClick={finish}>Start learning</button>
        </section>
      ) : (
        <>
          <TypingExercise
            target={BASELINE_TARGET}
            onComplete={(s) => {
              setBaseline(s);
              saveBaseline({ wpm: s.wpm, accuracy: s.accuracy });
            }}
          />
          <button className="btn-link" onClick={finish}>Skip for now</button>
        </>
      )}
    </main>
  );
}
```

- [ ] **Step 4: Append `.onboarding`/`.keyboard-preview` styles to `src/index.css`**

```css
.onboarding { text-align: center; }
.keyboard-preview { display: flex; justify-content: center; margin: 16px 0; opacity: 0.95; }
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/app/OnboardingScreen.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add src/app/OnboardingScreen.tsx src/app/OnboardingScreen.test.tsx src/index.css
git commit -m "feat(app): add first-run onboarding with optional baseline test"
```

---

### Task 10: Routing restructure + ProgressProvider mount

**Files:**
- Modify: `src/app/App.tsx`
- Test: `src/app/App.test.tsx` (new)

**Interfaces:**
- Consumes: `ProgressProvider`/`useProgress` (Task 4), `OnboardingScreen`, `LessonsScreen`, `LessonScreen`, `PracticeScreen`.
- Produces: `App` with `ProgressProvider` wrapping the routes: `/` (onboarding if not onboarded, else redirect to `/lessons`), `/lessons`, `/lesson/:id`, `/practice`, and a catch-all redirect to `/`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/app/App.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('App routing', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('shows onboarding at "/" when not yet onboarded', () => {
    render(<App />);
    expect(screen.getByText(/Welcome to Keybo/i)).toBeInTheDocument();
  });

  it('redirects to /lessons at "/" once onboarded', () => {
    localStorage.setItem(
      'keybo:progress',
      JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null }),
    );
    render(<App />);
    expect(screen.getByText('Lessons')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/app/App.test.tsx`
Expected: FAIL — `App` still renders the old Home (no onboarding/redirect).

- [ ] **Step 3: Rewrite `src/app/App.tsx`**

```tsx
// src/app/App.tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ProgressProvider, useProgress } from './progress-context';
import { OnboardingScreen } from './OnboardingScreen';
import { LessonsScreen } from './LessonsScreen';
import { LessonScreen } from './LessonScreen';
import { PracticeScreen } from './PracticeScreen';

function Root() {
  const { progress } = useProgress();
  return progress.onboarded ? <Navigate to="/lessons" replace /> : <OnboardingScreen />;
}

export function App() {
  return (
    <BrowserRouter>
      <ProgressProvider>
        <Routes>
          <Route path="/" element={<Root />} />
          <Route path="/lessons" element={<LessonsScreen />} />
          <Route path="/lesson/:id" element={<LessonScreen />} />
          <Route path="/practice" element={<PracticeScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ProgressProvider>
    </BrowserRouter>
  );
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/app/App.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/app/App.tsx src/app/App.test.tsx
git commit -m "feat(app): wire ProgressProvider and curriculum routes; onboarding gate at /"
```

---

### Task 11: Build, full suite, Snyk, manual E2E

**Files:** none (verification + policy only)

- [ ] **Step 1: Production build (type-check + bundle)**

Run: `pnpm run build`
Expected: completes with no TypeScript errors and emits `dist/`.

- [ ] **Step 2: Full test suite**

Run: `pnpm test`
Expected: ALL tests PASS (Phase 1's 32 + Phase 2's new tests; pristine output).

- [ ] **Step 3: Dev-server smoke test (headless)**

Start `pnpm dev` in the background, `curl -s http://localhost:5173/`, assert HTTP 200 and `<div id="root">`, then kill the server. (Do not open a browser.)

- [ ] **Step 4: Security scan (project policy — confirm with user first)**

Run `snyk_code_scan` (MCP) with `path` = `/home/aligorithm/projekt/keybo/src`. Fix any findings, rescan until clean. **Do not call `snyk_send_feedback`.** (Per the user's earlier instruction, confirm before any Snyk tool; this step is the sanctioned `snyk_code_scan`.)

- [ ] **Step 5: Manual browser E2E (surface to the user)**

Report the checklist for the user to run with `pnpm dev`:
1. First run → onboarding (welcome → home row → optional baseline). Skipping or finishing lands on Lessons.
2. Lessons list: only "Home row" is startable; the rest are locked.
3. Complete Home row (all drills) → "Lesson complete" + Next; back on the list, Top row is now unlocked and Home shows Done.
4. Each lesson shows the finger hint for letter keys; reduced-motion toggle on the list works.
5. `/practice` still works (free play).

---

## Self-Review

**Spec coverage (against the Phase 2 design):**
- Curriculum data + 5 row-groups → Task 1.
- Pure stats accumulation (`mergeKeyStats`) → Task 2.
- Local-first persistence (`storage/progress.ts`) → Task 3.
- Shared progress state (`ProgressProvider`/`useProgress`, Context approach A) → Task 4.
- Finger-name hint → Task 5.
- Shared typing UI + Practice refactor → Task 6.
- Lesson screen with drill progression + completion summary + per-key stats → Task 7.
- Lessons list with completion-based gating + a11y toggle → Task 8.
- Onboarding (intro + optional baseline) → Task 9.
- Routing + onboarding gate → Task 10.
- Build/tests/Snyk/E2E → Task 11.

**Placeholder scan:** every code step contains full, runnable code; every run step has an exact command and expected result. No TODO/TBD.

**Type consistency:** `Progress`, `Lesson`, `LessonGroup`, `fingerNameForChar`, `TypingExerciseProps`, `isLessonUnlocked` signatures are used identically across the tasks that produce and consume them. Phase 1 interfaces (`useTypingSession`, `useKeystrokeCapture`, `Keyboard`, `KeyStatsMap`, `weakestKeys`, `useSettings`) are reused with their verified signatures. `completeLesson` marks completion only (no stats merge) — stats accumulate via `recordKeyStats`/`addKeyStats`, avoiding double-counting.

**Scope:** one cohesive subsystem (curriculum + lesson flow + onboarding + persistence), comparable to Phase 1 (~11 tasks). Number/punctuation on-screen-key highlight is a documented follow-up, not a Phase 2 gap.

## Verification

Phase 2 is done when:
- `pnpm test` is green across the whole suite (Phase 1 + Phase 2).
- `pnpm run build` succeeds with no type errors.
- The manual E2E checklist (Task 11 Step 5) passes in the browser.
- `snyk_code_scan` on `src/` is clean.

**Next phase:** Phase 3 (core games — word rain, speed race, finger drills) builds on the same engine + the `Game` contract from the roadmap; the `TypingExercise` pattern is a reference for passage-based games.
