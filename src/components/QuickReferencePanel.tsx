import { useState } from 'react';
import {
  getLanguageCheatSheet,
  getPhoneticsGuide,
  getVerbsAndPatternsGuide,
} from '../content/curriculumRegistry';
import { useApp } from '../context/AppContext';
import type { LanguageCode } from '../domain/types';
import { MarkdownView } from './MarkdownView';

type QuickTab = 'cheatsheet' | 'verbs' | 'phonetics';

export function QuickReferencePanel({
  language,
  className = '',
}: {
  language: LanguageCode;
  className?: string;
}) {
  const { speakLessonAudio } = useApp();
  const [tab, setTab] = useState<QuickTab>('cheatsheet');

  const content =
    tab === 'cheatsheet'
      ? getLanguageCheatSheet(language)
      : tab === 'verbs'
        ? getVerbsAndPatternsGuide(language)
        : getPhoneticsGuide(language);

  return (
    <div className={`space-y-3 ${className}`.trim()}>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setTab('cheatsheet')}
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            tab === 'cheatsheet'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Cheat Sheet
        </button>
        <button
          type="button"
          onClick={() => setTab('verbs')}
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            tab === 'verbs'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Verbs &amp; Patterns
        </button>
        <button
          type="button"
          onClick={() => setTab('phonetics')}
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            tab === 'phonetics'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Phonetics &amp; Script
        </button>
      </div>

      <MarkdownView
        content={content}
        onSpeak={(phrase) => void speakLessonAudio(phrase, language, 0.95)}
      />
    </div>
  );
}
