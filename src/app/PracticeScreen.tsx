// src/app/PracticeScreen.tsx
import { useState } from 'react';
import { TypingExercise } from '../components/TypingExercise';
import type { SessionSnapshot } from '../engine/types';

const TARGET = 'the quick brown fox jumps over the lazy dog';

export function PracticeScreen() {
  const [result, setResult] = useState<SessionSnapshot | null>(null);
  return (
    <main className="practice">
      <h1>Free play</h1>
      <TypingExercise target={TARGET} onComplete={setResult} />
      {result && (
        <p className="done" role="status">
          Done! {Math.round(result.wpm)} WPM · {Math.round(result.accuracy * 100)}% accuracy
        </p>
      )}
    </main>
  );
}
