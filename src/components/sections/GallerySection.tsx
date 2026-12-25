import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { getNextIndex, getPrevIndex } from '../../data/clubData';
import { useSiteContent } from '../../context/SiteContentContext';
import { DecoDivider } from '../common/DecoDivider';
import { Reveal } from '../common/Reveal';

export function GallerySection() {
  const { content } = useSiteContent();
  const { siteConfig, galleryItems } = content;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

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

  const activeItem = activeIndex !== null ? galleryItems[activeIndex] ?? null : null;

  return (
    <section id="gallery" className="border-b border-[#DFD3C1] bg-[#F5EFE4] py-12 sm:py-20">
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
            {galleryItems.map((item, index) => {
              const isIllustration = item.aspect === 'square';
              const spanClass =
                index === 0 ? 'col-span-2 sm:col-span-2 lg:col-span-2' : 'col-span-1';
              const mobileVisibilityClass = index >= 3 ? 'hidden sm:flex' : 'flex';
              const captionText = item.caption.trim();
              const ariaLabel = captionText || item.alt.trim() || item.kind;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={`Открыть в полном размере: ${ariaLabel}`}
                  className={`group flex-col overflow-hidden rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] p-2 text-left shadow-[0_2px_10px_rgba(35,27,21,0.04)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#B85A06] hover:shadow-[0_14px_30px_rgba(35,27,21,0.1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97214] sm:p-2.5 ${mobileVisibilityClass} ${spanClass}`}
                >
                  <div
                    className={`relative w-full shrink-0 overflow-hidden rounded-xl sm:h-48 lg:h-52 ${
                      index === 0 ? 'h-44' : 'h-36'
                    } ${isIllustration ? 'bg-[#F3EBD9] p-3' : 'bg-[#EDE4D4]'}`}
                  >
                    <img
                      src={item.src}
                      alt={item.alt || item.kind}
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
        </Reveal>
      </div>

      {activeItem && activeIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Просмотр изображения: ${activeItem.caption.trim() || activeItem.alt.trim() || activeItem.kind}`}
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
                alt={activeItem.alt || activeItem.kind}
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

            {(activeItem.caption.trim() || galleryItems.length > 1) && (
              <div className="flex flex-col gap-1 border-t border-white/12 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p className="text-sm leading-relaxed text-[#EFE6D8]">
                  {activeItem.caption.trim() || activeItem.alt}
                </p>
                {galleryItems.length > 1 && (
                  <span className="shrink-0 text-[11px] text-[#B9AB99] sm:hidden">
                    Свайпайте влево или вправо
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
