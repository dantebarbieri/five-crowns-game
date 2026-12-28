import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '@/components/error-boundary';
import { PwaUpdatePrompt } from '@/components/pwa-update-prompt';
import { SiteFooter, SiteHeader } from '@/components/site-header';
import { errorText, loadEngine } from '@/lib/engine';
import HomeRoute from '@/routes/home';
import { GameRoute, PlayRoute } from '@/routes/play';

const RulesRoute = lazy(() => import('@/routes/rules'));
const SimulatorRoute = lazy(() => import('@/routes/simulator'));
const ReplayRoute = lazy(() => import('@/routes/replay'));
const GalleryRoute = lazy(() => import('@/routes/gallery'));

function Page() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Newer browsers return a promise here, which React would take for a cleanup.
    void window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<p className="p-6">Loading…</p>}>
        <Outlet />
      </Suspense>
      <SiteFooter />
    </>
  );
}

function NotFound() {
  return (
    <main className="mx-auto max-w-lg p-6">
      <h1 className="font-display text-3xl font-bold">There is no page here</h1>
    </main>
  );
}

export function App() {
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    loadEngine().then(
      () => setReady(true),
      (error) => setProblem(errorText(error)),
    );
  }, []);
  if (problem) {
    return (
      <main className="mx-auto max-w-lg p-6" role="alert">
        <h1 className="font-display text-3xl font-bold">The game engine did not load</h1>
        <p className="mt-2">Reload the page to try again. {problem}</p>
      </main>
    );
  }
  if (!ready) return <p className="p-6">Loading…</p>;
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route element={<Page />}>
            <Route index element={<HomeRoute />} />
            <Route path="play" element={<PlayRoute />} />
            <Route path="rules" element={<RulesRoute />} />
            <Route path="simulator" element={<SimulatorRoute />} />
            <Route path="replay" element={<ReplayRoute />} />
            <Route path="gallery" element={<GalleryRoute />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="play/:id" element={<GameRoute />} />
        </Routes>
      </BrowserRouter>
      <PwaUpdatePrompt />
    </ErrorBoundary>
  );
}
