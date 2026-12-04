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

---

# Phase 4/5 follow-ups (from the games-expansion work)

## Phase 3 deferred items — resolved during Phase 4/5
- **Settings lifted into a root `SettingsProvider`** (`src/a11y/settings-context.tsx`, 5ff6776) — single owner,
  persists, applies the reduced-motion class and `sfx.muted`; consumers read via `useSettings()`.
- **ESLint wired into `pnpm test`** (b53ae69) — flat config, typescript-eslint (type-aware) + react-hooks +
  react-refresh. TS7 has no API, so tooling resolves `typescript` → `@typescript/typescript6` while `tsc` comes
  from `@typescript/native` (npm aliases — do not "fix" the peer warnings by removing them).
- **Word rain rebuilt on the lock-on logic pattern** (2af17f5): per-word point banking (no forfeit on exit —
  the Phase 5 note above is resolved), freeze/burst power-ups, error tone on mistypes (was silent), DOM/CSS-only
  rendering (no three.js needed).
- **`GameRoute` ternary → `GAME_COMPONENTS` map** with lazy chunks for every three.js game; `unlocksAfterLesson`
  typed `Lesson['id'] | null` (`src/games/types.ts`).

## Still open (carried forward)
- `useOnceOnComplete` extraction — the settle-once guard pattern now exists in 4 hand-rolled variants
  (meteor, word rain, speed race, balloon timer); extract when a 5th appears.
- `sfx`: `resume()` suspended AudioContext; `webkitAudioContext` fallback.
- Finger drills: `setBest`-inside-updater; test-2 persistence + letters-only pool unasserted.
- Word rain reduced-motion tick path still untested (logic is tick-source agnostic; low risk).
- Phase 6 tokens: `--streak` contrast fail (above) plus the color-only key flash items from Phase 1.

---

# Phase 6 wrap (games expansion, second pass)

## Shipped
- **StrictMode input fix (de50045)** — the dev-mode effect replay terminally disposed every
  `useTypingSession` (speed race, all lessons, onboarding, finger drills). The hook now
  pause/resumes; `dispose()` stays terminal. Regression-pinned with a StrictMode test.
- **Road rally removed** — word labels never read well in the chase view; investment went to
  speed race instead. Five games remain; the lesson-gated unlock ladder is unchanged.
- **Word banks v2** — ~70 words/tier, globally unique, deterministically partitioned per game
  (no cross-game reuse); meteor defense mixes in a 46-word space pack. Round pools shuffle per
  run (Fisher-Yates, injectable rand) so replays vary; balloon pop keeps its in-round length
  ramp via a stable sort over the shuffled pool.
- **Meteor defense overhaul** — distance-compensated labels with a live `X.X km` readout
  (shared 12 km model with the DOM fallback), station-hit impact sfx + shake + flash,
  all-shields-down meltdown (dome goes dark, long siren), power-ups (shield repair / ion burst /
  tractor beam) on golden meteors with harder words and harmless expiry, per-wave word-length bands.
- **Levels everywhere** — 10-rung win-to-unlock ladders for word rain (catch goal), balloon pop
  (pop goal), meteor defense (waves to survive + fallScale), speed race (rival WPM 18→54, passage
  banks, idle crawl capped at 99% so coasting never wins). Routes take `?level=N` (clamped to the
  highest unlocked); the hub shows numbered level dots; summaries offer Next-level links.
- **High scores** — `bests` per game (max-wins, validated on load) recorded at every round end;
  summaries flag "New best!"; the hub shows per-game bests and the overall best round.
- **Word-rain golden words expire harmlessly** (no miss) — bonuses you fail to grab never punish.

## Carried forward / notes
- The `bestAtStart` pattern (lazy `useState` capturing the best at round start) is duplicated in
  four game components — fine at this size; extract a `useBestBadge(gameId)` hook if a fifth appears.
- `useOnceOnComplete` count is now 5 variants (meteor, rain, speed race, balloon, plus timers) —
  the extraction threshold from Phase 4 is reached; do it next pass.
- Scene layers remain intentionally untested (jsdom has no WebGL); the DOM fallbacks carry the
  same state and are fully tested.
- Phase 6 a11y items from Phase 1 (color-only key flash, `--streak` contrast) still open.
