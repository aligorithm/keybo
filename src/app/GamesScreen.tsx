// src/app/GamesScreen.tsx
import { Link } from 'react-router-dom';
import { GAME_META, isGameUnlocked } from '../games/registry';
import { useProgress } from './progress-context';
import { useSettings } from '../a11y/useSettings';

export function GamesScreen() {
  const { progress } = useProgress();
  const { settings, toggleMuted } = useSettings();

  return (
    <main className="practice">
      <h1>Games</h1>
      <p className="muted">★ {progress.points} points</p>
      <ul className="lesson-list">
        {GAME_META.map((game) => {
          const unlocked = isGameUnlocked(game.id, progress.completedLessonIds);
          return (
            <li key={game.id} className={`lesson-item ${unlocked ? 'unlocked' : 'locked'}`}>
              {unlocked ? (
                <Link className="lesson-btn" to={`/game/${game.id}`} style={{ borderColor: game.accent }}>
                  <span>{game.name}</span>
                  <span className="lesson-status">Play</span>
                </Link>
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
