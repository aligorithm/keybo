// src/app/App.tsx
import type { ComponentType } from 'react';
import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { ProgressProvider, useProgress } from './progress-context';
import { SettingsProvider } from '../a11y/settings-context';
import { OnboardingScreen } from './OnboardingScreen';
import { LessonsScreen } from './LessonsScreen';
import { LessonScreen } from './LessonScreen';
import { PracticeScreen } from './PracticeScreen';
import { GamesScreen } from './GamesScreen';
import { getGameMeta, isGameUnlocked } from '../games/registry';
import { FingerDrillsGame } from '../games/finger-drills/FingerDrillsGame';
import { WordRainGame } from '../games/word-rain/WordRainGame';

// The 3D games pull in three.js; lazy chunks keep the core bundle small.
const SpeedRaceGame = lazy(
  () => import('../games/speed-race/SpeedRaceGame').then((m) => ({ default: m.SpeedRaceGame })),
);
const MeteorDefenseGame = lazy(
  () => import('../games/meteor-defense/MeteorDefenseGame').then((m) => ({ default: m.MeteorDefenseGame })),
);
const BalloonPopGame = lazy(
  () => import('../games/balloon-pop/BalloonPopGame').then((m) => ({ default: m.BalloonPopGame })),
);
const RoadRallyGame = lazy(
  () => import('../games/road-rally/RoadRallyGame').then((m) => ({ default: m.RoadRallyGame })),
);

// Registry ids map to components here; a missing entry means a broken route.
const GAME_COMPONENTS: Record<string, ComponentType> = {
  'finger-drills': FingerDrillsGame,
  'word-rain': WordRainGame,
  'speed-race': SpeedRaceGame,
  'balloon-pop': BalloonPopGame,
  'road-rally': RoadRallyGame,
  'meteor-defense': MeteorDefenseGame,
};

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

// Same key-remount pattern as LessonRoute; additionally guards on unlock
// status so a locked or unknown id bounces back to the games hub.
function GameRoute() {
  const { id = '' } = useParams();
  const { progress } = useProgress();
  const meta = getGameMeta(id);
  const Component = meta ? GAME_COMPONENTS[id] : undefined;
  if (!meta || !Component || !isGameUnlocked(id, progress.completedLessonIds)) {
    return <Navigate to="/games" replace />;
  }
  return (
    <Suspense fallback={<main className="practice"><p className="muted">Loading…</p></main>}>
      <Component key={id} />
    </Suspense>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <SettingsProvider>
        <ProgressProvider>
          <Routes>
            <Route path="/" element={<Root />} />
            <Route path="/lessons" element={<LessonsScreen />} />
            <Route path="/lesson/:id" element={<LessonRoute />} />
            <Route path="/practice" element={<PracticeScreen />} />
            <Route path="/games" element={<GamesScreen />} />
            <Route path="/game/:id" element={<GameRoute />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ProgressProvider>
      </SettingsProvider>
    </BrowserRouter>
  );
}
