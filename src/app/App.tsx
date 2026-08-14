// src/app/App.tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ProgressProvider, useProgress } from './progress-context';
import { OnboardingScreen } from './OnboardingScreen';
import { LessonsScreen } from './LessonsScreen';
import { LessonScreen } from './LessonScreen';
import { PracticeScreen } from './PracticeScreen';

function Root() {
  const { progress } = useProgress();
  return progress.onboarded ? <Navigate to="/lessons" replace /> : <OnboardingScreen />;
}

export function App() {
  return (
    <BrowserRouter>
      <ProgressProvider>
        <Routes>
          <Route path="/" element={<Root />} />
          <Route path="/lessons" element={<LessonsScreen />} />
          <Route path="/lesson/:id" element={<LessonScreen />} />
          <Route path="/practice" element={<PracticeScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ProgressProvider>
    </BrowserRouter>
  );
}
