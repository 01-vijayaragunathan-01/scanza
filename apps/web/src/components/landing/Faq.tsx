import { Plus } from 'lucide-react';
import { SectionHeading } from './SectionHeading';
import thali from '../../../public/landing/thali.webp';
import { SectionPhoto } from './SectionPhoto';

/** Answers describe what the product does today (SCANZAA.md Part 1). */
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
    a: 'Yes. Turn on waiter ordering and turn off QR ordering: guests see the menu and a Call waiter button, and waiters take the order on their phone. You can change this at any time.',
  },
  {
    q: 'What happens when a dish runs out?',
    a: 'The chef or manager marks it sold out and it disappears from the guest menu at once, even for guests who already have it open.',
  },
  {
    q: 'Who builds the website?',
    a: 'The Scanzaa team creates your site with you: name, web address, colours, logo and ordering mode. After that, you manage the menu, tables and staff yourself.',
  },
  {
    q: 'What is the web address of our site?',
    a: 'Your site lives at yourname.scanzaa.in, and each table’s QR code opens it with that table already selected.',
  },
];

export function Faq() {
  return (
    <section
      aria-labelledby="faq-title"
      id="faq"
      className="relative isolate scroll-mt-20 py-24 sm:py-32"
    >
      <SectionPhoto src={thali} />
      <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.5fr] lg:px-8">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            id="faq-title"
            title="Questions restaurants ask us"
            lead="Something else on your mind? Ask us in the demo form below."
          />
        </div>
        <div className="faq space-y-3">
          {faqs.map((f) => (
            <details
              key={f.q}
              data-reveal
              className="group rounded-2xl border border-line bg-surface px-5 transition-colors open:border-brand-500/50 open:bg-background"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-lg py-5 text-left font-semibold text-ink marker:hidden focus-visible:outline-2 focus-visible:outline-brand-700 dark:focus-visible:outline-brand-400 [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-background ring-1 ring-line transition-colors group-open:bg-brand-500 group-open:ring-brand-500">
                  <Plus
                    className="size-4 text-brand-700 transition-transform duration-300 group-open:rotate-45 group-open:text-brand-950 motion-reduce:transition-none dark:text-brand-400"
                    aria-hidden
                  />
                </span>
              </summary>
              <p className="max-w-prose pb-5 leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
