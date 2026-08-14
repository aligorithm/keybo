// src/app/PracticeScreen.tsx
import { useCallback } from 'react';
import { useTypingSession } from '../react/useTypingSession';
import { useKeystrokeCapture } from '../react/useKeystrokeCapture';
import { Keyboard } from '../components/Keyboard';

const TARGET = 'the quick brown fox jumps over the lazy dog';

export function PracticeScreen() {
  const { session, snapshot } = useTypingSession({ target: TARGET });
  const activeChar = snapshot.status === 'complete' ? null : TARGET[snapshot.cursor] ?? null;
  const onChar = useCallback((c: string) => session.handleKey(c), [session]);
  useKeystrokeCapture(onChar, snapshot.status !== 'complete');

  return (
    <main className="practice">
      <header className="hud">
        <span className="hud-stat">{Math.round(snapshot.wpm)} WPM</span>
        <span className="hud-stat">{Math.round(snapshot.accuracy * 100)}%</span>
        <span className="hud-stat">{snapshot.cursor}/{snapshot.target.length}</span>
      </header>

      <p className="prompt" aria-live="polite">
        {snapshot.target.split('').map((ch, i) => {
          const classes = ['char'];
          if (i < snapshot.cursor) classes.push('char-done');
          else if (i === snapshot.cursor && snapshot.status !== 'complete') classes.push('char-current');
          return <span className={classes.join(' ')} key={i}>{ch === ' ' ? ' ' : ch}</span>;
        })}
      </p>

      <Keyboard activeChar={activeChar} lastKey={snapshot.lastKey} />

      {snapshot.status === 'complete' && (
        <p className="done" role="status">
          Done! {Math.round(snapshot.wpm)} WPM · {Math.round(snapshot.accuracy * 100)}% accuracy
        </p>
      )}
    </main>
  );
}
