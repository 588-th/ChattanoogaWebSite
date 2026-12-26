import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ChevronRight } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';

function getHeroPhotoPosition(src: string): string {
  if (
    src.includes('DOHGkaFQ3n03pO5vzF0Wpqrhi8BafD0ZrkG5o05AIS0KlaAGNEGsVi182WzZzM9') ||
    src.includes('tB5rZKgkblWnyXbagyomuKtWe-NYtZIKYn0gbV_T3tpkjmhrZPDrrGBlwf-vI5mTS')
  ) {
    return 'object-[50%_22%]';
  }
  return 'object-center';
}

export function HeroSection() {
  const { content } = useSiteContent();
  const { siteConfig, directions } = content;
  const visibleDirections = directions.filter((d) => d.isVisible !== false);
  const directionsSummary = visibleDirections.map((d) => d.name).join(' · ');
  const hiddenSections = new Set(siteConfig.hiddenSections ?? []);
  const showSignupCta = !hiddenSections.has('signup');
  const showScheduleCta = !hiddenSections.has('schedule');
  const showIntakeCta = !hiddenSections.has('intake');

  const heroPhotos = useMemo(() => {
    const raw =
      siteConfig.heroImages && siteConfig.heroImages.length > 0
        ? siteConfig.heroImages
        : [siteConfig.heroImage];
    const clean = raw.map((u) => u.trim()).filter(Boolean);
    return clean.length > 0 ? clean : [siteConfig.heroImage];
  }, [siteConfig.heroImage, siteConfig.heroImages]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex >= heroPhotos.length) {
      setActiveIndex(0);
      setPrevIndex(null);
    }
  }, [activeIndex, heroPhotos.length]);

  // Warm up secondary hero photos after initial render so the first click transitions instantaneously
  useEffect(() => {
    if (heroPhotos.length <= 1) return;
    const timer = window.setTimeout(() => {
      for (let i = 1; i < heroPhotos.length; i += 1) {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = heroPhotos[i];
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [heroPhotos]);

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (heroPhotos.length <= 1) return;
      const wrapped = ((nextIdx % heroPhotos.length) + heroPhotos.length) % heroPhotos.length;
      if (wrapped === activeIndex) return;
      setPrevIndex(activeIndex);
      setActiveIndex(wrapped);
    },
    [activeIndex, heroPhotos.length],
  );

  const handleNextPhoto = useCallback(() => {
    goToIndex(activeIndex + 1);
  }, [activeIndex, goToIndex]);

  const handlePhotoKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (heroPhotos.length <= 1) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
      event.preventDefault();
      handleNextPhoto();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToIndex(activeIndex - 1);
    }
  };

  const trimmedName = siteConfig.name.trim();
  const isDefaultClubTitle = trimmedName === 'Chattanooga Swing Dance Club';
  const hasMultiplePhotos = heroPhotos.length > 1;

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

          <div className="relative lg:col-span-6">
            <div
              role={hasMultiplePhotos ? 'button' : undefined}
              tabIndex={hasMultiplePhotos ? 0 : undefined}
              onClick={hasMultiplePhotos ? handleNextPhoto : undefined}
              onKeyDown={hasMultiplePhotos ? handlePhotoKeyDown : undefined}
              aria-label={
                hasMultiplePhotos
                  ? `Фото ${activeIndex + 1} из ${heroPhotos.length}. Нажмите, чтобы показать следующее фото`
                  : undefined
              }
              data-testid="hero-photo-stage"
              className={`group relative h-full min-h-[280px] select-none overflow-hidden rounded-2xl border border-white/15 bg-[#2B211B] shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/10 transition-all duration-200 ease-out sm:min-h-[360px] lg:min-h-[400px] ${
                hasMultiplePhotos
                  ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#F2A149]/80 hover:shadow-[0_28px_68px_rgba(0,0,0,0.55),0_0_0_1px_rgba(242,161,73,0.35)] active:translate-y-0 active:scale-[0.992] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F2A149]'
                  : ''
              }`}
            >
              {heroPhotos.map((photoUrl, idx) => {
                const isActive = idx === activeIndex;
                const isExiting = idx === prevIndex && idx !== activeIndex;
                const positionClass = getHeroPhotoPosition(photoUrl);

                return (
                  <img
                    key={`${photoUrl}-${idx}`}
                    src={photoUrl}
                    alt={`Пара танцует свинг на вечеринке ${siteConfig.name} в городе ${siteConfig.city}`}
                    referrerPolicy="no-referrer"
                    fetchPriority={idx === 0 ? 'high' : undefined}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    aria-hidden={!isActive}
                    className={`absolute inset-0 h-full w-full object-cover ${positionClass} transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity,transform] ${
                      isActive
                        ? `z-20 scale-100 opacity-100 blur-0 ${
                            hasMultiplePhotos ? 'group-hover:scale-[1.03]' : ''
                          }`
                        : isExiting
                          ? 'pointer-events-none z-10 scale-[1.05] opacity-0 blur-[2px]'
                          : 'pointer-events-none z-0 scale-[1.03] opacity-0 blur-0'
                    }`}
                  />
                );
              })}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 bg-gradient-to-t from-[#201813]/45 via-transparent to-transparent transition-opacity duration-200 group-hover:from-[#19120E]/60"
              />

              {hasMultiplePhotos && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-4 right-4 z-40 inline-flex translate-y-1.5 items-center gap-1.5 rounded-lg border border-[#F2A149]/55 bg-[#201813]/85 px-3 py-1.5 text-xs font-semibold text-[#FAF4E8] opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xs transition-all duration-200 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
                >
                  <span>Следующее фото</span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#F2A149] transition-transform duration-200 group-hover:translate-x-0.5" />
                </div>
              )}
            </div>

            {hasMultiplePhotos && (
              <div
                className="absolute inset-x-0 -bottom-7 flex items-center justify-center gap-1.5"
                role="group"
                aria-label="Выбор фотографии"
              >
                {heroPhotos.map((photoUrl, idx) => {
                  const isCurrent = idx === activeIndex;
                  return (
                    <button
                      key={`hero-ind-${photoUrl}-${idx}`}
                      type="button"
                      onClick={() => goToIndex(idx)}
                      aria-label={`Показать фото ${idx + 1} из ${heroPhotos.length}`}
                      aria-pressed={isCurrent}
                      className="group/ind inline-flex h-5 items-center justify-center px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
                    >
                      <span
                        className={`block h-[2px] rounded-full transition-all duration-300 ${
                          isCurrent
                            ? 'w-6 bg-[#F2A149]/70'
                            : 'w-2.5 bg-white/18 group-hover/ind:bg-white/45'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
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
