import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { useLenis } from './hooks/useLenis.ts';
import { mountCivicScene } from './three/CivicScene.ts';
import { Header } from './components/site/Header.tsx';
import { Hero } from './components/site/Hero.tsx';
import { StatsMarquee } from './components/site/StatsMarquee.tsx';
import { Workflow } from './components/site/Workflow.tsx';
import { ReportsPreview } from './components/site/ReportsPreview.tsx';
import { CtaBand } from './components/site/CtaBand.tsx';
import { Footer } from './components/site/Footer.tsx';
import { Spinner } from './components/app/ui.tsx';
import { SignIn } from './pages/SignIn.tsx';
import { AdminSignIn } from './pages/AdminSignIn.tsx';
import { Wards } from './pages/Wards.tsx';
import { NewReport } from './pages/NewReport.tsx';
import { MyReports } from './pages/MyReports.tsx';
import { TrackReport } from './pages/TrackReport.tsx';
import { WorkerPortal } from './pages/WorkerPortal.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-paper text-ink flex items-center justify-center p-6">
          <div className="glass-panel rounded-3xl p-8 max-w-md text-center space-y-4">
            <h1 className="font-display text-2xl uppercase">Something went wrong</h1>
            <p className="text-sm text-muted">{this.state.message || 'Please reload Fixuru to continue.'}</p>
            <button type="button" onClick={() => window.location.reload()} className="btn-primary">
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function LandingPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useLenis(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    return mountCivicScene(canvas);
  }, []);

  return (
    <div className="landing-shell relative">
      <canvas
        id="canvas-stage"
        ref={canvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none z-0"
      />
      <div className="relative z-10">
        <Hero />
        <StatsMarquee />
        <Workflow />
        <ReportsPreview />
        <CtaBand />
        <Footer />
      </div>
    </div>
  );
}

function RequireAuth({
  roles,
  children,
}: {
  roles?: Array<'citizen' | 'worker' | 'admin'>;
  children: ReactNode;
}) {
  const { user, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="min-h-screen bg-paper pt-28">
        <Spinner label="Checking session..." />
      </div>
    );
  }
  if (!user) {
    return (
      <Navigate
        to={roles?.includes('admin') && roles.length === 1 ? '/admin/signin' : '/signin'}
        state={{ from: location.pathname }}
        replace
      />
    );
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function QuotaBanner() {
  const [exhausted, setExhausted] = useState(false);

  useEffect(() => {
    const handler = () => setExhausted(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  if (!exhausted) return null;

  return (
    <div className="fixed top-16 left-0 right-0 z-50 bg-amber-950 text-amber-50 border-b border-amber-500/40 px-4 py-2.5 text-xs flex items-center justify-between gap-4">
      <span>
        Google Maps Demo Key quota reached. Switch to your Google Cloud project billing key in Settings &gt; Secrets to
        restore unlimited map &amp; geocoding quota.
      </span>
      <button
        type="button"
        onClick={() => setExhausted(false)}
        className="font-mono-tech uppercase text-[10px] underline shrink-0 cursor-pointer"
      >
        Dismiss
      </button>
    </div>
  );
}

export default function App() {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <ErrorBoundary>
      <APIProvider apiKey={mapsApiKey}>
        <AuthProvider>
          <BrowserRouter>
            <Header />
            <QuotaBanner />
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/signin" element={<SignIn />} />
              <Route path="/admin/signin" element={<AdminSignIn />} />
              <Route path="/wards" element={<Wards />} />
              <Route
                path="/report"
                element={
                  <RequireAuth>
                    <NewReport />
                  </RequireAuth>
                }
              />
              <Route path="/reports" element={<MyReports />} />
              <Route path="/reports/:id" element={<TrackReport />} />
              <Route
                path="/worker"
                element={
                  <RequireAuth roles={['worker', 'admin']}>
                    <WorkerPortal />
                  </RequireAuth>
                }
              />
              <Route
                path="/admin"
                element={
                  <RequireAuth roles={['admin']}>
                    <AdminDashboard />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </APIProvider>
    </ErrorBoundary>
  );
}
