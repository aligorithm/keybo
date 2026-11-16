// src/games/road-rally/RoadRallyGame.tsx
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useGameLoop } from '../shared/useGameLoop';
import { useProgress } from '../../app/progress-context';
import { useSettings } from '../../a11y/useSettings';
import { wordsForTier, tierForLessons } from '../shared/word-banks';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';
import { RoadRallyLogic, MAX_LIVES, type RoadRallyEvent } from './logic';
import { RallyScene } from './scene';

const SPAWN_OBSTACLE_MS = 2600;
const SPAWN_RIVAL_MS = 4200;
const POOL_SIZE = 20;
/** Reduced-motion mode ticks the sim in calm discrete steps. */
const REDUCED_TICK_MS = 200;

interface RoadRallyGameProps {
  /** Overrides the word pool (tests). */
  words?: string[];
  /** Fixed-interval sim ticking instead of RAF (reduced motion and tests). */
  fixedTickMs?: number;
}

export function RoadRallyGame({ words = undefined, fixedTickMs = undefined }: RoadRallyGameProps) {
  const navigate = useNavigate();
  const { progress, addPoints } = useProgress();
  const { settings } = useSettings();

  const [announce, setAnnounce] = useState('');
  const [banked, setBanked] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<RallyScene | null>(null);
  const [glAvailable, setGlAvailable] = useState(false);

  // The sim and its event wiring. Events drive sfx, scene effects, point
  // banking (per event, so quitting never forfeits earned words) and the
  // screen-reader announcements.
  const makeLogic = useCallback(() => {
    const tier = tierForLessons(progress.completedLessonIds);
    return new RoadRallyLogic(
      {
        words: words ?? wordsForTier(tier, POOL_SIZE),
        spawnObstacleMs: SPAWN_OBSTACLE_MS,
        spawnRivalMs: SPAWN_RIVAL_MS,
      },
      (e: RoadRallyEvent) => {
        switch (e.type) {
          case 'key':
            sfx.play(e.correct ? 'zap' : 'error');
            break;
          case 'cleared':
            sfx.play('correct');
            sceneRef.current?.burst(4, 0x7fe7c4);
            addPoints(e.scoreGained);
            setBanked((b) => b + e.scoreGained);
            setAnnounce(`Swerved past ${e.word}. ${e.scoreGained} points.`);
            break;
          case 'overtake':
            sfx.play('boost');
            sceneRef.current?.burst(8, 0xffb066);
            addPoints(15);
            setBanked((b) => b + 15);
            setAnnounce('Passed a rival car! 15 points.');
            break;
          case 'crash':
            sfx.play('boom');
            sceneRef.current?.burst(6, 0xd94f4f);
            setAnnounce(`Crash! ${e.livesLeft} of ${MAX_LIVES} engines left.`);
            break;
          case 'over':
            if (e.score > 0) sfx.play('celebrate');
            setAnnounce(`Run over. ${e.distanceM.toFixed(0)} metres, ${e.score} points.`);
            break;
        }
      },
    );
  }, [progress.completedLessonIds, addPoints, words]);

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
      const scene = new RallyScene(canvas, { reducedMotion: settings.reducedMotion });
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
      obstacles: s.obstacles,
      rivals: s.rivals,
      targetId: s.target?.id ?? null,
      targetTyped: s.target?.typed ?? 0,
      distanceM: s.distanceM,
      speedMps: s.speedMps,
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
    setAnnounce('New run. Type the obstacle words to swerve — your typing is the throttle!');
    setLogic(makeLogic());
  };

  const stat = playing
    ? `${Math.round(snapshot.speedMps * 3.6)} km/h · ${snapshot.distanceM.toFixed(0)} m · ${snapshot.lives}/${MAX_LIVES} engines · ${snapshot.overtaken} passed`
    : 'Over';

  // DOM fallback: the nearest obstacles first (they're the urgent ones).
  const urgent = [...snapshot.obstacles].sort((a, b) => a.distAhead - b.distAhead).slice(0, 3);

  return (
    <main className="practice">
      <GameHud title="Road rally" stat={stat} points={banked} onExit={() => { void navigate('/games'); }} />
      {playing ? (
        <>
          <div
            className="rally-stage"
            data-testid="rally-stage"
            role="img"
            aria-label="Road rally scene. Obstacle words are listed below."
          >
            <canvas ref={canvasRef} aria-hidden="true" />
            {!glAvailable && (
              <ul className="meteor-fallback" data-testid="rally-fallback">
                {urgent.map((o) => (
                  <li key={o.id} className="meteor-fallback-item">
                    <span className={o.id === snapshot.target?.id ? 'meteor-word-target' : undefined}>{o.word}</span>
                    <span className="meter" aria-hidden="true"><span className="meter-fill" style={{ width: `${Math.max(0, 100 - (o.distAhead / 140) * 100)}%` }} /></span>
                  </li>
                ))}
                {urgent.length === 0 && <li className="muted">Open road — keep typing to build speed!</li>}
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
            <p className="muted">Type the first letter of an obstacle word to swerve past it!</p>
          )}
        </>
      ) : (
        <section className="summary" role="status">
          <h2 className="done">{snapshot.cleared > 0 ? 'Run over — nice driving!' : 'Run over — try again?'}</h2>
          <p className="muted">
            {snapshot.distanceM.toFixed(0)} m driven · {snapshot.cleared} words swerved · {snapshot.overtaken} rivals passed
          </p>
          <p className="done">
            {Math.round(snapshot.wpm)} WPM · {Math.round(snapshot.accuracy * 100)}% accuracy
          </p>
          <p className="done">{banked} points</p>
          <div className="summary-actions">
            <button className="btn" onClick={playAgain}>Drive again</button>
            <button className="btn-link" onClick={() => { void navigate('/games'); }}>Back to games</button>
          </div>
        </section>
      )}
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
    </main>
  );
}
