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
  // Roll the round ONCE (lazy init) — re-rolling in the render body would swap
  // the live prompt (and reset the in-flight session) on any parent re-render.
  const [prompts] = useState(() => targets ?? randomTargets());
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
      // Keep the summary display in sync with the final target (points math above
      // already uses the recomputed values; mirror them into state).
      setFirstTry(firstTryCount);
      setBest(bestStreak);
      setStreak(attempts === 1 ? streak + 1 : 0);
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
