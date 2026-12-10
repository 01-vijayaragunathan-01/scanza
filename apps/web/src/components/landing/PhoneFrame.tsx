import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Generic phone outline for product mockups (not a real device). */
export function PhoneFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'relative w-[248px] rounded-[2.4rem] bg-slate-900 p-2.5 shadow-[0_30px_60px_-20px_rgb(8_51_68/0.45)] sm:w-[268px]',
        className,
      )}
    >
      <div
        className="absolute left-1/2 top-2.5 z-10 h-5 w-24 -translate-x-1/2 rounded-b-2xl bg-slate-900"
        aria-hidden
      />
      <div className="relative h-[500px] overflow-hidden rounded-[1.9rem] bg-white sm:h-[530px]">
        {children}
      </div>
    </div>
  );
}
