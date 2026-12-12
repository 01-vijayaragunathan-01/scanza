'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { slugProblem, type SlugCheckResult } from '@scanzaa/shared';
import { Input } from '@/components/ui/Input';
import { apiGet } from '@/lib/api';
import { useDebouncedValue } from '@/lib/hooks';

export type SlugStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'unchanged' }
  | { state: 'available'; siteUrl: string | null }
  | { state: 'unavailable'; message: string }
  | { state: 'error' };

const REASON: Record<NonNullable<SlugCheckResult['reason']>, string> = {
  taken: 'Another restaurant already uses this address.',
  reserved: 'This address is reserved.',
  invalid: 'Use 3–40 lowercase letters, numbers and single hyphens.',
};

/**
 * Web address with a live availability check (GET /restaurants/check-slug, 400 ms after typing stops).
 * In edit mode the restaurant's own current slug counts as fine.
 */
export function SlugField({
  value,
  original,
  error,
  onStatus,
  inputProps,
}: {
  value: string;
  original?: string;
  error?: string;
  onStatus: (s: SlugStatus) => void;
  inputProps: React.ComponentProps<typeof Input>;
}) {
  const slug = useDebouncedValue(value.trim().toLowerCase(), 400);
  const [status, setStatus] = useState<SlugStatus>({ state: 'idle' });

  useEffect(() => {
    let cancelled = false;
    const set = (s: SlugStatus) => {
      if (!cancelled) {
        setStatus(s);
        onStatus(s);
      }
    };
    if (!slug) return set({ state: 'idle' });
    if (original && slug === original) return set({ state: 'unchanged' });
    const problem = slugProblem(slug);
    if (problem) return set({ state: 'unavailable', message: REASON[problem] });
    set({ state: 'checking' });
    apiGet<SlugCheckResult>('/restaurants/check-slug', { params: { slug } })
      .then((r) =>
        set(
          r.available
            ? { state: 'available', siteUrl: r.siteUrl }
            : { state: 'unavailable', message: REASON[r.reason ?? 'taken'] },
        ),
      )
      .catch(() => set({ state: 'error' }));
    return () => {
      cancelled = true;
    };
    // onStatus is a stable setter from the parent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, original]);

  // While the debounce is pending, show "checking" rather than the previous result.
  const pending = value.trim().toLowerCase() !== slug;
  const shown: SlugStatus = pending && value.trim() ? { state: 'checking' } : status;

  const hint =
    shown.state === 'checking' ? (
      <span className="inline-flex items-center gap-1.5">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> Checking…
      </span>
    ) : shown.state === 'available' ? (
      <span className="inline-flex items-center gap-1.5 text-green-800 dark:text-green-300">
        <CheckCircle2 className="size-4" aria-hidden /> Available
        {shown.siteUrl && (
          <span className="text-muted"> · {shown.siteUrl.replace(/^https?:\/\//, '')}</span>
        )}
      </span>
    ) : shown.state === 'unchanged' ? (
      'Current address. Changing it breaks QR codes already printed.'
    ) : shown.state === 'unavailable' ? (
      <span className="inline-flex items-center gap-1.5 text-danger">
        <XCircle className="size-4" aria-hidden /> {shown.message}
      </span>
    ) : shown.state === 'error' ? (
      'Couldn’t check right now — we’ll check again when you save.'
    ) : (
      'Lowercase letters, numbers and hyphens: {address}.scanzaa.in'
    );

  return (
    <div aria-live="polite">
      <Input
        label="Web address"
        required
        autoComplete="off"
        spellCheck={false}
        error={error}
        hint={hint}
        {...inputProps}
      />
    </div>
  );
}
