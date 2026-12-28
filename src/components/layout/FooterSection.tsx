import { lazy, Suspense, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { SiteSectionKey } from '../../data/cmsSchema';
import { ClubLogo, isBuiltinVectorLogo } from '../common/ClubLogo';
import { recordSocialClickApi } from '../../services/publicApi';

const PrivacyPolicyModal = lazy(() =>
  import('../common/PrivacyPolicyModal').then((mod) => ({ default: mod.PrivacyPolicyModal })),
);

const FOOTER_LINKS: ReadonlyArray<{ key: SiteSectionKey; href: string; label: string }> = [
  { key: 'intake', href: '#intake', label: 'Танцы' },
  { key: 'schedule', href: '#schedule', label: 'Расписание' },
  { key: 'venues', href: '#venues', label: 'Залы' },
  { key: 'events', href: '#events', label: 'Вечеринки' },
  { key: 'gallery', href: '#gallery', label: 'Фото' },
  { key: 'faq', href: '#faq', label: 'Впервые у нас' },
  { key: 'signup', href: '#signup', label: 'Записаться' },
];

export function FooterSection() {
  const { content, isAdmin } = useSiteContent();
  const [policyOpen, setPolicyOpen] = useState(false);
  const { siteConfig, socialLinks } = content;
  const hiddenSections = new Set(siteConfig.hiddenSections ?? []);
  const visibleFooterLinks = FOOTER_LINKS.filter((link) => !hiddenSections.has(link.key));

  return (
    <footer
      id="contacts"
      className="surface-jazz-grain overflow-hidden border-t border-[#3A2D24] bg-[#19120E] text-[#FAF4E8] selection:bg-[#D97214]/70 selection:text-[#FAF4E8]"
    >
      <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start lg:col-span-7">
            {isBuiltinVectorLogo(siteConfig.logo) ? (
              <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/[0.03] p-2">
                <ClubLogo
                  logoUrl={siteConfig.logo}
                  surface="dark"
                  alt={`Логотип ${siteConfig.name}`}
                  className="h-full w-full"
                />
              </div>
            ) : (
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#FBF7F0] p-1">
                <ClubLogo
                  logoUrl={siteConfig.logo}
                  surface="dark"
                  alt={`Логотип ${siteConfig.name}`}
                  loading="lazy"
                  imgClassName="h-full w-full rounded-xl object-contain"
                />
              </div>
            )}

            <div>
              <p className="text-sm font-medium text-[#F2A149]">
                {siteConfig.city} · Танцевальный клуб
              </p>
              <h2 className="mt-1 font-display text-2xl font-normal tracking-tight text-[#FAF4E8] sm:text-3xl">
                {siteConfig.name}
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#D9CEBE] sm:text-[15px]">
                {siteConfig.footerDescription}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
            <p className="text-sm font-medium text-[#D9CEBE] lg:text-right">
              {siteConfig.footerSocialPrompt}
            </p>

            <div className="flex flex-wrap gap-3 lg:justify-end">
              {socialLinks.map((social) => (
                <a
                  key={social.id}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (!isAdmin) recordSocialClickApi(social.id, 'footer');
                  }}
                  onAuxClick={(event) => {
                    if (event.button === 1 && !isAdmin) {
                      recordSocialClickApi(social.id, 'footer');
                    }
                  }}
                  className={
                    social.isPrimary
                      ? 'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#B85A06] px-5 py-2.5 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#9E4C05] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
                      : 'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-white/25 bg-white/5 px-5 py-2.5 text-sm font-semibold text-[#FAF4E8] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#F2A149] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]'
                  }
                >
                  <span>{social.name}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-white/10 pt-6 text-xs text-[#B9AB99] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p>
              {siteConfig.name} · {siteConfig.city}
            </p>
            <button
              type="button"
              onClick={() => setPolicyOpen(true)}
              className="text-left underline decoration-white/25 underline-offset-4 transition-colors hover:text-white"
            >
              Политика конфиденциальности
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            {visibleFooterLinks.map((link) => (
              <a key={link.key} href={link.href} className="transition-colors hover:text-white">
                {link.label}
              </a>
            ))}
          </div>
        </div>
      </div>

      {policyOpen && (
        <Suspense fallback={null}>
          <PrivacyPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
        </Suspense>
      )}
    </footer>
  );
}
