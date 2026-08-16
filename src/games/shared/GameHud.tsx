// src/games/shared/GameHud.tsx
interface GameHudProps {
  title: string;
  stat: string;
  points: number;
  onExit: () => void;
}

export function GameHud({ title, stat, points, onExit }: GameHudProps) {
  return (
    <header className="game-hud">
      <button className="btn-link" onClick={onExit}>Exit</button>
      <span className="game-hud-title">{title}</span>
      <span className="game-hud-stat">{stat}</span>
      <span className="game-hud-points"><span aria-hidden="true">★</span> {points} points</span>
    </header>
  );
}
