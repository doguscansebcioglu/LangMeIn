import type { ReactNode } from 'react';
import { Volume2 } from 'lucide-react';

export interface MarkdownHeading {
  level: 2 | 3;
  text: string;
  id: string;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function extractMarkdownHeadings(content: string): MarkdownHeading[] {
  const headings: MarkdownHeading[] = [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{2,3})\s+(.+)$/.exec(line.trim());
    if (match) {
      const level = match[1].length as 2 | 3;
      const text = match[2].replace(/[*_`]/g, '').trim();
      headings.push({ level, text, id: slugifyHeading(text) });
    }
  }
  return headings;
}

export function isSpeakableToken(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  if (/^(A1|A2|B1|B2|C1|C2|SVO|SOV|V2|V1|IPA|TTS|CEFR|SRS)$/i.test(trimmed)) {
    return false;
  }
  if (/^\/[^/]+\/$/.test(trimmed)) return false;
  if (/^[\d\s\-+–—.,:/()[\]?!'"]+$/.test(trimmed)) return false;
  return /\p{L}/u.test(trimmed);
}

function renderInline(
  text: string,
  keyPrefix: string,
  onSpeak?: (phrase: string) => void
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith('`') && token.endsWith('`')) {
      const codeText = token.slice(1, -1);
      if (onSpeak && isSpeakableToken(codeText)) {
        nodes.push(
          <button
            key={key}
            type="button"
            onClick={() => onSpeak(codeText)}
            title={`Listen: ${codeText}`}
            aria-label={`Listen to ${codeText}`}
            className="inline-flex items-center gap-1 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 px-1.5 py-0.5 text-[0.85em] font-mono text-indigo-800 transition cursor-pointer align-baseline"
          >
            <span>{codeText}</span>
            <Volume2 className="w-3 h-3 text-indigo-500 shrink-0" />
          </button>
        );
      } else {
        nodes.push(
          <code
            key={key}
            className="rounded bg-slate-100 px-1.5 py-0.5 text-[0.85em] font-mono text-indigo-800"
          >
            {codeText}
          </code>
        );
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-900">
          {renderInline(token.slice(2, -2), `${key}-b`, onSpeak)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-slate-800">
          {renderInline(token.slice(1, -1), `${key}-i`, onSpeak)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const href = linkMatch[2].trim();
        const safeHref = /^https?:\/\//i.test(href) ? href : '#';
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target={safeHref === '#' ? undefined : '_blank'}
            rel={safeHref === '#' ? undefined : 'noreferrer'}
            className="text-indigo-600 underline hover:text-indigo-800"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorRow(line: string): boolean {
  const cells = splitTableRow(line);
  return (
    cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()))
  );
}

export function MarkdownView({
  content,
  className = '',
  onSpeak,
}: {
  content: string;
  className?: string;
  onSpeak?: (phrase: string) => void;
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="border-slate-200 my-4" />);
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre
          key={`pre-${i}`}
          className="rounded-xl bg-slate-900 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      const id = slugifyHeading(headingText);
      if (level === 1) {
        blocks.push(
          <h1
            key={`h-${i}`}
            id={id}
            className="text-xl sm:text-2xl font-bold text-slate-900"
          >
            {renderInline(headingText, `h1-${i}`, onSpeak)}
          </h1>
        );
      } else if (level === 2) {
        blocks.push(
          <h2
            key={`h-${i}`}
            id={id}
            className="text-lg font-bold text-slate-900 pt-2 border-b border-slate-100 pb-1"
          >
            {renderInline(headingText, `h2-${i}`, onSpeak)}
          </h2>
        );
      } else {
        blocks.push(
          <h3
            key={`h-${i}`}
            id={id}
            className="text-base font-semibold text-indigo-900 pt-1"
          >
            {renderInline(headingText, `h3-${i}`, onSpeak)}
          </h3>
        );
      }
      i += 1;
      continue;
    }

    // GFM Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorRow(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="overflow-x-auto rounded-xl border border-slate-200"
        >
          <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
            <thead className="bg-slate-50">
              <tr>
                {headers.map((header, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2 text-left font-semibold text-slate-700"
                  >
                    {renderInline(header, `th-${i}-${hIdx}`, onSpeak)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 text-slate-700 align-top"
                    >
                      {renderInline(
                        row[cIdx] ?? '',
                        `td-${i}-${rIdx}-${cIdx}`,
                        onSpeak
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="rounded-xl border-l-4 border-indigo-500 bg-indigo-50/60 px-4 py-2.5 text-sm text-indigo-950 space-y-1"
        >
          {quoteLines.map((qLine, qIdx) => (
            <p key={qIdx}>{renderInline(qLine, `bq-${i}-${qIdx}`, onSpeak)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className="list-disc pl-5 space-y-1.5 text-sm text-slate-700"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${i}-${idx}`, onSpeak)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="list-decimal pl-5 space-y-1.5 text-sm text-slate-700"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${i}-${idx}`, onSpeak)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('#') ||
        next.startsWith('>') ||
        next.startsWith('```') ||
        /^[-*_]{3,}$/.test(next) ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes('|') &&
          i + 1 < lines.length &&
          isTableSeparatorRow(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="text-sm text-slate-700 leading-relaxed">
        {renderInline(paraLines.join(' '), `p-${i}`, onSpeak)}
      </p>
    );
  }

  return <div className={`space-y-3 ${className}`.trim()}>{blocks}</div>;
}
