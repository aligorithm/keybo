// src/app/PracticeScreen.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PracticeScreen } from './PracticeScreen';

function renderScreen() {
  return render(
    <MemoryRouter>
      <PracticeScreen />
    </MemoryRouter>,
  );
}

describe('PracticeScreen', () => {
  it('shows the prompt and a 0 WPM / 100% HUD before typing', () => {
    renderScreen();
    expect(screen.getByText(/0 WPM/i)).toBeInTheDocument();
    expect(screen.getByText(/100%/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /on-screen keyboard/i })).toBeInTheDocument();
  });

  it('advances through the prompt as the learner types', () => {
    renderScreen();
    // The default target starts with 'the quick...'. Type 't'.
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 't' }));
    });
    // First char now done -> progress 1/N. Cursor moved; active key becomes 'h'.
    const h = screen.getByText('H').closest('.key');
    expect(h?.className).toContain('key-active');
  });
});
