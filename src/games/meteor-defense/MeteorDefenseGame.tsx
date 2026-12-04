// src/games/meteor-defense/MeteorDefenseGame.tsx
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useGameLoop } from '../shared/useGameLoop';
import { useProgress } from '../../app/progress-context';
import { useSettings } from '../../a11y/useSettings';
import { gameWords, spaceWords, shuffle } from '../shared/word-banks';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';
import {
  MeteorDefenseLogic, MAX_SHIELDS, METEOR_KM_AT_SPAWN,
  type PowerKind,
} from './logic';
import { MeteorScene } from './scene';
import { meteorLevel, MAX_LEVEL } from './levels';

/** Reduced-motion mode ticks the sim in calm discrete steps (like word rain). */
const REDUCED_TICK_MS = 200;

interface MeteorDefenseGameProps {
  /** Ladder rung 1..10; defaults to the highest unlocked level. */
  level?: number;
  /** Overrides the word pool (tests). */
  words?: string[];
  /** Overrides the harder golden-meteor pool (tests). */
  powerWords?: string[];
  /** Overrides power-up tagging (tests). */
  powerUpFor?: (word: string, spawnIndex: number) => PowerKind | null;
  /** Survive this many waves to win; default: endless defense. */
  wavesToWin?: number;
  /** Fixed-interval sim ticking instead of RAF (reduced motion and tests). */
  fixedTickMs?: number;
}

export function MeteorDefenseGame({
  level = undefined,
  words = undefined,
  powerWords = undefined,
  powerUpFor = undefined,
  wavesToWin = undefined,
  fixedTickMs = undefined,
}: MeteorDefenseGameProps) {
  const navigate = useNavigate();
  const { progress, addPoints, completeLevel, recordGameScore } = useProgress();
  const { settings } = useSettings();
  const lvl = level ?? progress.levels['meteor-defense'] ?? 1;
  const tuning = meteorLevel(lvl);

  const [announce, setAnnounce] = useState('');
  const [banked, setBanked] = useState(0);
  // Best score when the round started — the summary compares against it.
  const [bestAtStart, setBestAtStart] = useState(() => progress.bests['meteor-defense'] ?? 0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<MeteorScene | null>(null);
  const [glAvailable, setGlAvailable] = useState(false);

  // The sim and its event wiring. Events drive sfx, scene effects, point
  // banking (per word, so quitting never forfeits earned words) and the
  // screen-reader announcements.
  const makeLogic = useCallback(() => {
    return new MeteorDefenseLogic(
      {
        // This game's own slice at the level's tier plus the space-themed
        // pack, shuffled fresh every run so no two defenses deal the same sky.
        words: words ?? shuffle([...gameWords('meteor-defense', tuning.tier), ...spaceWords()]),
        // Golden meteors cost a trickier word: the longer half of the space
        // pack, shuffled so repairs/bursts/beams don't always ride the same word.
        powerWords: powerWords ?? shuffle(spaceWords().filter((w) => w.length >= 6)),
        tier: tuning.tier,
        fallTimeScale: tuning.fallScale * (settings.reducedMotion ? 1.4 : 1),
        wavesToWin: wavesToWin ?? tuning.wavesToWin,
        powerUpFor,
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
          case 'powerup':
            if (e.scoreGained > 0) {
              addPoints(e.scoreGained);
              setBanked((b) => b + e.scoreGained);
            }
            if (e.kind === 'repair') {
              sfx.play('boost');
              setAnnounce(`Shield restored! ${e.shields} of ${MAX_SHIELDS} shields.`);
            } else if (e.kind === 'burst') {
              sfx.play('boom');
              sceneRef.current?.ionBurst();
              setAnnounce(`Ion burst! ${e.popped} extra meteors popped. ${e.scoreGained} points.`);
            } else {
              sfx.play('boost');
              setAnnounce('Tractor beam! The meteors slow down.');
            }
            break;
          case 'expired':
            sfx.play('pop');
            setAnnounce(`The golden meteor ${e.word} burned out harmlessly.`);
            break;
          case 'landed':
            sfx.play('impact');
            sceneRef.current?.stationHit();
            setAnnounce(`${e.word} hit the base. ${e.shieldsLeft} of ${MAX_SHIELDS} shields left.`);
            break;
          case 'wave':
            sfx.play('boost');
            setAnnounce(`Wave ${e.wave} incoming!`);
            break;
          case 'won':
            sfx.play('celebrate');
            sceneRef.current?.celebrate();
            completeLevel('meteor-defense', lvl);
            recordGameScore('meteor-defense', e.score);
            setAnnounce(`Sector saved! ${e.destroyed} meteors blasted, ${e.score} points.`);
            break;
          case 'over':
            sfx.play('meltdown');
            sceneRef.current?.meltdown();
            recordGameScore('meteor-defense', e.score);
            setAnnounce(`All shields down. Round over. ${e.destroyed} meteors blasted, ${e.score} points.`);
            break;
        }
      },
    );
  }, [settings.reducedMotion, addPoints, completeLevel, recordGameScore, words, powerWords, powerUpFor, wavesToWin, tuning.tier, tuning.fallScale, tuning.wavesToWin, lvl]);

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
      slowMs: s.slowMs,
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
    setBestAtStart(progress.bests['meteor-defense'] ?? 0);
    setAnnounce('New round. Type the first letter of a word to lock on!');
    setLogic(makeLogic());
  };

  const stat = playing
    ? `Lv ${lvl} · Wave ${snapshot.wave}${snapshot.wavesToWin ? ` of ${snapshot.wavesToWin}` : ''} · ${snapshot.shields}/${MAX_SHIELDS} shields · ×${snapshot.combo || 1} · ${Math.round(snapshot.wpm)} wpm${snapshot.slowMs > 0 ? ' · beam' : ''}`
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
                  <li key={m.id} className={`meteor-fallback-item${m.powerUp ? ' golden' : ''}`}>
                    <span className={m.id === snapshot.target?.id ? 'meteor-word-target' : undefined}>
                      {m.word}
                      {m.powerUp && <span className="rain-power" aria-hidden="true">✦</span>}
                    </span>
                    <span className="meteor-km">{(METEOR_KM_AT_SPAWN * (1 - m.progress)).toFixed(1)} km</span>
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
          <h2 className="done">
            {snapshot.status === 'won'
              ? 'Sector saved! 🛡'
              : snapshot.destroyed > 0 ? 'Base defended!' : 'The base needs you — try again!'}
          </h2>
          <p className="muted">
            {snapshot.destroyed} meteors blasted · {snapshot.missed} landed · best combo ×{snapshot.bestCombo}
            {snapshot.wavesToWin ? ` · wave ${snapshot.status === 'won' ? snapshot.wavesToWin : snapshot.wave} of ${snapshot.wavesToWin}` : ''}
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
              <Link className="btn" to={`/game/meteor-defense?level=${lvl + 1}`}>Next level</Link>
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
