import Image, { type StaticImageData } from 'next/image';

/**
 * A photo washed almost out of sight behind a section (about 8 % in light mode, 9 % in dark), faded at the top and
 * bottom so it melts into the page backdrop, with a slow parallax ([data-speed], LandingMotion). The parent section
 * needs `relative isolate`. Decorative only; lazy-loaded at low quality.
 */
export function SectionPhoto({
  src,
  position = 'center',
}: {
  src: StaticImageData;
  position?: string;
}) {
  return (
    <div
      aria-hidden
      className="section-photo pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div data-speed="0.08" className="absolute inset-x-0 -bottom-[12%] -top-[12%]">
        <Image
          src={src}
          alt=""
          fill
          sizes="100vw"
          quality={45}
          className="object-cover opacity-[0.08] saturate-[0.7] dark:opacity-[0.09]"
          style={{ objectPosition: position }}
        />
      </div>
    </div>
  );
}
