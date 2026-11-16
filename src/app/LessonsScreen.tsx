// src/app/LessonsScreen.tsx
import { useNavigate, Link } from 'react-router-dom';
import {
  LESSONS, LESSON_GROUP_ORDER, LESSON_GROUP_TITLES, starDisplay,
} from '../curriculum/lessons';
import { useProgress } from './progress-context';
import { useSettings } from '../a11y/useSettings';

export function isLessonUnlocked(index: number, completedIds: string[]): boolean {
  if (index === 0) return true;
  return completedIds.includes(LESSONS[index - 1].id);
}

function difficultyDots(difficulty: 1 | 2 | 3): string {
  return '●'.repeat(difficulty) + '○'.repeat(3 - difficulty);
}

export function LessonsScreen() {
  const { progress } = useProgress();
  const { settings, toggleReducedMotion } = useSettings();
  const navigate = useNavigate();

  return (
    <main className="practice">
      <img src="/keybo-logo.svg" alt="" width={80} />
      <h1>Lessons</h1>
      {LESSON_GROUP_ORDER.map((group) => {
        const lessons = LESSONS.filter((l) => l.group === group);
        if (lessons.length === 0) return null;
        return (
          <section key={group} className="lesson-group" aria-labelledby={`group-${group}`}>
            <h2 id={`group-${group}`} className="lesson-group-title">{LESSON_GROUP_TITLES[group]}</h2>
            <ul className="lesson-list">
              {lessons.map((lesson) => {
                const i = LESSONS.indexOf(lesson);
                const done = progress.completedLessonIds.includes(lesson.id);
                const unlocked = isLessonUnlocked(i, progress.completedLessonIds);
                const best = progress.lessonStars[lesson.id] ?? 0;
                const status = done
                  ? lesson.timed && best > 0 ? `✓ ${starDisplay(best)}` : '✓ Done'
                  : unlocked ? 'Start' : '🔒 Locked';
                return (
                  <li key={lesson.id} className={`lesson-item ${unlocked ? 'unlocked' : 'locked'}`}>
                    {unlocked ? (
                      <button
                        className="lesson-btn"
                        onClick={() => { void navigate(`/lesson/${lesson.id}`); }}
                        aria-label={`${lesson.title}, difficulty ${lesson.difficulty} of 3, ${status}`}
                      >
                        <span>{lesson.title}</span>
                        <span className="lesson-side">
                          <span className="lesson-difficulty" aria-hidden="true">
                            {difficultyDots(lesson.difficulty)}
                          </span>
                          <span className="lesson-status">{status}</span>
                        </span>
                      </button>
                    ) : (
                      <div className="lesson-btn" aria-disabled="true">
                        <span>{lesson.title}</span>
                        <span className="lesson-side">
                          <span className="lesson-difficulty" aria-hidden="true">
                            {difficultyDots(lesson.difficulty)}
                          </span>
                          <span className="lesson-status">{status}</span>
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p><Link className="btn-link" to="/practice">Free play</Link></p>
      <p><Link className="btn-link" to="/games">Games</Link></p>
      <label className="toggle">
        <input type="checkbox" checked={settings.reducedMotion} onChange={toggleReducedMotion} />
        Reduced motion
      </label>
    </main>
  );
}
