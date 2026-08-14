# Keybo Phase 3 — Core Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `Game` contract/registry, a shared game HUD, synthesized audio, persisted points, the games hub, and the first three games — finger drills, word rain, speed race — all built on the Phase 1 engine and Phase 2 progress layer.

**Architecture:** Games compose `useTypingSession`/`useKeystrokeCapture` directly (each owns its session lifecycle, like `TypingExercise`); the registry holds metadata + unlock rules only. Audio is a guarded Web-Audio singleton with a pure tone table. Points are a new `Progress` field via the existing pure-transform pattern. Per-item remount (`key`) is the established reset mechanism (see `LessonRoute`).

**Tech Stack:** React 19, TypeScript 7 (strict), Vite 8, Vitest 4, React Router 7, pnpm (latest-stable). All Phase 1–2 code on `main` reused as-is.

## Global Constraints

- **Reuse the engine:** `useTypingSession`, `useKeystrokeCapture`, `Keyboard`, `FingerHint`, `useProgress`, `useSettings` exist and pass tests — build on them; do not re-implement typing/scoring.
- **Engine purity still holds:** no changes to `src/engine/**` in this phase.
- **Design tokens only:** colors via CSS variables (`var(--brand)` etc.); no hard-coded hex in components.
- **Physical-keyboard only**; input via `keydown`.
- **Package manager: pnpm**, latest-stable. English. Conventional Commits. TDD per task.
- **Unlock rules (locked):** finger drills always open; word rain unlocks after lesson `home`; speed race after lesson `top`. Completion-based (no skill thresholds).
- **Points (locked):** finger drills 5 per first-try target + 2 × best first-try streak; word rain 10 per word; speed race 25 finish + 75 win. Points land once, at round end, via `useProgress().addPoints`.
- **Balance quality attributes** (security/a11y/reliability/accuracy/maintainability): reduced-motion degrades continuous animation to discrete steps; never color-alone for state; keep game loops simple and testable.
- **Security (project policy):** `snyk_code_scan` on `src/` after implementation; fix and rescan until clean. Confirm with the user before any Snyk tool; NEVER `snyk_send_feedback`.

**Interfaces reused (verified on `main` @ 159a85c):**
- `useTypingSession({ target }): { session, snapshot }`; snapshot: `target, cursor, correctChars, totalAttempts, keyStats, elapsedMs, wpm, accuracy, status, lastKey`
- `useKeystrokeCapture(onChar, active)`; `<Keyboard activeChar lastKey />`; `<FingerHint char />`; `fingerNameForChar`
- `useProgress(): { progress, onboard, finishLesson, addKeyStats, saveBaseline }`; `progress: { onboarded, completedLessonIds, keyStats, baseline }`
- `useSettings(): { settings: { reducedMotion, muted }, toggleReducedMotion, toggleMuted }` (muted added in Task 2)
- `LESSONS`, `getLesson` from `src/curriculum/lessons`

**Phase-3 simplifications (tracked as follow-ups, don't expand here):**
- Word rain shows ONE falling word at a time (queue, not a field of words).
- Finger-drill prompts are letters only (digits/symbols aren't on the rendered keyboard).

---

## File Structure

```
src/
├── storage/progress.ts          # MODIFY: + points field, isProgressLike check, addPoints
├── app/progress-context.tsx     # MODIFY: + addPoints action
├── a11y/useSettings.ts          # MODIFY: + muted + toggleMuted, sfx sync
├── audio/sfx.ts                 # NEW: guarded Web-Audio singleton + tone table
├── audio/sfx.test.ts
├── games/
│   ├── types.ts                 # NEW: GameTheme, GameMeta
│   ├── registry.ts              # NEW: GAME_META, getGameMeta, isGameUnlocked, RAIN_WORDS? (no—per game)
│   ├── registry.test.ts
│   ├── shared/GameHud.tsx       # NEW + test
│   ├── finger-drills/FingerDrillsGame.tsx  (+ .test.tsx)
│   ├── word-rain/WordRainGame.tsx          (+ .test.tsx)
│   └── speed-race/SpeedRaceGame.tsx        (+ .test.tsx)
├── app/GamesScreen.tsx          # NEW: hub (+ .test.tsx)
├── app/LessonsScreen.tsx        # MODIFY: link to /games
└── app/App.tsx                  # MODIFY: /games, /game/:id routes + GameRoute
```

---

### Task 1: Points in progress

**Files:**
- Modify: `src/storage/progress.ts`, `src/app/progress-context.tsx`
- Test: `src/storage/progress.test.ts`, `src/app/progress-context.test.tsx` (append cases)

**Interfaces:**
- Produces: `Progress.points: number`; transform `addPoints(p: Progress, n: number): Progress`; context action `addPoints(n: number): void`. Consumed by all three games and the hub.

- [ ] **Step 1: Write failing tests (append)**

```ts
// append to src/storage/progress.test.ts
import { addPoints } from './progress';

describe('addPoints', () => {
  it('accumulates points', () => {
    let p = emptyProgress();
    p = addPoints(p, 25);
    p = addPoints(p, 100);
    expect(p.points).toBe(125);
  });
  it('rejects non-positive amounts without changing state', () => {
    const p = addPoints(emptyProgress(), 10);
    expect(addPoints(p, 0)).toBe(p);
    expect(addPoints(p, -5)).toBe(p);
  });
});
```

Also append to the existing shape-validation describe (or a new one):

```ts
it('falls back to empty when points has the wrong type', () => {
  localStorage.setItem('keybo:progress', JSON.stringify({ points: 'lots' }));
  expect(loadProgress().points).toBe(0);
});
it('emptyProgress includes points: 0', () => {
  expect(emptyProgress().points).toBe(0);
});
```

```tsx
// append to src/app/progress-context.test.tsx
it('addPoints persists points', () => {
  const { result } = renderHook(() => useProgress(), { wrapper: ProgressProvider });
  act(() => result.current.addPoints(75));
  expect(result.current.progress.points).toBe(75);
  act(() => result.current.addPoints(25));
  expect(result.current.progress.points).toBe(100);
});
```

- [ ] **Step 2: Run** `pnpm test -- src/storage/progress.test.ts src/app/progress-context.test.tsx`
Expected: FAIL (`addPoints` not exported; `points` missing).

- [ ] **Step 3: Implement.** In `src/storage/progress.ts`:
  - `Progress`: add `points: number;`
  - `emptyProgress()`: add `points: 0`
  - `isProgressLike`: add `const pointsOk = p.points === undefined || typeof p.points === 'number';` and include in the return
  - append:

```ts
export function addPoints(p: Progress, n: number): Progress {
  if (!Number.isFinite(n) || n <= 0) return p;
  return { ...p, points: p.points + Math.round(n) };
}
```

  In `src/app/progress-context.tsx`: import `addPoints`; add `addPoints: (n: number) => void;` to the interface and `addPoints: (n) => setProgress((p) => addPointsFn(p, n)),` to the value (import as `addPointsFn` to avoid the name collision with the interface member).

- [ ] **Step 4: Run the same command.** Expected: PASS (existing + 5 new).
- [ ] **Step 5: Commit**

```bash
git add src/storage/progress.ts src/storage/progress.test.ts src/app/progress-context.tsx src/app/progress-context.test.tsx
git commit -m "feat(storage): add persisted points with shape validation"
```

---

### Task 2: Audio manager + mute setting

**Files:**
- Create: `src/audio/sfx.ts`
- Test: `src/audio/sfx.test.ts`
- Modify: `src/a11y/useSettings.ts` (add `muted` + `toggleMuted`, sync to sfx)

**Interfaces:**
- Produces: `type Sfx = 'key' | 'correct' | 'error' | 'celebrate'`; singleton `sfx: { muted: boolean; play(name: Sfx): void }` — safe no-op when Web Audio is unavailable (jsdom). `useSettings` gains `muted` + `toggleMuted` (persisted, synced into `sfx.muted`).

- [ ] **Step 1: Write the failing tests**

```ts
// src/audio/sfx.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { sfx } from './sfx';

describe('sfx', () => {
  beforeEach(() => { sfx.muted = false; });

  it('is a safe no-op when Web Audio is unavailable (jsdom)', () => {
    expect(() => { sfx.play('key'); sfx.play('correct'); sfx.play('error'); sfx.play('celebrate'); }).not.toThrow();
  });

  it('respects the muted flag', () => {
    sfx.muted = true;
    expect(() => sfx.play('key')).not.toThrow();
    sfx.muted = false;
    expect(() => sfx.play('key')).not.toThrow();
  });
});
```

```tsx
// append to a new src/a11y/useSettings.test.tsx? — useSettings.test.tsx EXISTS; append:
it('defaults muted off and toggles + persists it', () => {
  const { result } = renderHook(() => useSettings());
  expect(result.current.settings.muted).toBe(false);
  act(() => result.current.toggleMuted());
  expect(result.current.settings.muted).toBe(true);
  const stored = JSON.parse(localStorage.getItem('keybo:settings') ?? '{}');
  expect(stored.muted).toBe(true);
});
```

- [ ] **Step 2: Run** `pnpm test -- src/audio/sfx.test.ts src/a11y/useSettings.test.tsx`
Expected: sfx test FAIL (module missing); settings test FAIL (`toggleMuted` not a function).

- [ ] **Step 3: Implement `src/audio/sfx.ts`**

```ts
// src/audio/sfx.ts
export type Sfx = 'key' | 'correct' | 'error' | 'celebrate';

interface ToneSpec {
  freq: number;
  slideTo?: number;
  durationMs: number;
  type: 'sine' | 'square';
  gain: number;
}

/** Pure parameter table — swappable for sampled SFX later. */
const TONES: Record<Sfx, ToneSpec> = {
  key: { freq: 600, durationMs: 25, type: 'sine', gain: 0.03 },
  correct: { freq: 520, slideTo: 780, durationMs: 90, type: 'sine', gain: 0.06 },
  error: { freq: 220, slideTo: 160, durationMs: 140, type: 'square', gain: 0.05 },
  celebrate: { freq: 440, slideTo: 880, durationMs: 420, type: 'sine', gain: 0.08 },
};

class SfxEngine {
  muted = false;
  private ctx: AudioContext | null = null;

  play(name: Sfx): void {
    if (this.muted) return;
    const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (typeof Ctor !== 'function') return; // jsdom / unsupported: silent no-op
    try {
      this.ctx ??= new Ctor();
      const t = TONES[name];
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = t.type;
      osc.frequency.setValueAtTime(t.freq, now);
      if (t.slideTo) osc.frequency.exponentialRampToValueAtTime(t.slideTo, now + t.durationMs / 1000);
      gain.gain.setValueAtTime(t.gain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t.durationMs / 1000);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + t.durationMs / 1000);
    } catch {
      /* audio unavailable — silent no-op */
    }
  }
}

export const sfx = new SfxEngine();
```

- [ ] **Step 4: Modify `src/a11y/useSettings.ts`**
  - `A11ySettings` gains `muted: boolean`.
  - import `sfx` from `../audio/sfx`.
  - `load()` returns `{ reducedMotion: prefersReducedMotion(), muted: false, ...parsed }` (both defaults inside the spread base).
  - In the persist effect, also sync: `sfx.muted = settings.muted;`
  - add `const toggleMuted = () => setSettings((s) => ({ ...s, muted: !s.muted }));` and return it.

- [ ] **Step 5: Run the same command** → PASS. Then full `pnpm test` (no regressions; TypingExercise untouched this task).
- [ ] **Step 6: Commit**

```bash
git add src/audio/sfx.ts src/audio/sfx.test.ts src/a11y/useSettings.ts src/a11y/useSettings.test.tsx
git commit -m "feat(audio): add guarded Web-Audio sfx singleton and mute setting"
```

---

### Task 3: Game contract metadata + registry + unlock rules

**Files:**
- Create: `src/games/types.ts`, `src/games/registry.ts`
- Test: `src/games/registry.test.ts`

**Interfaces:**
- Produces: `GameTheme`, `GameMeta { id, name, theme, accent, unlocksAfterLesson }`, `GAME_META: GameMeta[]`, `getGameMeta(id)`, `isGameUnlocked(id, completedLessonIds)`. Consumed by hub (Task 5) and routing (Task 9). Components attach later — the registry is metadata-only by design.

- [ ] **Step 1: Write the failing test**

```ts
// src/games/registry.test.ts
import { describe, it, expect } from 'vitest';
import { GAME_META, getGameMeta, isGameUnlocked } from './registry';

describe('game registry', () => {
  it('has the three core games with unique ids', () => {
    expect(GAME_META.map((g) => g.id)).toEqual(['finger-drills', 'word-rain', 'speed-race']);
    expect(new Set(GAME_META.map((g) => g.id)).size).toBe(3);
  });
  it('finger drills are always unlocked', () => {
    expect(isGameUnlocked('finger-drills', [])).toBe(true);
  });
  it('word rain unlocks after home; speed race after top', () => {
    expect(isGameUnlocked('word-rain', [])).toBe(false);
    expect(isGameUnlocked('word-rain', ['home'])).toBe(true);
    expect(isGameUnlocked('speed-race', ['home'])).toBe(false);
    expect(isGameUnlocked('speed-race', ['home', 'top'])).toBe(true);
  });
  it('unknown ids are not unlockable', () => {
    expect(isGameUnlocked('nope', ['home', 'top'])).toBe(false);
    expect(getGameMeta('nope')).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run** `pnpm test -- src/games/registry.test.ts` → FAIL (no module).
- [ ] **Step 3: Implement**

```ts
// src/games/types.ts
export type GameTheme = 'tutorial' | 'playful' | 'racing';

export interface GameMeta {
  id: string;
  name: string;
  theme: GameTheme;
  /** CSS-variable accent from the design tokens, e.g. 'var(--brand)'. */
  accent: string;
  /** Lesson id whose completion unlocks this game; null = always unlocked. */
  unlocksAfterLesson: string | null;
}
```

```ts
// src/games/registry.ts
import type { GameMeta } from './types';

export const GAME_META: GameMeta[] = [
  { id: 'finger-drills', name: 'Finger drills', theme: 'tutorial', accent: 'var(--brand)', unlocksAfterLesson: null },
  { id: 'word-rain', name: 'Word rain', theme: 'playful', accent: 'var(--streak)', unlocksAfterLesson: 'home' },
  { id: 'speed-race', name: 'Speed race', theme: 'racing', accent: 'var(--robot)', unlocksAfterLesson: 'top' },
];

export function getGameMeta(id: string): GameMeta | undefined {
  return GAME_META.find((g) => g.id === id);
}

export function isGameUnlocked(id: string, completedLessonIds: string[]): boolean {
  const meta = getGameMeta(id);
  if (!meta) return false;
  return meta.unlocksAfterLesson === null || completedLessonIds.includes(meta.unlocksAfterLesson);
}
```

- [ ] **Step 4: Run** → PASS (4 tests). Full `pnpm test` green.
- [ ] **Step 5: Commit**

```bash
git add src/games/types.ts src/games/registry.ts src/games/registry.test.ts
git commit -m "feat(games): add game registry metadata and unlock rules"
```

---

### Task 4: Shared GameHud

**Files:**
- Create: `src/games/shared/GameHud.tsx`
- Test: `src/games/shared/GameHud.test.tsx`

**Interfaces:**
- Produces: `<GameHud title stat points onExit />` — `stat` is a plain string slot (score, timer, etc.). Consumed by all three games.

- [ ] **Step 1: Write the failing test**

```tsx
// src/games/shared/GameHud.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GameHud } from './GameHud';

describe('GameHud', () => {
  it('renders title, stat, and points with icon+label (not color alone)', () => {
    render(<GameHud title="Word rain" stat="7 words" points={120} onExit={() => {}} />);
    expect(screen.getByText('Word rain')).toBeInTheDocument();
    expect(screen.getByText('7 words')).toBeInTheDocument();
    expect(screen.getByText(/120/)).toBeInTheDocument();
    expect(screen.getByText(/points/i)).toBeInTheDocument();
  });
  it('calls onExit when Exit is clicked', () => {
    const onExit = vi.fn();
    render(<GameHud title="t" stat="s" points={0} onExit={onExit} />);
    fireEvent.click(screen.getByRole('button', { name: /exit/i }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run** → FAIL (no module).
- [ ] **Step 3: Implement**

```tsx
// src/games/shared/GameHud.tsx
interface GameHudProps {
  title: string;
  stat: string;
  points: number;
  onExit: () => void;
}

export function GameHud({ title, stat, points, onExit }: GameHudProps) {
  return (
    <header className="game-hud">
      <button className="btn-link" onClick={onExit}>Exit</button>
      <span className="game-hud-title">{title}</span>
      <span className="game-hud-stat">{stat}</span>
      <span className="game-hud-points">★ {points} points</span>
    </header>
  );
}
```

- [ ] **Step 4: Append CSS to `src/index.css`**

```css
.game-hud { display: flex; align-items: center; gap: 16px; margin-bottom: 8px; }
.game-hud-title { font-weight: 600; }
.game-hud-points { margin-left: auto; color: var(--streak); font-variant-numeric: tabular-nums; font-weight: 600; }
```

- [ ] **Step 5: Run** → PASS (2). Full suite green. Commit:

```bash
git add src/games/shared/GameHud.tsx src/games/shared/GameHud.test.tsx src/index.css
git commit -m "feat(games): add shared GameHud"
```

---

### Task 5: Games hub screen + lessons link

**Files:**
- Create: `src/app/GamesScreen.tsx`
- Test: `src/app/GamesScreen.test.tsx`
- Modify: `src/app/LessonsScreen.tsx` (add "Games" link), `src/app/App.tsx` (add `/games` route)

**Interfaces:**
- Consumes: `GAME_META`, `isGameUnlocked` (Task 3); `useProgress`; `useSettings` (mute toggle).
- Produces: `/games` — cards with name + locked/unlocked status (icon+text), total points, mute toggle, per-game link to `/game/:id` when unlocked.

- [ ] **Step 1: Write the failing test**

```tsx
// src/app/GamesScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from './progress-context';
import { GamesScreen } from './GamesScreen';

function renderWith(progressJson: string) {
  localStorage.setItem('keybo:progress', progressJson);
  return render(
    <MemoryRouter>
      <ProgressProvider><GamesScreen /></ProgressProvider>
    </MemoryRouter>,
  );
}

const EMPTY = JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null, points: 0 });

describe('GamesScreen', () => {
  beforeEach(() => localStorage.clear());

  it('shows total points', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null, points: 240 }));
    expect(screen.getByText(/240/)).toBeInTheDocument();
  });

  it('locks word rain and speed race before the curriculum gates them', () => {
    renderWith(EMPTY);
    expect(screen.getByText(/Finger drills/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Locked/i).length).toBe(2);
    expect(screen.getByRole('link', { name: /Finger drills/i })).toBeInTheDocument();
  });

  it('unlocks word rain after home', () => {
    renderWith(JSON.stringify({ onboarded: true, completedLessonIds: ['home'], keyStats: {}, baseline: null, points: 0 }));
    expect(screen.getAllByText(/Locked/i).length).toBe(1); // only speed race
  });
});
```

- [ ] **Step 2: Run** `pnpm test -- src/app/GamesScreen.test.tsx` → FAIL.
- [ ] **Step 3: Implement**

```tsx
// src/app/GamesScreen.tsx
import { Link } from 'react-router-dom';
import { GAME_META, isGameUnlocked } from '../games/registry';
import { useProgress } from './progress-context';
import { useSettings } from '../a11y/useSettings';

export function GamesScreen() {
  const { progress } = useProgress();
  const { settings, toggleMuted } = useSettings();

  return (
    <main className="practice">
      <h1>Games</h1>
      <p className="muted">★ {progress.points} points</p>
      <ul className="lesson-list">
        {GAME_META.map((game) => {
          const unlocked = isGameUnlocked(game.id, progress.completedLessonIds);
          return (
            <li key={game.id} className={`lesson-item ${unlocked ? 'unlocked' : 'locked'}`}>
              {unlocked ? (
                <Link className="lesson-btn" to={`/game/${game.id}`} style={{ borderColor: game.accent }}>
                  <span>{game.name}</span>
                  <span className="lesson-status">Play</span>
                </Link>
              ) : (
                <div className="lesson-btn" aria-disabled="true">
                  <span>{game.name}</span>
                  <span className="lesson-status">🔒 Locked</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p><Link className="btn-link" to="/lessons">Back to lessons</Link></p>
      <label className="toggle">
        <input type="checkbox" checked={settings.muted} onChange={toggleMuted} />
        Mute sounds
      </label>
    </main>
  );
}
```

- [ ] **Step 4: Wire.** In `src/app/LessonsScreen.tsx` add under the free-play link: `<p><Link className="btn-link" to="/games">Games</Link></p>`. In `src/app/App.tsx` import `GamesScreen` and add `<Route path="/games" element={<GamesScreen />} />`.
- [ ] **Step 5: Run the GamesScreen test + `src/app/LessonsScreen.test.tsx` + `src/app/App.test.tsx`** → PASS; full suite green.
- [ ] **Step 6: Commit**

```bash
git add src/app/GamesScreen.tsx src/app/GamesScreen.test.tsx src/app/LessonsScreen.tsx src/app/App.tsx
git commit -m "feat(app): add games hub with points, locks, and mute toggle"
```

---

### Task 6: Finger drills game

**Files:**
- Create: `src/games/finger-drills/FingerDrillsGame.tsx`
- Test: `src/games/finger-drills/FingerDrillsGame.test.tsx`

**Interfaces:**
- Consumes: `useTypingSession`, `useKeystrokeCapture`, `Keyboard`, `FingerHint`, `KEYBOARD_ROWS`, `useProgress`, `sfx`, `GameHud`.
- Produces: `randomTargets(n: string[]): string[]` (exported for tests) and `FingerDrillsGame({ targets? }: { targets?: string[] })` — defaults to 20 random letters. Round: 5 points per first-try target + 2 × best first-try streak, added once at round end.

**Mechanics:** one `Target` sub-component per prompt (remount via `key={index}`), which owns its own session; wrong key = engine force-correct + error sfx + streak reset; correct = advance. HUD stat = `target i/N · streak s`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/games/finger-drills/FingerDrillsGame.test.tsx
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { FingerDrillsGame, randomTargets } from './FingerDrillsGame';

function typeKeys(keys: string[]) {
  for (const k of keys) {
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: k })));
  }
}

function renderGame(targets: string[]) {
  return render(
    <MemoryRouter>
      <ProgressProvider><FingerDrillsGame targets={targets} /></ProgressProvider>
    </MemoryRouter>,
  );
}

describe('randomTargets', () => {
  it('draws from the provided pool with the requested count', () => {
    const targets = randomTargets(['a', 's']);
    expect(targets).toHaveLength(20);
    expect(targets.every((t) => t === 'a' || t === 's')).toBe(true);
  });
});

describe('FingerDrillsGame', () => {
  beforeEach(() => localStorage.clear());

  it('advances through targets and awards first-try points at round end', () => {
    renderGame(['a', 's']);
    expect(screen.getByText(/1 \/ 2/)).toBeInTheDocument();
    typeKeys(['a']);
    expect(screen.getByText(/2 \/ 2/)).toBeInTheDocument();
    typeKeys(['s']);
    expect(screen.getByText(/Round complete/i)).toBeInTheDocument();
    // both first-try: 5 + 5 points + streak bonus 2 * 2 = 14
    expect(screen.getByText(/14 points/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(14);
  });

  it('resets streak on a wrong key and awards fewer points', () => {
    renderGame(['a', 's']);
    typeKeys(['x', 'a']); // wrong then right on target 1
    typeKeys(['s']);
    expect(screen.getByText(/Round complete/i)).toBeInTheDocument();
    // first-try = 1 target (5) + best streak 1 (2) = 7
    expect(screen.getByText(/7 points/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run** → FAIL (no module).
- [ ] **Step 3: Implement**

```tsx
// src/games/finger-drills/FingerDrillsGame.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTypingSession } from '../../react/useTypingSession';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { Keyboard } from '../../components/Keyboard';
import { FingerHint } from '../../components/FingerHint';
import { KEYBOARD_ROWS } from '../../components/keyboard-layout';
import { useProgress } from '../../app/progress-context';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';

const LETTERS = KEYBOARD_ROWS.flat().map((k) => k.label).filter((l) => l !== ' ');
const ROUND_LENGTH = 20;

export function randomTargets(pool: string[] = LETTERS, n: number = ROUND_LENGTH): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(pool[Math.floor(Math.random() * pool.length)]);
  return out;
}

export function FingerDrillsGame({ targets = undefined }: { targets?: string[] }) {
  const prompts = targets ?? randomTargets();
  const navigate = useNavigate();
  const { addPoints } = useProgress();

  const [index, setIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [firstTry, setFirstTry] = useState(0);
  const [roundOver, setRoundOver] = useState(false);
  const [points, setPoints] = useState(0);

  function handleTargetDone(attempts: number) {
    if (attempts === 1) {
      setFirstTry((f) => f + 1);
      setStreak((s) => {
        const next = s + 1;
        setBest((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
    }
    if (index + 1 < prompts.length) {
      setIndex((i) => i + 1);
    } else {
      // compute from latest values via the callback state above is racy; recompute here:
      const firstTryCount = firstTry + (attempts === 1 ? 1 : 0);
      const bestStreak = Math.max(best, attempts === 1 ? streak + 1 : 0);
      const total = 5 * firstTryCount + 2 * bestStreak;
      setPoints(total);
      addPoints(total);
      sfx.play('celebrate');
      setRoundOver(true);
    }
  }

  if (roundOver) {
    return (
      <main className="practice">
        <GameHud title="Finger drills" stat={`Done`} points={points} onExit={() => navigate('/games')} />
        <section className="summary" role="status">
          <h2 className="done">Round complete!</h2>
          <p className="muted">{firstTry} of {prompts.length} first try · best streak {best}</p>
          <p className="done">{points} points</p>
          <button className="btn" onClick={() => navigate('/games')}>Back to games</button>
        </section>
      </main>
    );
  }

  return (
    <main className="practice">
      <GameHud
        title="Finger drills"
        stat={`${index + 1} / ${prompts.length} · streak ${streak}`}
        points={0}
        onExit={() => navigate('/games')}
      />
      <Target key={index} char={prompts[index]} onDone={handleTargetDone} />
    </main>
  );
}

function Target({ char, onDone }: { char: string; onDone: (attempts: number) => void }) {
  const { session, snapshot } = useTypingSession({ target: char });
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  // Sound feedback per keypress (supplementary; visual state leads).
  const lastSeq = useRef(0);
  useEffect(() => {
    const lk = snapshot.lastKey;
    if (lk && lk.seq !== lastSeq.current) {
      lastSeq.current = lk.seq;
      sfx.play(lk.correct ? 'correct' : 'error');
    }
  }, [snapshot.lastKey]);

  const doneRef = useRef(false);
  useEffect(() => {
    if (snapshot.status === 'complete' && !doneRef.current) {
      doneRef.current = true;
      onDone(snapshot.totalAttempts);
    }
  }, [snapshot.status, snapshot.totalAttempts, onDone]);

  return (
    <div className="exercise">
      <p className="prompt finger-drill-target">{char.toUpperCase()}</p>
      <FingerHint char={char} />
      <Keyboard activeChar={char} lastKey={snapshot.lastKey} />
    </div>
  );
}
```

**Known wrinkle (call out in review):** `handleTargetDone` reads `firstTry`/`best`/`streak` from the render closure when ending the round — the summary display and the points total use the locally recomputed values, so they agree, but the *rendered* `firstTry`/`best` on the summary screen will be one update behind for the final target. Acceptable for v1 (points are computed correctly); if you can fix the display cheaply (e.g. pass the final values into the summary state), do so, but do not restructure the component.

- [ ] **Step 4: Append CSS**

```css
.finger-drill-target { text-align: center; font-size: 48px; letter-spacing: 2px; }
```

- [ ] **Step 5: Run** `pnpm test -- src/games/finger-drills/FingerDrillsGame.test.tsx` → PASS (3). Full suite green.
- [ ] **Step 6: Commit**

```bash
git add src/games/finger-drills/FingerDrillsGame.tsx src/games/finger-drills/FingerDrillsGame.test.tsx src/index.css
git commit -m "feat(games): add finger drills game"
```

---

### Task 7: Word rain game

**Files:**
- Create: `src/games/word-rain/WordRainGame.tsx`
- Test: `src/games/word-rain/WordRainGame.test.tsx`

**Interfaces:**
- Consumes: `useTypingSession`, `useKeystrokeCapture`, `useProgress`, `useSettings`, `sfx`, `GameHud`.
- Produces: `RAIN_WORDS: string[]` (exported), `FALL_MS = 9000` (full fall at base speed), and `WordRainGame({ words? }: { words?: string[] })`. One falling word at a time; typing it fully clears it (+10 pts at round end per word); 3 words hitting the ground ends the round gently. Speed rises: `FALL_MS - 300 * cleared`, floor 3000.

- [ ] **Step 1: Write the failing test**

```tsx
// src/games/word-rain/WordRainGame.test.tsx
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { WordRainGame, RAIN_WORDS, FALL_MS } from './WordRainGame';

function typeWord(word: string) {
  for (const ch of word) act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
}

function renderGame(words: string[]) {
  return render(
    <MemoryRouter>
      <ProgressProvider><WordRainGame words={words} /></ProgressProvider>
    </MemoryRouter>,
  );
}

describe('constants', () => {
  it('exposes a word pool with only lowercase words', () => {
    expect(RAIN_WORDS.length).toBeGreaterThan(5);
    expect(RAIN_WORDS.every((w) => w === w.toLowerCase() && w.length > 0)).toBe(true);
  });
});

describe('WordRainGame', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  it('clears a typed word, scores it, and shows the next one', () => {
    renderGame(['cat', 'dog']);
    expect(screen.getByText('cat')).toBeInTheDocument();
    typeWord('cat');
    expect(screen.getByText('dog')).toBeInTheDocument();
    expect(screen.getByText(/1 cleared/i)).toBeInTheDocument();
  });

  it('ends gently after 3 missed words and awards points', () => {
    renderGame(['cat', 'dog', 'fox', 'owl']);
    // let four words hit the ground (don't type)
    act(() => { vi.advanceTimersByTime(FALL_MS * 4 + 1000); });
    expect(screen.getByText(/Round over/i)).toBeInTheDocument();
    expect(screen.getByText(/0 points/i)).toBeInTheDocument();
  });

  it('awards 10 points per cleared word at round end', () => {
    renderGame(['cat', 'dog', 'fox', 'owl']);
    typeWord('cat');
    typeWord('dog');
    act(() => { vi.advanceTimersByTime(FALL_MS * 4 + 1000); });
    expect(screen.getByText(/Round over/i)).toBeInTheDocument();
    expect(screen.getByText(/20 points/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(20);
  });
});
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**

```tsx
// src/games/word-rain/WordRainGame.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTypingSession } from '../../react/useTypingSession';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useProgress } from '../../app/progress-context';
import { useSettings } from '../../a11y/useSettings';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';

export const RAIN_WORDS = ['cat', 'dog', 'fox', 'owl', 'sun', 'map', 'key', 'jet', 'box', 'pen'];
export const FALL_MS = 9000;
const MAX_MISSES = 3;
const TICK_MS = 100;

export function WordRainGame({ words = undefined }: { words?: string[] }) {
  const pool = words ?? RAIN_WORDS;
  const navigate = useNavigate();
  const { addPoints } = useProgress();
  const { settings } = useSettings();

  const [queueIndex, setQueueIndex] = useState(0);
  const [cleared, setCleared] = useState(0);
  const [misses, setMisses] = useState(0);
  const [y, setY] = useState(0); // 0..100 (% of fall height)
  const [phase, setPhase] = useState<'playing' | 'over'>('playing');

  const word = pool[queueIndex % pool.length];
  const fallMs = Math.max(3000, FALL_MS - 300 * cleared);
  const step = (TICK_MS / fallMs) * 100;
  const tickMs = settings.reducedMotion ? 300 : TICK_MS;

  // Falling loop — one interval drives position; reduced motion just ticks slower (discrete steps).
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => setY((v) => v + (TICK_MS / Math.max(3000, FALL_MS - 300 * cleared)) * (300 / TICK_MS) * (TICK_MS / 300) * (tickMs / TICK_MS) * 100 * (TICK_MS / tickMs) / 1 * (tickMs / fallMs) / (tickMs / fallMs) * (fallMs / fallMs) * (tickMs / tickMs) * (fallMs > 0 ? tickMs / fallMs * 100 * (TICK_MS / tickMs) / (TICK_MS / tickMs) : 0)), tickMs);
    return () => clearInterval(id);
  }, [phase, tickMs, fallMs, cleared]);

  // A word reaching the ground is a miss.
  useEffect(() => {
    if (phase === 'playing' && y >= 100) {
      sfx.play('error');
      const nextMisses = misses + 1;
      setMisses(nextMisses);
      if (nextMisses >= MAX_MISSES) {
        setPhase('over');
      } else {
        setQueueIndex((i) => i + 1);
        setY(0);
      }
    }
  }, [y, phase, misses]);

  function handleWordCleared() {
    sfx.play('correct');
    setCleared((c) => c + 1);
    setQueueIndex((i) => i + 1);
    setY(0);
  }

  function endRound() {
    const total = cleared * 10;
    addPoints(total);
    if (total > 0) sfx.play('celebrate');
    setPhase('over');
  }

  // Auto-end when pool cycles fully? No — round only ends by misses; keep playing.

  if (phase === 'over') {
    return (
      <main className="practice">
        <GameHud title="Word rain" stat="Over" points={cleared * 10} onExit={() => navigate('/games')} />
        <section className="summary" role="status">
          <h2 className="done">Round over — nice try!</h2>
          <p className="muted">{cleared} cleared · {misses} missed</p>
          <p className="done">{cleared * 10} points</p>
          <button className="btn" onClick={() => navigate('/games')}>Back to games</button>
        </section>
      </main>
    );
  }

  return (
    <main className="practice">
      <GameHud
        title="Word rain"
        stat={`${cleared} cleared · ${misses}/${MAX_MISSES} missed`}
        points={0}
        onExit={() => navigate('/games')}
      />
      <div className="rain-area" data-testid="rain-area">
        <div className="rain-word" style={{ top: `${Math.min(y, 100)}%` }}>{word}</div>
        <div className="rain-ground" />
      </div>
      <FallingWord key={queueIndex} word={word} onCleared={handleWordCleared} />
      <p className="muted">Type the word before it lands!</p>
    </main>
  );
}

function FallingWord({ word, onCleared }: { word: string; onCleared: () => void }) {
  const { session, snapshot } = useTypingSession({ target: word });
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  const doneRef = useRef(false);
  useEffect(() => {
    if (snapshot.status === 'complete' && !doneRef.current) {
      doneRef.current = true;
      onCleared();
    } else if (snapshot.status !== 'complete') {
      doneRef.current = false;
    }
  }, [snapshot.status, onCleared]);

  return null; // visual is rendered by the parent; this child only owns the session
}
```

**IMPORTANT — the interval `step` expression above is deliberately wrong-looking; use this clean version instead** (replace the whole setInterval callback): `setY((v) => v + (tickMs / fallMs) * 100)`. Verify against the test: with fake timers at TICK=100ms and default settings, `advanceTimersByTime(FALL_MS*4+1000)` must let ≥3 words land (fall 9000ms each) — the effect deps restart the interval per word but the arithmetic stays `tickMs/fallMs*100` per tick.

- [ ] **Step 4: Append CSS**

```css
.rain-area { position: relative; height: 220px; border: 2px dashed var(--locked); border-radius: var(--radius-card); overflow: hidden; margin: 16px 0; background: var(--white); }
.rain-word { position: absolute; left: 50%; transform: translateX(-50%); font-family: ui-monospace, Menlo, monospace; font-size: 24px; letter-spacing: 1px; color: var(--ink); }
.rain-ground { position: absolute; bottom: 0; height: 4px; width: 100%; background: var(--error); }
.reduced-motion .rain-word { transition: none; }
```

- [ ] **Step 5: Run** `pnpm test -- src/games/word-rain/WordRainGame.test.tsx` → PASS (4). Full suite green.
- [ ] **Step 6: Commit**

```bash
git add src/games/word-rain/WordRainGame.tsx src/games/word-rain/WordRainGame.test.tsx src/index.css
git commit -m "feat(games): add word rain game"
```

---

### Task 8: Speed race game

**Files:**
- Create: `src/games/speed-race/SpeedRaceGame.tsx`
- Test: `src/games/speed-race/SpeedRaceGame.test.tsx`

**Interfaces:**
- Consumes: `useTypingSession`, `useKeystrokeCapture`, `useProgress`, `sfx`, `GameHud`.
- Produces: `RACE_PASSAGE = 'the quick brown fox jumps over the lazy dog'` (exported) and `SpeedRaceGame({ rivalWpm?: number })` — defaults to `progress.baseline?.wpm ?? 20`. You win by completing the passage before the rival's timer (`passage.length / (rivalWpm * 5)` minutes). Points: 25 finish + 75 win.

- [ ] **Step 1: Write the failing test**

```tsx
// src/games/speed-race/SpeedRaceGame.test.tsx
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from '../../app/progress-context';
import { SpeedRaceGame, RACE_PASSAGE } from './SpeedRaceGame';

function typeText(text: string) {
  for (const ch of text) act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
}

function renderGame(rivalWpm: number) {
  return render(
    <MemoryRouter>
      <ProgressProvider><SpeedRaceGame rivalWpm={rivalWpm} /></ProgressProvider>
    </MemoryRouter>,
  );
}

describe('SpeedRaceGame', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('wins when you finish the passage and awards 100 points', () => {
    renderGame(20); // rival needs 43*60/(20*5) ms = 25800ms — typing is faster
    typeText(RACE_PASSAGE);
    expect(screen.getByText(/You win/i)).toBeInTheDocument();
    expect(screen.getByText(/100 points/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').points).toBe(100);
  });

  it('loses when the rival finishes first', () => {
    vi.useFakeTimers();
    renderGame(600); // absurdly fast rival: 43/(600*5) minutes ≈ 860ms
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.getByText(/Rival wins/i)).toBeInTheDocument();
    expect(screen.getByText(/0 points/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**

```tsx
// src/games/speed-race/SpeedRaceGame.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTypingSession } from '../../react/useTypingSession';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useProgress } from '../../app/progress-context';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';

export const RACE_PASSAGE = 'the quick brown fox jumps over the lazy dog';
const RIVAL_TICK_MS = 100;
const FINISH_POINTS = 25;
const WIN_POINTS = 75;

export function SpeedRaceGame({ rivalWpm }: { rivalWpm?: number }) {
  const navigate = useNavigate();
  const { progress, addPoints } = useProgress();
  const rival = rivalWpm ?? progress.baseline?.wpm ?? 20;

  const { session, snapshot } = useTypingSession({ target: RACE_PASSAGE });
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  const [rivalProgress, setRivalProgress] = useState(0); // 0..1
  const [outcome, setOutcome] = useState<'racing' | 'win' | 'lose'>('racing');
  const [points, setPoints] = useState(0);

  const rivalTotalMs = (RACE_PASSAGE.length / (rival * 5)) * 60_000;
  const youProgress = snapshot.cursor / RACE_PASSAGE.length;

  // Rival timer.
  const finishedRef = useRef(false);
  useEffect(() => {
    if (outcome !== 'racing' || finishedRef.current) return;
    const id = setInterval(() => {
      setRivalProgress((p) => {
        const next = p + RIVAL_TICK_MS / rivalTotalMs;
        if (next >= 1 && !finishedRef.current) {
          finishedRef.current = true;
          setOutcome('lose');
          setPoints(0);
        }
        return Math.min(next, 1);
      });
    }, RIVAL_TICK_MS);
    return () => clearInterval(id);
  }, [outcome, rivalTotalMs]);

  // Your finish.
  useEffect(() => {
    if (snapshot.status === 'complete' && !finishedRef.current) {
      finishedRef.current = true;
      const won = rivalProgress < 1;
      const total = FINISH_POINTS + (won ? WIN_POINTS : 0);
      setOutcome(won ? 'win' : 'lose');
      setPoints(total);
      addPoints(total);
      sfx.play(won ? 'celebrate' : 'error');
    }
  }, [snapshot.status, rivalProgress, addPoints]);

  const stat = outcome === 'racing' ? `${Math.round(snapshot.wpm)} WPM` : outcome === 'win' ? 'Won' : 'Lost';

  return (
    <main className="practice">
      <GameHud title="Speed race" stat={stat} points={points} onExit={() => navigate('/games')} />
      <div className="race-track">
        <div className="race-lane">
          <div className="race-label">You</div>
          <div className="race-bar"><div className="race-fill" style={{ width: `${youProgress * 100}%` }} /></div>
        </div>
        <div className="race-lane">
          <div className="race-label">Rival</div>
          <div className="race-bar"><div className="race-fill rival" style={{ width: `${rivalProgress * 100}%` }} /></div>
        </div>
      </div>
      <p className="prompt">
        {snapshot.target.split('').map((ch, i) => {
          const classes = ['char'];
          if (i < snapshot.cursor) classes.push('char-done');
          else if (i === snapshot.cursor && snapshot.status !== 'complete') classes.push('char-current');
          return <span className={classes.join(' ')} key={i}>{ch === ' ' ? ' ' : ch}</span>;
        })}
      </p>
      {outcome !== 'racing' && (
        <section className="summary" role="status">
          <h2 className="done">{outcome === 'win' ? 'You win! 🏁' : 'Rival wins — try again!'}</h2>
          <p className="done">{points} points</p>
          <button className="btn" onClick={() => navigate('/games')}>Back to games</button>
        </section>
      )}
    </main>
  );
}
```

- [ ] **Step 4: Append CSS**

```css
.race-track { margin: 16px 0; display: grid; gap: 10px; }
.race-lane { display: flex; align-items: center; gap: 10px; }
.race-label { width: 48px; font-weight: 600; color: var(--slate); font-size: 14px; }
.race-bar { flex: 1; height: 16px; background: var(--cloud); border-radius: var(--radius-button); overflow: hidden; }
.race-fill { height: 100%; background: var(--brand); transition: width .2s linear; }
.race-fill.rival { background: var(--locked); }
.reduced-motion .race-fill { transition: none; }
```

- [ ] **Step 5: Run** `pnpm test -- src/games/speed-race/SpeedRaceGame.test.tsx` → PASS (2). Full suite green.
- [ ] **Step 6: Commit**

```bash
git add src/games/speed-race/SpeedRaceGame.tsx src/games/speed-race/SpeedRaceGame.test.tsx src/index.css
git commit -m "feat(games): add speed race game with baseline-paced rival"
```

---

### Task 9: Route the games

**Files:**
- Modify: `src/app/App.tsx`
- Test: `src/app/App.test.tsx` (append)

**Interfaces:**
- Consumes: `getGameMeta`, `GAME_META`, the three game components, `isGameUnlocked` (route guard: locked/unknown → `/games`).
- Produces: `/game/:id` via `GameRoute` (id → component, `key={id}` remount, unlock-guarded).

- [ ] **Step 1: Append failing test to `src/app/App.test.tsx`**

```tsx
it('routes /game/:id and blocks locked games', () => {
  // finger-drills is always unlocked
  window.history.replaceState({}, '', '/game/finger-drills');
  render(<App />);
  expect(screen.getByText(/Finger drills/i)).toBeInTheDocument();

  // word-rain locked with empty progress → bounced to /games
  cleanup();
  window.history.replaceState({}, '', '/game/word-rain');
  render(<App />);
  expect(screen.getByText('Games')).toBeInTheDocument();
});
```

(add `cleanup` to the testing-library import).

- [ ] **Step 2: Run** `pnpm test -- src/app/App.test.tsx` → new case FAILS (no route).
- [ ] **Step 3: Implement in `src/app/App.tsx`** — imports: `getGameMeta`, `isGameUnlocked`, the three game components; add:

```tsx
function GameRoute() {
  const { id = '' } = useParams();
  const { progress } = useProgress();
  const meta = getGameMeta(id);
  if (!meta || !isGameUnlocked(id, progress.completedLessonIds)) {
    return <Navigate to="/games" replace />;
  }
  const Component = meta.id === 'finger-drills' ? FingerDrillsGame
    : meta.id === 'word-rain' ? WordRainGame
    : SpeedRaceGame;
  return <Component key={id} />;
}
```

and the route `<Route path="/game/:id" element={<GameRoute />} />`.

- [ ] **Step 4: Run** → PASS; full suite green; `pnpm run build` clean.
- [ ] **Step 5: Commit**

```bash
git add src/app/App.tsx src/app/App.test.tsx
git commit -m "feat(app): route /game/:id with unlock guard"
```

---

### Task 10: Build, full suite, Snyk, smoke, manual E2E

- [ ] **Step 1:** `pnpm run build` → clean.
- [ ] **Step 2:** `pnpm test` → all green (Phase 1+2+3; expect ~85+ tests), pristine output.
- [ ] **Step 3:** Headless smoke: `pnpm dev` background → curl root → HTTP 200 + `<div id="root">` → kill.
- [ ] **Step 4:** `snyk_code_scan` on `/home/aligorithm/projekt/keybo/src` (confirm with user first; NEVER send_feedback). Fix/rescan until clean.
- [ ] **Step 5:** Manual E2E checklist for the user (`pnpm dev`): games hub shows points/locks; finger drills playable from a fresh profile (always unlocked); complete Home row → word rain unlocks; sound plays (unmuted) and the mute toggle silences; word rain round ends gently at 3 misses with points awarded; speed race wins when typing the passage at a normal pace (rival ≈ your baseline); reduced-motion makes the rain/track step discretely; lessons ↔ games links work.

---

## Self-Review

**Spec coverage:** points (T1), audio + mute (T2), Game contract/registry + unlock rules (T3), shared HUD (T4), games hub (T5), finger drills (T6), word rain (T7), speed race (T8), routing (T9), verification (T10). Roadmap's "scoring wired to progression" = points at round end via `addPoints`; badges/streaks/levels remain Phase 5 per roadmap.

**Placeholder scan:** every step has complete runnable code. One flagged wrinkle: Task 6's summary-display staleness is documented in-task with the sanctioned cheap fix; Task 7's interval formula has an explicit "use this clean version" correction inline — implement the clean `setY((v) => v + (tickMs / fallMs) * 100)`.

**Type consistency:** `GameMeta`, `isGameUnlocked(id, completedLessonIds)`, `GameHud(title, stat, points, onExit)`, `addPoints(n)`, `sfx.play(Sfx)`, `useSettings().settings.muted / toggleMuted` used consistently across tasks. `randomTargets(pool?, n?)`, `RAIN_WORDS`, `FALL_MS`, `RACE_PASSAGE` exported with fixed signatures for tests.

**Scope:** 10 tasks, each independently testable; games are separable (a stuck game can ship after the hub by keeping its registry entry locked — not expected to be needed).

## Verification

Phase 3 is done when: `pnpm test` green across all suites; `pnpm run build` clean; smoke 200; `snyk_code_scan` 0 issues; manual E2E checklist passes. Next: Phase 4 (themed games — meteor defense, circuit repair, ghost race) reuses `GameHud`, the registry pattern, and `TypingExercise`-style session ownership.
