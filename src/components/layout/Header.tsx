import { useState } from 'react';
import { ArrowUpRight, Menu, SlidersHorizontal, X } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { SiteSectionKey } from '../../data/cmsSchema';
import { ClubLogo } from '../common/ClubLogo';
import { SocialIcon } from '../common/SocialIcon';

const NAV_LINKS: ReadonlyArray<{ key: SiteSectionKey; href: string; label: string }> = [
  { key: 'intake', href: '#intake', label: 'Танцы' },
  { key: 'schedule', href: '#schedule', label: 'Расписание' },
  { key: 'venues', href: '#venues', label: 'Залы' },
  { key: 'events', href: '#events', label: 'Вечеринки' },
  { key: 'gallery', href: '#gallery', label: 'Фото' },
  { key: 'signup', href: '#signup', label: 'Запись' },
];

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { content, isAdmin, openAdminPanel } = useSiteContent();
  const { siteConfig, socialLinks } = content;
  const headerSocials = socialLinks.filter((link) => link.showInHeader);
  const hiddenSections = new Set(siteConfig.hiddenSections ?? []);
  const visibleNavLinks = NAV_LINKS.filter((link) => !hiddenSections.has(link.key));

  const announcementText = (siteConfig.announcementText ?? '').trim();
  const announcementLinkUrl = (siteConfig.announcementLinkUrl ?? '').trim();
  const announcementLinkLabel = (siteConfig.announcementLinkLabel ?? '').trim();
  const showAnnouncement = Boolean(siteConfig.announcementEnabled && announcementText.length > 0);
  const isExternalAnnouncementLink = announcementLinkUrl.startsWith('https://');

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#201813]/95 text-[#FAF4E8] backdrop-blur-sm selection:bg-[#D97214]/70 selection:text-[#FAF4E8]">
      {showAnnouncement && (
        <div
          data-testid="announcement-banner"
          className="border-b border-white/10 bg-[#2C2119] px-4 py-2 text-center text-xs text-[#F5ECE0] sm:px-6 sm:text-sm"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span className="font-medium leading-snug">{announcementText}</span>
            {announcementLinkUrl && (
              <a
                href={announcementLinkUrl}
                target={isExternalAnnouncementLink ? '_blank' : undefined}
                rel={isExternalAnnouncementLink ? 'noopener noreferrer' : undefined}
                className="inline-flex items-center gap-1 font-semibold text-[#F2A149] underline decoration-[#F2A149]/50 underline-offset-4 transition-colors hover:text-white"
              >
                {announcementLinkLabel || 'Подробнее'}
                {isExternalAnnouncementLink && (
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </a>
            )}
          </div>
        </div>
      )}

      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-6 sm:px-6 lg:gap-8 lg:px-8">
        <a
          href="#top"
          className="flex min-w-0 shrink-0 items-center gap-2 whitespace-nowrap text-base tracking-tight text-[#FAF4E8] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F2A149] sm:gap-3 sm:text-lg"
        >
          <ClubLogo
            logoUrl={siteConfig.logo}
            surface="dark"
            alt={`Логотип ${siteConfig.name}`}
            className="h-10 w-10 shrink-0 sm:h-11 sm:w-11"
            imgClassName="h-8 w-8 shrink-0 rounded-full border border-white/20 bg-[#FBF7F0] object-cover object-top sm:h-9 sm:w-9"
          />
          <span className="font-display text-lg tracking-normal text-[#FAF4E8] sm:text-xl">
            {siteConfig.shortName}
          </span>
        </a>

        <nav
          aria-label="Основная навигация"
          className="hidden items-center gap-7 lg:flex"
        >
          {visibleNavLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="shrink-0 whitespace-nowrap text-sm font-medium text-[#D9CEBE] transition-colors duration-150 hover:text-white hover:underline hover:decoration-[#F2A149] hover:underline-offset-8 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F2A149]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {headerSocials.map((social) => (
            <a
              key={social.id}
              href={social.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={social.name}
              title={social.name}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/5 text-[#FAF4E8] transition-colors duration-150 hover:border-[#F2A149] hover:bg-[#F2A149]/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149] sm:h-10 sm:w-10"
            >
              <SocialIcon social={social} className="h-[18px] w-[18px]" />
            </a>
          ))}

          {headerSocials.length === 0 && (
            <a
              href="#contacts"
              className="hidden shrink-0 whitespace-nowrap rounded-lg border border-white/20 bg-white/5 px-3.5 py-1.5 text-sm font-semibold text-[#FAF4E8] transition-colors duration-150 hover:border-[#F2A149] hover:bg-[#F2A149]/15 md:inline-flex"
            >
              Заглянуть
            </a>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => openAdminPanel()}
              data-testid="header-admin-trigger"
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#B85A06] px-3 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#9E4C05] md:inline-flex"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Редактор
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 text-[#FAF4E8] transition-colors duration-150 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149] sm:h-11 sm:w-11 lg:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Мобильная навигация"
          className="border-t border-white/10 bg-[#201813] px-4 py-4 lg:hidden"
        >
          <div className="flex flex-col gap-1">
            {visibleNavLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 text-base font-medium text-[#FAF4E8] transition-colors hover:bg-white/10"
              >
                {link.label}
              </a>
            ))}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openAdminPanel();
                }}
                className="mt-1 flex min-h-11 items-center gap-2 rounded-lg bg-[#B85A06] px-3 text-left text-sm font-semibold text-white"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Редактор сайта
              </button>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
