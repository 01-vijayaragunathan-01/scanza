'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { ChevronDown, ImagePlus, Trash2 } from 'lucide-react';
import { UPLOAD_IMAGE_TYPES, UPLOAD_MAX_BYTES } from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { toast } from '@/lib/toast';
import { uploadImage } from '@/lib/uploads';

/** Checks type and size like POST /uploads/image does, so the user gets a friendly message first. */
export function checkImageFile(file: File): boolean {
  if (!(UPLOAD_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    toast.error('Use a JPG, PNG or WebP image.');
    return false;
  }
  if (file.size > UPLOAD_MAX_BYTES) {
    toast.error('Images must be 2 MB or smaller.');
    return false;
  }
  return true;
}

/** Uploads straight away (the restaurant exists) and hands back the URL; saving the website stores it. */
export function useImageUpload(restaurantId: string) {
  const [busy, setBusy] = useState(false);
  const upload = async (file: File): Promise<string | null> => {
    if (!checkImageFile(file)) return null;
    setBusy(true);
    try {
      return await uploadImage(restaurantId, file);
    } catch (err) {
      toast.error(`Upload failed: ${getErrorMessage(err)}`);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, upload };
}

/** One image slot: preview, choose / replace, remove. */
export function ImageField({
  restaurantId,
  label,
  hint,
  value,
  onChange,
  aspect = 'wide',
}: {
  restaurantId: string;
  label: string;
  hint?: string;
  value: string | undefined;
  onChange: (url: string | undefined) => void;
  aspect?: 'square' | 'wide' | 'tall';
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { busy, upload } = useImageUpload(restaurantId);

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    const url = await upload(file);
    if (url) onChange(url);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <div
          className={cn(
            'relative grid shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-surface text-muted',
            aspect === 'square' && 'size-20',
            aspect === 'wide' && 'aspect-video w-36',
            aspect === 'tall' && 'aspect-[4/5] w-20',
          )}
        >
          {busy ? (
            <Spinner />
          ) : value ? (
            <Image src={value} alt="" fill unoptimized className="object-cover" />
          ) : (
            <ImagePlus className="size-6" aria-hidden />
          )}
        </div>
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ImagePlus />}
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {value ? 'Replace' : 'Upload'}
            </Button>
            {value && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 />}
                disabled={busy}
                onClick={() => onChange(undefined)}
              >
                Remove
              </Button>
            )}
          </div>
          <p id={`${id}-hint`} className="text-xs text-muted">
            {hint ?? 'JPG, PNG or WebP, up to 2 MB.'}
          </p>
        </div>
      </div>
      <input
        ref={input}
        id={id}
        type="file"
        accept={UPLOAD_IMAGE_TYPES.join(',')}
        aria-describedby={`${id}-hint`}
        className="sr-only"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
    </div>
  );
}

/** Small segmented radio group ("Grid · Carousel · List"). */
export function OptionPicker<T extends string>({
  legend,
  value,
  onChange,
  options,
}: {
  legend: string;
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              'cursor-pointer rounded-lg border px-3 py-1.5 text-sm transition-colors',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600',
              value === o.value
                ? 'border-brand-600 bg-brand-50 font-medium text-brand-800 dark:bg-brand-500/15 dark:text-brand-300'
                : 'border-line bg-card text-ink hover:border-brand-300 dark:hover:border-brand-500/40',
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Collapsible card for one section's settings. */
export function SectionCard({
  title,
  summary,
  open,
  onToggle,
  leading,
  trailing,
  muted,
  children,
}: {
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Switched off: shown dimmed. */
  muted?: boolean;
  children: ReactNode;
}) {
  const bodyId = useId();
  return (
    <div className="rounded-xl border border-line bg-card shadow-xs">
      <div className="flex items-center gap-2 p-2 pr-3">
        {leading}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1.5 text-left focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          <span className="min-w-0 flex-1">
            <span className={cn('block font-medium text-ink', muted && 'text-muted')}>{title}</span>
            {summary && <span className="block truncate text-xs text-muted">{summary}</span>}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              'size-4 shrink-0 text-muted transition-transform motion-reduce:transition-none',
              open && 'rotate-180',
            )}
          />
        </button>
        {trailing}
      </div>
      {open && (
        <div id={bodyId} className="flex flex-col gap-4 border-t border-line p-4">
          {children}
        </div>
      )}
    </div>
  );
}
