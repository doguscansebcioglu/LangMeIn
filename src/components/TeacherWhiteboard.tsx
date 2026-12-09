import {
  BookmarkPlus,
  CheckCircle2,
  ClipboardList,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { GrammarUnit, WhiteboardCard } from '../domain/types';

export interface SavedVocabBadge {
  id: string;
  term: string;
  translation: string;
}

export interface TeacherWhiteboardProps {
  activeGrammarUnit?: GrammarUnit | null;
  unitStatusNotice?: string | null;
  whiteboardCards: readonly WhiteboardCard[];
  savedVocabBadges: readonly SavedVocabBadge[];
  onSpeakExample?: (text: string) => void;
}

export function TeacherWhiteboard({
  activeGrammarUnit,
  unitStatusNotice,
  whiteboardCards,
  savedVocabBadges,
  onSpeakExample,
}: TeacherWhiteboardProps) {
  return (
    <aside
      aria-label="Teacher Whiteboard"
      className="lg:col-span-2 bg-slate-900 text-slate-100 rounded-2xl border border-slate-800 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-400">
          <ClipboardList className="w-4 h-4" />
          <span>Teacher Whiteboard</span>
        </div>
        {unitStatusNotice && (
          <span className="rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 text-[10px] font-medium">
            {unitStatusNotice}
          </span>
        )}
      </div>

      {activeGrammarUnit && (
        <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-indigo-300">
            Current Grammar Target ({activeGrammarUnit.level})
          </div>
          <div className="text-sm font-semibold text-white">
            {activeGrammarUnit.title}
          </div>
          <p className="text-xs text-slate-300">
            <strong>Rule:</strong> {activeGrammarUnit.keyRule}
          </p>
          <p className="text-xs text-amber-300/90">
            <strong>Watch out:</strong> {activeGrammarUnit.commonTrap}
          </p>
        </div>
      )}

      {whiteboardCards.length === 0 ? (
        <p className="text-xs text-slate-400 py-2">
          Live grammar explanations, corrections, and examples written by your AI
          teacher appear here during the session.
        </p>
      ) : (
        <div className="space-y-2.5 max-h-80 overflow-y-auto">
          {whiteboardCards.map((card) => (
            <div
              key={card.id}
              className="rounded-xl bg-slate-800 border border-slate-700 p-3 space-y-1.5"
            >
              <div className="text-xs font-bold text-white">{card.title}</div>
              <p className="text-xs text-slate-300">{card.explanation}</p>
              {card.incorrectExample && (
                <div className="flex items-center gap-1.5 text-xs text-rose-300">
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="line-through">{card.incorrectExample}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-xs text-emerald-300 font-medium">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{card.correctExample}</span>
                </div>
                {onSpeakExample && (
                  <button
                    type="button"
                    onClick={() => onSpeakExample(card.correctExample)}
                    aria-label={`Listen to ${card.correctExample}`}
                    className="rounded p-1 text-emerald-300 hover:bg-slate-700 shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {savedVocabBadges.length > 0 && (
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
            <BookmarkPlus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Added to Review Deck</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {savedVocabBadges.map((v) => (
              <span
                key={v.id}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-[11px] text-slate-200"
              >
                <span>
                  <strong>{v.term}</strong> · {v.translation}
                </span>
                {onSpeakExample && (
                  <button
                    type="button"
                    onClick={() => onSpeakExample(v.term)}
                    aria-label={`Hear ${v.term}`}
                    className="text-slate-400 hover:text-white"
                  >
                    <Volume2 className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
