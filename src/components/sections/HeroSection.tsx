import { ArrowDown } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';

export function HeroSection() {
  const { content } = useSiteContent();
  const { siteConfig, directions } = content;
  const visibleDirections = directions.filter((d) => d.isVisible !== false);
  const directionsSummary = visibleDirections.map((d) => d.name).join(' · ');
  const hiddenSections = new Set(siteConfig.hiddenSections ?? []);
  const showSignupCta = !hiddenSections.has('signup');
  const showScheduleCta = !hiddenSections.has('schedule');
  const showIntakeCta = !hiddenSections.has('intake');

  const trimmedName = siteConfig.name.trim();
  const isDefaultClubTitle = trimmedName === 'Chattanooga Swing Dance Club';

  return (
    <section
      id="top"
      className="surface-jazz-grain overflow-hidden border-b border-[#3A2D24] bg-[#201813] text-[#FAF4E8] selection:bg-[#D97214]/70 selection:text-[#FAF4E8]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_76%_24%,rgba(217,114,20,0.18),transparent_58%),radial-gradient(ellipse_at_15%_85%,rgba(242,161,73,0.07),transparent_50%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:px-8 lg:pb-16 lg:pt-16">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-between lg:col-span-6 lg:py-3">
            <div>
              <p className="text-sm font-medium tracking-[0.015em] text-[#F2A149]">
                {siteConfig.heroEyebrow}
              </p>

              <h1 className="mt-4 font-display text-[clamp(1.45rem,6.8vw,2.85rem)] font-normal leading-[1.12] tracking-tight text-[#FAF4E8] [text-wrap:normal] lg:text-[clamp(2.1rem,3vw,2.85rem)]">
                {isDefaultClubTitle ? (
                  <>
                    <span className="block">Chattanooga</span>
                    <span className="block whitespace-nowrap">Swing Dance Club</span>
                  </>
                ) : (
                  siteConfig.name
                )}
              </h1>

              <p className="mt-6 max-w-xl text-base leading-[1.7] text-[#DDD2C3] sm:text-[17px]">
                {siteConfig.heroDescription}
              </p>
            </div>

            {(showSignupCta || showScheduleCta || showIntakeCta) && (
              <div className="mt-9 flex flex-wrap items-center gap-3.5 pt-2">
                {showSignupCta ? (
                  <a
                    href="#signup"
                    data-testid="hero-signup-cta"
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#B85A06] px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(184,90,6,0.28)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#9E4C05] hover:shadow-[0_12px_26px_rgba(184,90,6,0.34)] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
                  >
                    <span>Записаться на набор</span>
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </a>
                ) : (
                  showScheduleCta && (
                    <a
                      href="#schedule"
                      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#B85A06] px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(184,90,6,0.28)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#9E4C05] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
                    >
                      <span>Когда собираемся</span>
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )
                )}

                {showSignupCta && showScheduleCta ? (
                  <a
                    href="#schedule"
                    className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-white/25 bg-white/5 px-6 py-3 text-sm font-semibold text-[#FAF4E8] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#F2A149] hover:bg-white/10 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
                  >
                    Когда собираемся
                  </a>
                ) : (
                  showIntakeCta && (
                    <a
                      href="#intake"
                      className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-white/25 bg-white/5 px-6 py-3 text-sm font-semibold text-[#FAF4E8] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#F2A149] hover:bg-white/10 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
                    >
                      Что мы танцуем
                    </a>
                  )
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-white/15 bg-[#2B211B] shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/10 sm:min-h-[360px] lg:min-h-[400px]">
              <img
                src={siteConfig.heroImage}
                alt={`Пара танцует свинг на вечеринке ${siteConfig.name} в городе ${siteConfig.city}`}
                referrerPolicy="no-referrer"
                fetchPriority="high"
                decoding="async"
                className="h-full w-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#201813]/45 via-transparent to-transparent"
              />
            </div>
          </div>
        </div>

        <dl className="mt-12 grid grid-cols-1 divide-y divide-white/12 border-t border-white/12 pt-7 md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="pb-5 md:pb-0 md:pr-7">
            <dt className="text-xs font-medium tracking-[0.015em] text-[#F2A149]">Танцуем вместе</dt>
            <dd className="mt-2 text-[15px] font-semibold leading-snug text-[#FAF4E8]">
              {directionsSummary}
            </dd>
          </div>

          <div className="py-5 md:px-7 md:py-0">
            <dt className="text-xs font-medium tracking-[0.015em] text-[#F2A149]">
              Как влиться в компанию
            </dt>
            <dd className="mt-2 text-[15px] font-semibold leading-snug text-[#FAF4E8]">
              {siteConfig.entryPhrase}
            </dd>
          </div>

          <div className="pt-5 md:pl-7 md:pt-0">
            <dt className="text-xs font-medium tracking-[0.015em] text-[#F2A149]">
              Можно прийти одному
            </dt>
            <dd className="mt-2 text-[15px] font-semibold leading-snug text-[#FAF4E8]">
              {siteConfig.partnerPhrase}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
