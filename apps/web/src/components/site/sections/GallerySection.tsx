'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { SiteDecor, SiteSectionOf } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { SectionHeading, SectionShell, type SectionTone } from './parts';
import { Scroller } from './Scroller';

/** Photos in a grid, a masonry wall or a swipeable row; tapping one opens it full screen. */
export function GallerySection({
  section: s,
  decor,
  tone,
}: {
  section: SiteSectionOf<'gallery'>;
  decor: SiteDecor;
  tone: SectionTone;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const images = s.images;

  const tiles = images.map((img, i) => (
    <li
      key={`${img.url}-${i}`}
      className={cn(
        'break-inside-avoid',
        s.variant === 'carousel' && 'w-72 shrink-0 snap-start @3xl:w-96',
      )}
    >
      <button
        type="button"
        onClick={() => setOpen(i)}
        aria-label={`Open photo ${i + 1} of ${images.length}${img.alt ? `: ${img.alt}` : ''}`}
        className="group relative block w-full overflow-hidden rounded-(--t-card-radius) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--t-primary)"
      >
        {s.variant === 'masonry' ? (
          <Image
            src={img.url}
            alt={img.alt}
            width={800}
            height={600}
            unoptimized
            className="h-auto w-full transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
          />
        ) : (
          <span
            className={cn(
              'relative block',
              s.variant === 'carousel' ? 'aspect-[4/3]' : 'aspect-square',
            )}
          >
            <Image
              src={img.url}
              alt={img.alt}
              fill
              unoptimized
              sizes="(min-width: 1024px) 300px, 50vw"
              className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
            />
          </span>
        )}
      </button>
    </li>
  ));

  return (
    <SectionShell id="gallery" tone={tone} labelledBy="gallery-title">
      <SectionHeading
        id="gallery-title"
        title={s.title || 'Gallery'}
        subtitle={s.subtitle}
        decor={decor}
      />
      {s.variant === 'carousel' ? (
        <Scroller label={s.title || 'Gallery'}>{tiles}</Scroller>
      ) : (
        <ul
          className={cn(
            s.variant === 'grid' &&
              'grid grid-cols-2 gap-2 @2xl:grid-cols-3 @3xl:gap-3 @5xl:grid-cols-4',
            s.variant === 'masonry' &&
              'columns-2 gap-2 @3xl:columns-3 @3xl:gap-3 [&>li]:mb-2 @3xl:[&>li]:mb-3',
          )}
        >
          {tiles}
        </ul>
      )}
      {open !== null && (
        <Lightbox images={images} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </SectionShell>
  );
}

function Lightbox({
  images,
  index,
  onIndex,
  onClose,
}: {
  images: SiteSectionOf<'gallery'>['images'];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  const go = useCallback(
    (step: number) => onIndex((index + step + images.length) % images.length),
    [index, images.length, onIndex],
  );

  useEffect(() => {
    opener.current = document.activeElement;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  const img = images[index];
  if (!img) return null;
  const ctrl =
    'grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white';
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${images.length}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 motion-safe:animate-pop-in"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex items-center justify-between p-3 text-sm text-white/80">
        <span aria-live="polite">
          {index + 1} / {images.length}
        </span>
        <button ref={closeRef} type="button" onClick={onClose} className={ctrl} aria-label="Close">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="relative flex-1" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <Image
          src={img.url}
          alt={img.alt}
          fill
          unoptimized
          sizes="100vw"
          className="object-contain"
        />
      </div>
      {img.alt && <p className="p-3 text-center text-sm text-white/80">{img.alt}</p>}
      {images.length > 1 && (
        <div className="flex justify-center gap-4 p-4">
          <button type="button" onClick={() => go(-1)} className={ctrl} aria-label="Previous photo">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" onClick={() => go(1)} className={ctrl} aria-label="Next photo">
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
