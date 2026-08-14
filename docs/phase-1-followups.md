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
