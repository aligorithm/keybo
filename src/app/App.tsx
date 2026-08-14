import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { PracticeScreen } from './PracticeScreen';

function Home() {
  return (
    <main className="home">
      <img src="/keybo-logo.svg" alt="Keybo the typing robot" width={120} />
      <h1>Keybo</h1>
      <Link className="btn" to="/practice">Start practice</Link>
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
