// src/app/App.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('App routing', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('shows onboarding at "/" when not yet onboarded', () => {
    render(<App />);
    expect(screen.getByText(/Welcome to Keybo/i)).toBeInTheDocument();
  });

  it('redirects to /lessons at "/" once onboarded', () => {
    localStorage.setItem(
      'keybo:progress',
      JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null }),
    );
    render(<App />);
    expect(screen.getByText('Lessons')).toBeInTheDocument();
  });
});
