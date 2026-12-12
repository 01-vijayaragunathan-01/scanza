import Image from 'next/image';
import { Mail } from 'lucide-react';
import { site } from '@/config/site';
import diningRoom from '../../../public/landing/dining-room.webp';
import { DemoForm } from './DemoForm';

const setup = [
  ['We build your website', 'Your name, web address, logo, colours and ordering mode.'],
  ['You add your menu', 'Categories, dishes, prices, photos and veg or non-veg marks.'],
  ['Print your table QR codes', 'A ready-to-print sheet with one QR card per table.'],
  [
    'Start taking orders',
    'Orders reach the kitchen and waiters the moment a guest taps “Place order”.',
  ],
];

/** Demo request: what happens next on the left, the form on the right, over a dimmed dining-room photo. */
export function DemoSection() {
  return (
    <section
      id="demo"
      aria-labelledby="demo-title"
      className="scroll-mt-16 px-3 py-16 sm:px-6 sm:py-24"
    >
      <div className="relative isolate mx-auto max-w-7xl overflow-hidden rounded-[2.5rem] bg-[#060b0d] px-5 py-14 sm:px-10 lg:px-14 lg:py-20">
        <Image
          src={diningRoom}
          alt=""
          fill
          sizes="100vw"
          className="-z-20 object-cover opacity-30"
        />
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgb(0_215_188/0.35),transparent_55%),linear-gradient(to_bottom,rgb(6_11_13/0.55),rgb(6_11_13/0.92))]"
        />
        <div className="grid gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
          <div className="text-white">
            <h2
              id="demo-title"
              data-split
              className="text-[clamp(2.2rem,5vw,3.8rem)] font-extrabold leading-[1.02] tracking-[-0.03em]"
            >
              See Scanzaa in your restaurant
            </h2>
            <p data-reveal className="mt-5 max-w-md text-lg leading-relaxed text-white/75">
              Tell us a little about your place and we will call you to set up a walkthrough. Here
              is what happens after that:
            </p>
            <ol className="mt-8 space-y-5">
              {setup.map(([title, body], i) => (
                <li key={title} data-reveal className="flex gap-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-brand-500/60 font-heading text-sm font-bold text-brand-400">
                    {i + 1}
                  </span>
                  <span>
                    <span className="block font-semibold">{title}</span>
                    <span className="block text-sm text-white/65">{body}</span>
                  </span>
                </li>
              ))}
            </ol>
            <a
              href={`mailto:${site.contactEmail}`}
              className="mt-10 inline-flex items-center gap-2 text-sm text-white/75 underline-offset-4 hover:text-white hover:underline"
            >
              <Mail className="size-4" aria-hidden /> Prefer email? {site.contactEmail}
            </a>
          </div>
          <div
            data-card
            className="rounded-[1.75rem] border border-line bg-background p-6 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.6)] sm:p-8"
          >
            <DemoForm />
          </div>
        </div>
      </div>
    </section>
  );
}
