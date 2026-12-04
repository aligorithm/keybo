// src/games/word-rain/WordRainGame.tsx
// Word rain v2: several words fall at once — type the first letter of one to
// lock on and finish it. Golden words carry power-ups (freeze the rain, or
// burst every word on screen); a golden word that lands just drifts away.
// Points bank per cleared word, so exiting mid-round never forfeits them.
// Levels set the catch goal, pacing and word tier. Simulation lives in
// logic.ts (pure, fully tested); this component only renders snapshots and
// wires events.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useProgress } from '../../app/progress-context';
import { useSettings } from '../../a11y/useSettings';
import { roundPool, gameWords, shuffle, type WordTier } from '../shared/word-banks';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';
import {
  WordRainLogic, MAX_MISSES, COLUMNS, type WordRainEvent, type Drop,
} from './logic';
import { rainLevel, MAX_LEVEL } from './levels';

/** Base fall time for a level-1 round (kept for tests; the ladder owns pacing). */
export const FALL_MS = rainLevel(1).fallMs;
const TICK_MS = 100;
/** Reduced motion ticks the fall in discrete steps — same math, fewer jumps. */
const REDUCED_TICK_MS = 300;

interface WordRainGameProps {
  /** Ladder rung 1..10; defaults to the highest unlocked level. */
  level?: number;
  /** Overrides the word pool (tests). */
  words?: string[];
  /** Overrides the harder power-up pool (tests). */
  powerWords?: string[];
  /** Overrides the level's catch goal (tests). */
  goalWords?: number;
  /** Fixed-interval ticking instead of the adaptive one (tests). */
  fixedTickMs?: number;
  /** Overrides power-up tagging (tests). */
  powerUpFor?: (word: string, spawnIndex: number) => 'freeze' | 'burst' | null;
}

/** Horizontal position of a column slot, in % of the rain area's width. */
export function columnX(column: number): number {
  return 10 + (column / (COLUMNS - 1)) * 80;
}

export function WordRainGame({ level = undefined, words = undefined, powerWords = undefined, goalWords = undefined, fixedTickMs = undefined, powerUpFor = undefined }: WordRainGameProps) {
  const navigate = useNavigate();
  const { progress, addPoints, completeLevel, recordGameScore } = useProgress();
  const { settings } = useSettings();
  const lvl = level ?? progress.levels['word-rain'] ?? 1;
  const tuning = rainLevel(lvl);

  const [announce, setAnnounce] = useState('');
  const [banked, setBanked] = useState(0);
  // Best score when the round started — the summary compares against it.
  const [bestAtStart, setBestAtStart] = useState(() => progress.bests['word-rain'] ?? 0);

  // The sim and its event wiring. Events drive sfx, point banking (per word,
  // so quitting never forfeits earned words) and the screen-reader feed.
  const makeLogic = useCallback(() => {
    // Power-ups cost a trickier word: they draw from this game's slice of
    // the tier above the level's band (tier 3 tops out with its own
    // longest). Both pools are shuffled fresh every round.
    const powerTier: WordTier = tuning.tier < 3 ? ((tuning.tier + 1) as WordTier) : 3;
    return new WordRainLogic(
      {
        words: words ?? roundPool('word-rain', tuning.tier),
        powerWords: powerWords ?? shuffle(gameWords('word-rain', powerTier)).sort((a, b) => b.length - a.length),
        fallMs: tuning.fallMs,
        spawnMs: tuning.spawnMs,
        powerUpFor,
        goalWords: goalWords ?? tuning.goalWords,
      },
      (e: WordRainEvent) => {
        switch (e.type) {
          case 'key':
            sfx.play(e.correct ? 'zap' : 'error');
            break;
          case 'cleared':
            sfx.play('correct');
            addPoints(e.scoreGained);
            setBanked((b) => b + e.scoreGained);
            setAnnounce(`Caught ${e.word}. ${e.scoreGained} points.`);
            break;
          case 'powerup':
            if (e.kind === 'freeze') {
              sfx.play('boost');
              setAnnounce('Freeze! The rain holds for a moment.');
            } else {
              sfx.play('pop');
              setAnnounce(`Burst! ${e.popped} extra words popped.`);
            }
            break;
          case 'landed':
            sfx.play('error');
            setAnnounce(`${e.word} landed. ${e.missesLeft} misses left.`);
            break;
          case 'expired':
            sfx.play('pop');
            setAnnounce(`The golden word ${e.word} drifted away.`);
            break;
          case 'over':
            if (e.score > 0) sfx.play('celebrate');
            recordGameScore('word-rain', e.score);
            setAnnounce(`Round over. ${e.cleared} words caught, ${e.score} points.`);
            break;
          case 'won':
            sfx.play('celebrate');
            completeLevel('word-rain', lvl);
            recordGameScore('word-rain', e.score);
            setAnnounce(`Level ${lvl} cleared! ${e.cleared} words caught, ${e.score} points.`);
            break;
        }
      },
    );
  }, [addPoints, completeLevel, recordGameScore, words, powerWords, goalWords, powerUpFor, tuning.tier, tuning.fallMs, tuning.spawnMs, tuning.goalWords, lvl]);

  const [logic, setLogic] = useState(makeLogic);
  const snapshot = useSyncExternalStore(logic.subscribe, logic.getSnapshot);
  const playing = snapshot.status === 'playing';

  const tickMs = fixedTickMs ?? (settings.reducedMotion ? REDUCED_TICK_MS : TICK_MS);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => logic.tick(tickMs), tickMs);
    return () => clearInterval(id);
  }, [playing, tickMs, logic]);

  const onChar = useCallback((c: string) => logic.handleKey(c), [logic]);
  useKeystrokeCapture(onChar, playing);

  const playAgain = () => {
    setBanked(0);
    setBestAtStart(progress.bests['word-rain'] ?? 0);
    setAnnounce('New round. Type the first letter of a word to catch it!');
    setLogic(makeLogic());
  };

  const stat = playing
    ? `Lv ${lvl} · ${snapshot.cleared}${snapshot.goalWords ? `/${snapshot.goalWords}` : ''} cleared · ${snapshot.misses}/${MAX_MISSES} missed${snapshot.frozenMs > 0 ? ' · frozen' : ''}`
    : 'Over';

  const target = snapshot.target;

  return (
    <main className="practice">
      <GameHud title="Word rain" stat={stat} points={banked} onExit={() => { void navigate('/games'); }} />
      {playing ? (
        <>
          <div className="rain-area" data-testid="rain-area">
            {snapshot.drops.map((d) => (
              <DropWord key={d.id} drop={d} target={target} />
            ))}
            {snapshot.frozenMs > 0 && <span className="rain-frozen" aria-hidden="true">❄ frozen</span>}
            <div className="rain-ground" />
          </div>
          <p className="muted">
            {target
              ? 'Finish the glowing word before it lands!'
              : 'Type the first letter of a falling word to catch it. Golden words hold power-ups!'}
          </p>
        </>
      ) : (
        <section className="summary" role="status">
          <h2 className="done">
            {snapshot.status === 'won' ? `Level ${lvl} cleared! 🌧` : 'Round over — nice try!'}
          </h2>
          <p className="muted">
            {snapshot.cleared}{snapshot.goalWords ? ` of ${snapshot.goalWords}` : ''} words caught · {snapshot.misses} landed
          </p>
          <p className="done">
            {Math.round(snapshot.wpm)} WPM · {Math.round(snapshot.accuracy * 100)}% accuracy
          </p>
          <p className="done">{banked} points</p>
          {banked > bestAtStart && (
            <p className="done new-best">New best! ★</p>
          )}
          {bestAtStart > 0 && (
            <p className="muted">Best: {Math.max(bestAtStart, banked)}</p>
          )}
          <div className="summary-actions">
            {snapshot.status === 'won' && lvl < MAX_LEVEL && (
              <Link className="btn" to={`/game/word-rain?level=${lvl + 1}`}>Next level</Link>
            )}
            <button className={snapshot.status === 'won' ? 'btn-link' : 'btn'} onClick={playAgain}>
              {snapshot.status === 'won' ? 'Replay this level' : 'Play again'}
            </button>
            <button className="btn-link" onClick={() => { void navigate('/games'); }}>Back to games</button>
          </div>
        </section>
      )}
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
    </main>
  );
}

function DropWord({ drop, target }: { drop: Drop; target: { id: number; word: string; typed: number } | null }) {
  const isTarget = target?.id === drop.id;
  const classes = ['rain-word'];
  if (drop.powerUp) classes.push('golden');
  if (isTarget) classes.push('locked');
  return (
    <div
      className={classes.join(' ')}
      data-power={drop.powerUp ?? undefined}
      style={{ left: `${columnX(drop.column)}%`, top: `${Math.min(drop.progress, 1) * 100}%` }}
    >
      {isTarget
        ? drop.word.split('').map((ch, i) => {
            const charClasses = ['char'];
            if (i < target.typed) charClasses.push('char-done');
            else if (i === target.typed) charClasses.push('char-current');
            return <span className={charClasses.join(' ')} key={i}>{ch}</span>;
          })
        : drop.word}
      {drop.powerUp && (
        <span className="rain-power" aria-hidden="true">{drop.powerUp === 'freeze' ? '❄' : '✦'}</span>
      )}
    </div>
  );
}
