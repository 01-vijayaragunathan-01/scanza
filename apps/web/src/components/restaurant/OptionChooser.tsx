'use client';

import type { DishOptionDto } from '@scanzaa/shared';
import { Modal } from '@/components/ui/Modal';
import { formatPrice } from '@/lib/format';

/**
 * Staff carts (waiter picker, quick bill) hold one line per dish and option: "Chicken Tikka · Half" and "· Full"
 * are counted apart. The separator can't be typed into an option name.
 */
const SEP = '\u001f';
export const cartKey = (dishId: string, option?: string | null) =>
  option ? `${dishId}${SEP}${option}` : dishId;
export const splitKey = (key: string) => {
  const [dishId = '', option] = key.split(SEP);
  return { dishId, option: option || undefined };
};

/** "Which portion?" for a dish with choices (Prompt 30). */
export function OptionChooser({
  dish,
  options,
  onPick,
  onClose,
}: {
  dish: { name: string } | null;
  options: DishOptionDto[];
  onPick: (option: DishOptionDto) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={dish !== null}
      onClose={onClose}
      title={dish?.name ?? ''}
      description="Choose one"
      size="sm"
    >
      <div className="grid gap-2" role="list">
        {options.map((o) => (
          <button
            key={o.name}
            type="button"
            role="listitem"
            onClick={() => onPick(o)}
            className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-card px-4 py-3 text-left font-medium text-ink transition-colors hover:border-brand-500 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-600 dark:hover:bg-brand-500/15"
          >
            <span>{o.name}</span>
            <span className="tabular-nums text-muted">{formatPrice(o.priceInPaise)}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
