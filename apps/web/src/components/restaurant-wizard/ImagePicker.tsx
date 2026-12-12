'use client';

import { useId, useRef } from 'react';
import Image from 'next/image';
import { ImagePlus, Trash2 } from 'lucide-react';
import { UPLOAD_IMAGE_TYPES, UPLOAD_MAX_BYTES } from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { toast } from '@/lib/toast';
import { imageSrc, type ImageValue } from './model';

/**
 * Pick a JPG/PNG/WebP up to 2 MB (same limits as POST /uploads/image). The file is only previewed here; the
 * wizard uploads it after saving, when the restaurant id exists.
 */
export function ImagePicker({
  label,
  hint,
  value,
  onChange,
  aspect,
}: {
  label: string;
  hint: string;
  value: ImageValue;
  onChange: (value: ImageValue) => void;
  aspect: 'square' | 'wide';
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const src = imageSrc(value);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!(UPLOAD_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      toast.error('Use a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > UPLOAD_MAX_BYTES) {
      toast.error('Images must be 2 MB or smaller.');
      return;
    }
    if (value.kind === 'file') URL.revokeObjectURL(value.previewUrl);
    onChange({ kind: 'file', file, previewUrl: URL.createObjectURL(file) });
  };

  const clear = () => {
    if (value.kind === 'file') URL.revokeObjectURL(value.previewUrl);
    onChange({ kind: 'none' });
    if (input.current) input.current.value = '';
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
            aspect === 'square' ? 'size-24' : 'aspect-video w-48',
          )}
        >
          {src ? (
            <Image src={src} alt={`${label} preview`} fill unoptimized className="object-cover" />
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
              onClick={() => input.current?.click()}
            >
              {src ? 'Replace' : 'Choose image'}
            </Button>
            {src && (
              <Button variant="ghost" size="sm" leftIcon={<Trash2 />} onClick={clear}>
                Remove
              </Button>
            )}
          </div>
          <p id={`${id}-hint`} className="text-sm text-muted">
            {hint}
            {value.kind === 'file' && ' · uploads when you save'}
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
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </div>
  );
}
