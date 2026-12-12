import { ArrowUp, ArrowUpRight, Mail, MessageCircle, Phone } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import {
  WORD_VIEWBOX,
  SCAN_PATH,
  SCAN_TRANSFORM,
  ZAA_PATH,
  ZAA_TRANSFORM,
} from '@/components/brand/logoPaths';
import { publicEnv } from '@/lib/env';
import { site } from '@/config/site';

const socialLabels: Record<keyof typeof site.socials, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
};

/**
 * Dark footer in both themes: CTA line, link columns, and a giant outlined wordmark that fills in
 * teal as it scrolls into view ([data-footer-word], LandingMotion). Empty contact details are hidden.
 */
export function Footer() {
  const socials = (Object.entries(site.socials) as [keyof typeof site.socials, string][]).filter(
    ([, url]) => url,
  );
  const linkCls =
    'inline-flex items-center gap-1.5 text-white/65 transition-colors hover:text-brand-400';
  return (
    <footer className="relative isolate mt-10 overflow-hidden rounded-t-[2.5rem] bg-[#060b0d] text-white">
      <div
        aria-hidden
        className="absolute -top-40 left-1/2 -z-10 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(0_215_188/0.25),transparent)]"
      />
      <div className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-8 border-b border-white/10 pb-12 md:flex-row md:items-end">
          <p className="max-w-xl font-heading text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            Ready when your first guest scans.{' '}
            <span className="text-brand-400">Let’s set up your tables.</span>
          </p>
          <a
            href="#demo"
            className="btn-shine inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-brand-500 px-6 font-semibold text-brand-950 transition-colors hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400"
          >
            Get a demo <ArrowUpRight className="size-5" aria-hidden />
          </a>
        </div>

        <div className="grid gap-10 py-12 sm:grid-cols-2 md:grid-cols-[2fr_1fr_1.2fr]">
          <div>
            <Logo onDark size="md" />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/65">{site.tagline}</p>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.35em] text-brand-400">
              Scan · Discover · Dine
            </p>
          </div>
          <nav aria-label="Account">
            <h2 className="text-sm font-semibold text-white">Account</h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a href={`${publicEnv.appUrl}/login`} className={linkCls}>
                  Log in
                </a>
              </li>
              <li>
                <a href="#demo" className={linkCls}>
                  Get a demo
                </a>
              </li>
            </ul>
          </nav>
          <div>
            <h2 className="text-sm font-semibold text-white">Contact</h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a href={`mailto:${site.contactEmail}`} className={linkCls}>
                  <Mail className="size-4" aria-hidden />
                  {site.contactEmail}
                </a>
              </li>
              {site.phone && (
                <li>
                  <a href={`tel:${site.phone}`} className={linkCls}>
                    <Phone className="size-4" aria-hidden />
                    {site.phone}
                  </a>
                </li>
              )}
              {site.whatsapp && (
                <li>
                  <a href={`https://wa.me/${site.whatsapp}`} rel="noopener" className={linkCls}>
                    <MessageCircle className="size-4" aria-hidden />
                    WhatsApp
                  </a>
                </li>
              )}
              {socials.map(([key, url]) => (
                <li key={key}>
                  <a href={url} rel="noopener" className={linkCls}>
                    {socialLabels[key]}
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Giant wordmark: outlined, filled teal on scroll. */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6" aria-hidden>
        <svg viewBox={WORD_VIEWBOX} className="w-full overflow-visible" data-footer-word>
          <defs>
            <linearGradient id="footer-fill" x1="0" x2="1">
              <stop offset="0" stopColor="#00d7bc" />
              <stop offset="1" stopColor="#7cf3e1" />
            </linearGradient>
          </defs>
          <g fill="none" stroke="rgb(255 255 255 / 0.16)" strokeWidth="1.5">
            <path transform={SCAN_TRANSFORM} d={SCAN_PATH} fillRule="evenodd" />
            <path transform={ZAA_TRANSFORM} d={ZAA_PATH} fillRule="evenodd" />
          </g>
          <g fill="url(#footer-fill)" data-footer-fill style={{ clipPath: 'inset(0 0 0 0)' }}>
            <path transform={SCAN_TRANSFORM} d={SCAN_PATH} fillRule="evenodd" opacity="0.14" />
            <path transform={ZAA_TRANSFORM} d={ZAA_PATH} fillRule="evenodd" />
          </g>
        </svg>
      </div>

      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-white/55 sm:flex-row sm:px-6 lg:px-8">
        <p>© {new Date().getFullYear()} Scanzaa. All rights reserved.</p>
        <a
          href="#top"
          className="inline-flex items-center gap-2 transition-colors hover:text-white"
        >
          Back to top
          <span className="flex size-8 items-center justify-center rounded-full border border-white/15">
            <ArrowUp className="size-4" aria-hidden />
          </span>
        </a>
      </div>
    </footer>
  );
}
