// src/games/meteor-defense/MeteorDefenseGame.tsx
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useGameLoop } from '../shared/useGameLoop';
import { useProgress } from '../../app/progress-context';
import { useSettings } from '../../a11y/useSettings';
import { gameWords, spaceWords, shuffle, tierForLessons } from '../shared/word-banks';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';
import { MeteorDefenseLogic, MAX_SHIELDS } from './logic';
import { MeteorScene } from './scene';

/** Reduced-motion mode ticks the sim in calm discrete steps (like word rain). */
const REDUCED_TICK_MS = 200;

interface MeteorDefenseGameProps {
  /** Overrides the word pool (tests). */
  words?: string[];
  /** Fixed-interval sim ticking instead of RAF (reduced motion and tests). */
  fixedTickMs?: number;
}

export function MeteorDefenseGame({ words = undefined, fixedTickMs = undefined }: MeteorDefenseGameProps) {
  const navigate = useNavigate();
  const { progress, addPoints } = useProgress();
  const { settings } = useSettings();

  const [announce, setAnnounce] = useState('');
  const [banked, setBanked] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<MeteorScene | null>(null);
  const [glAvailable, setGlAvailable] = useState(false);

  // The sim and its event wiring. Events drive sfx, scene effects, point
  // banking (per word, so quitting never forfeits earned words) and the
  // screen-reader announcements.
  const makeLogic = useCallback(() => {
    const tier = tierForLessons(progress.completedLessonIds);
    return new MeteorDefenseLogic(
      {
        // This game's own slice plus the space-themed pack, shuffled fresh
        // every run so no two defenses deal the same sky.
        words: words ?? shuffle([...gameWords('meteor-defense', tier), ...spaceWords()]),
        tier,
        fallTimeScale: settings.reducedMotion ? 1.4 : 1,
      },
      (e) => {
        switch (e.type) {
          case 'key':
            sfx.play(e.correct ? 'zap' : 'error');
            if (e.correct && e.at) sceneRef.current?.zap(e.at);
            break;
          case 'destroyed':
            sfx.play('boom');
            sceneRef.current?.explode(e.at);
            addPoints(e.scoreGained);
            setBanked((b) => b + e.scoreGained);
            setAnnounce(`Blasted ${e.word}${e.combo > 1 ? `, combo ${e.combo}` : ''}. ${e.scoreGained} points.`);
            break;
          case 'landed':
            sfx.play('boom');
            sceneRef.current?.explode(e.at);
            setAnnounce(`${e.word} hit the base. ${e.shieldsLeft} of ${MAX_SHIELDS} shields left.`);
            break;
          case 'wave':
            sfx.play('boost');
            setAnnounce(`Wave ${e.wave} incoming!`);
            break;
          case 'over':
            if (e.score > 0) sfx.play('celebrate');
            setAnnounce(`Round over. ${e.destroyed} meteors blasted, ${e.score} points.`);
            break;
        }
      },
    );
  }, [progress.completedLessonIds, settings.reducedMotion, addPoints, words]);

  // The lazy initializer pattern is idiomatic; makeLogic only touches refs
  // inside event callbacks fired after render, never during initialization.
  // eslint-disable-next-line react-hooks/refs
  const [logic, setLogic] = useState(makeLogic);
  const snapshot = useSyncExternalStore(logic.subscribe, logic.getSnapshot);
  const playing = snapshot.status === 'playing';

  // Canvas + scene lifecycle. WebGL may be unavailable (jsdom, old browsers);
  // the DOM fallback below renders the same logic state without it. Rebuilt
  // whenever the canvas remounts (round over unmounts it, play-again remounts).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const scene = new MeteorScene(canvas, { reducedMotion: settings.reducedMotion });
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
      meteors: logic.liveMeteors(),
      targetId: s.target?.id ?? null,
      targetTyped: s.target?.typed ?? 0,
      shields: s.shields,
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
    setAnnounce('New round. Type the first letter of a word to lock on!');
    setLogic(makeLogic());
  };

  const stat = playing
    ? `Wave ${snapshot.wave} · ${snapshot.shields}/${MAX_SHIELDS} shields · ×${snapshot.combo || 1} · ${Math.round(snapshot.wpm)} wpm`
    : 'Over';

  const incoming = [...snapshot.meteors].sort((a, b) => b.progress - a.progress).slice(0, 4);

  return (
    <main className="practice">
      <GameHud title="Meteor defense" stat={stat} points={banked} onExit={() => { void navigate('/games'); }} />
      {playing ? (
        <>
          <div
            className="meteor-stage"
            data-testid="meteor-stage"
            role="img"
            aria-label="Meteor defense scene. Incoming words are listed below."
          >
            <canvas ref={canvasRef} aria-hidden="true" />
            {!glAvailable && (
              <ul className="meteor-fallback" data-testid="meteor-fallback">
                {incoming.map((m) => (
                  <li key={m.id} className="meteor-fallback-item">
                    <span className={m.id === snapshot.target?.id ? 'meteor-word-target' : undefined}>{m.word}</span>
                    <span className="meter" aria-hidden="true"><span className="meter-fill" style={{ width: `${Math.min(100, m.progress * 100)}%` }} /></span>
                  </li>
                ))}
                {incoming.length === 0 && <li className="muted">Scanning the sky…</li>}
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
            <p className="muted">Type the first letter of a word to lock on!</p>
          )}
        </>
      ) : (
        <section className="summary" role="status">
          <h2 className="done">{snapshot.destroyed > 0 ? 'Base defended!' : 'The base needs you — try again!'}</h2>
          <p className="muted">
            {snapshot.destroyed} meteors blasted · {snapshot.missed} landed · best combo ×{snapshot.bestCombo}
          </p>
          <p className="done">
            {Math.round(snapshot.wpm)} WPM · {Math.round(snapshot.accuracy * 100)}% accuracy
          </p>
          <p className="done">{banked} points</p>
          <div className="summary-actions">
            <button className="btn" onClick={playAgain}>Play again</button>
            <button className="btn-link" onClick={() => { void navigate('/games'); }}>Back to games</button>
          </div>
        </section>
      )}
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
    </main>
  );
}
