'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Plus, Star, Trash2 } from 'lucide-react';
import {
  defaultOpeningHours,
  PRICE_RANGES,
  SITE_HIGHLIGHTS,
  UPLOAD_IMAGE_TYPES,
  WEEK_DAYS,
  type OpeningDay,
  type SiteSection,
  type SiteSectionOf,
} from '@scanzaa/shared';
import { HIGHLIGHT_META } from '@/components/site/sections/parts';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/lib/cn';
import { toast } from '@/lib/toast';
import { ImageField, OptionPicker, useImageUpload } from './fields';

type Props<T extends SiteSection['type']> = {
  section: SiteSectionOf<T>;
  onChange: (next: SiteSectionOf<T>) => void;
  restaurantId: string;
};

const MAX_GALLERY = 24;
const MAX_REVIEWS = 12;

/** Title + subtitle every section has. */
function Heading<T extends SiteSection['type']>({
  section,
  onChange,
  titleHint,
}: Props<T> & { titleHint?: string }) {
  return (
    <>
      <Input
        label="Title"
        value={section.title}
        maxLength={80}
        hint={titleHint}
        onChange={(e) => onChange({ ...section, title: e.target.value })}
      />
      <Input
        label="Subtitle"
        value={section.subtitle}
        maxLength={200}
        hint="Optional, one line under the title."
        onChange={(e) => onChange({ ...section, subtitle: e.target.value })}
      />
    </>
  );
}

export function SectionForm({
  section,
  onChange,
  restaurantId,
}: {
  section: SiteSection;
  onChange: (next: SiteSection) => void;
  restaurantId: string;
}) {
  const common = { restaurantId, onChange: onChange as never };
  switch (section.type) {
    case 'details':
      return <DetailsForm section={section} {...common} />;
    case 'menu':
      return <MenuForm section={section} {...common} />;
    case 'about':
      return <AboutForm section={section} {...common} />;
    case 'gallery':
      return <GalleryForm section={section} {...common} />;
    case 'reviews':
      return <ReviewsForm section={section} {...common} />;
    case 'visit':
      return <VisitForm section={section} {...common} />;
    case 'offers':
      return <OffersForm section={section} {...common} />;
    case 'feedback':
      return <FeedbackSectionForm section={section} {...common} />;
  }
}

function OffersForm(p: Props<'offers'>) {
  const { section: s, onChange } = p;
  return (
    <>
      <OptionPicker
        legend="Layout"
        value={s.variant}
        onChange={(variant) => onChange({ ...s, variant })}
        options={[
          { value: 'cards', label: 'Cards' },
          { value: 'strip', label: 'Slim band' },
        ]}
      />
      <Heading {...p} />
      <p className="text-sm text-muted">
        Shows the offers that are on (not paused or ended) from the Offers page. Hidden when there
        are none.
      </p>
    </>
  );
}

function FeedbackSectionForm(p: Props<'feedback'>) {
  const { section: s, onChange } = p;
  return (
    <>
      <OptionPicker
        legend="Layout"
        value={s.variant}
        onChange={(variant) => onChange({ ...s, variant })}
        options={[
          { value: 'card', label: 'Card' },
          { value: 'banner', label: 'Coloured band' },
        ]}
      />
      <Heading {...p} />
      <p className="text-sm text-muted">
        Links to the feedback page and shows your average guest rating once guests have rated.
      </p>
    </>
  );
}

function DetailsForm(p: Props<'details'>) {
  const { section: s, onChange } = p;
  const toggle = (h: (typeof SITE_HIGHLIGHTS)[number], on: boolean) =>
    onChange({
      ...s,
      highlights: on
        ? SITE_HIGHLIGHTS.filter((x) => x === h || s.highlights.includes(x))
        : s.highlights.filter((x) => x !== h),
    });
  return (
    <>
      <OptionPicker
        legend="Layout"
        value={s.variant}
        onChange={(variant) => onChange({ ...s, variant })}
        options={[
          { value: 'strip', label: 'Slim band' },
          { value: 'cards', label: 'Tiles' },
        ]}
      />
      <Heading {...p} titleHint="Optional for the slim band." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Cuisine"
          placeholder="e.g. North Indian & Mughlai"
          value={s.cuisine}
          maxLength={80}
          onChange={(e) => onChange({ ...s, cuisine: e.target.value })}
        />
        <Select
          label="Price range"
          value={s.priceRange}
          onChange={(e) =>
            onChange({ ...s, priceRange: e.target.value as SiteSectionOf<'details'>['priceRange'] })
          }
          options={PRICE_RANGES.map((v) => ({ value: v, label: v || 'Don’t show' }))}
        />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Highlights</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SITE_HIGHLIGHTS.map((h) => {
            const { label, icon: Icon } = HIGHLIGHT_META[h];
            const on = s.highlights.includes(h);
            return (
              <label
                key={h}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                  'has-focus-visible:outline-2 has-focus-visible:outline-brand-600',
                  on
                    ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'border-line',
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => toggle(h, e.target.checked)}
                  className="size-4 accent-brand-700"
                />
                <Icon className="size-4" aria-hidden />
                {label}
              </label>
            );
          })}
        </div>
      </fieldset>
    </>
  );
}

function MenuForm(p: Props<'menu'>) {
  const { section: s, onChange } = p;
  return (
    <>
      <OptionPicker
        legend="Layout"
        value={s.variant}
        onChange={(variant) => onChange({ ...s, variant })}
        options={[
          { value: 'grid', label: 'Photo grid' },
          { value: 'carousel', label: 'Carousel' },
          { value: 'list', label: 'Classic list' },
        ]}
      />
      <Heading {...p} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Which dishes"
          value={s.source}
          onChange={(e) => onChange({ ...s, source: e.target.value as 'featured' | 'all' })}
          options={[
            { value: 'featured', label: 'Featured dishes first' },
            { value: 'all', label: 'First dishes of the menu' },
          ]}
        />
        <Select
          label="How many"
          value={String(s.limit)}
          onChange={(e) => onChange({ ...s, limit: Number(e.target.value) })}
          options={[3, 4, 6, 8, 9, 12].map((n) => ({ value: String(n), label: String(n) }))}
        />
      </div>
      <p className="text-sm text-muted">
        Dish photos, names and prices come from your menu. Mark dishes as “Featured” and add their
        photos in Menu.
      </p>
    </>
  );
}

function AboutForm(p: Props<'about'>) {
  const { section: s, onChange, restaurantId } = p;
  return (
    <>
      <OptionPicker
        legend="Layout"
        value={s.variant}
        onChange={(variant) => onChange({ ...s, variant })}
        options={[
          { value: 'image-left', label: 'Photo left' },
          { value: 'image-right', label: 'Photo right' },
          { value: 'centered', label: 'Centred' },
        ]}
      />
      <Heading {...p} />
      <Textarea
        label="Your story"
        rows={6}
        maxLength={2000}
        value={s.body}
        hint="How you started, what you cook, what makes you different. A blank line starts a new paragraph."
        onChange={(e) => onChange({ ...s, body: e.target.value })}
      />
      <ImageField
        restaurantId={restaurantId}
        label="Photo"
        aspect="tall"
        hint="Your team, the chef or the dining room. JPG, PNG or WebP, up to 2 MB."
        value={s.imageUrl || undefined}
        onChange={(url) => onChange({ ...s, imageUrl: url ?? '' })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Signed by"
          placeholder="e.g. Asha Menon"
          maxLength={60}
          value={s.signatureName}
          onChange={(e) => onChange({ ...s, signatureName: e.target.value })}
        />
        <Input
          label="Their role"
          placeholder="e.g. Chef & owner"
          maxLength={60}
          value={s.signatureRole}
          onChange={(e) => onChange({ ...s, signatureRole: e.target.value })}
        />
      </div>
    </>
  );
}

function GalleryForm(p: Props<'gallery'>) {
  const { section: s, onChange, restaurantId } = p;
  const input = useRef<HTMLInputElement>(null);
  const { busy, upload } = useImageUpload(restaurantId);
  const room = MAX_GALLERY - s.images.length;

  const add = async (files: FileList | null) => {
    const list = Array.from(files ?? []);
    if (input.current) input.current.value = '';
    if (list.length > room)
      toast.info(`Only ${room} more photo${room === 1 ? '' : 's'} fit (max ${MAX_GALLERY}).`);
    const added: { url: string; alt: string }[] = [];
    for (const f of list.slice(0, room)) {
      const url = await upload(f);
      if (url) added.push({ url, alt: '' });
    }
    if (added.length) onChange({ ...s, images: [...s.images, ...added] });
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...s.images];
    const [img] = next.splice(i, 1);
    next.splice(i + d, 0, img!);
    onChange({ ...s, images: next });
  };

  return (
    <>
      <OptionPicker
        legend="Layout"
        value={s.variant}
        onChange={(variant) => onChange({ ...s, variant })}
        options={[
          { value: 'grid', label: 'Grid' },
          { value: 'masonry', label: 'Masonry' },
          { value: 'carousel', label: 'Carousel' },
        ]}
      />
      <Heading {...p} />
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-ink">
            Photos{' '}
            <span className="font-normal text-muted">
              · {s.images.length} of {MAX_GALLERY}
            </span>
          </p>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ImagePlus />}
            loading={busy}
            disabled={room <= 0}
            onClick={() => input.current?.click()}
          >
            Add photos
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            accept={UPLOAD_IMAGE_TYPES.join(',')}
            className="sr-only"
            aria-label="Add gallery photos"
            onChange={(e) => void add(e.target.files)}
          />
        </div>
        {s.images.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted">
            No photos yet. The gallery stays hidden until you add some.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {s.images.map((img, i) => (
              <li
                key={`${img.url}-${i}`}
                className="flex items-center gap-3 rounded-lg border border-line p-2"
              >
                <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-surface">
                  <Image src={img.url} alt="" fill unoptimized className="object-cover" />
                </div>
                <Input
                  aria-label={`Description of photo ${i + 1}`}
                  placeholder="Describe the photo (for screen readers)"
                  maxLength={120}
                  value={img.alt}
                  wrapperClassName="min-w-0 flex-1"
                  onChange={(e) =>
                    onChange({
                      ...s,
                      images: s.images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)),
                    })
                  }
                />
                <div className="flex shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Move photo ${i + 1} up`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Move photo ${i + 1} down`}
                    disabled={i === s.images.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => onChange({ ...s, images: s.images.filter((_, j) => j !== i) })}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function ReviewsForm(p: Props<'reviews'>) {
  const { section: s, onChange } = p;
  const set = (i: number, patch: Partial<(typeof s.items)[number]>) =>
    onChange({ ...s, items: s.items.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <>
      <OptionPicker
        legend="Layout"
        value={s.variant}
        onChange={(variant) => onChange({ ...s, variant })}
        options={[
          { value: 'cards', label: 'Cards' },
          { value: 'carousel', label: 'Carousel' },
          { value: 'quote', label: 'Big quotes' },
        ]}
      />
      <Heading {...p} />
      <p className="rounded-lg bg-surface p-3 text-sm text-muted">
        Only add real reviews your guests wrote (for example on Google or Zomato), with their
        permission.
      </p>
      <ul className="flex flex-col gap-3">
        {s.items.map((r, i) => (
          <li key={i} className="flex flex-col gap-3 rounded-lg border border-line p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Guest name"
                maxLength={60}
                value={r.name}
                onChange={(e) => set(i, { name: e.target.value })}
              />
              <Input
                label="Where it was posted"
                placeholder="e.g. Google"
                maxLength={40}
                value={r.source}
                onChange={(e) => set(i, { source: e.target.value })}
              />
            </div>
            <Textarea
              label="What they said"
              rows={3}
              maxLength={400}
              value={r.text}
              onChange={(e) => set(i, { text: e.target.value })}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <fieldset className="flex items-center gap-1">
                <legend className="sr-only">Rating</legend>
                {[1, 2, 3, 4, 5].map((n) => (
                  <label
                    key={n}
                    className="cursor-pointer rounded p-0.5 has-focus-visible:outline-2 has-focus-visible:outline-brand-600"
                  >
                    <input
                      type="radio"
                      name={`rating-${i}`}
                      checked={r.rating === n}
                      onChange={() => set(i, { rating: n })}
                      className="sr-only"
                    />
                    <Star
                      aria-hidden
                      className={cn(
                        'size-5',
                        n <= r.rating ? 'fill-amber-400 text-amber-500' : 'text-line',
                      )}
                    />
                    <span className="sr-only">
                      {n} star{n === 1 ? '' : 's'}
                    </span>
                  </label>
                ))}
              </fieldset>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 />}
                onClick={() => onChange({ ...s, items: s.items.filter((_, j) => j !== i) })}
              >
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        leftIcon={<Plus />}
        disabled={s.items.length >= MAX_REVIEWS}
        onClick={() =>
          onChange({ ...s, items: [...s.items, { name: '', text: '', rating: 5, source: '' }] })
        }
        className="self-start"
      >
        Add a review
      </Button>
    </>
  );
}

function VisitForm(p: Props<'visit'>) {
  const { section: s, onChange } = p;
  const hours = s.hours;
  const setDay = (i: number, patch: Partial<OpeningDay>) =>
    hours && onChange({ ...s, hours: hours.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  return (
    <>
      <OptionPicker
        legend="Layout"
        value={s.variant}
        onChange={(variant) => onChange({ ...s, variant })}
        options={[
          { value: 'split', label: 'Details beside the map' },
          { value: 'stacked', label: 'Map below' },
        ]}
      />
      <Heading {...p} />
      <p className="text-sm text-muted">
        The address and phone number come from Settings → Details.
      </p>

      <Switch
        label="Show opening hours"
        checked={!!hours}
        onCheckedChange={(on) =>
          onChange({ ...s, hours: on ? (hours ?? defaultOpeningHours()) : undefined })
        }
      />
      {hours && (
        <div className="flex flex-col gap-2">
          {WEEK_DAYS.map((day, i) => {
            const d = hours[i]!;
            return (
              <div key={day} className="grid grid-cols-[6.5rem_auto_1fr] items-center gap-3">
                <span className="text-sm font-medium text-ink">{day}</span>
                <Switch
                  size="sm"
                  label={<span className="sr-only">Open on {day}</span>}
                  checked={!d.closed}
                  onCheckedChange={(open) => setDay(i, { closed: !open })}
                />
                {d.closed ? (
                  <span className="text-sm text-muted">Closed</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      aria-label={`${day} opens`}
                      value={d.open}
                      onChange={(e) => e.target.value && setDay(i, { open: e.target.value })}
                    />
                    <span className="text-muted">–</span>
                    <Input
                      type="time"
                      aria-label={`${day} closes`}
                      value={d.close}
                      onChange={(e) => e.target.value && setDay(i, { close: e.target.value })}
                    />
                  </div>
                )}
              </div>
            );
          })}
          <p className="text-xs text-muted">
            A closing time earlier than the opening time means after midnight.
          </p>
        </div>
      )}

      <Switch
        label="Show a map"
        checked={s.showMap}
        onCheckedChange={(showMap) => onChange({ ...s, showMap })}
      />
      {s.showMap && (
        <Input
          label="Map search"
          placeholder="Leave empty to use your address"
          maxLength={200}
          value={s.mapQuery}
          hint="What Google Maps should look for, e.g. your restaurant’s name and area."
          onChange={(e) => onChange({ ...s, mapQuery: e.target.value })}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Email"
          type="email"
          maxLength={200}
          value={s.email}
          onChange={(e) => onChange({ ...s, email: e.target.value.trim() })}
        />
        <Input
          label="WhatsApp number"
          inputMode="numeric"
          placeholder="919876543210"
          hint="Digits only, with the country code."
          maxLength={15}
          value={s.whatsapp}
          onChange={(e) => onChange({ ...s, whatsapp: e.target.value.replace(/\D/g, '') })}
        />
      </div>
    </>
  );
}
