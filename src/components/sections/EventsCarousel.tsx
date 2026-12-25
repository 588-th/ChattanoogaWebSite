import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { computeCarouselScrollTarget } from '../../data/clubData';
import { useSiteContent } from '../../context/SiteContentContext';

export function EventsCarousel() {
  const { content } = useSiteContent();
  const { siteConfig, events } = content;
  const visibleEvents = events.filter((event) => event.isVisible !== false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    syncScrollState();
    window.addEventListener('resize', syncScrollState);
    return () => window.removeEventListener('resize', syncScrollState);
  }, [syncScrollState, visibleEvents.length]);

  const handleScroll = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>('[data-event-card]');
    const step = card ? card.offsetWidth + 24 : 372;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const target = computeCarouselScrollTarget(
      el.scrollLeft,
      step,
      direction,
      maxScroll,
    );
    el.scrollTo({ left: target, behavior: 'smooth' });
  };

  return (
    <section
      id="events"
      className="relative overflow-hidden bg-[#201813] py-16 text-[#FAF4E8] selection:bg-[#D97214]/70 selection:text-[#FAF4E8] sm:py-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_15%,rgba(217,114,20,0.12),transparent_55%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-[#F2A149]">
              Сердце клуба · музыка и компания
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#FAF4E8] sm:text-4xl">
              Вечеринки и клубные встречи
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#D9CEBE] sm:text-[15px]">
              {siteConfig.eventsDescription}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleScroll('prev')}
              disabled={!canPrev}
              aria-label="Предыдущие события"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/5 text-[#FAF4E8] transition-colors duration-150 hover:border-[#F2A149] hover:bg-[#B85A06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-transparent disabled:opacity-35"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleScroll('next')}
              disabled={!canNext}
              aria-label="Следующие события"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/5 text-[#FAF4E8] transition-colors duration-150 hover:border-[#F2A149] hover:bg-[#B85A06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-transparent disabled:opacity-35"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          onScroll={syncScrollState}
          data-testid="events-carousel-track"
          tabIndex={0}
          aria-label="Список вечеринок и встреч клуба"
          className="no-scrollbar mt-9 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F2A149]"
        >
          {visibleEvents.map((event) => (
            <article
              key={event.id}
              data-event-card
              data-testid={`event-card-${event.id}`}
              className="flex w-[296px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#2B211B] sm:w-[calc((100%-24px)/2)] lg:w-[calc((100%-48px)/3)]"
            >
              <div
                className={`h-48 w-full overflow-hidden border-b border-white/10 ${
                  event.imageFit === 'contain' ? 'bg-[#F5EFE4] p-2.5' : 'bg-[#362921]'
                }`}
              >
                <img
                  src={event.image}
                  alt={event.title}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className={`h-full w-full ${
                    event.imageFit === 'contain'
                      ? 'object-contain'
                      : `object-cover ${event.imagePosition || 'object-center'}`
                  }`}
                />
              </div>

              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#C2B6A6]">
                  <span className="font-semibold text-[#F2A149]">{event.scale}</span>
                  <span aria-hidden="true">·</span>
                  <span>{event.cadence}</span>
                </div>

                <h3 className="mt-2.5 font-display text-2xl font-bold leading-snug tracking-tight text-[#FAF4E8]">
                  {event.title}
                </h3>

                <p className="mt-2.5 text-sm leading-relaxed text-[#D9CEBE]">
                  {event.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
