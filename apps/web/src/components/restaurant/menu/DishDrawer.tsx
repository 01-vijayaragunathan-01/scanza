'use client';

import { useEffect, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2, X } from 'lucide-react';
import { z } from 'zod';
import {
  DEFAULT_OPTIONS,
  DEFAULT_TYPE_TAG,
  DISH_PRICING_LABEL,
  DISH_TYPE_LABEL,
  DishPricing,
  DishType,
  MAX_COMBO_ITEMS,
  MAX_DISH_OPTIONS,
  MAX_DISH_PRICE_PAISE,
  type CreateDishInput,
  type DishDto,
  type MenuCategoryDto,
  type UpdateDishInput,
} from '@scanzaa/shared';
import { ImagePicker } from '@/components/restaurant-wizard/ImagePicker';
import { imageFromUrl, type ImageValue } from '@/components/restaurant-wizard/model';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { Textarea } from '@/components/ui/Textarea';
import { apiDelete, apiPatch, apiPost, getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { toast } from '@/lib/toast';
import { uploadImage } from '@/lib/uploads';

export const SPICE_LABEL = ['Not spicy', 'Mild', 'Medium', 'Hot'] as const;

/** A price typed in rupees: '' when empty, else ₹0 – ₹1,00,000 with up to 2 decimals. */
const PRICE_RE = /^\d{1,6}(\.\d{1,2})?$/;
const priceProblem = (v: string, required: boolean) =>
  v.trim() === ''
    ? required
      ? 'Enter a price'
      : undefined
    : !PRICE_RE.test(v.trim())
      ? 'Like 180 or 99.50'
      : Math.round(Number(v) * 100) > MAX_DISH_PRICE_PAISE
        ? 'At most ₹1,00,000'
        : undefined;
const toPaise = (v: string) => Math.round(Number(v) * 100);
const rupees = (paise: number | null | undefined) => (paise == null ? '' : String(paise / 100));

type OptionRow = { name: string; price: string };
/** Prompt 30 fields, kept outside react-hook-form (a list of rows and choices that depend on each other). */
type Extras = {
  pricing: DishPricing;
  options: OptionRow[];
  dishType: DishType;
  typeTag: string;
  specialPrice: string;
  availableFrom: string;
  availableTo: string;
  /** Prompt 31: a combo / value meal and what is in it. */
  combo: boolean;
  comboItems: { name: string; quantity: string }[];
};
const extrasOf = (d: DishDto | null): Extras => ({
  pricing: d?.pricing ?? 'SINGLE',
  options: d?.options.map((o) => ({ name: o.name, price: rupees(o.priceInPaise) })) ?? [],
  dishType: d?.dishType ?? 'STANDARD',
  typeTag: d?.typeTag ?? '',
  specialPrice: rupees(d?.specialPriceInPaise),
  availableFrom: d?.availableFrom ?? '',
  availableTo: d?.availableTo ?? '',
  combo: !!d?.comboItems?.length,
  comboItems: d?.comboItems?.map((c) => ({ name: c.name, quantity: String(c.quantity) })) ?? [],
});

const TYPE_HINT: Record<DishType, string> = {
  STANDARD: 'Single price',
  REGULAR: 'Regular price',
  SPECIAL: 'Special tag & dates',
  SEASONAL: 'Seasonal tag & dates',
  BOTH: 'Regular & special price',
};

/** Problems in the Prompt 30 fields, by field; empty = fine. */
function extrasProblems(x: Extras): Partial<Record<string, string>> {
  const out: Partial<Record<string, string>> = {};
  if (x.pricing !== 'SINGLE') {
    if (x.options.length < 2) out.options = 'Add at least two options';
    x.options.forEach((o, i) => {
      if (!o.name.trim()) out[`name${i}`] = 'Name it';
      const p = priceProblem(o.price, true);
      if (p) out[`price${i}`] = p;
    });
    const names = x.options.map((o) => o.name.trim().toLowerCase()).filter(Boolean);
    if (new Set(names).size !== names.length) out.options = 'Each option needs its own name';
  }
  if (x.dishType === 'BOTH') {
    if (x.pricing !== 'SINGLE') out.dishType = '“Both” works with a single price';
    const p = priceProblem(x.specialPrice, true);
    if (p) out.specialPrice = p;
  }
  if (x.availableFrom && x.availableTo && x.availableFrom > x.availableTo) {
    out.availableTo = 'Ends before it starts';
  }
  if (x.combo) {
    if (x.comboItems.length < 2) out.combo = 'A combo has at least two items';
    x.comboItems.forEach((c, i) => {
      if (!c.name.trim()) out[`combo${i}`] = 'Name it';
      const q = Number(c.quantity);
      if (!Number.isInteger(q) || q < 1 || q > 20) out[`comboQty${i}`] = '1–20';
    });
  }
  return out;
}

const formSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(80, 'At most 80 characters'),
  categoryId: z.string().min(1, 'Pick a category'),
  // Checked on save: only a single-price dish needs it.
  price: z.string().trim(),
  description: z.string().trim().max(500, 'At most 500 characters'),
  isVeg: z.boolean(),
  spiceLevel: z.enum(['0', '1', '2', '3']),
  prepTimeMins: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && +v >= 1 && +v <= 240), 'Between 1 and 240'),
  isAvailable: z.boolean(),
  isFeatured: z.boolean(),
});
type FormValues = z.infer<typeof formSchema>;

const toForm = (d: DishDto | null, categoryId: string): FormValues => ({
  name: d?.name ?? '',
  categoryId: d?.categoryId ?? categoryId,
  price: d ? String(d.priceInPaise / 100) : '',
  description: d?.description ?? '',
  isVeg: d?.isVeg ?? true,
  spiceLevel: String(d?.spiceLevel ?? 0) as FormValues['spiceLevel'],
  prepTimeMins: d?.prepTimeMins ? String(d.prepTimeMins) : '',
  isAvailable: d?.isAvailable ?? true,
  isFeatured: d?.isFeatured ?? false,
});

const toInput = (v: FormValues, imageUrl: string | null, topImageUrl: string | null, x: Extras) => {
  const options =
    x.pricing === 'SINGLE'
      ? []
      : x.options.map((o) => ({ name: o.name.trim(), priceInPaise: toPaise(o.price) }));
  const dated = x.dishType === 'SPECIAL' || x.dishType === 'SEASONAL';
  return {
    name: v.name.trim(),
    categoryId: v.categoryId,
    // An option dish's price follows its cheapest option (the API sets it too).
    priceInPaise: options.length
      ? Math.min(...options.map((o) => o.priceInPaise))
      : toPaise(v.price),
    pricing: x.pricing,
    options,
    dishType: x.dishType,
    typeTag: DEFAULT_TYPE_TAG[x.dishType] ? x.typeTag.trim() || null : null,
    specialPriceInPaise: x.dishType === 'BOTH' ? toPaise(x.specialPrice) : null,
    availableFrom: dated ? x.availableFrom || null : null,
    availableTo: dated ? x.availableTo || null : null,
    topImageUrl,
    comboItems: x.combo
      ? x.comboItems.map((c) => ({ name: c.name.trim(), quantity: Number(c.quantity) }))
      : null,
    description: v.description.trim() || null,
    isVeg: v.isVeg,
    spiceLevel: Number(v.spiceLevel),
    prepTimeMins: v.prepTimeMins ? Number(v.prepTimeMins) : null,
    isAvailable: v.isAvailable,
    isFeatured: v.isFeatured,
    imageUrl,
  };
};

/** Only the fields that differ from the saved dish, so the activity log shows a real diff. */
function changedFields(next: ReturnType<typeof toInput>, d: DishDto): UpdateDishInput {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) {
    if (JSON.stringify(d[k as keyof DishDto] ?? null) !== JSON.stringify(v ?? null)) out[k] = v;
  }
  return out as UpdateDishInput;
}

/**
 * Create / edit a dish (SCANZAA.md Prompt 17). `dish` null = new. The image uploads when you save (the restaurant
 * already exists here, but a picked-then-cancelled photo shouldn't leave a file behind).
 */
export function DishDrawer({
  open,
  onClose,
  restaurantId,
  dish,
  categories,
  defaultCategoryId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  dish: DishDto | null;
  categories: MenuCategoryDto[];
  defaultCategoryId: string;
  onSaved: () => void;
}) {
  const confirm = useConfirm();
  const [image, setImage] = useState<ImageValue>({ kind: 'none' });
  const [topImage, setTopImage] = useState<ImageValue>({ kind: 'none' });
  const [extras, setExtras] = useState<Extras>(() => extrasOf(dish));
  const [showProblems, setShowProblems] = useState(false);
  const setX = (patch: Partial<Extras>) => setExtras((x) => ({ ...x, ...patch }));
  const problems = extrasProblems(extras);
  const shown = (k: string) => (showProblems ? problems[k] : undefined);
  const [busy, setBusy] = useState<null | 'save' | 'delete'>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema) as Resolver<FormValues>,
    defaultValues: toForm(dish, defaultCategoryId),
    mode: 'onTouched',
  });
  const { register, handleSubmit, reset, watch, setValue, formState } = form;
  const errors = formState.errors;

  // Fresh form each time the drawer opens (for this dish, or a blank one).
  useEffect(() => {
    if (!open) return;
    reset(toForm(dish, defaultCategoryId));
    setImage(imageFromUrl(dish?.imageUrl));
    setTopImage(imageFromUrl(dish?.topImageUrl));
    setExtras(extrasOf(dish));
    setShowProblems(false);
  }, [open, dish, defaultCategoryId, reset]);

  // Free the blob preview of a picked-but-unsaved photo.
  useEffect(
    () => () => {
      if (image.kind === 'file') URL.revokeObjectURL(image.previewUrl);
    },
    [image],
  );
  useEffect(
    () => () => {
      if (topImage.kind === 'file') URL.revokeObjectURL(topImage.previewUrl);
    },
    [topImage],
  );

  const changedImage = (img: ImageValue, saved: string | null | undefined) =>
    img.kind === 'file' || (img.kind === 'none' ? !!saved : img.url !== saved);
  const imageChanged =
    changedImage(image, dish?.imageUrl) ||
    changedImage(topImage, dish?.topImageUrl) ||
    JSON.stringify(extras) !== JSON.stringify(extrasOf(dish));

  const close = async () => {
    if (busy) return;
    if (formState.isDirty || imageChanged) {
      const ok = await confirm({
        title: 'Discard changes?',
        description: 'What you changed in this dish will be lost.',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        danger: true,
      });
      if (!ok) return;
    }
    onClose();
  };

  const submit = handleSubmit(async (v) => {
    const priceError = extras.pricing === 'SINGLE' ? priceProblem(v.price, true) : undefined;
    if (priceError) form.setError('price', { message: priceError });
    if (priceError || Object.keys(problems).length > 0) {
      setShowProblems(true);
      toast.error('Check the highlighted prices and options');
      return;
    }
    setBusy('save');
    try {
      const upload = async (img: ImageValue, what: string) => {
        if (img.kind === 'url') return img.url;
        if (img.kind === 'none') return null;
        try {
          return await uploadImage(restaurantId, img.file);
        } catch (err) {
          toast.error(`The ${what} didn’t upload: ${getErrorMessage(err)}`);
          throw err;
        }
      };
      let imageUrl: string | null, topImageUrl: string | null;
      try {
        imageUrl = await upload(image, 'front photo');
        topImageUrl = await upload(topImage, 'top photo');
      } catch {
        return;
      }
      const input = toInput(v, imageUrl, topImageUrl, extras);
      if (dish) {
        const changes = changedFields(input, dish);
        if (Object.keys(changes).length > 0) {
          await apiPatch<DishDto>(`/restaurants/${restaurantId}/dishes/${dish.id}`, changes);
        }
        toast.success(`${input.name} saved`);
      } else {
        await apiPost<DishDto>(
          `/restaurants/${restaurantId}/dishes`,
          input satisfies CreateDishInput,
        );
        toast.success(`${input.name} added to the menu`);
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  });

  const remove = async () => {
    if (!dish) return;
    const ok = await confirm({
      title: `Delete ${dish.name}?`,
      description: 'It disappears from the menu. Past orders keep their line items.',
      confirmLabel: 'Delete dish',
      danger: true,
    });
    if (!ok) return;
    setBusy('delete');
    try {
      await apiDelete(`/restaurants/${restaurantId}/dishes/${dish.id}`);
      toast.success(`${dish.name} deleted`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const isVeg = watch('isVeg');
  const isAvailable = watch('isAvailable');
  const isFeatured = watch('isFeatured');
  const flag = (name: 'isVeg' | 'isAvailable' | 'isFeatured') => (checked: boolean) =>
    setValue(name, checked, { shouldDirty: true });

  return (
    <Drawer
      open={open}
      onClose={() => void close()}
      title={dish ? `Edit ${dish.name}` : 'Add a dish'}
      description="Enter the menu price: tax is added on the bill."
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {dish ? (
            <Button
              variant="ghost"
              className="text-danger"
              leftIcon={<Trash2 />}
              loading={busy === 'delete'}
              disabled={busy !== null}
              onClick={() => void remove()}
            >
              Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy !== null} onClick={() => void close()}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="dish-form"
              loading={busy === 'save'}
              disabled={busy !== null}
            >
              {dish ? 'Save dish' : 'Add dish'}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="dish-form"
        noValidate
        onSubmit={(e) => void submit(e)}
        className="flex flex-col gap-5"
      >
        <Input
          label="Name"
          required
          autoComplete="off"
          error={errors.name?.message}
          {...register('name')}
        />
        <Select
          label="Category"
          required
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
          error={errors.categoryId?.message}
          {...register('categoryId')}
        />

        <Choice
          legend="Pricing"
          value={extras.pricing}
          onChange={(pricing) =>
            setX({
              pricing,
              // Start a new structure with the usual names (prices left to fill in).
              options:
                pricing === 'SINGLE'
                  ? []
                  : extras.pricing === pricing
                    ? extras.options
                    : DEFAULT_OPTIONS[pricing].map((name) => ({ name, price: '' })),
            })
          }
          items={Object.values(DishPricing).map((p) => ({
            value: p,
            label: DISH_PRICING_LABEL[p],
          }))}
          columns="sm:grid-cols-3"
        />
        {extras.pricing === 'SINGLE' ? (
          <Input
            label={extras.dishType === 'BOTH' ? 'Regular price' : 'Price'}
            required
            inputMode="decimal"
            leading="₹"
            placeholder="180"
            error={errors.price?.message}
            {...register('price')}
          />
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium text-ink">
              {extras.pricing === 'PORTIONS' ? 'Portions and prices' : 'Dry & gravy prices'}
            </legend>
            {extras.options.map((o, i) => (
              <div key={i} className="grid grid-cols-[1fr_9rem_auto] items-start gap-2">
                <Input
                  aria-label={`Option ${i + 1} name`}
                  placeholder="Half"
                  value={o.name}
                  maxLength={30}
                  error={shown(`name${i}`)}
                  onChange={(e) =>
                    setX({
                      options: extras.options.map((r, j) =>
                        j === i ? { ...r, name: e.target.value } : r,
                      ),
                    })
                  }
                />
                <Input
                  aria-label={`Option ${i + 1} price`}
                  inputMode="decimal"
                  leading="₹"
                  placeholder="220"
                  value={o.price}
                  error={shown(`price${i}`)}
                  onChange={(e) =>
                    setX({
                      options: extras.options.map((r, j) =>
                        j === i ? { ...r, price: e.target.value } : r,
                      ),
                    })
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${o.name || `option ${i + 1}`}`}
                  disabled={extras.options.length <= 2}
                  onClick={() => setX({ options: extras.options.filter((_, j) => j !== i) })}
                >
                  <X />
                </Button>
              </div>
            ))}
            {shown('options') && <p className="text-sm text-danger">{shown('options')}</p>}
            {extras.options.length < MAX_DISH_OPTIONS && (
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                leftIcon={<Plus />}
                onClick={() => setX({ options: [...extras.options, { name: '', price: '' }] })}
              >
                Add an option
              </Button>
            )}
            <p className="text-xs text-muted">Guests choose one when they order.</p>
          </fieldset>
        )}

        <Choice
          legend="Dish type"
          value={extras.dishType}
          onChange={(dishType) => setX({ dishType })}
          items={Object.values(DishType).map((t) => ({
            value: t,
            label: DISH_TYPE_LABEL[t],
            hint: TYPE_HINT[t],
          }))}
          columns="grid-cols-2 sm:grid-cols-5"
          error={shown('dishType')}
        />
        {DEFAULT_TYPE_TAG[extras.dishType] && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Tag guests see"
              placeholder={DEFAULT_TYPE_TAG[extras.dishType]}
              hint={`Optional · “${DEFAULT_TYPE_TAG[extras.dishType]}” when empty`}
              maxLength={30}
              value={extras.typeTag}
              onChange={(e) => setX({ typeTag: e.target.value })}
            />
            {extras.dishType === 'BOTH' && (
              <Input
                label="Special price"
                required
                inputMode="decimal"
                leading="₹"
                placeholder="260"
                value={extras.specialPrice}
                error={shown('specialPrice')}
                onChange={(e) => setX({ specialPrice: e.target.value })}
              />
            )}
          </div>
        )}
        {(extras.dishType === 'SPECIAL' || extras.dishType === 'SEASONAL') && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Offered from"
              type="date"
              hint="Optional · hidden from guests before this day"
              value={extras.availableFrom}
              onChange={(e) => setX({ availableFrom: e.target.value })}
            />
            <Input
              label="Offered until"
              type="date"
              hint="Optional · hidden after this day"
              min={extras.availableFrom || undefined}
              value={extras.availableTo}
              error={shown('availableTo')}
              onChange={(e) => setX({ availableTo: e.target.value })}
            />
          </div>
        )}
        <Textarea
          label="Description"
          rows={3}
          hint="Optional · shown under the name, up to 500 characters"
          error={errors.description?.message}
          {...register('description')}
        />
        <fieldset className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <Switch
            checked={extras.combo}
            onCheckedChange={(combo) =>
              setX({
                combo,
                comboItems:
                  combo && extras.comboItems.length === 0
                    ? [
                        { name: '', quantity: '1' },
                        { name: '', quantity: '1' },
                      ]
                    : extras.comboItems,
              })
            }
            label="Combo / value meal"
            description="Several items at one price (e.g. Combo 1: Biryani + Coke). The kitchen and the bill list them."
          />
          {extras.combo && (
            <div className="flex flex-col gap-2">
              {extras.comboItems.map((c, i) => (
                <div key={i} className="grid grid-cols-[1fr_5rem_auto] items-start gap-2">
                  <Input
                    aria-label={`Combo item ${i + 1}`}
                    placeholder="Chicken Biryani"
                    maxLength={60}
                    value={c.name}
                    error={shown(`combo${i}`)}
                    onChange={(e) =>
                      setX({
                        comboItems: extras.comboItems.map((r, j) =>
                          j === i ? { ...r, name: e.target.value } : r,
                        ),
                      })
                    }
                  />
                  <Input
                    aria-label={`How many of item ${i + 1}`}
                    inputMode="numeric"
                    leading="×"
                    value={c.quantity}
                    error={shown(`comboQty${i}`)}
                    onChange={(e) =>
                      setX({
                        comboItems: extras.comboItems.map((r, j) =>
                          j === i ? { ...r, quantity: e.target.value.replace(/\D/g, '') } : r,
                        ),
                      })
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove combo item ${i + 1}`}
                    disabled={extras.comboItems.length <= 2}
                    onClick={() =>
                      setX({ comboItems: extras.comboItems.filter((_, j) => j !== i) })
                    }
                  >
                    <X />
                  </Button>
                </div>
              ))}
              {shown('combo') && <p className="text-sm text-danger">{shown('combo')}</p>}
              {extras.comboItems.length < MAX_COMBO_ITEMS && (
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start"
                  leftIcon={<Plus />}
                  onClick={() =>
                    setX({ comboItems: [...extras.comboItems, { name: '', quantity: '1' }] })
                  }
                >
                  Add an item
                </Button>
              )}
            </div>
          )}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <ImagePicker
            label="Front view photo"
            hint="Optional · the main photo: side or 45° angle showing the plating."
            value={image}
            onChange={setImage}
            aspect="wide"
          />
          <ImagePicker
            label="Top view photo"
            hint="Optional · from above. Guests can switch between the two."
            value={topImage}
            onChange={setTopImage}
            aspect="wide"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Spice level"
            options={SPICE_LABEL.map((label, i) => ({ value: String(i), label }))}
            {...register('spiceLevel')}
          />
          <Input
            label="Prep time"
            inputMode="numeric"
            trailing="min"
            hint="Optional · helps the kitchen"
            error={errors.prepTimeMins?.message}
            {...register('prepTimeMins')}
          />
        </div>
        <fieldset className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-medium text-ink">Options</legend>
          <Switch
            checked={isVeg}
            onCheckedChange={flag('isVeg')}
            label="Vegetarian"
            description="Shows the green mark; off shows the red non-veg mark."
          />
          <Switch
            checked={isAvailable}
            onCheckedChange={flag('isAvailable')}
            label="Available"
            description="Off marks it sold out: guests see it but can’t order it."
          />
          <Switch
            checked={isFeatured}
            onCheckedChange={flag('isFeatured')}
            label="Featured"
            description="Highlighted on the menu."
          />
        </fieldset>
      </form>
    </Drawer>
  );
}

/** A row of big radio cards (pricing structure, dish type). */
function Choice<T extends string>({
  legend,
  value,
  onChange,
  items,
  columns,
  error,
}: {
  legend: string;
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string; hint?: string }[];
  columns: string;
  error?: string | undefined;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-ink">{legend}</legend>
      <div role="radiogroup" aria-label={legend} className={cn('grid gap-2', columns)}>
        {items.map((it) => {
          const on = it.value === value;
          return (
            <button
              key={it.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(it.value)}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                on
                  ? 'border-brand-600 bg-brand-50 text-ink ring-1 ring-brand-600 dark:bg-brand-500/15'
                  : 'border-line bg-background text-ink hover:border-brand-300',
              )}
            >
              <span className="block font-medium">{it.label}</span>
              {it.hint && <span className="mt-0.5 block text-xs text-muted">{it.hint}</span>}
            </button>
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-sm text-danger">{error}</p>}
    </fieldset>
  );
}
