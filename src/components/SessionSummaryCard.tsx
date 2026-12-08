import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SessionStats } from '../domain/sessionEngine';

export function SessionSummaryCard({
  title,
  subtitle,
  stats,
  backHref,
}: {
  title: string;
  subtitle: string;
  stats: SessionStats;
  backHref: string;
}) {
  const accuracy =
    stats.totalUniqueItems > 0
      ? Math.round((stats.correctFirstTry / stats.totalUniqueItems) * 100)
      : 100;

  return (
    <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center space-y-5">
      <div className="mx-auto w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
        <CheckCircle2 className="w-7 h-7" />
      </div>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-600 mt-1">{subtitle}</p>
      </div>

      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xl font-bold text-slate-900">
            {stats.totalUniqueItems}
          </div>
          <div className="text-xs text-slate-500">Words</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xl font-bold text-emerald-600">
            {accuracy}%
          </div>
          <div className="text-xs text-slate-500">First-try</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xl font-bold text-amber-600">
            {stats.hintsUsed}
          </div>
          <div className="text-xs text-slate-500">Hints</div>
        </div>
      </div>

      <Link
        to={backHref}
        className="inline-flex w-full items-center justify-center rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
      >
        Back to course
      </Link>
    </div>
  );
}
