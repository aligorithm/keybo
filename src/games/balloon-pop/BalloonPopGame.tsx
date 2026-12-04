// src/games/balloon-pop/BalloonPopGame.tsx
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useGameLoop } from '../shared/useGameLoop';
import { useProgress } from '../../app/progress-context';
import { useSettings } from '../../a11y/useSettings';
import { gamePoolForTier } from '../shared/word-banks';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';
import { BalloonPopLogic, type BalloonPopEvent, type Balloon } from './logic';
import { BalloonScene } from './scene';
import { balloonLevel, MAX_LEVEL } from './levels';

export const ROUND_MS = 60_000;
/** Reduced-motion mode ticks the sim in calm discrete steps. */
const REDUCED_TICK_MS = 200;

interface BalloonPopGameProps {
  /** Ladder rung 1..10; defaults to the highest unlocked level. */
  level?: number;
  /** Overrides the word pool (tests). */
  words?: string[];
  /** Overrides the level's pop goal (tests). */
  goalPops?: number;
  /** Fixed-interval sim ticking instead of RAF (reduced motion and tests). */
  fixedTickMs?: number;
  /** Round length override (tests). */
  roundMs?: number;
}

export function BalloonPopGame({
  level = undefined,
  words = undefined,
  goalPops = undefined,
  fixedTickMs = undefined,
  roundMs = ROUND_MS,
}: BalloonPopGameProps) {
  const navigate = useNavigate();
  const { progress, addPoints, completeLevel, recordGameScore } = useProgress();
  const { settings } = useSettings();
  const lvl = level ?? progress.levels['balloon-pop'] ?? 1;
  const tuning = balloonLevel(lvl);

  const [announce, setAnnounce] = useState('');
  const [banked, setBanked] = useState(0);
  // Best score when the round started — the summary compares against it.
  const [bestAtStart, setBestAtStart] = useState(() => progress.bests['balloon-pop'] ?? 0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<BalloonScene | null>(null);
  const [glAvailable, setGlAvailable] = useState(false);

  // The sim and its event wiring. Events drive sfx, scene effects, point
  // banking (per pop, so quitting never forfeits earned words) and the
  // screen-reader announcements.
  const makeLogic = useCallback(() => {
    return new BalloonPopLogic(
      {
        // Length-ramped pool from this game's own word slice at the level's
        // tier: words get longer as the round progresses and never repeat
        // inside a round; a fresh shuffle each round keeps replays varied.
        words: words ?? gamePoolForTier('balloon-pop', tuning.tier),
        roundMs,
        riseMs: tuning.riseMs,
        spawnMs: tuning.spawnMs,
        goalPops: goalPops ?? tuning.popGoal,
      },
      (e: BalloonPopEvent) => {
        switch (e.type) {
          case 'key':
            sfx.play(e.correct ? 'zap' : 'error');
            break;
          case 'popped':
            sfx.play('pop');
            if (e.firework) {
              sfx.play('celebrate');
              sceneRef.current?.firework();
              setAnnounce(`Firework! ${e.word} popped, combo ${e.combo}. ${e.scoreGained} points.`);
            } else {
              setAnnounce(`Popped ${e.word}. Combo ${e.combo}. ${e.scoreGained} points.`);
            }
            const poppedBalloon: Balloon = {
              id: e.id, word: e.word, column: 2, progress: 0.5, hue: e.id % 5,
            };
            sceneRef.current?.pop(poppedBalloon, e.firework ? 0xffb066 : null);
            addPoints(e.scoreGained);
            setBanked((b) => b + e.scoreGained);
            break;
          case 'escaped':
            sfx.play('error');
            setAnnounce(`${e.word} floated away.`);
            break;
          case 'won':
            sfx.play('celebrate');
            sceneRef.current?.firework();
            completeLevel('balloon-pop', lvl);
            recordGameScore('balloon-pop', e.score);
            setAnnounce(`Level ${lvl} cleared! ${e.popped} balloons popped, ${e.score} points.`);
            break;
          case 'over':
            if (e.score > 0) sfx.play('celebrate');
            recordGameScore('balloon-pop', e.score);
            setAnnounce(`Time! ${e.popped} of ${goalPops ?? tuning.popGoal} balloons popped. ${e.score} points.`);
            break;
        }
      },
    );
  }, [addPoints, completeLevel, recordGameScore, words, roundMs, goalPops, tuning.tier, tuning.riseMs, tuning.spawnMs, tuning.popGoal, lvl]);

  // The lazy initializer runs once; makeLogic only touches refs inside event
  // callbacks fired after render, never during initialization.
  // eslint-disable-next-line react-hooks/refs
  const [logic, setLogic] = useState(makeLogic);
  const snapshot = useSyncExternalStore(logic.subscribe, logic.getSnapshot);
  const playing = snapshot.status === 'playing';

  // Canvas + scene lifecycle. WebGL may be unavailable (jsdom, old browsers);
  // the DOM fallback below renders the same logic state without it.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const scene = new BalloonScene(canvas, { reducedMotion: settings.reducedMotion });
      sceneRef.current = scene;
      const onResize = () => scene.resize(canvas.clientWidth, canvas.clientHeight);
      window.addEventListener('resize', onResize);
      onResize();
      // Feature detection needs the mounted canvas; state is the only way to
      // reflect the result in the render output.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setGlAvailable(true);
      return () => {
        window.removeEventListener('resize', onResize);
        sceneRef.current = null;
        scene.dispose();
      };
    } catch {
      setGlAvailable(false);
      return;
    }
  }, [settings.reducedMotion, playing]);

  const step = useCallback((dtMs: number) => {
    logic.tick(dtMs);
    const s = logic.getSnapshot();
    sceneRef.current?.render({
      balloons: s.balloons,
      targetId: s.target?.id ?? null,
      targetTyped: s.target?.typed ?? 0,
    }, dtMs);
  }, [logic]);

  // RAF path: smooth 3D. Fixed-tick path: discrete steps (reduced motion, tests).
  const tickMs = fixedTickMs ?? (settings.reducedMotion ? REDUCED_TICK_MS : null);
  useGameLoop(step, playing && tickMs === null);
  useEffect(() => {
    if (!playing || tickMs === null) return;
    const id = setInterval(() => step(tickMs), tickMs);
    return () => clearInterval(id);
  }, [playing, tickMs, step]);

  const onChar = useCallback((c: string) => logic.handleKey(c), [logic]);
  useKeystrokeCapture(onChar, playing);

  const playAgain = () => {
    setBanked(0);
    setBestAtStart(progress.bests['balloon-pop'] ?? 0);
    setAnnounce('New round. Type the first letter of a word to pop the balloon!');
    setLogic(makeLogic());
  };

  const stat = playing
    ? `Lv ${lvl} · ${Math.ceil(snapshot.timeLeftMs / 1000)}s · ${snapshot.popped}/${snapshot.goalPops ?? '–'} popped · ×${snapshot.combo || 1} · ${Math.round(snapshot.wpm)} wpm`
    : 'Over';

  // DOM fallback: the highest balloons first (they're the urgent ones).
  const visible = [...snapshot.balloons].sort((a, b) => b.progress - a.progress).slice(0, 4);

  return (
    <main className="practice">
      <GameHud title="Balloon pop" stat={stat} points={banked} onExit={() => { void navigate('/games'); }} />
      {playing ? (
        <>
          <div
            className="balloon-stage"
            data-testid="balloon-stage"
            role="img"
            aria-label="Balloon pop scene. Rising words are listed below."
          >
            <canvas ref={canvasRef} aria-hidden="true" />
            {!glAvailable && (
              <ul className="meteor-fallback" data-testid="balloon-fallback">
                {visible.map((b) => (
                  <li key={b.id} className="meteor-fallback-item">
                    <span className={b.id === snapshot.target?.id ? 'meteor-word-target' : undefined}>{b.word}</span>
                    <span className="meter" aria-hidden="true"><span className="meter-fill" style={{ width: `${Math.min(100, b.progress * 100)}%` }} /></span>
                  </li>
                ))}
                {visible.length === 0 && <li className="muted">Waiting for the next balloon…</li>}
              </ul>
            )}
          </div>

          {snapshot.target ? (
            <p className="prompt meteor-prompt" aria-hidden="true">
              {snapshot.target.word.split('').map((ch, i) => {
                const classes = ['char'];
                if (i < snapshot.target!.typed) classes.push('char-done');
                else if (i === snapshot.target!.typed) classes.push('char-current');
                return <span className={classes.join(' ')} key={i}>{ch}</span>;
              })}
            </p>
          ) : (
            <p className="muted">Type the first letter of a word to pop the balloon!</p>
          )}
        </>
      ) : (
        <section className="summary" role="status">
          <h2 className="done">
            {snapshot.status === 'won'
              ? `Level ${lvl} cleared! 🎈`
              : snapshot.popped > 0 ? 'Time! Nice popping!' : 'Time! Try again?'}
          </h2>
          <p className="muted">
            {snapshot.popped}{snapshot.goalPops ? ` of ${snapshot.goalPops}` : ''} balloons popped · {snapshot.escaped} floated away · best combo ×{snapshot.bestCombo}
          </p>
          <p className="done">
            {Math.round(snapshot.wpm)} WPM · {Math.round(snapshot.accuracy * 100)}% accuracy
          </p>
          <p className="done">{banked} points</p>
          {banked > bestAtStart && (
            <p className="done new-best">New best! ★</p>
          )}
          <div className="summary-actions">
            {snapshot.status === 'won' && lvl < MAX_LEVEL && (
              <Link className="btn" to={`/game/balloon-pop?level=${lvl + 1}`}>Next level</Link>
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
