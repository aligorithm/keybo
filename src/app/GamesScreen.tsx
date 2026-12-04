// src/app/GamesScreen.tsx
import { Link } from 'react-router-dom';
import { GAME_META, isGameUnlocked } from '../games/registry';
import { MAX_GAME_LEVEL } from '../storage/progress';
import { useProgress } from './progress-context';
import { useSettings } from '../a11y/useSettings';

export function GamesScreen() {
  const { progress } = useProgress();
  const { settings, toggleMuted } = useSettings();
  const overallBest = Math.max(0, ...Object.values(progress.bests));

  return (
    <main className="practice">
      <h1>Games</h1>
      <p className="muted">
        ★ {progress.points} points{overallBest > 0 ? ` · best round ${overallBest}` : ''}
      </p>
      <ul className="lesson-list">
        {GAME_META.map((game) => {
          const unlocked = isGameUnlocked(game.id, progress.completedLessonIds);
          const maxLevel = progress.levels[game.id] ?? 1;
          return (
            <li key={game.id} className={`lesson-item ${unlocked ? 'unlocked' : 'locked'}`}>
              {unlocked ? (
                <>
                  <Link className="lesson-btn" to={`/game/${game.id}`} style={{ borderColor: game.accent }}>
                    <span>{game.name}</span>
                    <span className="lesson-status">
                      Play{progress.bests[game.id] ? ` · best ★${progress.bests[game.id]}` : ''}
                    </span>
                  </Link>
                  {game.leveled && (
                    <span className="level-row">
                      {Array.from({ length: maxLevel }, (_, i) => i + 1).map((n) => (
                        <Link
                          key={n}
                          className="level-dot"
                          to={`/game/${game.id}?level=${n}`}
                          aria-label={`${game.name} level ${n}`}
                        >
                          {n}
                        </Link>
                      ))}
                      <span className="level-count muted">{maxLevel}/{MAX_GAME_LEVEL}</span>
                    </span>
                  )}
                </>
              ) : (
                <div className="lesson-btn" aria-disabled="true">
                  <span>{game.name}</span>
                  <span className="lesson-status">🔒 Locked</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p><Link className="btn-link" to="/lessons">Back to lessons</Link></p>
      <label className="toggle">
        <input type="checkbox" checked={settings.muted} onChange={toggleMuted} />
        Mute sounds
      </label>
    </main>
  );
}
