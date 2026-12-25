import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { DecoDivider } from '../common/DecoDivider';
import { Reveal } from '../common/Reveal';

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function computeScrollStops(el: HTMLElement): number[] {
  const maxScroll = Math.max(0, Math.round(el.scrollWidth - el.clientWidth));
  if (maxScroll <= 8) return [0];

  const cards = Array.from(el.querySelectorAll<HTMLElement>('[data-event-card]'));
  if (cards.length === 0) return [0, maxScroll];

  const baseOffset = cards[0].offsetLeft;
  const rawStops: number[] = [0];

  for (let i = 1; i < cards.length; i += 1) {
    const pos = Math.round(cards[i].offsetLeft - baseOffset);
    if (pos >= maxScroll - 12) {
      break;
    }
    if (pos - rawStops[rawStops.length - 1] > 12) {
      rawStops.push(pos);
    }
  }

  if (maxScroll - rawStops[rawStops.length - 1] > 12) {
    rawStops.push(maxScroll);
  } else {
    rawStops[rawStops.length - 1] = maxScroll;
  }

  return rawStops;
}

function findClosestStopIndex(scrollLeft: number, stops: number[]): number {
  if (stops.length <= 1) return 0;
  let closestIdx = 0;
  let minDiff = Math.abs(scrollLeft - stops[0]);
  for (let i = 1; i < stops.length; i += 1) {
    const diff = Math.abs(scrollLeft - stops[i]);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }
  return closestIdx;
}

export function EventsCarousel() {
  const { content } = useSiteContent();
  const { siteConfig, events } = content;
  const visibleEvents = events.filter((event) => event.isVisible !== false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const scrollStopsRef = useRef<number[]>([0]);
  const [scrollStops, setScrollStops] = useState<number[]>([0]);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [activeStop, setActiveStop] = useState(0);

  const cancelScrollAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      window.cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  const updateIndicatorsFromScroll = useCallback((scrollLeft: number, stops: number[]) => {
    const maxScroll = stops[stops.length - 1] ?? 0;
    setCanPrev(scrollLeft > 4);
    setCanNext(scrollLeft < maxScroll - 4);
    setActiveStop(findClosestStopIndex(scrollLeft, stops));
  }, []);

  const measureStops = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const stops = computeScrollStops(el);
    scrollStopsRef.current = stops;

    setScrollStops((prev) => {
      if (prev.length === stops.length && prev.every((v, i) => Math.abs(v - stops[i]) <= 1)) {
        return prev;
      }
      return stops;
    });
    updateIndicatorsFromScroll(el.scrollLeft, stops);
  }, [updateIndicatorsFromScroll]);

  const handleTrackScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    updateIndicatorsFromScroll(el.scrollLeft, scrollStopsRef.current);
  }, [updateIndicatorsFromScroll]);

  useEffect(() => {
    measureStops();
    const el = trackRef.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && el
        ? new ResizeObserver(() => measureStops())
        : null;
    if (resizeObserver && el) {
      resizeObserver.observe(el);
    }
    window.addEventListener('resize', measureStops);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', measureStops);
      cancelScrollAnimation();
    };
  }, [measureStops, visibleEvents.length, cancelScrollAnimation]);

  const animateScrollTo = useCallback(
    (targetLeft: number) => {
      const el = trackRef.current;
      if (!el) return;
      cancelScrollAnimation();

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const clampedTarget = Math.max(0, Math.min(maxScroll, targetLeft));
      const startLeft = el.scrollLeft;
      const distance = clampedTarget - startLeft;

      if (Math.abs(distance) < 1) {
        el.scrollLeft = clampedTarget;
        updateIndicatorsFromScroll(clampedTarget, scrollStopsRef.current);
        return;
      }

      const duration = Math.min(540, Math.max(380, Math.abs(distance) * 0.8));
      let startTime: number | null = null;

      const step = (now: number) => {
        if (startTime === null) {
          startTime = now;
        }
        const elapsed = Math.max(0, now - startTime);
        const progress = Math.min(1, elapsed / duration);
        const nextLeft = startLeft + distance * easeInOutCubic(progress);
        el.scrollLeft = nextLeft;

        if (progress < 1) {
          animFrameRef.current = window.requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
          el.scrollLeft = clampedTarget;
          updateIndicatorsFromScroll(clampedTarget, scrollStopsRef.current);
        }
      };

      animFrameRef.current = window.requestAnimationFrame(step);
    },
    [cancelScrollAnimation, updateIndicatorsFromScroll],
  );

  const handleScroll = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const stops = computeScrollStops(el);
    scrollStopsRef.current = stops;
    const currentIdx = findClosestStopIndex(el.scrollLeft, stops);
    const targetIdx =
      direction === 'next'
        ? Math.min(stops.length - 1, currentIdx + 1)
        : Math.max(0, currentIdx - 1);
    animateScrollTo(stops[targetIdx] ?? 0);
  };

  const scrollToStop = (stopIndex: number) => {
    const target = scrollStopsRef.current[stopIndex];
    if (typeof target !== 'number') return;
    animateScrollTo(target);
  };

  const hasOverflow = scrollStops.length > 1;

  return (
    <section
      id="events"
      className="surface-jazz-grain overflow-hidden bg-[#201813] py-12 text-[#FAF4E8] selection:bg-[#D97214]/70 selection:text-[#FAF4E8] sm:py-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_15%,rgba(217,114,20,0.14),transparent_55%),radial-gradient(ellipse_at_85%_85%,rgba(242,161,73,0.06),transparent_50%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
            <div className="max-w-xl">
              <p className="text-sm font-medium tracking-[0.015em] text-[#F2A149]">
                Сердце клуба · музыка и компания
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#FAF4E8] sm:text-4xl">
                Вечеринки и клубные встречи
              </h2>
              <DecoDivider tone="dark" className="mt-4 max-w-[180px]" />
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
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/5 text-[#FAF4E8] transition-all duration-150 hover:border-[#F2A149] hover:bg-[#B85A06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-transparent disabled:opacity-35 sm:h-11 sm:w-11"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleScroll('next')}
                disabled={!canNext}
                aria-label="Следующие события"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/5 text-[#FAF4E8] transition-all duration-150 hover:border-[#F2A149] hover:bg-[#B85A06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-transparent disabled:opacity-35 sm:h-11 sm:w-11"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onWheel={cancelScrollAnimation}
            onTouchStart={cancelScrollAnimation}
            data-testid="events-carousel-track"
            tabIndex={0}
            aria-label="Список вечеринок и встреч клуба"
            className="no-scrollbar mt-7 flex gap-4 overflow-x-auto pb-2 pt-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F2A149] sm:mt-9 sm:gap-6 sm:pb-3"
          >
            {visibleEvents.map((event) => (
              <article
                key={event.id}
                data-event-card
                data-testid={`event-card-${event.id}`}
                className="group flex w-[252px] shrink-0 flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#2B211B] transition-all duration-200 ease-out hover:-translate-y-1 hover:border-[#F2A149]/40 hover:shadow-[0_18px_36px_rgba(0,0,0,0.38)] sm:w-[calc((100%-24px)/2)] lg:w-[calc((100%-48px)/3)]"
              >
                <div
                  className={`h-36 w-full overflow-hidden border-b border-white/10 sm:h-48 ${
                    event.imageFit === 'contain' ? 'bg-[#F5EFE4] p-2' : 'bg-[#362921]'
                  }`}
                >
                  <img
                    src={event.image}
                    alt={event.title}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className={`h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.04] ${
                      event.imageFit === 'contain'
                        ? 'object-contain'
                        : `object-cover ${event.imagePosition || 'object-center'}`
                    }`}
                  />
                </div>

                <div className="flex flex-1 flex-col p-4 sm:p-6">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#C2B6A6] sm:text-xs">
                    <span className="font-semibold text-[#F2A149]">{event.scale}</span>
                    <span aria-hidden="true">·</span>
                    <span>{event.cadence}</span>
                  </div>

                  <h3 className="mt-1.5 font-display text-lg font-bold leading-snug tracking-tight text-[#FAF4E8] sm:mt-2.5 sm:text-2xl">
                    {event.title}
                  </h3>

                  <p className="mt-1.5 text-xs leading-relaxed text-[#D9CEBE] sm:mt-2.5 sm:text-sm">
                    {event.description}
                  </p>
                </div>
              </article>
            ))}
          </div>

          {hasOverflow && (
            <div className="mt-5 flex items-center justify-between gap-4">
              <div
                role="tablist"
                aria-label="Позиции карусели событий"
                className="flex items-center gap-2"
              >
                {scrollStops.map((stopPos, idx) => {
                  const isCurrent = idx === activeStop;
                  return (
                    <button
                      key={`${stopPos}-${idx}`}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Перейти к позиции ${idx + 1} из ${scrollStops.length}`}
                      onClick={() => scrollToStop(idx)}
                      className="inline-flex h-8 items-center justify-center px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A149]"
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all duration-200 ${
                          isCurrent
                            ? 'w-7 bg-[#F2A149]'
                            : 'w-2 bg-white/25 hover:bg-white/50'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-medium tabular-nums text-[#C2B6A6]">
                {activeStop + 1} / {scrollStops.length}
              </span>
            </div>
          )}
        </Reveal>
      </div>
    </section>
  );
}
