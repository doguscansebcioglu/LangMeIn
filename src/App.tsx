import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useApp } from './context/AppContext';
import { listCoursesForProfile } from './db/repository';

const AddLanguagePage = lazy(() =>
  import('./pages/AddLanguagePage').then((m) => ({ default: m.AddLanguagePage }))
);
const CourseHomePage = lazy(() =>
  import('./pages/CourseHomePage').then((m) => ({ default: m.CourseHomePage }))
);
const LessonPage = lazy(() =>
  import('./pages/LessonPage').then((m) => ({ default: m.LessonPage }))
);
const LiveTeacherPage = lazy(() =>
  import('./pages/LiveTeacherPage').then((m) => ({ default: m.LiveTeacherPage }))
);
const NewLessonPage = lazy(() =>
  import('./pages/NewLessonPage').then((m) => ({ default: m.NewLessonPage }))
);
const OnboardingPage = lazy(() =>
  import('./pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage }))
);
const PlacementPage = lazy(() =>
  import('./pages/PlacementPage').then((m) => ({ default: m.PlacementPage }))
);
const ReviewPage = lazy(() =>
  import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const StudyGuidesPage = lazy(() =>
  import('./pages/StudyGuidesPage').then((m) => ({ default: m.StudyGuidesPage }))
);

function HomeRedirect() {
  const { db, activeProfile, loading } = useApp();
  const navigate = useNavigate();
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!activeProfile) {
      navigate('/onboarding', { replace: true });
      return;
    }
    let cancelled = false;
    listCoursesForProfile(db, activeProfile.id).then((courses) => {
      if (cancelled) return;
      if (courses.length > 0) {
        navigate(`/course/${courses[0].id}`, { replace: true });
      } else {
        navigate('/add-language', { replace: true });
      }
      setResolved(true);
    });
    return () => {
      cancelled = true;
    };
  }, [db, activeProfile, loading, navigate]);

  if (loading || !resolved) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading your workspace...
      </div>
    );
  }
  return null;
}

function RequireProfile({ children }: { children: ReactNode }) {
  const { activeProfile, loading } = useApp();
  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading...
      </div>
    );
  }
  if (!activeProfile) {
    return <Navigate to="/onboarding" replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Layout>
      <Suspense
        fallback={
          <div className="py-12 text-center text-sm text-slate-500">
            Loading...
          </div>
        }
      >
        <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route
          path="/settings"
          element={
            <RequireProfile>
              <SettingsPage />
            </RequireProfile>
          }
        />
        <Route
          path="/add-language"
          element={
            <RequireProfile>
              <AddLanguagePage />
            </RequireProfile>
          }
        />
        <Route
          path="/course/:courseId"
          element={
            <RequireProfile>
              <CourseHomePage />
            </RequireProfile>
          }
        />
        <Route
          path="/course/:courseId/placement"
          element={
            <RequireProfile>
              <PlacementPage />
            </RequireProfile>
          }
        />
        <Route
          path="/course/:courseId/new-lesson"
          element={
            <RequireProfile>
              <NewLessonPage />
            </RequireProfile>
          }
        />
        <Route
          path="/lesson/:lessonId"
          element={
            <RequireProfile>
              <LessonPage />
            </RequireProfile>
          }
        />
        <Route
          path="/course/:courseId/review"
          element={
            <RequireProfile>
              <ReviewPage />
            </RequireProfile>
          }
        />
        <Route
          path="/course/:courseId/live-teacher"
          element={
            <RequireProfile>
              <LiveTeacherPage />
            </RequireProfile>
          }
        />
        <Route
          path="/course/:courseId/guides"
          element={
            <RequireProfile>
              <StudyGuidesPage />
            </RequireProfile>
          }
        />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}

export default AppRoutes;
