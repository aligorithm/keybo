// src/app/LessonScreen.tsx
import { useEffect, useState } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { getLesson, LESSONS, starsForTime, starDisplay } from '../curriculum/lessons';
import { TypingExercise } from '../components/TypingExercise';
import { useProgress } from './progress-context';
import { weakestKeys } from '../engine/stats';
import type { Lesson } from '../curriculum/types';
import type { SessionSnapshot } from '../engine/types';

export function LessonScreen() {
  const { id = '' } = useParams();
  const lesson = getLesson(id);
  const navigate = useNavigate();
  const { finishLesson, addKeyStats } = useProgress();

  const [drillIndex, setDrillIndex] = useState(0);
  const [done, setDone] = useState(false);
  // Timed lessons: total time across drills, accumulated as each drill
  // completes (state, so the summary re-renders the moment it changes).
  const [elapsedMs, setElapsedMs] = useState(0);

  if (!lesson) return <Navigate to="/lessons" replace />;

  const isLast = drillIndex >= lesson.drills.length - 1;
  const lessonId = lesson.id;

  const handleComplete = (snapshot: SessionSnapshot) => {
    addKeyStats(snapshot.keyStats);
    setElapsedMs((t) => t + snapshot.elapsedMs);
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
        {lesson.description && done === false && <p className="muted">{lesson.description}</p>}
      </header>

      {done ? (
        <LessonSummary lesson={lesson} totalMs={elapsedMs} />
      ) : (
        <TypingExercise
          key={drillIndex}
          target={lesson.drills[drillIndex]}
          showFingerHint
          onComplete={handleComplete}
        />
      )}

      <p><button className="btn-link" onClick={() => { void navigate('/lessons'); }}>Back to lessons</button></p>
    </main>
  );
}

function LessonSummary({ lesson, totalMs }: { lesson: Lesson; totalMs: number }) {
  const { progress, saveLessonStars } = useProgress();
  const navigate = useNavigate();
  const weak = weakestKeys(progress.keyStats, 3);
  const idx = LESSONS.findIndex((l) => l.id === lesson.id);
  const next = idx >= 0 && idx < LESSONS.length - 1 ? LESSONS[idx + 1] : null;

  const stars = lesson.timed ? starsForTime(totalMs / 1000, lesson.timed) : null;

  // Bank the best rating once; saveLessonStars never lowers it, so re-running
  // this effect after the progress update is a no-op.
  useEffect(() => {
    if (stars !== null) saveLessonStars(lesson.id, stars);
  }, [stars, lesson.id, saveLessonStars]);

  return (
    <section className="summary" role="status">
      <h2 className="done">Lesson complete!</h2>
      {stars !== null && (
        <p className="stars" aria-label={`${stars} of 3 stars in ${Math.round(totalMs / 1000)} seconds`}>
          {starDisplay(stars)}
          <span className="muted"> · {Math.round(totalMs / 1000)}s</span>
        </p>
      )}
      {weak.length > 0 && <p className="muted">Keys to practice: {weak.join(', ')}</p>}
      {next ? (
        <button className="btn" onClick={() => { void navigate(`/lesson/${next.id}`); }}>
          Next: {next.title}
        </button>
      ) : (
        <p className="muted">You've finished every lesson — nice work!</p>
      )}
    </section>
  );
}
