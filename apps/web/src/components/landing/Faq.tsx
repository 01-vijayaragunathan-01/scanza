import { Plus } from 'lucide-react';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

/** Answers describe what the product does today (RENZA.md Part 1). */
export const faqs = [
  {
    q: 'Do guests need to install an app or create an account?',
    a: 'No. They scan the QR code on the table with their phone camera and the menu opens in the browser. A name and phone number are optional.',
  },
  {
    q: 'How do guests pay?',
    a: 'At the counter, as they do today. Every order from a table is grouped into one bill for that visit.',
  },
  {
    q: 'What if a QR code is copied or a table card goes missing?',
    a: 'A manager can issue a new code for that table in one click. The old code stops working straight away, and you print the new card.',
  },
  {
    q: 'Can we take orders only through our waiters?',
    a: 'Yes. Choose the Waiter mode: guests see the menu and a Call waiter button, and waiters take the order on their phone. You can switch modes at any time.',
  },
  {
    q: 'What happens when a dish runs out?',
    a: 'The chef or manager marks it sold out and it disappears from the guest menu at once, even for guests who already have it open.',
  },
  {
    q: 'Who builds the website?',
    a: 'The Renza team creates your site with you: name, web address, colours, logo and ordering mode. After that, you manage the menu, tables and staff yourself.',
  },
  {
    q: 'What is the web address of our site?',
    a: 'Your site lives at yourname.renza.in, and each table’s QR code opens it with that table already selected.',
  },
];

export function Faq() {
  return (
    <section
      aria-labelledby="faq-title"
      id="faq"
      className="scroll-mt-20 bg-surface py-20 sm:py-28"
    >
      <Reveal className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.6fr] lg:px-8">
        <SectionHeading id="faq-title" title="Questions restaurants ask us" />
        <div className="divide-y divide-line border-y border-line">
          {faqs.map((f) => (
            <details key={f.q} data-reveal className="group py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-lg py-4 text-left font-semibold text-ink marker:hidden focus-visible:outline-2 focus-visible:outline-brand-600 [&::-webkit-details-marker]:hidden">
                {f.q}
                <Plus
                  className="size-5 shrink-0 text-brand-700 transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
                  aria-hidden
                />
              </summary>
              <p className="max-w-prose pb-5 leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
