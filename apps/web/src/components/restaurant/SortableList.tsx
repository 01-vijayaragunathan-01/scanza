'use client';

import {
  useEffect,
  useId,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

export type SortableHelpers = {
  /** The grip: drag it with a mouse, or focus it and use the arrow keys. */
  handle: ReactNode;
  /** Move by one place (for "Move up / down" menu items — touch screens can't drag). */
  move: (delta: -1 | 1) => void;
  index: number;
  count: number;
  dragging: boolean;
};

type Props<T> = {
  items: readonly T[];
  getId: (item: T) => string;
  /** Spoken name of an item ("Starters"). */
  getLabel: (item: T) => string;
  /** Called with every id in the new order after a drop or a keyboard move. */
  onReorder: (ids: string[]) => void;
  renderItem: (item: T, helpers: SortableHelpers) => ReactNode;
  /** Off while filtered/searching: the API needs the full list in its new order. */
  disabled?: boolean;
  /** 'grid' also moves with ←/→. */
  layout?: 'list' | 'grid';
  className?: string;
  itemClassName?: string;
  /** Accessible name for the list. */
  label: string;
};

const moved = (ids: string[], from: number, to: number) => {
  const next = [...ids];
  const [id] = next.splice(from, 1);
  next.splice(to, 0, id!);
  return next;
};

/**
 * Drag-to-reorder list on native HTML5 drag and drop (no extra dependency), with a keyboard path on the grip
 * (↑/↓, or ←/→ in a grid) and an aria-live announcement. The order shown follows the drag; `onReorder` runs once
 * on drop. Rendering stays with the caller.
 */
export function SortableList<T>({
  items,
  getId,
  getLabel,
  onReorder,
  renderItem,
  disabled,
  layout = 'list',
  className,
  itemClassName,
  label,
}: Props<T>) {
  const hintId = useId();
  const [order, setOrder] = useState<string[]>(() => items.map(getId));
  const [dragId, setDragId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const incoming = items.map(getId).join('|');
  useEffect(() => {
    if (!dragId) setOrder(incoming ? incoming.split('|') : []);
  }, [incoming, dragId]);

  const byId = new Map(items.map((i) => [getId(i), i]));
  const ordered = order.map((id) => byId.get(id)).filter((i): i is T => i !== undefined);
  const count = ordered.length;

  const commit = (next: string[], id: string) => {
    setOrder(next);
    const item = byId.get(id);
    if (item) {
      setAnnouncement(`${getLabel(item)} moved to position ${next.indexOf(id) + 1} of ${count}.`);
    }
    if (next.join('|') !== incoming) onReorder(next);
  };

  const move = (id: string, delta: number) => {
    const from = order.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= order.length) return;
    commit(moved(order, from, to), id);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const back = e.key === 'ArrowUp' || (layout === 'grid' && e.key === 'ArrowLeft');
    const forward = e.key === 'ArrowDown' || (layout === 'grid' && e.key === 'ArrowRight');
    if (!back && !forward) return;
    e.preventDefault();
    move(id, back ? -1 : 1);
    // The element is re-ordered, not re-created: focus stays on the same grip.
  };

  const onDragOver = (e: DragEvent, overId: string) => {
    if (!dragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (overId === dragId) return;
    setOrder((cur) => moved(cur, cur.indexOf(dragId), cur.indexOf(overId)));
  };

  const finish = () => {
    if (!dragId) return;
    const id = dragId;
    setDragId(null);
    commit(order, id);
  };

  return (
    <>
      <ul aria-label={label} className={className}>
        {ordered.map((item, index) => {
          const id = getId(item);
          const name = getLabel(item);
          const dragging = dragId === id;
          const handle = disabled ? null : (
            <Button
              variant="ghost"
              size="icon"
              className="size-8 cursor-grab touch-none text-muted active:cursor-grabbing [&_svg]:size-4"
              aria-label={`Reorder ${name}`}
              aria-describedby={hintId}
              onKeyDown={(e) => onKeyDown(e, id)}
            >
              <GripVertical aria-hidden />
            </Button>
          );
          return (
            <li
              key={id}
              draggable={!disabled}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', name);
                setDragId(id);
              }}
              onDragOver={(e) => onDragOver(e, id)}
              onDrop={(e) => {
                e.preventDefault();
                finish();
              }}
              onDragEnd={finish}
              className={cn(itemClassName, dragging && 'opacity-50')}
            >
              {renderItem(item, {
                handle,
                move: (delta) => move(id, delta),
                index,
                count,
                dragging,
              })}
            </li>
          );
        })}
      </ul>
      <p id={hintId} className="sr-only">
        {layout === 'grid'
          ? 'Drag to reorder, or use the arrow keys.'
          : 'Drag to reorder, or use the up and down arrow keys.'}
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}
