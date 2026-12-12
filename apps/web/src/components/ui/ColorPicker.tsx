'use client';

import { useEffect, useId, useState } from 'react';
import { contrastRatio, MIN_TEXT_CONTRAST } from '@scanzaa/shared/color';
import { cn } from '@/lib/cn';
import { Badge } from './Badge';

const HEX = /^#[0-9a-f]{6}$/i;

/** "#abc" / "abc" / "#AABBCC" → "#AABBCC"; anything else → null. */
export function normalizeHex(input: string): string | null {
  let v = input.trim();
  if (!v.startsWith('#')) v = `#${v}`;
  if (/^#[0-9a-f]{3}$/i.test(v)) v = `#${[...v.slice(1)].map((c) => c + c).join('')}`;
  return HEX.test(v) ? v.toUpperCase() : null;
}

export type ColorPickerProps = {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  /** Quick-pick colours. */
  swatches?: string[];
  /** Show the WCAG contrast ratio of `value` against this colour (warns under 4.5:1). */
  contrastWith?: string;
  hint?: string;
  disabled?: boolean;
  className?: string;
};

/** Colour well + hex field + optional swatches and contrast badge. Always emits "#RRGGBB". */
export function ColorPicker({
  label,
  value,
  onChange,
  swatches,
  contrastWith,
  hint,
  disabled,
  className,
}: ColorPickerProps) {
  const id = useId();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const invalid = normalizeHex(text) === null;

  const ratio =
    contrastWith && HEX.test(value) && HEX.test(contrastWith)
      ? contrastRatio(value, contrastWith)
      : null;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`${id}-hex`} className="text-sm font-medium text-ink">
          {label}
        </label>
        {ratio !== null && (
          <Badge
            tone={ratio >= MIN_TEXT_CONTRAST ? 'success' : 'warning'}
            title={`Contrast against ${contrastWith}; text needs ${MIN_TEXT_CONTRAST}:1`}
          >
            {ratio.toFixed(2)}:1 {ratio >= MIN_TEXT_CONTRAST ? 'AA' : 'low'}
          </Badge>
        )}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} colour picker`}
          value={HEX.test(value) ? value.toLowerCase() : '#000000'}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line bg-card p-1 disabled:cursor-not-allowed [&::-moz-color-swatch]:rounded-md [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
        />
        <input
          id={`${id}-hex`}
          value={text}
          disabled={disabled}
          spellCheck={false}
          maxLength={7}
          aria-invalid={invalid || undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex && e.target.value.replace('#', '').length === 6) onChange(hex);
          }}
          onBlur={() => {
            const hex = normalizeHex(text);
            if (hex) onChange(hex);
            else setText(value);
          }}
          className="h-10 w-full min-w-0 rounded-lg border border-line bg-card px-3 font-mono text-sm uppercase text-ink focus:border-brand-600 focus:outline-none focus:ring-3 focus:ring-brand-100 aria-invalid:border-danger dark:focus:ring-brand-500/20"
        />
      </div>
      {swatches && swatches.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label} presets`}>
          {swatches.map((s) => {
            const selected = s.toUpperCase() === value.toUpperCase();
            return (
              // Colour swatches are radio-like pickers, not action buttons.
              <button
                key={s}
                type="button"
                disabled={disabled}
                aria-label={s}
                aria-pressed={selected}
                onClick={() => onChange(s.toUpperCase())}
                style={{ backgroundColor: s }}
                className={cn(
                  'size-7 rounded-md border border-black/10 transition-transform hover:scale-110 motion-reduce:hover:scale-100',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
                  selected && 'ring-2 ring-brand-700 ring-offset-2',
                )}
              />
            );
          })}
        </div>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
