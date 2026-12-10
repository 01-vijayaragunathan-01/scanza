import { Check, Plus } from 'lucide-react';
import { PhoneFrame } from './PhoneFrame';

/**
 * A guest's view of a sample restaurant site at Table 4. The sample uses its own warm theme to show that
 * each restaurant's site has its own colours (sample content, not a real customer).
 */
const dishes = [
  { name: 'Masala Dosa', note: 'Potato masala, two chutneys', price: 120, qty: 2 },
  { name: 'Filter Coffee', note: 'Served in a dabara', price: 40, qty: 1 },
  { name: 'Idli Vada', note: 'With sambar', price: 90, qty: 0 },
  { name: 'Ghee Pongal', note: 'Pepper, cashew', price: 110, qty: 0 },
];

export function HeroPhone() {
  const items = dishes.reduce((n, d) => n + d.qty, 0);
  const total = dishes.reduce((n, d) => n + d.qty * d.price, 0);
  return (
    <PhoneFrame>
      <div className="flex h-full flex-col bg-[#fffbf5] text-[13px] text-[#3b2414]">
        <div className="bg-[#9a3412] px-4 pb-4 pt-8 text-white">
          <div className="flex items-center justify-between">
            <p className="font-heading text-base font-bold">Spice Garden</p>
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
              Table 4
            </span>
          </div>
          <p className="mt-1 text-[11px] text-orange-100">South Indian kitchen</p>
        </div>
        <div className="flex gap-2 px-4 py-3 text-[11px] font-semibold">
          <span className="rounded-full bg-[#9a3412] px-3 py-1 text-white">Breakfast</span>
          <span className="rounded-full bg-orange-100 px-3 py-1 text-[#9a3412]">Meals</span>
          <span className="rounded-full bg-orange-100 px-3 py-1 text-[#9a3412]">Drinks</span>
        </div>
        <ul className="flex-1 space-y-2 px-4">
          {dishes.map((d) => (
            <li
              key={d.name}
              className="flex items-center gap-3 rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-orange-100"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{d.name}</p>
                <p className="truncate text-[11px] text-[#8a6a52]">{d.note}</p>
                <p className="mt-0.5 font-semibold">₹{d.price}</p>
              </div>
              {d.qty > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-green-50 px-2 py-1 text-[11px] font-semibold text-green-800">
                  <Check className="size-3" aria-hidden />
                  {d.qty} added
                </span>
              ) : (
                <span className="inline-flex size-7 items-center justify-center rounded-lg border border-[#9a3412] text-[#9a3412]">
                  <Plus className="size-4" aria-hidden />
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="m-3 flex items-center justify-between rounded-xl bg-[#9a3412] px-4 py-3 font-semibold text-white">
          <span>
            {items} items, ₹{total}
          </span>
          <span>Place order</span>
        </div>
      </div>
    </PhoneFrame>
  );
}

/** What the kitchen display shows a moment later. */
export function KitchenTicket() {
  return (
    <div className="w-56 rounded-2xl bg-white p-4 text-sm shadow-[0_20px_40px_-16px_rgb(8_51_68/0.35)] ring-1 ring-line">
      <div className="flex items-center justify-between">
        <p className="font-heading font-bold text-ink">Table 4</p>
        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200">
          New order
        </span>
      </div>
      <ul className="mt-3 space-y-1.5 text-slate-700">
        <li className="flex justify-between">
          <span>Masala Dosa</span>
          <span className="font-semibold">× 2</span>
        </li>
        <li className="flex justify-between">
          <span>Filter Coffee</span>
          <span className="font-semibold">× 1</span>
        </li>
      </ul>
      <p className="mt-3 text-xs text-muted">Sent to the kitchen just now</p>
    </div>
  );
}
