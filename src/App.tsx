import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import Home from './pages/Home';
import GameMenu from './pages/GameMenu';

const YutSolo = lazy(() => import('./games/yut/YutSolo'));
const GonuSolo = lazy(() => import('./games/gonu/GonuSolo'));
const TuhoSolo = lazy(() => import('./games/tuho/TuhoSolo'));
const SangajiSolo = lazy(() => import('./games/sangaji/SangajiSolo'));
const OnlineEntry = lazy(() => import('./pages/OnlineEntry'));
const RoomPage = lazy(() => import('./pages/RoomPage'));
const ClassPage = lazy(() => import('./pages/ClassPage'));
const TeacherHome = lazy(() => import('./pages/TeacherHome'));

function Solo() {
  const { game } = useParams();
  switch (game) {
    case 'yut':
      return <YutSolo />;
    case 'gonu':
      return <GonuSolo />;
    case 'tuho':
      return <TuhoSolo />;
    case 'sangaji':
      return <SangajiSolo />;
    default:
      return <Navigate to="/" replace />;
  }
}

function Loading() {
  return (
    <div className="center-msg">
      <span className="spinner" />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/play/:game" element={<GameMenu />} />
          <Route path="/play/:game/solo" element={<Solo />} />
          <Route path="/play/:game/online" element={<Navigate to="/join" replace />} />
          <Route path="/join" element={<OnlineEntry />} />
          <Route path="/room/:roomId" element={<RoomPage />} />
          <Route path="/class/:classId" element={<ClassPage />} />
          <Route path="/teacher" element={<TeacherHome />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
