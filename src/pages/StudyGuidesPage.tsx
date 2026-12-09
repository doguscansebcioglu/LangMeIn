import { useMemo, useEffect, useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  BookOpenCheck,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  Mic,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  MarkdownView,
  extractMarkdownHeadings,
} from '../components/MarkdownView';
import {
  FALSE_FRIENDS_GUIDE_MD,
  PEDAGOGY_PLAYBOOK_MD,
  getCurriculumGuide,
  getLanguageCheatSheet,
  getLanguageCurriculumFocus,
  getPhoneticsGuide,
  getVerbsAndPatternsGuide,
} from '../content/curriculumRegistry';
import { useApp } from '../context/AppContext';
import { getCourse } from '../db/repository';
import { getLanguageInfo } from '../domain/languages';
import type { Course } from '../domain/types';

type GuideTab = 'cheatsheet' | 'phonetics' | 'verbs' | 'curriculum' | 'method';

export function StudyGuidesPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { db, activeProfile, speakLessonAudio, setStorageError } = useApp();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [activeTab, setActiveTab] = useState<GuideTab>('cheatsheet');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const found = await getCourse(db, courseId!);
        if (cancelled) return;
        if (!found) {
          navigate('/', { replace: true });
          return;
        }
        setCourse(found);
      } catch (err) {
        if (!cancelled) {
          setStorageError(
            err instanceof Error ? err.message : 'Failed to load course.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [db, courseId, navigate, setStorageError]);

  const activeMarkdown = !course
    ? ''
    : activeTab === 'cheatsheet'
      ? getLanguageCheatSheet(course.targetLanguage)
      : activeTab === 'phonetics'
        ? getPhoneticsGuide(course.targetLanguage)
        : activeTab === 'verbs'
          ? getVerbsAndPatternsGuide(course.targetLanguage)
          : activeTab === 'curriculum'
            ? getCurriculumGuide(course.targetLanguage)
            : `${PEDAGOGY_PLAYBOOK_MD}\n\n---\n\n${FALSE_FRIENDS_GUIDE_MD}`;

  const filteredMarkdown = useMemo(() => {
    if (!activeMarkdown) return '';
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeMarkdown;
    const sections = activeMarkdown.split(/\n(?=##\s)/);
    const matching = sections.filter((section) =>
      section.toLowerCase().includes(q)
    );
    return matching.length > 0
      ? matching.join('\n\n')
      : `> No sections matched **"${searchQuery.trim()}"** in this tab.`;
  }, [activeMarkdown, searchQuery]);

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading study guides...
      </div>
    );
  }

  if (!course || !activeProfile) return null;

  const langInfo = getLanguageInfo(course.targetLanguage);
  const levelFocus = getLanguageCurriculumFocus(
    course.targetLanguage,
    course.level
  );

  const headings = extractMarkdownHeadings(filteredMarkdown).filter(
    (h) => h.level === 2
  );

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BookOpenCheck className="w-6 h-6 text-indigo-600" />
            <span>{langInfo.name} Cheat Sheet &amp; Study Guides</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Offline grammar tables, phonetics &amp; script drills, verb
            matrices, false friends, and A1–C2 roadmap.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={`/course/${course.id}/live-teacher`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Live Teacher</span>
          </Link>
          <Link
            to={`/course/${course.id}`}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </Link>
        </div>
      </div>

      {/* Active CEFR Focus Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-1.5">
        <div className="text-xs font-bold uppercase tracking-wide text-indigo-700">
          Your active level: {course.level} ({langInfo.name})
        </div>
        <p className="text-sm text-slate-800">
          <strong>Key Milestones:</strong> {levelFocus.grammarMilestones}
        </p>
        <p className="text-xs text-slate-700">
          <strong>Watch Out For:</strong> {levelFocus.commonTraps}
        </p>
      </div>

      {/* Document Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 rounded-2xl bg-slate-100 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('cheatsheet')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
            activeTab === 'cheatsheet'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span>Quick Cheat Sheet</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('phonetics')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
            activeTab === 'phonetics'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <AudioLines className="w-3.5 h-3.5 shrink-0" />
          <span>Phonetics &amp; Script</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('verbs')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
            activeTab === 'verbs'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>Verbs &amp; Patterns</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('curriculum')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
            activeTab === 'curriculum'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5 shrink-0" />
          <span>A1–C2 Curriculum Guide</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('method')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition col-span-2 sm:col-span-1 ${
            activeTab === 'method'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span>Method &amp; False Friends</span>
        </button>
      </div>

      {/* Search & Pronunciation Tip Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Filter study guide sections"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter sections or grammar rules..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 border border-indigo-100 px-3 py-2 text-xs text-indigo-800 shrink-0">
          <Volume2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span>Tap highlighted phrases to hear audio</span>
        </div>
      </div>

      {/* Section Jump Pills */}
      {headings.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {headings.map((h) => (
            <a
              key={h.id}
              href={`#${h.id}`}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
            >
              {h.text}
            </a>
          ))}
        </div>
      )}

      {/* Markdown Body */}
      <article className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7">
        <MarkdownView
          content={filteredMarkdown}
          onSpeak={(phrase) =>
            void speakLessonAudio(phrase, course.targetLanguage, 0.95)
          }
        />
      </article>
    </div>
  );
}
