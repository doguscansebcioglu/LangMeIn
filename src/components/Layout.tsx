import {
  AlertTriangle,
  BookOpenCheck,
  Home,
  Languages,
  Mic,
  RefreshCw,
  Settings,
  WifiOff,
  X,
} from 'lucide-react';
import {
  Link,
  Outlet,
  useLocation,
  useMatch,
  useNavigate,
} from 'react-router-dom';
import type { ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import { InstallAppButton } from './InstallAppButton';

export function Layout({ children }: { children?: ReactNode }) {
  const {
    profiles,
    activeProfile,
    setActiveProfileId,
    isOnline,
    storageError,
    clearStorageError,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const courseMatch = useMatch('/course/:courseId/*');
  const activeCourseId = courseMatch?.params.courseId;
  const showBottomNav = Boolean(activeProfile && activeCourseId);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="flex items-center gap-2 font-bold text-lg text-indigo-600 hover:text-indigo-700"
          >
            <Languages className="w-5 h-5" />
            <span>LangMeIn</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-900 px-2.5 py-1 text-xs font-medium">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Offline — reviews available</span>
              </span>
            )}

            <InstallAppButton />

            {profiles.length >= 2 && activeProfile && (
              <select
                aria-label="Switch profile"
                value={activeProfile.id}
                onChange={(e) => {
                  setActiveProfileId(e.target.value);
                  navigate('/');
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            {activeProfile && (
              <Link
                to="/settings"
                aria-label="Settings"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <Settings className="w-4 h-4" />
                <span className="hidden sm:inline">Settings</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {storageError && (
        <div
          role="alert"
          className="bg-rose-50 border-b border-rose-200 text-rose-900"
        >
          <div className="max-w-3xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{storageError}</span>
            </div>
            <button
              type="button"
              onClick={clearStorageError}
              aria-label="Dismiss storage error"
              className="p-1 rounded hover:bg-rose-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main
        className={`flex-1 max-w-3xl w-full mx-auto px-4 py-6 ${
          showBottomNav ? 'pb-24 md:pb-6' : ''
        }`.trim()}
      >
        {children ?? <Outlet />}
      </main>

      {showBottomNav && activeCourseId && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur"
        >
          <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
            {(
              [
                {
                  to: `/course/${activeCourseId}`,
                  label: 'Home',
                  icon: Home,
                  exact: true,
                },
                {
                  to: `/course/${activeCourseId}/review`,
                  label: 'Review',
                  icon: RefreshCw,
                },
                {
                  to: `/course/${activeCourseId}/live-teacher`,
                  label: 'Speak',
                  icon: Mic,
                },
                {
                  to: `/course/${activeCourseId}/guides`,
                  label: 'Guides',
                  icon: BookOpenCheck,
                },
                {
                  to: '/settings',
                  label: 'Settings',
                  icon: Settings,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isActive =
                'exact' in item && item.exact
                  ? location.pathname === item.to
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                    isActive
                      ? 'text-indigo-600'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
