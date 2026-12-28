import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Maximize2, X } from 'lucide-react';
import { getNextIndex, getPrevIndex } from '../../data/clubData';
import { resolveGalleryCaption } from '../../data/cmsSchema';
import { useSiteContent } from '../../context/SiteContentContext';
import { recordEngagementApi } from '../../services/publicApi';
import { DecoDivider } from '../common/DecoDivider';
import { Reveal } from '../common/Reveal';

const MOBILE_INITIAL_COUNT = 3;
const DESKTOP_INITIAL_COUNT = 7;
const MOBILE_BATCH_STEP = 6;
const DESKTOP_BATCH_STEP = 12;

function getInitialIsMobile(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(max-width: 639px)').matches;
}

export function GallerySection() {
  const { content, isAdmin } = useSiteContent();
  const { siteConfig, galleryItems, mediaLabels } = content;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState<boolean>(getInitialIsMobile);
  const [extraShown, setExtraShown] = useState<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const baseLimit = isMobile ? MOBILE_INITIAL_COUNT : DESKTOP_INITIAL_COUNT;
  const stepSize = isMobile ? MOBILE_BATCH_STEP : DESKTOP_BATCH_STEP;
  const visibleLimit = Math.min(galleryItems.length, baseLimit + extraShown);

  const visibleItems = useMemo(
    () => galleryItems.slice(0, visibleLimit),
    [galleryItems, visibleLimit],
  );
  const remainingCount = Math.max(0, galleryItems.length - visibleItems.length);
  const isExpanded = extraShown > 0 && galleryItems.length > baseLimit;

  const goPrev = useCallback(() => {
    setActiveIndex((prev) =>
      prev === null ? null : getPrevIndex(prev, galleryItems.length),
    );
  }, [galleryItems.length]);

  const goNext = useCallback(() => {
    setActiveIndex((prev) =>
      prev === null ? null : getNextIndex(prev, galleryItems.length),
    );
  }, [galleryItems.length]);

  useEffect(() => {
    if (activeIndex !== null && activeIndex >= galleryItems.length) {
      setActiveIndex(null);
    }
  }, [activeIndex, galleryItems.length]);

  useEffect(() => {
    if (activeIndex === null) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveIndex(null);
      } else if (event.key === 'ArrowRight') {
        goNext();
      } else if (event.key === 'ArrowLeft') {
        goPrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, goNext, goPrev]);

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || galleryItems.length < 2) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      if (deltaX < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  const handleCollapse = () => {
    setExtraShown(0);
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeItem = activeIndex !== null ? galleryItems[activeIndex] ?? null : null;
  const activeCaption = activeItem ? resolveGalleryCaption(activeItem, mediaLabels) : '';

  return (
    <section
      ref={sectionRef}
      id="gallery"
      className="border-b border-[#DFD3C1] bg-[#F5EFE4] py-12 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-medium text-[#A65206]">Из клубного альбома</p>
              <h2 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#231B15] sm:text-4xl">
                Атмосфера и наши вечера
              </h2>
              <DecoDivider className="mt-4 max-w-[180px]" />
            </div>

            <p className="max-w-md text-sm leading-relaxed text-[#52463B] sm:text-right">
              {siteConfig.galleryDescription}
            </p>
          </div>

          <div
            data-testid="gallery-grid"
            className="mt-7 grid grid-cols-2 gap-3 sm:mt-9 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5"
          >
            {visibleItems.map((item, index) => {
              const isIllustration = item.aspect === 'square';
              const spanClass =
                index === 0 ? 'col-span-2 sm:col-span-2 lg:col-span-2' : 'col-span-1';
              const captionText = resolveGalleryCaption(item, mediaLabels);
              const ariaLabel = captionText || item.alt.trim() || item.kind;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveIndex(index);
                    if (!isAdmin) recordEngagementApi('action', 'gallery_open');
                  }}
                  aria-label={`Открыть в полном размере: ${ariaLabel}`}
                  className={`group flex flex-col overflow-hidden rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] p-2 text-left shadow-[0_2px_10px_rgba(35,27,21,0.04)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#B85A06] hover:shadow-[0_14px_30px_rgba(35,27,21,0.1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97214] sm:p-2.5 ${spanClass}`}
                >
                  <div
                    className={`relative w-full shrink-0 overflow-hidden rounded-xl sm:h-48 lg:h-52 ${
                      index === 0 ? 'h-44' : 'h-36'
                    } ${isIllustration ? 'bg-[#F3EBD9] p-3' : 'bg-[#EDE4D4]'}`}
                  >
                    <img
                      src={item.src}
                      alt={item.alt || captionText || item.kind}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className={`h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.04] ${
                        isIllustration ? 'object-contain' : 'object-cover object-center'
                      }`}
                    />
                    {!isIllustration && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#201813]/30 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#201813]/85 text-[#FAF4E8] opacity-0 transition-all duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </span>
                  </div>

                  {captionText && (
                    <div className="px-1.5 pb-0.5 pt-2.5">
                      <span className="block truncate text-xs font-medium text-[#231B15]">
                        {captionText}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {(remainingCount > 0 || isExpanded) && (
            <div className="mt-7 flex flex-col items-center justify-between gap-3 border-t border-[#DFD3C1]/80 pt-5 sm:mt-8 sm:flex-row">
              <p
                data-testid="gallery-pagination-counter"
                className="text-xs font-medium tabular-nums text-[#635548]"
              >
                Показано {visibleItems.length} из {galleryItems.length} фото
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {remainingCount > 0 && (
                  <button
                    type="button"
                    data-testid="gallery-load-more-btn"
                    onClick={() => setExtraShown((prev) => prev + stepSize)}
                    className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-xl border border-[#231B15] bg-[#231B15] px-5 py-2 text-xs font-semibold text-[#FAF4E8] transition-colors duration-150 hover:border-[#B85A06] hover:bg-[#B85A06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97214]"
                  >
                    <span>Показать ещё {Math.min(stepSize, remainingCount)}</span>
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                {isExpanded && (
                  <button
                    type="button"
                    data-testid="gallery-collapse-btn"
                    onClick={handleCollapse}
                    className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CFC0AA] bg-[#FBF7F0] px-4 py-2 text-xs font-semibold text-[#52463B] transition-colors duration-150 hover:border-[#231B15] hover:text-[#231B15] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97214]"
                  >
                    <span>Свернуть</span>
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}
        </Reveal>
      </div>

      {activeItem && activeIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Просмотр изображения: ${activeCaption || activeItem.alt.trim() || activeItem.kind}`}
          data-testid="gallery-lightbox"
          onClick={() => setActiveIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#19120E]/92 p-4 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#201813] text-[#FAF4E8] shadow-[0_24px_70px_rgba(0,0,0,0.65)] selection:bg-[#D97214]/70 selection:text-[#FAF4E8]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/12 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5 text-xs text-[#D9CEBE]">
                <span className="font-semibold tabular-nums text-[#F2A149]">
                  {activeIndex + 1} / {galleryItems.length}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activeItem.kind}</span>
              </div>

              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                aria-label="Закрыть просмотр"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 text-[#FAF4E8] transition-colors duration-150 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative flex flex-1 items-center justify-center bg-[#150F0C] px-12 py-5 sm:px-16 sm:py-6">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Предыдущее фото"
                className="absolute left-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg border border-white/15 bg-[#201813]/90 text-[#FAF4E8] transition-colors duration-150 hover:border-[#F2A149] hover:bg-[#B85A06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>

              <img
                src={activeItem.src}
                alt={activeItem.alt || activeCaption || activeItem.kind}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto max-w-full select-none rounded-lg object-contain"
              />

              <button
                type="button"
                onClick={goNext}
                aria-label="Следующее фото"
                className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg border border-white/15 bg-[#201813]/90 text-[#FAF4E8] transition-colors duration-150 hover:border-[#F2A149] hover:bg-[#B85A06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {activeCaption ? (
              <div className="flex flex-col gap-1 border-t border-white/12 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p className="text-sm leading-relaxed text-[#EFE6D8]">{activeCaption}</p>
                {galleryItems.length > 1 && (
                  <span className="shrink-0 text-[11px] text-[#B9AB99] sm:hidden">
                    Свайпайте влево или вправо
                  </span>
                )}
              </div>
            ) : galleryItems.length > 1 ? (
              <div className="border-t border-white/12 px-4 py-2.5 text-center sm:hidden">
                <span className="text-[11px] text-[#B9AB99]">Свайпайте влево или вправо</span>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
