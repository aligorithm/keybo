// src/app/LessonScreen.test.tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { App } from './App';
import { ProgressProvider } from './progress-context';
import { LessonScreen } from './LessonScreen';
import { getLesson } from '../curriculum/lessons';

function typeChars(text: string) {
  for (const ch of text) {
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })));
  }
}

function typeLesson(id: string) {
  const lesson = getLesson(id)!;
  for (const drill of lesson.drills) typeChars(drill);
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
    const lesson = getLesson('home')!;
    renderLesson('home');
    expect(screen.getByText(new RegExp(`Drill 1 of ${lesson.drills.length}`, 'i'))).toBeInTheDocument();
    for (let i = 0; i < lesson.drills.length; i++) {
      typeChars(lesson.drills[i]);
      if (i < lesson.drills.length - 1) {
        expect(screen.getByText(new RegExp(`Drill ${i + 2} of ${lesson.drills.length}`, 'i'))).toBeInTheDocument();
      }
    }
    expect(screen.getByText(/Lesson complete/i)).toBeInTheDocument();
  });

  it('remounts on param-only navigation, so the next lesson starts at Drill 1', () => {
    localStorage.setItem(
      'keybo:progress',
      JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null }),
    );
    renderAppAt('/lesson/home');
    typeLesson('home');
    expect(screen.getByText(/Lesson complete/i)).toBeInTheDocument();
    const next = getLesson('home-gh')!;
    act(() => screen.getByRole('button', { name: `Next: ${next.title}` }).click());
    expect(screen.getByText(/Drill 1 of/i)).toBeInTheDocument();
    expect(screen.queryByText(/Lesson complete/i)).not.toBeInTheDocument();
  });

  it('awards and persists stars on a timed lesson', () => {
    localStorage.setItem(
      'keybo:progress',
      JSON.stringify({ onboarded: true, completedLessonIds: [], keyStats: {}, baseline: null }),
    );
    renderAppAt('/lesson/timed');
    typeLesson('timed');
    expect(screen.getByText(/Lesson complete/i)).toBeInTheDocument();
    // The whole lesson types in well under the 120s gold threshold.
    expect(screen.getByLabelText(/3 of 3 stars/i)).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem('keybo:progress')!);
    expect(saved.lessonStars.timed).toBe(3);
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
