'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ShieldCheck, Star } from 'lucide-react';
import {
  FEEDBACK_AREA_LABEL,
  FEEDBACK_AREAS,
  FEEDBACK_COMMENT_MAX,
  FEEDBACK_IMPROVE,
  FEEDBACK_LIKED,
  RATING_WORD,
  type CreateFeedbackInput,
  type FeedbackArea,
} from '@scanzaa/shared';
import { TenantButton } from '@/components/tenant/TenantButton';
import { apiPost, getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useTable } from './store';

/** Anonymous guest feedback (SCANZAA.md Prompt 32). Mobile first: big stars, chips, one column. */
export function FeedbackForm({ slug, restaurantName }: { slug: string; restaurantName: string }) {
  const table = useTable(slug);
  const [tableLabel, setTableLabel] = useState('');
  const [overall, setOverall] = useState(0);
  const [areas, setAreas] = useState<Partial<Record<FeedbackArea, number>>>({});
  const [liked, setLiked] = useState<string[]>([]);
  const [improve, setImprove] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [website, setWebsite] = useState(''); // hidden from people; bots fill it
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  // Opened from a table's QR code: fill in its number.
  useEffect(() => {
    if (table?.tableLabel) setTableLabel((v) => v || table.tableLabel);
  }, [table]);

  const toggle = (list: string[], set: (v: string[]) => void, v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const submit = async () => {
    if (!overall) {
      setError('Tap the stars to rate your visit.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const body: CreateFeedbackInput = {
        overall,
        ...areas,
        liked: liked as CreateFeedbackInput['liked'],
        improve: improve as CreateFeedbackInput['improve'],
        ...(comment.trim() ? { comment: comment.trim() } : {}),
        ...(tableLabel.trim() ? { tableLabel: tableLabel.trim() } : {}),
        ...(website ? { website } : {}),
      };
      await apiPost(`/public/restaurants/${encodeURIComponent(slug)}/feedback`, body, {
        skipAuthRedirect: true,
      });
      setSent(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center">
        <CheckCircle2 className="mx-auto size-14 text-(--t-primary)" aria-hidden />
        <h1 className="mt-4 font-(family-name:--t-font-heading) text-2xl font-bold">
          Thank you for your feedback!
        </h1>
        <p className="mt-2 text-(--t-muted)">It helps {restaurantName} serve you better.</p>
        <Link href="/menu" className="btn-shine t-btn mt-8 inline-flex h-12 items-center px-6">
          Back to the menu
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 pt-4 pb-16">
      <h1 className="font-(family-name:--t-font-heading) text-2xl font-bold">Your feedback</h1>
      <p className="mt-1 text-sm text-(--t-muted)">
        Tell us about your visit to {restaurantName}. Your honest answer helps us keep the quality
        up.
      </p>

      <form
        className="mt-5 flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Card>
          <label htmlFor="fb-table" className="text-xs font-semibold tracking-wide uppercase">
            Table number{' '}
            <span className="font-normal normal-case text-(--t-muted)">(optional)</span>
          </label>
          <input
            id="fb-table"
            value={tableLabel}
            maxLength={30}
            onChange={(e) => setTableLabel(e.target.value)}
            placeholder="e.g. T4 or Outdoor 2"
            className="mt-2 h-11 w-full rounded-lg border border-(--t-line) bg-(--t-bg) px-3 text-base placeholder:text-(--t-muted) focus:outline-2 focus:outline-(--t-primary)"
          />
        </Card>

        <Card className="text-center">
          <p id="fb-overall" className="text-xs font-semibold tracking-wide uppercase">
            Overall experience
          </p>
          <p className="mt-1 h-5 text-sm font-semibold text-(--t-primary-text)" aria-live="polite">
            {RATING_WORD[overall]}
          </p>
          <Stars
            value={overall}
            onChange={(v) => {
              setOverall(v);
              setError(''); // the "rate first" note goes once they rate
            }}
            size="lg"
            labelledBy="fb-overall"
          />
        </Card>

        <Card>
          <p className="text-xs font-semibold tracking-wide uppercase">
            Rate key areas{' '}
            <span className="font-normal normal-case text-(--t-muted)">(optional)</span>
          </p>
          <div className="mt-2 divide-y divide-(--t-line)">
            {FEEDBACK_AREAS.map((a) => (
              <div key={a} className="flex items-center justify-between gap-3 py-2">
                <span id={`fb-${a}`} className="text-sm">
                  {FEEDBACK_AREA_LABEL[a]}
                </span>
                <Stars
                  value={areas[a] ?? 0}
                  onChange={(v) => setAreas((x) => ({ ...x, [a]: v }))}
                  labelledBy={`fb-${a}`}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <p className="text-xs font-semibold tracking-wide uppercase">
            What did you like?{' '}
            <span className="font-normal normal-case text-(--t-muted)">(optional)</span>
          </p>
          <Chips
            options={FEEDBACK_LIKED}
            picked={liked}
            onToggle={(v) => toggle(liked, setLiked, v)}
          />
        </Card>

        <Card>
          <p className="text-xs font-semibold tracking-wide uppercase">
            Anything to improve?{' '}
            <span className="font-normal normal-case text-(--t-muted)">(optional)</span>
          </p>
          <Chips
            options={FEEDBACK_IMPROVE}
            picked={improve}
            onToggle={(v) => toggle(improve, setImprove, v)}
          />
        </Card>

        <Card>
          <label htmlFor="fb-comment" className="text-xs font-semibold tracking-wide uppercase">
            Comments & suggestions{' '}
            <span className="font-normal normal-case text-(--t-muted)">(optional)</span>
          </label>
          <textarea
            id="fb-comment"
            rows={4}
            maxLength={FEEDBACK_COMMENT_MAX}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Write your suggestions, compliments or thoughts…"
            className="mt-2 w-full resize-none rounded-lg border border-(--t-line) bg-(--t-bg) px-3 py-2 text-base placeholder:text-(--t-muted) focus:outline-2 focus:outline-(--t-primary)"
          />
        </Card>

        {/* Not for people: screen readers skip it, bots fill it in. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-xs text-(--t-muted)">
          <ShieldCheck className="size-4" aria-hidden /> Anonymous. No name, phone number or email
          is stored.
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-800"
          >
            {error}
          </p>
        )}
        <TenantButton type="submit" size="lg" className="h-13 w-full text-base" disabled={busy}>
          {busy ? 'Sending…' : 'Send feedback'}
        </TenantButton>
      </form>
    </div>
  );
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-(--t-card-radius) border border-(--t-line) bg-(--t-surface) p-4',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** 1–5 stars as a radio group; tap the same star again to clear an optional rating. */
function Stars({
  value,
  onChange,
  size = 'md',
  labelledBy,
}: {
  value: number;
  onChange: (v: number) => void;
  size?: 'md' | 'lg';
  labelledBy: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={cn('flex justify-center', size === 'lg' ? 'mt-2 gap-2' : 'gap-0.5')}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
          onClick={() => onChange(value === n && size !== 'lg' ? 0 : n)}
          className={cn(
            'grid place-items-center rounded-full',
            size === 'lg' ? 'size-12' : 'size-9',
          )}
        >
          <Star
            aria-hidden
            className={cn(
              size === 'lg' ? 'size-9' : 'size-6',
              n <= value ? 'fill-amber-400 text-amber-500' : 'text-(--t-line)',
            )}
          />
        </button>
      ))}
    </div>
  );
}

function Chips({
  options,
  picked,
  onToggle,
}: {
  options: readonly string[];
  picked: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {options.map((o) => {
        const on = picked.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(o)}
            className={cn(
              'min-h-9 rounded-full border px-3 text-sm transition-colors',
              on
                ? 'border-(--t-primary) bg-(--t-primary-soft) font-semibold text-(--t-primary-soft-text)'
                : 'border-(--t-line) bg-(--t-bg)',
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}
