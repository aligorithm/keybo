// src/games/speed-race/SpeedRaceGame.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTypingSession } from '../../react/useTypingSession';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useProgress } from '../../app/progress-context';
import { useSettings } from '../../a11y/useSettings';
import { useGameLoop } from '../shared/useGameLoop';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';
import { RaceScene } from './scene';
import { raceLevel, pickPassage, MAX_LEVEL } from './levels';

export const RACE_PASSAGE = 'the quick brown fox jumps over the lazy dog';
const RIVAL_TICK_MS = 100;
const FINISH_POINTS = 25;
const WIN_POINTS = 75;

interface SpeedRaceGameProps {
  /** Overrides the rival's speed (tests). */
  rivalWpm?: number;
  /** Ladder rung 1..10; defaults to the highest unlocked level. */
  level?: number;
  /** Overrides the drawn passage (tests). */
  passage?: string;
}

export function SpeedRaceGame({ rivalWpm = undefined, level = undefined, passage = undefined }: SpeedRaceGameProps) {
  const navigate = useNavigate();
  const { progress, addPoints, completeLevel, recordGameScore } = useProgress();
  const { settings } = useSettings();
  const lvl = level ?? progress.levels['speed-race'] ?? 1;
  const tuning = raceLevel(lvl);
  const rival = rivalWpm ?? tuning.rivalWpm;
  const drawn = useMemo(() => pickPassage(lvl), [lvl]);
  const text = passage ?? drawn;
  // Best score when the race started — the summary compares against it.
  const [bestAtStart] = useState(() => progress.bests['speed-race'] ?? 0);

  const { session, snapshot } = useTypingSession({ target: text });
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  const [rivalProgress, setRivalProgress] = useState(0); // 0..1
  const [crawlChars, setCrawlChars] = useState(0); // idle-crawl distance, in chars
  const [outcome, setOutcome] = useState<'racing' | 'win' | 'lose'>('racing');
  const [points, setPoints] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<RaceScene | null>(null);
  const [glAvailable, setGlAvailable] = useState(false);

  const rivalTotalMs = (text.length / (rival * 5)) * 60_000;
  const crawlCharsPerTick = (tuning.crawlWpm * 5 * RIVAL_TICK_MS) / 60_000;
  // The idle crawl can coast to 99% but never finishes the race for you —
  // crossing the line is reserved for typing the passage out.
  const youProgress = snapshot.status === 'complete'
    ? 1
    : Math.min(0.99, (snapshot.cursor + crawlChars) / text.length);

  // The race state lives in refs and every setter receives a plain value.
  // outcomeRef doubles as the "already settled" guard: whichever path reaches
  // the finish first flips it, so the outcome is decided exactly once even
  // when you and the rival cross the line in the same commit.
  const outcomeRef = useRef<'racing' | 'win' | 'lose'>('racing');
  const rivalRef = useRef(0); // 0..1, only ever assigned <1 or exactly 1
  const finishAwardedRef = useRef(false);

  const settle = useCallback((won: boolean) => {
    if (outcomeRef.current !== 'racing') return;
    outcomeRef.current = won ? 'win' : 'lose';
    setPoints(won ? FINISH_POINTS + WIN_POINTS : 0);
    setOutcome(won ? 'win' : 'lose');
    if (won) {
      addPoints(FINISH_POINTS + WIN_POINTS);
      completeLevel('speed-race', lvl);
      recordGameScore('speed-race', FINISH_POINTS + WIN_POINTS);
      sceneRef.current?.celebrate();
      sfx.play('celebrate');
    } else {
      sfx.play('error');
    }
  }, [addPoints, completeLevel, recordGameScore, lvl]);

  // Rival timer + idle crawl. Like WordRain, positions advance in refs inside
  // the interval and plain values are flushed to state. When many ticks
  // coalesce into one commit (fake timers under act(), or a throttled
  // background tab), the tick that first crosses the line settles the race
  // exactly once; the ticks after it see a non-'racing' outcomeRef and do
  // nothing.
  useEffect(() => {
    if (outcome !== 'racing') return;

    const tick = () => {
      if (outcomeRef.current !== 'racing') return;
      // The car creeps forward even without typing, so a race never stalls.
      setCrawlChars((c) => c + crawlCharsPerTick);
      const next = rivalRef.current + RIVAL_TICK_MS / rivalTotalMs;
      if (next >= 1) {
        rivalRef.current = 1;
        setRivalProgress(1);
        settle(false);
      } else {
        rivalRef.current = next;
        setRivalProgress(next);
      }
    };

    const id = setInterval(tick, RIVAL_TICK_MS);
    return () => clearInterval(id);
  }, [outcome, rivalTotalMs, crawlCharsPerTick, settle]);

  // Your finish: completing the passage always earns the finish tier (25).
  // If the race is still unsettled you also beat the rival (+75 win tier).
  // If the rival already won, only the finish tier is banked — idempotently,
  // because this effect can re-run after the award. (On the win path the
  // tier is part of settle()'s 100, so nothing more is awarded here.)
  useEffect(() => {
    if (snapshot.status !== 'complete') return;
    if (outcomeRef.current === 'racing') {
      settle(true);
    } else if (outcomeRef.current === 'lose' && !finishAwardedRef.current) {
      finishAwardedRef.current = true;
      setPoints(FINISH_POINTS);
      addPoints(FINISH_POINTS);
      recordGameScore('speed-race', FINISH_POINTS);
    }
  }, [snapshot.status, settle, addPoints, recordGameScore]);

  // Canvas + scene lifecycle. WebGL may be unavailable (jsdom, old browsers);
  // the DOM fallback below renders the same race state without it.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const scene = new RaceScene(canvas, { reducedMotion: settings.reducedMotion });
      sceneRef.current = scene;
      const onResize = () => scene.resize(canvas.clientWidth, canvas.clientHeight);
      window.addEventListener('resize', onResize);
      onResize();
      // Feature detection needs the mounted canvas; state is the only way to
      // reflect the result in the render output (and gate the RAF loop, so
      // nothing schedules requestAnimationFrame when there's no scene).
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
  }, [settings.reducedMotion]);

  // RAF render loop: the scene draws whatever the race state currently is.
  // The sim itself (typing + the rival timer above) never runs in this loop.
  const draw = useCallback((dtMs: number) => {
    sceneRef.current?.render({ youProgress, rivalProgress }, dtMs);
  }, [youProgress, rivalProgress]);
  useGameLoop(draw, glAvailable);

  const stat = outcome === 'racing'
    ? `Lv ${lvl} · ${Math.round(snapshot.wpm)} WPM`
    : outcome === 'win' ? `Lv ${lvl} · Won` : `Lv ${lvl} · Lost`;

  return (
    <main className="practice">
      <GameHud title="Speed race" stat={stat} points={points} onExit={() => { void navigate('/games'); }} />
      <div
        className="race-stage"
        data-testid="race-stage"
        role="img"
        aria-label={`Speed race track. You are ${Math.round(youProgress * 100)} percent along, the rival is ${Math.round(rivalProgress * 100)} percent.`}
      >
        <canvas ref={canvasRef} aria-hidden="true" />
        {!glAvailable && (
          <div className="race-track" data-testid="race-fallback">
            <div className="race-lane">
              <div className="race-label">You</div>
              <div className="race-bar"><div className="race-fill" style={{ width: `${youProgress * 100}%` }} /></div>
            </div>
            <div className="race-lane">
              <div className="race-label">Rival</div>
              <div className="race-bar"><div className="race-fill rival" style={{ width: `${rivalProgress * 100}%` }} /></div>
            </div>
          </div>
        )}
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
          {outcome === 'win' && <p className="muted">Level {lvl} complete!</p>}
          <p className="done">{points} points</p>
          {points > bestAtStart && <p className="done new-best">New best! ★</p>}
          <div className="summary-actions">
            {outcome === 'win' && lvl < MAX_LEVEL && (
              <Link className="btn" to={`/game/speed-race?level=${lvl + 1}`}>Next level</Link>
            )}
            <button className="btn-link" onClick={() => { void navigate('/games'); }}>Back to games</button>
          </div>
        </section>
      )}
    </main>
  );
}
