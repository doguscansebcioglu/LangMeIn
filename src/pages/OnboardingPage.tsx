import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { importProfileBackup } from '../db/backup';
import { createProfile, listCoursesForProfile } from '../db/repository';
import { LANGUAGES } from '../domain/languages';
import type { LanguageCode } from '../domain/types';
import { readUploadedFileText } from '../utils/fileIo';

export function OnboardingPage() {
  const { db, refreshProfiles, setStorageError } = useApp();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [nativeLanguage, setNativeLanguage] = useState<LanguageCode>('en');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a display name.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const profile = await createProfile(db, {
        name: trimmed,
        nativeLanguage,
      });
      await refreshProfiles(profile.id);
      navigate('/add-language');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not create profile.';
      setError(msg);
      setStorageError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setSubmitting(true);
    setError(null);
    try {
      const text = await readUploadedFileText(file);
      const imported = await importProfileBackup(db, text);
      await refreshProfiles(imported.id);
      const courses = await listCoursesForProfile(db, imported.id);
      if (courses.length > 0) {
        navigate(`/course/${courses[0].id}`);
      } else {
        navigate('/add-language');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not import backup file.'
      );
    } finally {
      setSubmitting(false);
      e.target.value = '';
    }
  }

  return (
    <div className="max-w-md mx-auto mt-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome to LangMeIn
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Create a local profile on this device. All progress stays on your
            device and reviews work offline.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label
              htmlFor="display-name"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Display name
            </label>
            <input
              id="display-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              disabled={submitting}
            />
          </div>

          <div>
            <label
              htmlFor="native-language"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Native language
            </label>
            <select
              id="native-language"
              value={nativeLanguage}
              onChange={(e) =>
                setNativeLanguage(e.target.value as LanguageCode)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              disabled={submitting}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            <span>{submitting ? 'Creating...' : 'Create profile'}</span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200">
          <label className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Restore from backup (.json)</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleImport}
              className="sr-only"
              disabled={submitting}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
