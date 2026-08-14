// src/components/TypingExercise.tsx
import { useCallback, useEffect, useRef } from 'react';
import { useTypingSession } from '../react/useTypingSession';
import { useKeystrokeCapture } from '../react/useKeystrokeCapture';
import { Keyboard } from './Keyboard';
import { FingerHint } from './FingerHint';
import type { SessionSnapshot } from '../engine/types';

interface TypingExerciseProps {
  target: string;
  onComplete?: (snapshot: SessionSnapshot) => void;
  showFingerHint?: boolean;
}

export function TypingExercise({ target, onComplete, showFingerHint = false }: TypingExerciseProps) {
  const { session, snapshot } = useTypingSession({ target });
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  // Fire onComplete exactly once per completion; reset when a new target resets to idle.
  const calledRef = useRef(false);
  useEffect(() => {
    if (snapshot.status === 'complete') {
      if (!calledRef.current) {
        calledRef.current = true;
        onComplete?.(snapshot);
      }
    } else {
      calledRef.current = false;
    }
  }, [snapshot, onComplete]);

  const activeChar = snapshot.status === 'complete' ? null : target[snapshot.cursor] ?? null;

  return (
    <div className="exercise">
      <header className="hud">
        <span className="hud-stat">{Math.round(snapshot.wpm)} WPM</span>
        <span className="hud-stat">{Math.round(snapshot.accuracy * 100)}%</span>
        <span className="hud-stat">{snapshot.cursor}/{snapshot.target.length}</span>
      </header>
      {showFingerHint && <FingerHint char={activeChar} />}
      <p className="prompt" aria-live="polite">
        {snapshot.target.split('').map((ch, i) => {
          const classes = ['char'];
          if (i < snapshot.cursor) classes.push('char-done');
          else if (i === snapshot.cursor && snapshot.status !== 'complete') classes.push('char-current');
          return <span className={classes.join(' ')} key={i}>{ch === ' ' ? ' ' : ch}</span>;
        })}
      </p>
      <Keyboard activeChar={activeChar} lastKey={snapshot.lastKey} />
    </div>
  );
}
