// src/app/LessonScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { App } from './App';
import { ProgressProvider } from './progress-context';
import { LessonScreen } from './LessonScreen';

function typeChars(text: string) {
  for (const ch of text) {
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
  }
}

function renderLesson(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/lesson/${id}`]}>
      <ProgressProvider>
        <Routes><Route path="/lesson/:id" element={<LessonScreen />} /></Routes>
      </ProgressProvider>
    </MemoryRouter>,
  );
}

function renderAppAt(path: string) {
  window.history.replaceState({}, '', path);
  return render(<App />);
}

describe('LessonScreen', () => {
  beforeEach(() => localStorage.clear());

  it('shows the first drill and advances through all drills to completion', () => {
    renderLesson('home'); // drills: 'asdf jkl;', 'asdf jkl; ;lkj fdsa', 'sad lad dad jak; fall asks'
    expect(screen.getByText(/Drill 1 of 3/i)).toBeInTheDocument();
    typeChars('asdf jkl;');
    expect(screen.getByText(/Drill 2 of 3/i)).toBeInTheDocument();
    typeChars('asdf jkl; ;lkj fdsa');
    expect(screen.getByText(/Drill 3 of 3/i)).toBeInTheDocument();
    typeChars('sad lad dad jak; fall asks');
    expect(screen.getByText(/Lesson complete/i)).toBeInTheDocument();
  });

  it('remounts on param-only navigation, so the next lesson starts at Drill 1', () => {
    localStorage.setItem(
      'keybo:progress',
      JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null }),
    );
    renderAppAt('/lesson/home');
    typeChars('asdf jkl;');
    typeChars('asdf jkl; ;lkj fdsa');
    typeChars('sad lad dad jak; fall asks');
    expect(screen.getByText(/Lesson complete/i)).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: /Next: Top row/i }).click());
    expect(screen.getByText(/Drill 1 of 3/i)).toBeInTheDocument();
    expect(screen.queryByText(/Lesson complete/i)).not.toBeInTheDocument();
  });

  it('redirects to /lessons for an unknown lesson id', () => {
    render(
      <MemoryRouter initialEntries={['/lesson/nope']}>
        <ProgressProvider>
          <Routes>
            <Route path="/lesson/:id" element={<LessonScreen />} />
            <Route path="/lessons" element={<div>lessons list</div>} />
          </Routes>
        </ProgressProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('lessons list')).toBeInTheDocument();
  });
});
