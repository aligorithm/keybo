// src/app/OnboardingScreen.tsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Keyboard } from '../components/Keyboard';
import { TypingExercise } from '../components/TypingExercise';
import { useProgress } from './progress-context';
import type { SessionSnapshot } from '../engine/types';

const BASELINE_TARGET = 'the quick brown fox';

export function OnboardingScreen() {
  const { onboard, saveBaseline } = useProgress();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [baseline, setBaseline] = useState<SessionSnapshot | null>(null);

  function finish() {
    onboard();
    void navigate('/lessons');
  }

  if (step === 0) {
    return (
      <main className="practice onboarding">
        <h1>Welcome to Keybo</h1>
        <p className="muted">Let's learn to type with all ten fingers.</p>
        <div className="keyboard-preview"><Keyboard activeChar="a" lastKey={null} /></div>
        <p className="muted">The colored keys show which finger presses each key.</p>
        <button className="btn" onClick={() => setStep(1)}>Next</button>
        <button className="btn-link" onClick={finish}>Skip</button>
      </main>
    );
  }

  if (step === 1) {
    return (
      <main className="practice onboarding">
        <h1>Home row</h1>
        <p className="muted">
          Rest your fingers on <strong>asdf</strong> (left hand) and <strong>jkl;</strong> (right hand). That's home row.
        </p>
        <div className="keyboard-preview"><Keyboard activeChar="a" lastKey={null} /></div>
        <button className="btn" onClick={() => setStep(2)}>Next</button>
        <button className="btn-link" onClick={finish}>Skip</button>
      </main>
    );
  }

  return (
    <main className="practice onboarding">
      <h1>Baseline test (optional)</h1>
      <p className="muted">Type this short sentence so Keybo knows your starting point.</p>
      {baseline ? (
        <section className="summary" role="status">
          <p className="done">
            {Math.round(baseline.wpm)} WPM · {Math.round(baseline.accuracy * 100)}% accuracy
          </p>
          <button className="btn" onClick={finish}>Start learning</button>
        </section>
      ) : (
        <>
          <TypingExercise
            target={BASELINE_TARGET}
            onComplete={(s) => {
              setBaseline(s);
              saveBaseline({ wpm: s.wpm, accuracy: s.accuracy });
            }}
          />
          <button className="btn-link" onClick={finish}>Skip for now</button>
        </>
      )}
    </main>
  );
}
