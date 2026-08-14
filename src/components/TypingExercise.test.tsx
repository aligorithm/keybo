// src/components/TypingExercise.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { TypingExercise } from './TypingExercise';

function typeChars(text: string) {
  for (const ch of text) {
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ch }));
    });
  }
}

describe('TypingExercise', () => {
  it('renders the HUD and prompt, starts at 0 WPM / 100%', () => {
    render(<TypingExercise target="hi" />);
    expect(screen.getByText(/0 WPM/i)).toBeInTheDocument();
    expect(screen.getByText(/100%/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /on-screen keyboard/i })).toBeInTheDocument();
  });

  it('calls onComplete once with the final snapshot when the target is typed', () => {
    const onComplete = vi.fn();
    render(<TypingExercise target="hi" onComplete={onComplete} />);
    typeChars('hi');
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].status).toBe('complete');
  });

  it('shows the finger hint only when showFingerHint is set', () => {
    const { rerender } = render(<TypingExercise target="a" />);
    expect(screen.queryByText(/Use /i)).toBeNull();
    rerender(<TypingExercise target="a" showFingerHint />);
    expect(screen.getByText(/Left pinky/i)).toBeInTheDocument();
  });
});
