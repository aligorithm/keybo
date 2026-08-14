# Keybo Phase 1 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a running Keybo web app with a framework-agnostic typing engine and one end-to-end "type this text" screen showing live WPM, accuracy, and an on-screen keyboard with finger guidance — the foundation every later phase plugs into.

**Architecture:** A pure-TypeScript engine (`src/engine/`) with zero React/DOM dependencies, adapted to React via `useSyncExternalStore`. The engine owns typing state and emits immutable snapshots; React reads them. Games (later phases) configure a `TypingSession` through a shared contract.

**Tech Stack:** React 18, TypeScript (strict), Vite 5, Vitest 2, React Testing Library, React Router 6.

## Global Constraints

- **Engine purity:** Files under `src/engine/**` MUST NOT import `react` or anything DOM/global (`window`, `document`). They are pure TS, unit-tested without jsdom.
- **Design tokens only:** All colors come from `src/theme/tokens.ts` / CSS variables in `src/index.css`. No hard-coded hex in components.
- **Physical-keyboard only:** No touch, pointer, or tablet handling. Keystrokes come from `keydown`.
- **TDD:** For every unit of logic, write the failing test first, watch it fail, implement minimally, watch it pass, then commit.
- **Frequent commits:** One commit per task (or per meaningful step), using Conventional Commits (`feat:`, `test:`, `chore:`).
- **English only.** React Router for navigation.
- **Package manager: pnpm** (not npm). Use **latest-stable** dependency versions — do not pin to legacy ranges; add deps with `pnpm add`. (The version pins and `pnpm` commands in earlier brief text are superseded by this.)
- **Balance quality attributes:** when security, accessibility, reliability, accuracy, and maintainability compete, balance them — don't maximize one at the expense of the others. The typing engine's correctness and reliability are paramount; a11y and security stay first-class.
- **Security (project policy):** After implementation, run `snyk_code_scan` on the new first-party code in `src/`; fix any findings and rescan until clean.

**Phase 1 input model (locked):** *Force-correct.* A wrong key increments the attempt count and flashes the error color but does NOT advance the cursor — the learner must press the correct key. No backspace in Phase 1.

---

## File Structure

```
keybo/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── .gitignore
├── public/keybo-logo.svg            # copied from pre-project/
└── src/
    ├── main.tsx                      # React entry
    ├── index.css                     # design tokens (CSS vars) + all Phase 1 styles
    ├── test-setup.ts                 # @testing-library/jest-dom
    ├── vite-env.d.ts
    ├── theme/tokens.ts               # palette + finger colors (TS)
    ├── engine/                       # PURE TS, no React/DOM
    │   ├── scoring.ts                # computeWPM, computeAccuracy
    │   ├── scoring.test.ts
    │   ├── stats.ts                  # per-key attempt tracking
    │   ├── stats.test.ts
    │   ├── types.ts                  # SessionConfig, SessionSnapshot, LastKey, SessionStatus
    │   ├── TypingSession.ts          # the core state machine
    │   └── TypingSession.test.ts
    ├── react/                        # thin React adapters (the only React-coupled engine code)
    │   ├── useTypingSession.ts       # useSyncExternalStore over a TypingSession
    │   ├── useTypingSession.test.tsx
    │   ├── useKeystrokeCapture.ts    # window keydown → normalized char
    │   └── useKeystrokeCapture.test.tsx
    ├── components/
    │   ├── keyboard-layout.ts        # QWERTY rows + key→finger map
    │   ├── Keyboard.tsx
    │   └── Keyboard.test.tsx
    ├── a11y/
    │   ├── useSettings.ts            # localStorage-backed reduced-motion
    │   └── useSettings.test.tsx
    └── app/
        ├── App.tsx                   # router + Home
        └── PracticeScreen.tsx        # end-to-end engine proof
```

---

### Task 1: Project scaffold, tooling, and design tokens

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `index.html`
- Create: `src/main.tsx`, `src/index.css`, `src/test-setup.ts`, `src/vite-env.d.ts`, `src/theme/tokens.ts`, `src/app/App.tsx`
- Copy: `pre-project/keybo-logo.svg` → `public/keybo-logo.svg`

This task sets up everything needed so that `pnpm run dev` boots and `pnpm test` runs. Later tasks add logic on top.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "keybo",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.26.2"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.5.0",
    "@testing-library/react": "^16.0.1",
    "@types/react": "^18.3.5",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.1",
    "jsdom": "^25.0.0",
    "typescript": "^5.5.4",
    "vite": "^5.4.2",
    "vitest": "^2.0.5"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create `vite.config.ts`**

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
  },
});
```

- [ ] **Step 4: Create `.gitignore`**

```
node_modules
dist
*.local
.DS_Store
```

- [ ] **Step 5: Create `index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/keybo-logo.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Keybo</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 6: Create `src/vite-env.d.ts`**

```ts
/// <reference types="vite/client" />
```

- [ ] **Step 7: Create `src/test-setup.ts`**

```ts
import '@testing-library/jest-dom';
```

- [ ] **Step 8: Create `src/theme/tokens.ts`** (design-system palette + finger colors)

```ts
// Design-system tokens. CSS variables in src/index.css mirror these.
export const COLORS = {
  brand: '#1D9E75',
  ink: '#2C2C2A',
  slate: '#5F5E5A',
  cloud: '#F1EFE8',
  white: '#FFFFFF',
  success: '#639922',
  error: '#E24B4A',
  streak: '#EF9F27',
  spaceAccent: '#378ADD',
  robotAccent: '#D85A30',
  locked: '#B4B2A9',
} as const;

// One color per finger zone for keyboard finger-guidance coloring.
export const FINGER_COLORS: Record<string, string> = {
  'L-pinky': '#378ADD',
  'L-ring': '#1D9E75',
  'L-middle': '#EF9F27',
  'L-index': '#D85A30',
  'R-index': '#D85A30',
  'R-middle': '#EF9F27',
  'R-ring': '#1D9E75',
  'R-pinky': '#378ADD',
  'thumbs': '#639922',
};

export const RADII = { card: 12, button: 8 } as const;
```

- [ ] **Step 9: Create `src/index.css`** (tokens as CSS variables + Phase 1 styles)

```css
:root {
  --brand: #1D9E75;
  --ink: #2C2C2A;
  --slate: #5F5E5A;
  --cloud: #F1EFE8;
  --white: #FFFFFF;
  --success: #639922;
  --error: #E24B4A;
  --streak: #EF9F27;
  --space: #378ADD;
  --robot: #D85A30;
  --locked: #B4B2A9;
  --radius-card: 12px;
  --radius-button: 8px;
  font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
  color: var(--ink);
  background: var(--cloud);
}

* { box-sizing: border-box; }
body { margin: 0; }
h1 { font-weight: 600; }

.btn {
  display: inline-block; padding: 10px 18px; border-radius: var(--radius-button);
  background: var(--brand); color: var(--white); text-decoration: none;
  font-weight: 600; border: none; cursor: pointer;
}
.home { min-height: 100vh; display: grid; place-content: center; justify-items: center; gap: 12px; }

/* Practice screen */
.practice { max-width: 880px; margin: 0 auto; padding: 24px; }
.hud { display: flex; gap: 24px; font-variant-numeric: tabular-nums; font-weight: 600; font-size: 20px; }
.hud-stat { background: var(--white); padding: 6px 12px; border-radius: var(--radius-button); }
.prompt {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 28px; letter-spacing: 1px; line-height: 1.6; min-height: 2em; margin: 24px 0;
  white-space: pre-wrap;
}
.char { color: var(--slate); }
.char-done { color: var(--ink); }
.char-current { color: var(--ink); border-bottom: 3px solid var(--brand); }

/* Keyboard */
.keyboard { display: flex; flex-direction: column; gap: 8px; align-items: center; margin-top: 24px; }
.keyboard-row { display: flex; gap: 8px; }
.key {
  width: 44px; height: 44px; border-radius: var(--radius-button);
  display: grid; place-content: center; font-weight: 600; color: var(--white);
  border: 2px solid transparent; background: var(--slate);
  transition: transform .08s ease, background .12s ease;
}
.key-space { width: 220px; }
.key-active { transform: scale(1.12); border-color: var(--ink); box-shadow: 0 0 0 3px var(--cloud); }
.key-correct { background: var(--success) !important; }
.key-error { background: var(--error) !important; }
.finger-L-pinky, .finger-R-pinky { background: var(--space); }
.finger-L-ring, .finger-R-ring { background: var(--brand); }
.finger-L-middle, .finger-R-middle { background: var(--streak); }
.finger-L-index, .finger-R-index { background: var(--robot); }
.finger-thumbs { background: var(--success); }

.done { font-weight: 600; color: var(--brand); font-variant-numeric: tabular-nums; }

/* Reduced motion */
.reduced-motion * { transition: none !important; animation: none !important; }
.reduced-motion .key-active { transform: none; }

@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; animation: none !important; }
}
```

- [ ] **Step 10: Create `src/app/App.tsx`** (router + Home placeholder; PracticeScreen wired in Task 8)

```tsx
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';

function Home() {
  return (
    <main className="home">
      <img src="/keybo-logo.svg" alt="Keybo the typing robot" width={120} />
      <h1>Keybo</h1>
      <Link className="btn" to="/practice">Start practice</Link>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/practice" element={<div>practice coming soon</div>} />
      </Routes>
    </BrowserRouter>
  );
}
```

- [ ] **Step 11: Create `src/main.tsx`**

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

- [ ] **Step 12: Copy the logo into `public/`**

Run: `mkdir -p public && cp pre-project/keybo-logo.svg public/keybo-logo.svg`

- [ ] **Step 13: Install dependencies**

Run: `pnpm install`
Expected: installs without error; `node_modules/` created.

- [ ] **Step 14: Verify the test runner works (zero tests)**

Run: `pnpm test`
Expected: vitest runs and reports "No test files found" (exit 0) — confirms the harness is wired.

- [ ] **Step 15: Verify the dev server boots**

Run: `pnpm run dev` then open the printed localhost URL.
Expected: the Keybo home screen renders with the logo and a "Start practice" button; clicking it routes to the "practice coming soon" placeholder. Stop the server (`Ctrl+C`).

- [ ] **Step 16: Initialize git and commit**

Run:
```bash
git init
git add -A
git commit -m "chore: scaffold keybo app (vite + react + ts + vitest) and design tokens"
```

---

### Task 2: Pure scoring functions

**Files:**
- Create: `src/engine/scoring.ts`
- Test: `src/engine/scoring.test.ts`

**Interfaces:**
- Produces: `computeWPM(correctChars: number, elapsedMs: number): number` and `computeAccuracy(correctAttempts: number, totalAttempts: number): number`. Consumed by `TypingSession` (Task 4).

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/scoring.test.ts
import { describe, it, expect } from 'vitest';
import { computeWPM, computeAccuracy } from './scoring';

describe('computeWPM', () => {
  it('returns 0 before any time has elapsed', () => {
    expect(computeWPM(50, 0)).toBe(0);
  });
  it('computes WPM from correct chars and elapsed ms (5 chars = 1 word)', () => {
    // 200 correct chars in 4 minutes -> (200/5)/4 = 10 WPM
    expect(computeWPM(200, 4 * 60_000)).toBeCloseTo(10, 5);
  });
  it('scales up when the same chars are typed faster', () => {
    expect(computeWPM(200, 2 * 60_000)).toBeCloseTo(20, 5);
  });
});

describe('computeAccuracy', () => {
  it('is 1.0 when there have been no attempts', () => {
    expect(computeAccuracy(0, 0)).toBe(1);
  });
  it('is the fraction of attempts that were correct', () => {
    expect(computeAccuracy(9, 10)).toBeCloseTo(0.9, 5);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/engine/scoring.test.ts`
Expected: FAIL — "Failed to resolve import './scoring'".

- [ ] **Step 3: Write the implementation**

```ts
// src/engine/scoring.ts

/** Words per minute using the standard "5 characters = 1 word" convention,
 *  based on correctly-typed characters. Returns 0 before any time elapses. */
export function computeWPM(correctChars: number, elapsedMs: number): number {
  if (elapsedMs <= 0) return 0;
  const minutes = elapsedMs / 60_000;
  return correctChars / 5 / minutes;
}

/** Fraction of key attempts that were correct, in [0, 1].
 *  With no attempts yet, returns 1 (vacuously accurate). */
export function computeAccuracy(correctAttempts: number, totalAttempts: number): number {
  if (totalAttempts <= 0) return 1;
  return correctAttempts / totalAttempts;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/engine/scoring.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/scoring.ts src/engine/scoring.test.ts
git commit -m "feat(engine): add pure WPM and accuracy scoring"
```

---

### Task 3: Per-key stats

**Files:**
- Create: `src/engine/stats.ts`
- Test: `src/engine/stats.test.ts`

**Interfaces:**
- Produces: `KeyStat`, `KeyStatsMap`, `emptyKeyStats()`, `recordAttempt(stats, key, correct)`, `keyAccuracy(stats, key)`, `weakestKeys(stats, n)`. Consumed by `TypingSession` (Task 4) and the mastery loop (later phases).

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/stats.test.ts
import { describe, it, expect } from 'vitest';
import { emptyKeyStats, recordAttempt, keyAccuracy, weakestKeys } from './stats';

describe('per-key stats', () => {
  it('counts attempts and correct presses per key', () => {
    let s = emptyKeyStats();
    s = recordAttempt(s, 'a', true);
    s = recordAttempt(s, 'a', false);
    s = recordAttempt(s, 'a', true);
    expect(s['a']).toEqual({ attempts: 3, correct: 2 });
  });
  it('reports per-key accuracy, defaulting to 1 for unseen keys', () => {
    let s = emptyKeyStats();
    s = recordAttempt(s, 'a', true);
    s = recordAttempt(s, 'a', false);
    expect(keyAccuracy(s, 'a')).toBeCloseTo(0.5, 5);
    expect(keyAccuracy(s, 'z')).toBe(1);
  });
  it('lists the least-accurate keys first', () => {
    let s = emptyKeyStats();
    s = recordAttempt(s, 'a', true);   // 1.0
    s = recordAttempt(s, 'b', false);  // 0.0
    s = recordAttempt(s, 'c', true);
    s = recordAttempt(s, 'c', false);  // 0.5
    expect(weakestKeys(s, 2)).toEqual(['b', 'c']);
  });
  it('is immutable — recordAttempt returns a new map', () => {
    const s = emptyKeyStats();
    const s2 = recordAttempt(s, 'a', true);
    expect(s).not.toBe(s2);
    expect(s2['a']).toBeDefined();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/engine/stats.test.ts`
Expected: FAIL — cannot resolve `./stats`.

- [ ] **Step 3: Write the implementation**

```ts
// src/engine/stats.ts

export interface KeyStat {
  attempts: number;
  correct: number;
}

export type KeyStatsMap = Record<string, KeyStat>;

export function emptyKeyStats(): KeyStatsMap {
  return {};
}

export function recordAttempt(stats: KeyStatsMap, key: string, correct: boolean): KeyStatsMap {
  const prev = stats[key] ?? { attempts: 0, correct: 0 };
  return {
    ...stats,
    [key]: {
      attempts: prev.attempts + 1,
      correct: prev.correct + (correct ? 1 : 0),
    },
  };
}

export function keyAccuracy(stats: KeyStatsMap, key: string): number {
  const s = stats[key];
  if (!s || s.attempts === 0) return 1;
  return s.correct / s.attempts;
}

/** Up to `n` keys with the lowest accuracy, ignoring keys never attempted. */
export function weakestKeys(stats: KeyStatsMap, n: number): string[] {
  return Object.keys(stats)
    .filter((k) => stats[k].attempts > 0)
    .sort((a, b) => keyAccuracy(stats, a) - keyAccuracy(stats, b))
    .slice(0, n);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/engine/stats.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/stats.ts src/engine/stats.test.ts
git commit -m "feat(engine): add per-key attempt tracking"
```

---

### Task 4: TypingSession — the core state machine

**Files:**
- Create: `src/engine/types.ts`, `src/engine/TypingSession.ts`
- Test: `src/engine/TypingSession.test.ts`

**Interfaces:**
- Consumes: `computeWPM`, `computeAccuracy` (Task 2); `recordAttempt`, `KeyStatsMap` (Task 3).
- Produces: class `TypingSession` with `constructor(config: SessionConfig)`, `subscribe(listener): () => void`, `getSnapshot(): SessionSnapshot`, `handleKey(char: string): void`, `dispose(): void`. This is the keystone; the React adapter (Task 5) and every game (later phases) build on it.

**Design notes:** `getSnapshot` MUST return a referentially-stable object (same reference until state changes) — `useSyncExternalStore` requires this or it loops forever. The clock uses `Date.now()`/`setInterval`, so tests use vitest fake timers.

- [ ] **Step 1: Create the type definitions**

```ts
// src/engine/types.ts
import type { KeyStatsMap } from './stats';

export type SessionStatus = 'idle' | 'running' | 'complete';

export interface SessionConfig {
  /** The text the learner must type. */
  target: string;
  /** How often the live-WPM clock ticks. Default 250ms. */
  clockIntervalMs?: number;
}

export interface LastKey {
  char: string;
  correct: boolean;
  /** Monotonic counter so two identical presses still trigger a re-render. */
  seq: number;
}

export interface SessionSnapshot {
  target: string;
  cursor: number;            // index of the next expected character
  correctChars: number;
  totalAttempts: number;     // every keypress aimed at a target position
  keyStats: KeyStatsMap;     // per-target-key attempt accuracy
  elapsedMs: number;
  wpm: number;
  accuracy: number;          // 0..1
  status: SessionStatus;
  lastKey: LastKey | null;   // for keyboard success/error flash
}
```

- [ ] **Step 2: Write the failing test**

```ts
// src/engine/TypingSession.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TypingSession } from './TypingSession';

describe('TypingSession', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts idle with a referentially-stable snapshot', () => {
    const s = new TypingSession({ target: 'hi' });
    expect(s.getSnapshot().status).toBe('idle');
    expect(s.getSnapshot()).toBe(s.getSnapshot());
  });

  it('force-correct: a wrong key does not advance the cursor', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('x');
    const snap = s.getSnapshot();
    expect(snap.cursor).toBe(0);
    expect(snap.totalAttempts).toBe(1);
    expect(snap.correctChars).toBe(0);
    expect(snap.accuracy).toBeCloseTo(0, 5);
    expect(snap.lastKey?.correct).toBe(false);
  });

  it('advances the cursor and counts a correct key', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    const snap = s.getSnapshot();
    expect(snap.cursor).toBe(1);
    expect(snap.correctChars).toBe(1);
    expect(snap.status).toBe('running');
    expect(snap.lastKey?.correct).toBe(true);
  });

  it('starts the clock on first keypress and reports elapsed time', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    vi.advanceTimersByTime(1000);
    expect(s.getSnapshot().elapsedMs).toBeGreaterThanOrEqual(1000);
    expect(s.getSnapshot().status).toBe('running');
  });

  it('completes when the whole target is typed correctly', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    s.handleKey('b');
    const snap = s.getSnapshot();
    expect(snap.status).toBe('complete');
    expect(snap.cursor).toBe(2);
  });

  it('ignores input after completion', () => {
    const s = new TypingSession({ target: 'a' });
    s.handleKey('a');
    s.handleKey('a');
    expect(s.getSnapshot().totalAttempts).toBe(1);
  });

  it('notifies subscribers on state changes', () => {
    const s = new TypingSession({ target: 'a' });
    let calls = 0;
    const unsub = s.subscribe(() => calls++);
    s.handleKey('a');
    expect(calls).toBeGreaterThan(0);
    unsub();
    s.handleKey('a'); // ignored (complete) and unsubscribed anyway
  });

  it('stops its clock on dispose', () => {
    const s = new TypingSession({ target: 'ab' });
    s.handleKey('a');
    s.dispose();
    const before = s.getSnapshot().elapsedMs;
    vi.advanceTimersByTime(5000);
    expect(s.getSnapshot().elapsedMs).toBe(before); // no more ticking
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `pnpm test -- src/engine/TypingSession.test.ts`
Expected: FAIL — cannot resolve `./TypingSession`.

- [ ] **Step 4: Write the implementation**

```ts
// src/engine/TypingSession.ts
import { computeWPM, computeAccuracy } from './scoring';
import { recordAttempt, type KeyStatsMap } from './stats';
import type { SessionConfig, SessionSnapshot, SessionStatus, LastKey } from './types';

export class TypingSession {
  private readonly target: string;
  private readonly clockIntervalMs: number;
  private cursor = 0;
  private correctChars = 0;
  private totalAttempts = 0;
  private keyStats: KeyStatsMap = {};
  private status: SessionStatus = 'idle';
  private startTime: number | null = null;
  private elapsedMs = 0;
  private lastKey: LastKey | null = null;
  private seq = 0;
  private clockHandle: ReturnType<typeof setInterval> | null = null;
  private readonly listeners = new Set<() => void>();
  private cachedSnapshot: SessionSnapshot;

  constructor(config: SessionConfig) {
    this.target = config.target;
    this.clockIntervalMs = config.clockIntervalMs ?? 250;
    this.cachedSnapshot = this.buildSnapshot();
  }

  /** useSyncExternalStore integration. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SessionSnapshot => this.cachedSnapshot;

  /** Feed one normalized character to the session. */
  handleKey(char: string): void {
    if (this.status === 'complete') return;
    if (char.length !== 1) return;
    if (this.cursor >= this.target.length) return;

    this.startClockIfNeeded();
    const expected = this.target[this.cursor];
    const correct = char === expected;

    this.totalAttempts += 1;
    this.keyStats = recordAttempt(this.keyStats, expected, correct);
    this.lastKey = { char: expected, correct, seq: ++this.seq };

    if (correct) {
      this.correctChars += 1;
      this.cursor += 1;
      if (this.cursor >= this.target.length) {
        this.status = 'complete';
        this.stopClock();
      }
    }
    this.notify();
  }

  /** Release the clock timer and drop subscribers. Call on unmount. */
  dispose(): void {
    this.stopClock();
    this.listeners.clear();
  }

  private startClockIfNeeded(): void {
    if (this.startTime === null) {
      this.startTime = Date.now();
      this.status = 'running';
      this.clockHandle = setInterval(() => this.tick(), this.clockIntervalMs);
    }
  }

  private tick(): void {
    if (this.startTime !== null) {
      this.elapsedMs = Date.now() - this.startTime;
      this.notify();
    }
  }

  private stopClock(): void {
    if (this.startTime !== null) {
      this.elapsedMs = Date.now() - this.startTime;
    }
    if (this.clockHandle !== null) {
      clearInterval(this.clockHandle);
      this.clockHandle = null;
    }
  }

  private notify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  private buildSnapshot(): SessionSnapshot {
    return {
      target: this.target,
      cursor: this.cursor,
      correctChars: this.correctChars,
      totalAttempts: this.totalAttempts,
      keyStats: this.keyStats,
      elapsedMs: this.elapsedMs,
      wpm: computeWPM(this.correctChars, this.elapsedMs),
      accuracy: computeAccuracy(this.correctChars, this.totalAttempts),
      status: this.status,
      lastKey: this.lastKey,
    };
  }
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/engine/TypingSession.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 6: Confirm the engine has no React/DOM imports (purity gate)**

Run: `grep -rnE "import .* from 'react'|window\.|document\." src/engine || echo "engine is pure"`
Expected: prints `engine is pure` (no matches).

- [ ] **Step 7: Commit**

```bash
git add src/engine/types.ts src/engine/TypingSession.ts src/engine/TypingSession.test.ts
git commit -m "feat(engine): add TypingSession state machine (force-correct, snapshot store)"
```

---

### Task 5: React adapter — `useTypingSession`

**Files:**
- Create: `src/react/useTypingSession.ts`
- Test: `src/react/useTypingSession.test.tsx`

**Interfaces:**
- Consumes: `TypingSession` (Task 4), `SessionConfig`.
- Produces: `useTypingSession(config: SessionConfig): { session: TypingSession; snapshot: SessionSnapshot }`. Uses `useSyncExternalStore`. Creates a session per `config.target` and disposes on unmount/change.

- [ ] **Step 1: Write the failing test**

```tsx
// src/react/useTypingSession.test.tsx
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTypingSession } from './useTypingSession';

describe('useTypingSession', () => {
  it('returns an idle snapshot and a working session', () => {
    const { result } = renderHook(() => useTypingSession({ target: 'hi' }));
    expect(result.current.snapshot.status).toBe('idle');
    expect(result.current.snapshot.cursor).toBe(0);
    act(() => result.current.session.handleKey('h'));
    expect(result.current.snapshot.cursor).toBe(1);
    expect(result.current.snapshot.status).toBe('running');
  });

  it('disposes the session on unmount (no clock leak)', () => {
    const { result, unmount } = renderHook(() => useTypingSession({ target: 'hi' }));
    act(() => result.current.session.handleKey('h'));
    unmount();
    // After unmount, the session is disposed; feeding it is a safe no-op.
    expect(() => act(() => result.current.session.handleKey('i'))).not.toThrow();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/react/useTypingSession.test.tsx`
Expected: FAIL — cannot resolve `./useTypingSession`.

- [ ] **Step 3: Write the implementation**

```ts
// src/react/useTypingSession.ts
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { TypingSession } from '../engine/TypingSession';
import type { SessionConfig, SessionSnapshot } from '../engine/types';

export function useTypingSession(config: SessionConfig): {
  session: TypingSession;
  snapshot: SessionSnapshot;
} {
  // Recreate the session only when the target text changes.
  const session = useMemo(() => new TypingSession(config), [config.target]);
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  useEffect(() => () => session.dispose(), [session]);
  return { session, snapshot };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/react/useTypingSession.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/react/useTypingSession.ts src/react/useTypingSession.test.tsx
git commit -m "feat(react): add useTypingSession adapter (useSyncExternalStore)"
```

---

### Task 6: Keystroke capture — `useKeystrokeCapture`

**Files:**
- Create: `src/react/useKeystrokeCapture.ts`
- Test: `src/react/useKeystrokeCapture.test.tsx`

**Interfaces:**
- Consumes: nothing (pure browser-side).
- Produces: `eventToChar(e: KeyboardEvent): string | null` (pure, export-tested) and `useKeystrokeCapture(onChar: (char: string) => void, active: boolean): void`. The Practice screen (Task 8) feeds `onChar` into `session.handleKey`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/react/useKeystrokeCapture.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { act } from 'react'; // for dispatching
import { useKeystrokeCapture, eventToChar } from './useKeystrokeCapture';

describe('eventToChar', () => {
  it('returns the character for a printable key', () => {
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'a' }))).toBe('a');
    expect(eventToChar(new KeyboardEvent('keydown', { key: ' ' }))).toBe(' ');
  });
  it('returns null for non-printing or modifier keys', () => {
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'Shift' }))).toBeNull();
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'Enter' }))).toBeNull();
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'Backspace' }))).toBeNull();
  });
  it('returns null when ctrl/meta/alt are held (ignore shortcuts)', () => {
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true }))).toBeNull();
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'r', metaKey: true }))).toBeNull();
  });
});

describe('useKeystrokeCapture', () => {
  it('calls onChar for printable keydowns while active', () => {
    const onChar = vi.fn();
    renderHook(() => useKeystrokeCapture(onChar, true));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    });
    expect(onChar).toHaveBeenCalledWith('a');
  });

  it('does nothing when not active', () => {
    const onChar = vi.fn();
    renderHook(() => useKeystrokeCapture(onChar, false));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    });
    expect(onChar).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/react/useKeystrokeCapture.test.tsx`
Expected: FAIL — cannot resolve `./useKeystrokeCapture`.

- [ ] **Step 3: Write the implementation**

```ts
// src/react/useKeystrokeCapture.ts
import { useEffect } from 'react';

/** Normalize a KeyboardEvent to a single character, or null if it should be ignored.
 *  Pure function (no side effects) — exported for unit testing. */
export function eventToChar(e: KeyboardEvent): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.key.length !== 1) return null; // ignores Shift, Enter, Backspace, arrows, etc.
  return e.key;
}

/** Attach a window keydown listener that calls `onChar` with each printable character. */
export function useKeystrokeCapture(onChar: (char: string) => void, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => {
      const ch = eventToChar(e);
      if (ch !== null) {
        e.preventDefault();
        onChar(ch);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onChar, active]);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/react/useKeystrokeCapture.test.tsx`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/react/useKeystrokeCapture.ts src/react/useKeystrokeCapture.test.tsx
git commit -m "feat(react): add useKeystrokeCapture (window keydown -> normalized char)"
```

---

### Task 7: On-screen keyboard component

**Files:**
- Create: `src/components/keyboard-layout.ts`, `src/components/Keyboard.tsx`
- Test: `src/components/Keyboard.test.tsx`

**Interfaces:**
- Consumes: nothing from earlier tasks (standalone presentational component).
- Produces: `Keyboard` component with props `{ activeChar: string | null; lastKey: { char: string; correct: boolean; seq: number } | null }`. Each key is a `div.key` with `data-key` (lowercased label). The Practice screen (Task 8) passes the next expected char and the last keypress.

- [ ] **Step 1: Create the keyboard layout data**

```ts
// src/components/keyboard-layout.ts
export type Finger =
  | 'L-pinky' | 'L-ring' | 'L-middle' | 'L-index'
  | 'R-index' | 'R-middle' | 'R-ring' | 'R-pinky'
  | 'thumbs';

export interface KeyDef {
  label: string; // single character; ' ' for space
  finger: Finger;
}

// QWERTY layout, each key mapped to its touch-typing finger.
export const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { label: 'q', finger: 'L-pinky' }, { label: 'w', finger: 'L-ring' },
    { label: 'e', finger: 'L-middle' }, { label: 'r', finger: 'L-index' },
    { label: 't', finger: 'L-index' }, { label: 'y', finger: 'R-index' },
    { label: 'u', finger: 'R-index' }, { label: 'i', finger: 'R-middle' },
    { label: 'o', finger: 'R-ring' },  { label: 'p', finger: 'R-pinky' },
  ],
  [
    { label: 'a', finger: 'L-pinky' }, { label: 's', finger: 'L-ring' },
    { label: 'd', finger: 'L-middle' }, { label: 'f', finger: 'L-index' },
    { label: 'g', finger: 'L-index' }, { label: 'h', finger: 'R-index' },
    { label: 'j', finger: 'R-index' }, { label: 'k', finger: 'R-middle' },
    { label: 'l', finger: 'R-ring' },
  ],
  [
    { label: 'z', finger: 'L-pinky' }, { label: 'x', finger: 'L-ring' },
    { label: 'c', finger: 'L-middle' }, { label: 'v', finger: 'L-index' },
    { label: 'b', finger: 'L-index' }, { label: 'n', finger: 'R-index' },
    { label: 'm', finger: 'R-middle' },
  ],
  [
    { label: ' ', finger: 'thumbs' },
  ],
];
```

- [ ] **Step 2: Write the failing test**

```tsx
// src/components/Keyboard.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Keyboard } from './Keyboard';

describe('Keyboard', () => {
  it('renders the QWERTY keys', () => {
    render(<Keyboard activeChar={null} lastKey={null} />);
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('SPACE')).toBeInTheDocument();
  });

  it('marks the active key', () => {
    render(<Keyboard activeChar="a" lastKey={null} />);
    const a = screen.getByText('A').closest('.key');
    expect(a?.className).toContain('key-active');
  });

  it('flashes the last key as correct or incorrect', () => {
    const { rerender } = render(<Keyboard activeChar="a" lastKey={{ char: 'a', correct: true, seq: 1 }} />);
    expect(screen.getByText('A').closest('.key')?.className).toContain('key-correct');
    rerender(<Keyboard activeChar="a" lastKey={{ char: 'a', correct: false, seq: 2 }} />);
    expect(screen.getByText('A').closest('.key')?.className).toContain('key-error');
  });

  it('colors each key by its finger zone', () => {
    render(<Keyboard activeChar={null} lastKey={null} />);
    const a = screen.getByText('A').closest('.key');
    expect(a?.className).toContain('finger-L-pinky');
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `pnpm test -- src/components/Keyboard.test.tsx`
Expected: FAIL — cannot resolve `./Keyboard`.

- [ ] **Step 4: Write the implementation**

```tsx
// src/components/Keyboard.tsx
import { KEYBOARD_ROWS } from './keyboard-layout';
import type { LastKey } from '../engine/types';

interface KeyboardProps {
  activeChar: string | null;
  lastKey: LastKey | null;
}

export function Keyboard({ activeChar, lastKey }: KeyboardProps) {
  const active = activeChar ? activeChar.toLowerCase() : null;
  const flashChar = lastKey ? lastKey.char.toLowerCase() : null;

  return (
    <div className="keyboard" role="group" aria-label="On-screen keyboard">
      {KEYBOARD_ROWS.map((row, ri) => (
        <div className="keyboard-row" key={ri}>
          {row.map((k) => {
            const label = k.label.toLowerCase();
            const classes = ['key', `finger-${k.finger}`];
            if (label === ' ') classes.push('key-space');
            if (active !== null && label === active) classes.push('key-active');
            if (flashChar !== null && label === flashChar) {
              classes.push(lastKey!.correct ? 'key-correct' : 'key-error');
            }
            return (
              <div className={classes.join(' ')} key={label} data-key={label}>
                {label === ' ' ? 'SPACE' : k.label.toUpperCase()}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/components/Keyboard.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 6: Commit**

```bash
git add src/components/keyboard-layout.ts src/components/Keyboard.tsx src/components/Keyboard.test.tsx
git commit -m "feat(components): add on-screen keyboard with finger-zone coloring"
```

---

### Task 8: Practice screen — the end-to-end engine proof

**Files:**
- Create: `src/app/PracticeScreen.tsx`
- Modify: `src/app/App.tsx` (wire the `/practice` route)
- Test: `src/app/PracticeScreen.test.tsx`

**Interfaces:**
- Consumes: `useTypingSession` (Task 5), `useKeystrokeCapture` (Task 6), `Keyboard` (Task 7), `SessionSnapshot`.
- Produces: the `/practice` route — a HUD (live WPM, accuracy, progress), the prompt with cursor, the keyboard, and a completion summary. This is the Phase 1 acceptance screen.

- [ ] **Step 1: Write the failing test**

```tsx
// src/app/PracticeScreen.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PracticeScreen } from './PracticeScreen';

function renderScreen() {
  return render(
    <MemoryRouter>
      <PracticeScreen />
    </MemoryRouter>,
  );
}

describe('PracticeScreen', () => {
  it('shows the prompt and a 0 WPM / 100% HUD before typing', () => {
    renderScreen();
    expect(screen.getByText(/0 WPM/i)).toBeInTheDocument();
    expect(screen.getByText(/100%/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /on-screen keyboard/i })).toBeInTheDocument();
  });

  it('advances through the prompt as the learner types', () => {
    renderScreen();
    // The default target starts with 'the quick...'. Type 't'.
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 't' }));
    });
    // First char now done -> progress 1/N. Cursor moved; active key becomes 'h'.
    const h = screen.getByText('H').closest('.key');
    expect(h?.className).toContain('key-active');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/app/PracticeScreen.test.tsx`
Expected: FAIL — cannot resolve `./PracticeScreen`.

- [ ] **Step 3: Write the implementation**

```tsx
// src/app/PracticeScreen.tsx
import { useCallback } from 'react';
import { useTypingSession } from '../react/useTypingSession';
import { useKeystrokeCapture } from '../react/useKeystrokeCapture';
import { Keyboard } from '../components/Keyboard';

const TARGET = 'the quick brown fox jumps over the lazy dog';

export function PracticeScreen() {
  const { session, snapshot } = useTypingSession({ target: TARGET });
  const activeChar = snapshot.status === 'complete' ? null : TARGET[snapshot.cursor] ?? null;
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  return (
    <main className="practice">
      <header className="hud">
        <span className="hud-stat">{Math.round(snapshot.wpm)} WPM</span>
        <span className="hud-stat">{Math.round(snapshot.accuracy * 100)}%</span>
        <span className="hud-stat">{snapshot.cursor}/{snapshot.target.length}</span>
      </header>

      <p className="prompt" aria-live="polite">
        {snapshot.target.split('').map((ch, i) => {
          const classes = ['char'];
          if (i < snapshot.cursor) classes.push('char-done');
          else if (i === snapshot.cursor && snapshot.status !== 'complete') classes.push('char-current');
          return <span className={classes.join(' ')} key={i}>{ch === ' ' ? ' ' : ch}</span>;
        })}
      </p>

      <Keyboard activeChar={activeChar} lastKey={snapshot.lastKey} />

      {snapshot.status === 'complete' && (
        <p className="done" role="status">
          Done! {Math.round(snapshot.wpm)} WPM · {Math.round(snapshot.accuracy * 100)}% accuracy
        </p>
      )}
    </main>
  );
}
```

- [ ] **Step 4: Wire the route in `src/app/App.tsx`**

Replace the placeholder `/practice` route element and add the import:

```tsx
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { PracticeScreen } from './PracticeScreen';

function Home() {
  return (
    <main className="home">
      <img src="/keybo-logo.svg" alt="Keybo the typing robot" width={120} />
      <h1>Keybo</h1>
      <Link className="btn" to="/practice">Start practice</Link>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/practice" element={<PracticeScreen />} />
      </Routes>
    </BrowserRouter>
  );
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/app/PracticeScreen.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add src/app/PracticeScreen.tsx src/app/PracticeScreen.test.tsx src/app/App.tsx
git commit -m "feat(app): add practice screen proving the engine end-to-end"
```

---

### Task 9: Accessibility scaffolding — reduced-motion setting

**Files:**
- Create: `src/a11y/useSettings.ts`
- Test: `src/a11y/useSettings.test.tsx`
- Modify: `src/app/App.tsx` (mount the setting so the root class toggles)

**Interfaces:**
- Consumes: nothing.
- Produces: `useSettings()` → `{ settings: { reducedMotion: boolean }; toggleReducedMotion: () => void }`. Persists to `localStorage` under `keybo:settings`, initializes from storage or the `prefers-reduced-motion` media query, and toggles a `reduced-motion` class on `<html>` (styled in Task 1's `index.css`). High-contrast/colorblind/large-text arrive in Phase 6.

- [ ] **Step 1: Write the failing test**

```tsx
// src/a11y/useSettings.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSettings } from './useSettings';

describe('useSettings', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
  });

  it('defaults reduced motion off and toggles it on', () => {
    const { result } = renderHook(() => useSettings());
    expect(result.current.settings.reducedMotion).toBe(false);
    act(() => result.current.toggleReducedMotion());
    expect(result.current.settings.reducedMotion).toBe(true);
    expect(document.documentElement.className).toContain('reduced-motion');
  });

  it('persists to localStorage', () => {
    const { result } = renderHook(() => useSettings());
    act(() => result.current.toggleReducedMotion());
    const stored = JSON.parse(localStorage.getItem('keybo:settings') ?? '{}');
    expect(stored.reducedMotion).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/a11y/useSettings.test.tsx`
Expected: FAIL — cannot resolve `./useSettings`.

- [ ] **Step 3: Write the implementation**

```ts
// src/a11y/useSettings.ts
import { useEffect, useState } from 'react';

export interface A11ySettings {
  reducedMotion: boolean;
}

const STORAGE_KEY = 'keybo:settings';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function load(): A11ySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { reducedMotion: false, ...JSON.parse(raw) };
  } catch {
    /* ignore corrupt storage */
  }
  return { reducedMotion: prefersReducedMotion() };
}

export function useSettings() {
  const [settings, setSettings] = useState<A11ySettings>(load);

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage may be unavailable */
    }
  }, [settings]);

  const toggleReducedMotion = () =>
    setSettings((s) => ({ ...s, reducedMotion: !s.reducedMotion }));

  return { settings, toggleReducedMotion };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/a11y/useSettings.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Mount the setting in `src/app/App.tsx` and add a toggle on Home**

```tsx
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { PracticeScreen } from './PracticeScreen';
import { useSettings } from '../a11y/useSettings';

function Home() {
  const { settings, toggleReducedMotion } = useSettings();
  return (
    <main className="home">
      <img src="/keybo-logo.svg" alt="Keybo the typing robot" width={120} />
      <h1>Keybo</h1>
      <Link className="btn" to="/practice">Start practice</Link>
      <label className="toggle">
        <input
          type="checkbox"
          checked={settings.reducedMotion}
          onChange={toggleReducedMotion}
        />
        Reduced motion
      </label>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/practice" element={<PracticeScreen />} />
      </Routes>
    </BrowserRouter>
  );
}
```

Add a small style for the toggle to `src/index.css` (append):

```css
.toggle { display: inline-flex; align-items: center; gap: 6px; color: var(--slate); font-size: 13px; }
```

- [ ] **Step 6: Run the full suite**

Run: `pnpm test`
Expected: ALL tests PASS (engine scoring 5, stats 4, TypingSession 8, useTypingSession 2, useKeystrokeCapture 5, Keyboard 4, PracticeScreen 2, useSettings 2).

- [ ] **Step 7: Commit**

```bash
git add src/a11y/useSettings.ts src/a11y/useSettings.test.tsx src/app/App.tsx src/index.css
git commit -m "feat(a11y): add reduced-motion setting (localStorage + root class)"
```

---

### Task 10: Manual end-to-end verification and security scan

**Files:** none (verification + policy only)

- [ ] **Step 1: Build the production bundle (type-check + build)**

Run: `pnpm run build`
Expected: completes with no TypeScript errors and emits `dist/`.

- [ ] **Step 2: Manual end-to-end check**

Run: `pnpm run preview` (or `pnpm run dev`) and open the URL.
Expected, clicking through:
1. Home shows the Keybo logo and "Start practice" button.
2. `/practice` shows the prompt with the first character underlined, the keyboard with the `t` key highlighted (active), and a `0 WPM / 100%` HUD.
3. Typing the prompt correctly advances the cursor, flashes keys green, and updates WPM/accuracy live; typing a wrong key flashes red and does NOT advance.
4. Finishing the prompt shows the "Done!" summary.
5. Toggling "Reduced motion" on Home removes the key-pulse animation.

- [ ] **Step 3: Security scan (project policy — CLAUDE.md)**

Run the Snyk code scan on the new first-party code. Via the Snyk MCP tool: `snyk_code_scan` with `path` = `/home/aligorithm/projekt/keybo/src`. Fix any reported issues in the source, then re-run until clean. Re-run `pnpm test` and `pnpm run build` after any fix.

- [ ] **Step 4: Commit any security fixes**

```bash
git add -A
git commit -m "fix: address snyk code-scan findings (if any)"
```

---

## Self-Review

**Spec coverage** (against the Phase 1 row of the roadmap):
- *engine (TypingSession, scoring, stats, events)* → Tasks 2, 3, 4. (Discrete one-shot *events* are intentionally deferred to Phase 3; Phase 1 uses snapshot state, which the roadmap's "event flow" describes at the conceptual level. Documented as a Phase 1 decision.)
- *React adapters (`useSyncExternalStore`)* → Tasks 5, 6.
- *routing* → Tasks 1, 8.
- *theme tokens* → Task 1.
- *on-screen keyboard with finger guidance* → Task 7.
- *minimal "type this text" screen proving the engine end-to-end* → Task 8.
- *a11y scaffolding* → Task 9.
- *engine unit-test suite as correctness gate* → Tasks 2–4, plus the purity check in Task 4 Step 6.

**Placeholder scan:** none — every code step contains full, runnable code; every run step has an exact command and expected result.

**Type consistency:** `SessionSnapshot` fields (`target`, `cursor`, `correctChars`, `totalAttempts`, `keyStats`, `elapsedMs`, `wpm`, `accuracy`, `status`, `lastKey`) and `LastKey` (`char`, `correct`, `seq`) are used identically across `types.ts`, `TypingSession`, `useTypingSession`, `Keyboard`, and `PracticeScreen`. `handleKey(char: string)`, `subscribe`, `getSnapshot`, `dispose` match across the engine and adapters.

## Verification

Phase 1 is done when:
- `pnpm test` is green across the whole suite (the engine tests are the primary correctness gate).
- `pnpm run build` succeeds with no type errors.
- The manual end-to-end checklist (Task 10 Step 2) passes in the browser.
- `snyk_code_scan` on `src/` is clean.
