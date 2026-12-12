import type { ReactNode } from 'react';

/**
 * Read-only, colour-coded JSON (activity log "meta"). Plain text in a <pre>: keys, strings, numbers and literals
 * get colours that keep 4.5:1 contrast on the light background.
 */
export function JsonView({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <p className="text-sm text-muted">No extra details were recorded.</p>;
  }
  const text = JSON.stringify(value, null, 2);
  return (
    <pre className="max-h-[50vh] overflow-auto rounded-lg border border-line bg-surface p-3 font-mono text-xs leading-relaxed text-ink">
      <code>{highlight(text)}</code>
    </pre>
  );
}

const TOKEN =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(TOKEN)) {
    const start = m.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    const [whole, str, colon, literal, num] = m;
    if (str && colon) {
      out.push(
        <span key={i++} className="text-brand-800 dark:text-brand-300">
          {str}
        </span>,
        colon,
      );
    } else if (str) {
      out.push(
        <span key={i++} className="text-green-800 dark:text-green-300">
          {str}
        </span>,
      );
    } else if (literal) {
      out.push(
        <span key={i++} className="text-purple-800 dark:text-purple-300">
          {literal}
        </span>,
      );
    } else if (num) {
      out.push(
        <span key={i++} className="text-amber-800 dark:text-amber-300">
          {num}
        </span>,
      );
    } else {
      out.push(whole);
    }
    last = start + whole.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
