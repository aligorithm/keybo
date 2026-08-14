// src/games/shared/GameHud.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GameHud } from './GameHud';

describe('GameHud', () => {
  it('renders title, stat, and points with icon+label (not color alone)', () => {
    render(<GameHud title="Word rain" stat="7 words" points={120} onExit={() => {}} />);
    expect(screen.getByText('Word rain')).toBeInTheDocument();
    expect(screen.getByText('7 words')).toBeInTheDocument();
    expect(screen.getByText(/120/)).toBeInTheDocument();
    expect(screen.getByText(/points/i)).toBeInTheDocument();
  });
  it('calls onExit when Exit is clicked', () => {
    const onExit = vi.fn();
    render(<GameHud title="t" stat="s" points={0} onExit={onExit} />);
    fireEvent.click(screen.getByRole('button', { name: /exit/i }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
