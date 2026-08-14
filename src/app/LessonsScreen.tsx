// src/app/LessonsScreen.tsx
import { useNavigate, Link } from 'react-router-dom';
import { LESSONS } from '../curriculum/lessons';
import { useProgress } from './progress-context';
import { useSettings } from '../a11y/useSettings';

export function isLessonUnlocked(index: number, completedIds: string[]): boolean {
  if (index === 0) return true;
  return completedIds.includes(LESSONS[index - 1].id);
}

export function LessonsScreen() {
  const { progress } = useProgress();
  const { settings, toggleReducedMotion } = useSettings();
  const navigate = useNavigate();

  return (
    <main className="practice">
      <img src="/keybo-logo.svg" alt="" width={80} />
      <h1>Lessons</h1>
      <ul className="lesson-list">
        {LESSONS.map((lesson, i) => {
          const done = progress.completedLessonIds.includes(lesson.id);
          const unlocked = isLessonUnlocked(i, progress.completedLessonIds);
          const status = done ? '✓ Done' : unlocked ? 'Start' : '🔒 Locked';
          return (
            <li key={lesson.id} className={`lesson-item ${unlocked ? 'unlocked' : 'locked'}`}>
              {unlocked ? (
                <button className="lesson-btn" onClick={() => navigate(`/lesson/${lesson.id}`)}>
                  <span>{lesson.title}</span>
                  <span className="lesson-status">{status}</span>
                </button>
              ) : (
                <div className="lesson-btn" aria-disabled="true">
                  <span>{lesson.title}</span>
                  <span className="lesson-status">{status}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p><Link className="btn-link" to="/practice">Free play</Link></p>
      <p><Link className="btn-link" to="/games">Games</Link></p>
      <label className="toggle">
        <input type="checkbox" checked={settings.reducedMotion} onChange={toggleReducedMotion} />
        Reduced motion
      </label>
    </main>
  );
}
