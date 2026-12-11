import { Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatPrice, pricing } from '@/config/pricing';
import { demoHref } from '@/config/site';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

/** Prices and plan contents come only from config/pricing.ts. */
export function Pricing() {
  return (
    <section aria-labelledby="pricing-title" id="pricing" className="scroll-mt-20 py-20 sm:py-28">
      <Reveal className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading id="pricing-title" title="Simple monthly plans" lead={pricing.note} />
        <ul className="mt-14 grid gap-6 lg:grid-cols-3">
          {pricing.plans.map((plan) => {
            const hl = 'highlighted' in plan && plan.highlighted;
            return (
              <li
                key={plan.id}
                data-reveal
                className={cn(
                  'flex flex-col rounded-3xl bg-white p-7',
                  hl
                    ? 'ring-2 ring-brand-600 shadow-[0_24px_48px_-24px_rgb(8_51_68/0.4)]'
                    : 'ring-1 ring-line',
                )}
              >
                <h3 className="text-xl font-bold text-ink">{plan.name}</h3>
                <p className="mt-2 min-h-12 text-slate-600">{plan.description}</p>
                <p className="mt-6 flex items-baseline gap-1">
                  <span className="font-heading text-4xl font-extrabold text-ink">
                    {formatPrice(plan.monthly)}
                  </span>
                  <span className="text-muted">/ {pricing.period}</span>
                </p>
                <ul className="mt-6 flex-1 space-y-3">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-3 text-slate-700">
                      <Check className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  size="lg"
                  variant={hl ? 'primary' : 'outline'}
                  className="mt-8 w-full"
                >
                  <a href={demoHref(plan.name)}>Get a demo</a>
                </Button>
              </li>
            );
          })}
        </ul>
      </Reveal>
    </section>
  );
}
