import { Mail, MessageCircle, Phone } from 'lucide-react';
import { publicEnv } from '@/lib/env';
import { demoHref, site } from '@/config/site';
import { Logo } from './Logo';
import { navLinks } from './nav';

const socialLabels: Record<keyof typeof site.socials, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
};

export function Footer() {
  const socials = (Object.entries(site.socials) as [keyof typeof site.socials, string][]).filter(
    ([, url]) => url,
  );
  const linkCls = 'text-slate-600 transition-colors hover:text-brand-800';
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600">{site.tagline}</p>
        </div>
        <nav aria-label="Footer">
          <h2 className="text-sm font-semibold text-ink">Product</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {navLinks.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={linkCls}>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h2 className="text-sm font-semibold text-ink">Restaurants</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <a href={`${publicEnv.appUrl}/login`} className={linkCls}>
                Log in
              </a>
            </li>
            <li>
              <a href={demoHref()} className={linkCls}>
                Get a demo
              </a>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-ink">Contact</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <a
                href={`mailto:${site.contactEmail}`}
                className={`inline-flex items-center gap-2 ${linkCls}`}
              >
                <Mail className="size-4" aria-hidden />
                {site.contactEmail}
              </a>
            </li>
            {site.phone && (
              <li>
                <a
                  href={`tel:${site.phone}`}
                  className={`inline-flex items-center gap-2 ${linkCls}`}
                >
                  <Phone className="size-4" aria-hidden />
                  {site.phone}
                </a>
              </li>
            )}
            {site.whatsapp && (
              <li>
                <a
                  href={`https://wa.me/${site.whatsapp}`}
                  className={`inline-flex items-center gap-2 ${linkCls}`}
                >
                  <MessageCircle className="size-4" aria-hidden />
                  WhatsApp
                </a>
              </li>
            )}
            {socials.map(([key, url]) => (
              <li key={key}>
                <a href={url} rel="noopener" className={linkCls}>
                  {socialLabels[key]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted sm:px-6 lg:px-8">
          © {new Date().getFullYear()} Renza. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
