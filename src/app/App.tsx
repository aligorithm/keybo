// src/app/App.tsx
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { ProgressProvider, useProgress } from './progress-context';
import { OnboardingScreen } from './OnboardingScreen';
import { LessonsScreen } from './LessonsScreen';
import { LessonScreen } from './LessonScreen';
import { PracticeScreen } from './PracticeScreen';
import { GamesScreen } from './GamesScreen';

function Root() {
  const { progress } = useProgress();
  return progress.onboarded ? <Navigate to="/lessons" replace /> : <OnboardingScreen />;
}

// React Router reuses the element across param-only changes; keying the screen
// on :id forces a remount so per-lesson drill state can't leak across lessons.
function LessonRoute() {
  const { id = '' } = useParams();
  return <LessonScreen key={id} />;
}

export function App() {
  return (
    <BrowserRouter>
      <ProgressProvider>
        <Routes>
          <Route path="/" element={<Root />} />
          <Route path="/lessons" element={<LessonsScreen />} />
          <Route path="/lesson/:id" element={<LessonRoute />} />
          <Route path="/practice" element={<PracticeScreen />} />
          <Route path="/games" element={<GamesScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ProgressProvider>
    </BrowserRouter>
  );
}
