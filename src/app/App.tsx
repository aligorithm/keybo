import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { PracticeScreen } from './PracticeScreen';
import { useSettings } from '../a11y/useSettings';

function Home() {
  const { settings, toggleReducedMotion } = useSettings();
  return (
    <main className="home">
      <img src="/keybo-logo.svg" alt="Keybo the typing robot" width={120} />
      <h1>Keybo</h1>
      <Link className="btn" to="/practice">Start practice</Link>
      <label className="toggle">
        <input
          type="checkbox"
          checked={settings.reducedMotion}
          onChange={toggleReducedMotion}
        />
        Reduced motion
      </label>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/practice" element={<PracticeScreen />} />
      </Routes>
    </BrowserRouter>
  );
}
