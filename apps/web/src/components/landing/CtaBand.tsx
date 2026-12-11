import { Button } from '@/components/ui/Button';
import { demoHref } from '@/config/site';
import { Reveal } from './Reveal';

export function CtaBand() {
  return (
    <section aria-labelledby="cta-title" className="px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
      <Reveal className="relative isolate mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-6 py-14 text-white sm:px-12 sm:py-16">
        <div
          aria-hidden
          className="absolute -right-20 -top-24 -z-10 size-80 rounded-full bg-brand-400/30 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute -bottom-32 left-10 -z-10 size-72 rounded-full bg-brand-500/30 blur-3xl"
        />
        <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <h2
              id="cta-title"
              data-reveal
              className="text-3xl font-extrabold leading-tight sm:text-4xl"
            >
              Launch your restaurant’s site today
            </h2>
            <p data-reveal className="mt-4 text-lg text-brand-50">
              Tell us about your restaurant and we’ll show you Renza with your own menu.
            </p>
          </div>
          <div data-reveal>
            <Button
              asChild
              size="lg"
              variant="secondary"
              className="bg-white text-brand-800 hover:bg-brand-50"
            >
              <a href={demoHref()}>Get a demo</a>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
