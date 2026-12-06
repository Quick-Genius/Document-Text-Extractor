import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { SignIn, SignUp } from '@clerk/clerk-react';
import { Navbar } from './components/common/Navbar';
import { Footer } from './components/common/Footer';
import { UploadPage } from './pages/UploadPage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { DocumentDetailPage } from './pages/DocumentDetailPage';
import { LandingPage } from './pages/LandingPage';
import { useAppAuth } from './context/authState';

function AppRoutes() {
  const { isClerkEnabled, isSignedIn, isLoaded } = useAppAuth();

  if (isClerkEnabled && !isLoaded) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#6B7280] dark:text-[#A1A1AA]">
        Loading workspace...
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={isClerkEnabled && !isSignedIn ? <LandingPage /> : <UploadPage />}
      />
      <Route path="/overview" element={<LandingPage />} />
      <Route
        path="/dashboard"
        element={
          isClerkEnabled && !isSignedIn ? <Navigate to="/sign-in" replace /> : <DashboardPage />
        }
      />
      <Route
        path="/history"
        element={
          isClerkEnabled && !isSignedIn ? <Navigate to="/sign-in" replace /> : <HistoryPage />
        }
      />
      <Route
        path="/documents/:id"
        element={
          isClerkEnabled && !isSignedIn ? (
            <Navigate to="/sign-in" replace />
          ) : (
            <DocumentDetailPage />
          )
        }
      />
      {isClerkEnabled && (
        <>
          <Route
            path="/sign-in/*"
            element={
              <div className="relative flex min-h-[calc(100vh-140px)] items-center justify-center px-4 py-12">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(0,113,227,0.06),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(10,132,255,0.12),transparent_60%)]"
                />
                <SignIn routing="path" path="/sign-in" />
              </div>
            }
          />
          <Route
            path="/sign-up/*"
            element={
              <div className="relative flex min-h-[calc(100vh-140px)] items-center justify-center px-4 py-12">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(0,113,227,0.06),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(10,132,255,0.12),transparent_60%)]"
                />
                <SignUp routing="path" path="/sign-up" />
              </div>
            }
          />
        </>
      )}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <Router>
      <div className="flex min-h-screen flex-col bg-[#F5F5F7] dark:bg-[#09090B] canvas-backdrop text-[#111111] dark:text-[#F5F5F7] transition-colors">
        <Navbar />
        <main className="flex-1">
          <AppRoutes />
        </main>
        <Footer />
      </div>
    </Router>
  );
}
