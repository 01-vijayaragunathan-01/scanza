'use client';

import Image from 'next/image';
import { UserRound } from 'lucide-react';
import { useRef } from 'react';
import { team } from '@/config/team';
import { MOTION_OK, useIdleGsap } from '@/lib/gsap';
import { SectionHeading } from './SectionHeading';

/**
 * The team as round photos in a row. On desktop the section pins and the row slides sideways as you scroll
 * down; on phones (and with reduced motion) it is a normal swipeable row. Members come from config/team.ts.
 */
export function Team() {
  const ref = useRef<HTMLElement>(null);

  useIdleGsap(ref, ({ gsap }) => {
    const root = ref.current;
    const track = root?.querySelector<HTMLElement>('[data-team-track]');
    if (!root || !track) return;
    const mm = gsap.matchMedia();
    mm.add(`${MOTION_OK} and (min-width: 1024px)`, () => {
      const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 96);
      gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.6,
          invalidateOnRefresh: true,
        },
      });
      // Each photo turns slightly as it travels.
      gsap.utils.toArray<HTMLElement>('[data-team-photo]', track).forEach((el, i) => {
        gsap.fromTo(
          el,
          { rotate: i % 2 ? 8 : -8 },
          {
            rotate: i % 2 ? -8 : 8,
            ease: 'none',
            scrollTrigger: {
              trigger: root,
              start: 'top top',
              end: () => `+=${distance()}`,
              scrub: true,
            },
          },
        );
      });
    });
    return () => mm.revert();
  });

  return (
    <section
      ref={ref}
      aria-labelledby="team-title"
      className="relative flex flex-col justify-center overflow-hidden py-24 lg:min-h-svh lg:py-16"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="team-title"
          title="The people behind Scanzaa"
          lead="A small team that sets up every restaurant with you, and picks up the phone when you call."
        />
      </div>
      <ul
        data-team-track
        className="mt-14 flex snap-x snap-mandatory gap-10 overflow-x-auto px-4 pb-4 sm:px-6 lg:snap-none lg:overflow-visible lg:px-[max(2rem,calc((100vw-72rem)/2+2rem))]"
      >
        {team.map((m, i) => (
          <li
            key={`${m.role}-${i}`}
            className="flex w-56 shrink-0 snap-start flex-col items-center text-center sm:w-64"
          >
            <div
              data-team-photo
              className="relative aspect-square w-full overflow-hidden rounded-full bg-surface ring-1 ring-line"
            >
              {m.photo ? (
                <Image src={m.photo} alt={m.name} fill sizes="16rem" className="object-cover" />
              ) : (
                <UserRound className="absolute inset-0 m-auto size-1/3 text-muted/50" aria-hidden />
              )}
            </div>
            <p className="mt-6 text-lg font-bold text-ink">{m.name}</p>
            <p className="text-muted">{m.role}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
