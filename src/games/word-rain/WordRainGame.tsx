// src/games/word-rain/WordRainGame.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTypingSession } from '../../react/useTypingSession';
import { useKeystrokeCapture } from '../../react/useKeystrokeCapture';
import { useOnceOnComplete } from '../../react/useOnceOnComplete';
import { useProgress } from '../../app/progress-context';
import { useSettings } from '../../a11y/useSettings';
import { wordsForTier, tierForLessons } from '../shared/word-banks';
import { GameHud } from '../shared/GameHud';
import { sfx } from '../../audio/sfx';

export const FALL_MS = 9000;
const MAX_MISSES = 3;
const TICK_MS = 100;
const POOL_SIZE = 12;

export function WordRainGame({ words = undefined }: { words?: string[] }) {
  const navigate = useNavigate();
  const { progress, addPoints } = useProgress();
  const { settings } = useSettings();

  // Roll the pool ONCE (lazy init) — the tier follows lesson progress, and
  // re-rolling in the render body would swap live words on any re-render.
  const [pool] = useState(
    () => words ?? wordsForTier(tierForLessons(progress.completedLessonIds), POOL_SIZE),
  );

  const [queueIndex, setQueueIndex] = useState(0);
  const [cleared, setCleared] = useState(0);
  const [misses, setMisses] = useState(0);
  const [y, setY] = useState(0); // 0..100 (% of fall height)
  const [phase, setPhase] = useState<'playing' | 'over'>('playing');

  // Reduced motion ticks the fall in discrete 300ms steps — same math, fewer jumps.
  const tickMs = settings.reducedMotion ? 300 : TICK_MS;

  // The fall simulation lives in refs and the interval flushes plain values into
  // state. That makes landing detection batching-proof: when many ticks fire
  // inside one commit (fake timers under act(), or a throttled background tab),
  // each tick still advances the ref and counts its own landing. An effect that
  // watched only the committed `y` would see a single overshoot and undercount.
  const phaseRef = useRef<'playing' | 'over'>('playing');
  const yRef = useRef(0);
  const missesRef = useRef(0);
  const clearedRef = useRef(0);
  const queueRef = useRef(0);

  useEffect(() => {
    if (phase !== 'playing') return;
    phaseRef.current = 'playing';

    const tick = () => {
      if (phaseRef.current !== 'playing') return;
      const fallMs = Math.max(3000, FALL_MS - 300 * clearedRef.current);
      const next = yRef.current + (tickMs / fallMs) * 100;
      if (next >= 100) {
        // Landed: exactly one miss, next word, cursor back to the top.
        yRef.current = 0;
        missesRef.current += 1;
        queueRef.current += 1;
        sfx.play('error');
        if (missesRef.current >= MAX_MISSES) {
          phaseRef.current = 'over';
          // Points are awarded once, at round end: 10 per cleared word.
          const total = clearedRef.current * 10;
          addPoints(total);
          if (total > 0) sfx.play('celebrate');
        }
      } else {
        yRef.current = next;
      }
      setY(yRef.current);
      setMisses(missesRef.current);
      setQueueIndex(queueRef.current);
      setPhase(phaseRef.current);
    };

    const id = setInterval(tick, tickMs);
    return () => clearInterval(id);
  }, [phase, tickMs, addPoints]);

  const handleWordCleared = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    clearedRef.current += 1;
    queueRef.current += 1;
    yRef.current = 0;
    sfx.play('correct');
    setCleared(clearedRef.current);
    setQueueIndex(queueRef.current);
    setY(yRef.current);
  }, []);

  const word = pool[queueIndex % pool.length];
  const total = cleared * 10;

  if (phase === 'over') {
    return (
      <main className="practice">
        <GameHud title="Word rain" stat="Over" points={total} onExit={() => { void navigate('/games'); }} />
        <section className="summary" role="status">
          <h2 className="done">Round over — nice try!</h2>
          <p className="muted">{cleared} cleared · {misses} missed</p>
          <p className="done">{total} points</p>
          <button className="btn" onClick={() => { void navigate('/games'); }}>Back to games</button>
        </section>
      </main>
    );
  }

  return (
    <main className="practice">
      <GameHud
        title="Word rain"
        stat={`${cleared} cleared · ${misses}/${MAX_MISSES} missed`}
        points={0}
        onExit={() => { void navigate('/games'); }}
      />
      <div className="rain-area" data-testid="rain-area">
        <div className="rain-word" style={{ top: `${Math.min(y, 100)}%` }}>{word}</div>
        <div className="rain-ground" />
      </div>
      <FallingWord key={queueIndex} word={word} onCleared={handleWordCleared} />
      <p className="muted">Type the word before it lands!</p>
    </main>
  );
}

function FallingWord({ word, onCleared }: { word: string; onCleared: () => void }) {
  const { session, snapshot } = useTypingSession({ target: word });
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  // Wrong-key feedback: a quiet game hides mistakes. The seq guard keeps a
  // single error tone per press even while the clock re-renders snapshots.
  const lastSeq = useRef(0);
  useEffect(() => {
    const lk = snapshot.lastKey;
    if (lk && lk.seq !== lastSeq.current) {
      lastSeq.current = lk.seq;
      if (!lk.correct) sfx.play('error');
    }
  }, [snapshot.lastKey]);

  // Fire the completion callback exactly once per mounted word.
  useOnceOnComplete(snapshot.status === 'complete', onCleared);

  return null; // visual is rendered by the parent; this child only owns the session
}
