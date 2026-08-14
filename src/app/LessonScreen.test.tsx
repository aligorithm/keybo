// src/app/LessonScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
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
