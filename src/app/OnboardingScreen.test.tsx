// src/app/OnboardingScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProgressProvider } from './progress-context';
import { OnboardingScreen } from './OnboardingScreen';

function renderOnboarding() {
  return render(
    <MemoryRouter>
      <ProgressProvider><OnboardingScreen /></ProgressProvider>
    </MemoryRouter>,
  );
}

describe('OnboardingScreen', () => {
  beforeEach(() => localStorage.clear());

  it('starts at the welcome step and advances through the intro', () => {
    renderOnboarding();
    expect(screen.getByRole('heading', { level: 1, name: /Welcome to Keybo/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Home row/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Baseline test/i })).toBeInTheDocument();
  });

  it('marks onboarded on Skip', () => {
    renderOnboarding();
    fireEvent.click(screen.getByRole('button', { name: /Skip/i }));
    expect(JSON.parse(localStorage.getItem('keybo:progress') ?? '{}').onboarded).toBe(true);
  });
});
