// src/app/LessonScreen.tsx
import { useState } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { getLesson, LESSONS } from '../curriculum/lessons';
import { TypingExercise } from '../components/TypingExercise';
import { useProgress } from './progress-context';
import { weakestKeys } from '../engine/stats';
import type { SessionSnapshot } from '../engine/types';

export function LessonScreen() {
  const { id = '' } = useParams();
  const lesson = getLesson(id);
  const navigate = useNavigate();
  const { finishLesson, addKeyStats } = useProgress();

  const [drillIndex, setDrillIndex] = useState(0);
  const [done, setDone] = useState(false);

  if (!lesson) return <Navigate to="/lessons" replace />;

  const isLast = drillIndex >= lesson.drills.length - 1;
  const lessonId = lesson.id;

  const handleComplete = (snapshot: SessionSnapshot) => {
    addKeyStats(snapshot.keyStats);
    if (!isLast) {
      setDrillIndex((i) => i + 1);
    } else {
      finishLesson(lessonId);
      setDone(true);
    }
  };

  return (
    <main className="practice">
      <header className="lesson-header">
        <h1>{lesson.title}</h1>
        <p className="muted">Drill {drillIndex + 1} of {lesson.drills.length}</p>
      </header>

      {done ? (
        <LessonSummary lessonId={lesson.id} />
      ) : (
        <TypingExercise
          key={drillIndex}
          target={lesson.drills[drillIndex]}
          showFingerHint
          onComplete={handleComplete}
        />
      )}

      <p><button className="btn-link" onClick={() => navigate('/lessons')}>Back to lessons</button></p>
    </main>
  );
}

function LessonSummary({ lessonId }: { lessonId: string }) {
  const { progress } = useProgress();
  const navigate = useNavigate();
  const weak = weakestKeys(progress.keyStats, 3);
  const idx = LESSONS.findIndex((l) => l.id === lessonId);
  const next = idx >= 0 && idx < LESSONS.length - 1 ? LESSONS[idx + 1] : null;
  return (
    <section className="summary" role="status">
      <h2 className="done">Lesson complete!</h2>
      {weak.length > 0 && <p className="muted">Keys to practice: {weak.join(', ')}</p>}
      {next ? (
        <button className="btn" onClick={() => navigate(`/lesson/${next.id}`)}>
          Next: {next.title}
        </button>
      ) : (
        <p className="muted">You've finished every lesson — nice work!</p>
      )}
    </section>
  );
}
