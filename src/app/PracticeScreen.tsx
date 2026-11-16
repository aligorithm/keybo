// src/app/PracticeScreen.tsx
import { useState } from 'react';
import { TypingExercise } from '../components/TypingExercise';
import {
  PASSAGES, getPassage, PASSAGE_CATEGORY_ORDER, PASSAGE_CATEGORY_TITLES,
} from '../curriculum/passages';
import type { SessionSnapshot } from '../engine/types';

export function PracticeScreen() {
  const [passageId, setPassageId] = useState<string | null>(null);
  const [result, setResult] = useState<SessionSnapshot | null>(null);
  const passage = getPassage(passageId);

  if (!passage) {
    return (
      <main className="practice">
        <h1>Free play</h1>
        <p className="muted">Pick a passage and type it. No stars, no rush — just you and the keys.</p>
        {PASSAGE_CATEGORY_ORDER.map((category) => (
          <section key={category} className="passage-group" aria-labelledby={`passages-${category}`}>
            <h2 id={`passages-${category}`} className="lesson-group-title">
              {PASSAGE_CATEGORY_TITLES[category]}
            </h2>
            <ul className="lesson-list">
              {PASSAGES.filter((p) => p.category === category).map((p) => (
                <li key={p.id} className="lesson-item unlocked">
                  <button className="lesson-btn" onClick={() => setPassageId(p.id)}>
                    <span>{p.title}</span>
                    <span className="lesson-side">
                      <span className="lesson-status">{p.text.length} chars</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    );
  }

  return (
    <main className="practice">
      <header className="lesson-header">
        <h1>{passage.title}</h1>
        <p className="muted">{PASSAGE_CATEGORY_TITLES[passage.category]}</p>
      </header>
      <TypingExercise target={passage.text} onComplete={setResult} />
      {result && (
        <p className="done" role="status">
          Done! {Math.round(result.wpm)} WPM · {Math.round(result.accuracy * 100)}% accuracy
        </p>
      )}
      <p>
        <button className="btn-link" onClick={() => { setPassageId(null); setResult(null); }}>
          Pick another passage
        </button>
      </p>
    </main>
  );
}
