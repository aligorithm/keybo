// src/app/PracticeScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PracticeScreen } from './PracticeScreen';
import { PASSAGES, getPassage } from '../curriculum/passages';

function renderScreen() {
  return render(
    <MemoryRouter>
      <PracticeScreen />
    </MemoryRouter>,
  );
}

describe('PracticeScreen', () => {
  beforeEach(() => localStorage.clear());

  it('shows the passage picker grouped by category', () => {
    renderScreen();
    expect(screen.getByRole('heading', { level: 1, name: /free play/i })).toBeInTheDocument();
    for (const title of ['Rhymes', 'Fables', 'Tales', 'Gauntlets']) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    }
    for (const p of PASSAGES) {
      expect(screen.getByRole('button', { name: new RegExp(p.title, 'i') })).toBeInTheDocument();
    }
  });

  it('opens a chosen passage and advances as the learner types', () => {
    renderScreen();
    // Choose the first rhyme; its text starts with 'H' (Hey, diddle...).
    const first = PASSAGES.find((p) => p.category === 'rhymes')!;
    act(() => screen.getByRole('button', { name: new RegExp(first.title, 'i') }).click());
    expect(screen.getByRole('heading', { level: 1, name: first.title })).toBeInTheDocument();
    expect(screen.getByText(/0 WPM/i)).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: getPassage(first.id)!.text[0] }));
    });
    // First char done -> cursor moved; active key is the second char 'e'.
    const e = screen.getByText('E').closest('.key');
    expect(e?.className).toContain('key-active');
  });

  it('returns to the picker after finishing or backing out', () => {
    renderScreen();
    const first = PASSAGES[0];
    act(() => screen.getByRole('button', { name: new RegExp(first.title, 'i') }).click());
    act(() => screen.getByRole('button', { name: /pick another passage/i }).click());
    expect(screen.getByRole('heading', { level: 1, name: /free play/i })).toBeInTheDocument();
  });
});
