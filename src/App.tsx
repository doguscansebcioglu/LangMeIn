import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useApp } from './context/AppContext';
import { listCoursesForProfile } from './db/repository';
import { AddLanguagePage } from './pages/AddLanguagePage';
import { CourseHomePage } from './pages/CourseHomePage';
import { LessonPage } from './pages/LessonPage';
import { LiveTeacherPage } from './pages/LiveTeacherPage';
import { NewLessonPage } from './pages/NewLessonPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PlacementPage } from './pages/PlacementPage';
import { ReviewPage } from './pages/ReviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudyGuidesPage } from './pages/StudyGuidesPage';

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
    </Layout>
  );
}

export default AppRoutes;
