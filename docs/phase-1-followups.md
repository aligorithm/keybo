# Phase 1 Follow-ups (from final whole-branch review)

The final review approved Phase 1 for merge with **no Critical or Important issues**.
These Minors are deferred (most become relevant when a second `TypingSession` consumer —
a game — arrives in Phase 2/3). Tracked here so they aren't lost.

## Harden the engine for a second consumer (Phase 2/3)
- **`dispose()` terminal-by-convention, not enforced** — `src/engine/TypingSession.ts`.
  If `dispose()` runs before the clock starts and `handleKey` is called afterward, a fresh
  `setInterval` leaks (unreachable in current React flow). Fix: add a `private disposed`
  guard set in `dispose()`, checked at the top of `handleKey`.
- **`useMemo([config.target])` ignores `clockIntervalMs` changes** — `src/react/useTypingSession.ts`.
  A future caller varying `clockIntervalMs` without changing `target` won't pick up the new value.
  Decide: depend on both fields, or document that `config` is treated as target-keyed.
- **Snapshot `keyStats` aliases the live map reference** — `src/engine/TypingSession.ts`.
  Safe today (every `recordAttempt` allocates a fresh top-level map; no consumer mutates),
  but the read-only contract is implicit. Consider `Object.freeze` in dev or a JSDoc note.

## Test-coverage gaps (low risk, deferrable)
- `src/engine/TypingSession.test.ts` — unsubscribe path and the `handleKey` multi-char guard
  (`char.length !== 1`) are not exercised.
- `src/engine/stats.test.ts` — immutability only tested from `emptyKeyStats()`, not a populated map.
- `src/app/PracticeScreen.test.tsx` — asserts the active key *is* correct, never that other keys
  are *not* active; could also assert HUD/progress updates after a keystroke.
- `src/a11y/useSettings.test.tsx` — never pre-seeds `localStorage` to verify the `load()` init path.
- `src/react/useKeystrokeCapture.test.tsx` — describe-block title mentions `altKey` but only
  `ctrlKey`/`metaKey` are asserted (1-line fix: add an `altKey: true` assertion or amend the title).

## Accessibility (Phase 6 — by roadmap scoping, not Phase 1 defects)
- Keyboard success/error flash (`key-correct`/`key-error`) is **color-only**; the design system's
  "never rely on color alone" rule (icon + shape cues) lands in Phase 6.
- High-contrast theme and colorblind-safe palette are Phase 6.
- `aria-live="polite"` on the prompt is largely inert (text is static; only classes change) —
  the completion `role="status"` does the real announcing. Revisit narration in Phase 6.

## Note for later phases
The snapshot-aliasing + single-consumer patterns are fine for Phase 1 but will want hardening
(`disposed` flag, frozen snapshots, full `config` dep) the moment a second game config drives a
`TypingSession`. Raise the bar then. Keep the per-task TDD discipline — the 17 engine unit tests
are exactly the correctness gate the plan asked for.

---

# Phase 2 follow-ups (from Phase 2 execution)

- **Keyboard layout covers letters + space only** — number/punctuation lessons work (engine
  scores them, per-key stats record) but get no on-screen-key highlight or finger hint.
  Extend `KEYBOARD_ROWS` with a number row (and common punctuation) when warranted.
- **Progress context value is unmemoized** (`progress-context.tsx`) — consumers re-render on
  any provider render. Fine at current scale; wrap in `useMemo` if a perf pass is needed.
- **TypingExercise `onComplete`-once tested on the happy path only** — reset-on-non-complete
  and remount-via-`key` reset are verified by inspection (and LessonScreen's integration
  test exercises the remount path end-to-end) but not unit-pinned.
- Typing-tutor drills authored as fixed data (`curriculum/lessons.ts`); consider richer
  drill sets / difficulty variation when playtesting (roadmap Phase 7).

## Phase 2 deviations (sanctioned inline changes from the plan)

- **Task 9 — heading-role query fix:** the plan's snippet used
  `getByText(/Home row/i)` etc., which matched twice (page `<h1>` heading and the
  lessons list item). Shipped as `getByRole('heading', { level: 1, name: ... })`.
- **Task 7 — tsc strict fix:** the lesson lookup needed a narrowed type; extracted a
  `const lesson = ...` arrow to satisfy `tsc` strict mode. Behavior-neutral.

---

# Phase 3 follow-ups (from final whole-branch review)

## Fix pre-merge — DONE (932c291)
- Speed-race 25-point finish tier restored (was unreachable after the settle() redesign) — RED→GREEN pinned.
- `.lesson-btn:hover` covers anchor cards (locked cards keep transparent border); ★ aria-hidden in GameHud; dead template literal removed.

## Deferred (tracked for Phase 4/5/6)
- **Lift settings into a context before Phase 4 adds more `useSettings` consumers** (multi-instance overwrite hazard — latent now because routes are exclusive; verified).
- ESLint + `eslint-plugin-react-hooks` wired into `pnpm test`/CI — three games hand-roll effect deps/ref guards with no mechanical check; Phase 4 adds three more.
- Word rain: wrong-key feedback (no per-key tone/flash — total silence on mistype); reduced-motion tick path untested.
- `sfx`: `resume()` suspended AudioContext (timer-first play edge); `webkitAudioContext` fallback.
- Registry: type `unlocksAfterLesson` as `Lesson['id'] | null` (compile-time tie to curriculum).
- `GameRoute` ternary → component map when Phase 4 games land; `useOnceOnComplete` extraction after Phase 4 (3 copies exist).
- Finger drills: `setBest`-inside-updater (pure-updater contract; idempotent today); test-2 persistence + letters-only pool unasserted.
- Phase 5 product note: word rain banks points only at round end — exiting with cleared words forfeits them (confirm-on-exit or banking mechanic).
- Phase 6 tokens: `--streak` (~2:1 on white) fails WCAG 1.4.3 for HUD points text.
