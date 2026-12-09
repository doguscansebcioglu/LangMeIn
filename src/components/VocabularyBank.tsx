import { useMemo, useState } from 'react';
import { BookOpen, Search, Volume2, X } from 'lucide-react';
import type { VocabItem } from '../domain/types';

type VocabFilter = 'all' | 'due' | 'learning' | 'mastered';

export interface VocabularyBankProps {
  items: readonly VocabItem[];
  nowMs?: number;
  onSpeak?: (term: string) => void;
}

export function VocabularyBank({
  items,
  nowMs = Date.now(),
  onSpeak,
}: VocabularyBankProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<VocabFilter>('all');

  const counts = useMemo(() => {
    let due = 0;
    let learning = 0;
    let mastered = 0;
    for (const item of items) {
      if (item.dueAt !== null && item.dueAt <= nowMs) due += 1;
      if (item.mastery >= 4) mastered += 1;
      else learning += 1;
    }
    return { all: items.length, due, learning, mastered };
  }, [items, nowMs]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'due' && !(item.dueAt !== null && item.dueAt <= nowMs)) {
        return false;
      }
      if (filter === 'learning' && item.mastery >= 4) return false;
      if (filter === 'mastered' && item.mastery < 4) return false;

      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.translation.toLowerCase().includes(q) ||
        (item.romanization?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, filter, query, nowMs]);

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-slate-600" />
          <span>Vocabulary ({items.length})</span>
        </h2>

        {items.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['all', `All (${counts.all})`],
                ['due', `Due (${counts.due})`],
                ['learning', `Learning (${counts.learning})`],
                ['mastered', `Mastered (${counts.mastered})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  filter === key
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">
          No vocabulary saved yet. Start your first lesson to build your deck.
        </p>
      ) : (
        <>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search vocabulary"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search words or translations..."
              className="w-full rounded-xl border border-slate-200 pl-9 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">
              No matching vocabulary words found.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const dueLabel =
                  item.dueAt === null
                    ? 'Not yet practiced'
                    : item.dueAt <= nowMs
                      ? 'Due now'
                      : `Due ${new Date(item.dueAt).toLocaleDateString()}`;
                return (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {onSpeak && (
                        <button
                          type="button"
                          onClick={() => onSpeak(item.term)}
                          aria-label={`Listen to ${item.term}`}
                          className="mt-0.5 rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-indigo-600 hover:border-indigo-300 shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          {item.term}
                          {item.romanization && (
                            <span className="text-sm font-normal text-slate-500 ml-2">
                              ({item.romanization})
                            </span>
                          )}
                        </div>
                        <div className="text-sm text-slate-600">
                          {item.translation}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-xs shrink-0">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                        Mastery {item.mastery}/5
                      </span>
                      <span
                        className={
                          item.dueAt !== null && item.dueAt <= nowMs
                            ? 'font-semibold text-emerald-700'
                            : 'text-slate-500'
                        }
                      >
                        {dueLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
