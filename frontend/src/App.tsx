import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AccountBar } from '@/components/online/account-bar';
import { MatchBar } from '@/components/online/match';
import { ErrorBoundary } from '@/components/error-boundary';
import { PwaUpdatePrompt } from '@/components/pwa-update-prompt';
import { SiteFooter, SiteHeader } from '@/components/site-header';
import { OnlineProvider, useAccount } from '@/lib/accounts';
import { errorText, loadEngine } from '@/lib/engine';
import { flush } from '@/lib/local-history';
import HomeRoute from '@/routes/home';
import { GameRoute, PlayRoute } from '@/routes/play';

const RulesRoute = lazy(() => import('@/routes/rules'));
const SimulatorRoute = lazy(() => import('@/routes/simulator'));
const ReplayRoute = lazy(() => import('@/routes/replay'));
const OnlineRoute = lazy(() => import('@/routes/online'));
const RoomRoute = lazy(() => import('@/routes/room'));
const OnlineReplayRoute = lazy(() => import('@/routes/online-replay'));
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
      <AccountBar />
      <Suspense fallback={<p className="p-6">Loading…</p>}>
        <Outlet />
      </Suspense>
      <SiteFooter />
    </>
  );
}

/** Sends finished games to the account's history whenever that may work. */
function HistorySender() {
  const { account, getToken } = useAccount();
  const full = account?.kind === 'full';
  useEffect(() => {
    if (!full) return;
    const send = () => void flush(getToken);
    const seen = () => document.visibilityState === 'visible' && send();
    send();
    window.addEventListener('online', send);
    document.addEventListener('visibilitychange', seen);
    return () => {
      window.removeEventListener('online', send);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [full, getToken]);
  return null;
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
      <OnlineProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Page />}>
              <Route index element={<HomeRoute />} />
              <Route path="play" element={<PlayRoute />} />
              <Route path="rules" element={<RulesRoute />} />
              <Route path="simulator" element={<SimulatorRoute />} />
              <Route path="replay" element={<ReplayRoute />} />
              <Route path="replay/:id" element={<OnlineReplayRoute />} />
              <Route path="online" element={<OnlineRoute />} />
              <Route path="gallery" element={<GalleryRoute />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="play/:id" element={<GameRoute />} />
            <Route
              path="rooms/:code"
              element={
                <Suspense fallback={<p className="p-6">Loading…</p>}>
                  <RoomRoute />
                </Suspense>
              }
            />
          </Routes>
          <MatchBar />
          <HistorySender />
        </BrowserRouter>
      </OnlineProvider>
      <PwaUpdatePrompt />
    </ErrorBoundary>
  );
}
