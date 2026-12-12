import { cn } from '@/lib/cn';
import {
  MARK_PATH,
  MARK_TRANSFORM,
  MARK_VIEWBOX,
  SCAN_PATH,
  SCAN_TRANSFORM,
  SPARKLE_PATH,
  WORD_VIEWBOX,
  ZAA_PATH,
  ZAA_TRANSFORM,
} from './logoPaths';

const SIZES = {
  sm: { mark: 'h-7', word: 'h-[12px]' },
  md: { mark: 'h-9', word: 'h-[15px]' },
  lg: { mark: 'h-14', word: 'h-[24px]' },
} as const;

/**
 * The Scanzaa "S" with its "+" sparkle. The S follows currentColor; the sparkle is brand teal.
 * Logos are exempt from WCAG contrast, but on white the sparkle and "ZAA" use a slightly deeper teal so they read.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      className={cn('w-auto shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path
        data-logo="mark"
        transform={MARK_TRANSFORM}
        d={MARK_PATH}
        fill="currentColor"
        fillRule="evenodd"
      />
      <path
        data-logo="sparkle"
        d={SPARKLE_PATH}
        strokeWidth="14"
        className="stroke-brand-600 dark:stroke-brand-500 [.logo-on-dark_&]:stroke-brand-500"
      />
    </svg>
  );
}

/** Mark + "SCANZAA" wordmark. `onDark` forces the white version (for dark panels in light mode). */
export function Logo({
  className,
  size = 'md',
  onDark,
}: {
  className?: string;
  size?: keyof typeof SIZES;
  onDark?: boolean;
}) {
  const s = SIZES[size];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5',
        onDark ? 'logo-on-dark text-white' : 'text-ink',
        className,
      )}
    >
      <LogoMark className={s.mark} />
      <span className="inline-flex">
        <svg viewBox={WORD_VIEWBOX} className={cn('w-auto', s.word)} aria-hidden>
          <path transform={SCAN_TRANSFORM} d={SCAN_PATH} fill="currentColor" fillRule="evenodd" />
          <path
            transform={ZAA_TRANSFORM}
            d={ZAA_PATH}
            fillRule="evenodd"
            className="fill-brand-600 dark:fill-brand-500 [.logo-on-dark_&]:fill-brand-500"
          />
        </svg>
        <span className="sr-only">Scanzaa</span>
      </span>
    </span>
  );
}
