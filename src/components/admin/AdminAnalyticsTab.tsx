import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Filter,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  MapPin,
  Megaphone,
  Monitor,
  MousePointerClick,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type {
  AnalyticsDayPoint,
  AnalyticsPeriod,
  AnalyticsSummary,
} from '../../services/apiService';
import { ConfirmDeleteButton, type AdminTabProps } from './AdminSharedControls';

const PERIOD_OPTIONS: ReadonlyArray<{ value: AnalyticsPeriod; label: string }> = [
  { value: 7, label: '7 дней' },
  { value: 30, label: '30 дней' },
  { value: 90, label: '90 дней' },
  { value: 'all', label: 'Всё время' },
];

type AnalyticsViewMode = 'visits' | 'social' | 'funnel' | 'engagement';
type ChartMetricMode = 'visits' | 'social' | 'applications';

const SECTION_LABELS: Record<string, string> = {
  intake: 'Танцы (направления)',
  schedule: 'Расписание',
  venues: 'Залы',
  events: 'Вечеринки',
  gallery: 'Фото (галерея)',
  faq: 'Если вы впервые (FAQ)',
  signup: 'Форма записи',
};

const ACTION_LABELS: Record<string, string> = {
  venue_map: 'Открыли карту зала',
  gallery_open: 'Открыли фото в галерее',
  faq_open: 'Раскрыли вопрос в FAQ',
  announcement_click: 'Кликнули по анонсу в шапке',
};

const DAY_SHORT_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
});

const DAY_SHORT_YEAR_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
});

const DAY_FULL_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const NUMBER_FORMATTER = new Intl.NumberFormat('ru-RU');

function parseUtcDay(day: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function formatDayShort(day: string, withYear = false): string {
  const dt = parseUtcDay(day);
  if (!dt) return day;
  return withYear ? DAY_SHORT_YEAR_FORMATTER.format(dt) : DAY_SHORT_FORMATTER.format(dt);
}

function formatDayFull(day: string): string {
  const dt = parseUtcDay(day);
  return dt ? DAY_FULL_FORMATTER.format(dt) : day;
}

function formatNum(value: number): string {
  return NUMBER_FORMATTER.format(value);
}

function formatRate(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  return `${Number.isInteger(value) ? value : value.toFixed(1).replace('.', ',')}%`;
}

function PercentBar({ percent, tone = 'brand' }: { percent: number; tone?: 'brand' | 'ink' }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const fillClass = tone === 'brand' ? 'fill-[#E37A09]' : 'fill-[#1A1714]';
  return (
    <svg
      className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE6]"
      viewBox="0 0 100 8"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <rect x="0" y="0" width={clamped} height="8" rx="4" className={fillClass} />
    </svg>
  );
}

function ActionIcon({ target }: { target: string }) {
  switch (target) {
    case 'venue_map':
      return <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E37A09]" />;
    case 'gallery_open':
      return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#E37A09]" />;
    case 'faq_open':
      return <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#E37A09]" />;
    case 'announcement_click':
      return <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#E37A09]" />;
    default:
      return <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-[#E37A09]" />;
  }
}

function ScrollableDailyChart({
  daily,
  selectedDay,
  onSelectDay,
  mode,
}: {
  daily: AnalyticsDayPoint[];
  selectedDay: AnalyticsDayPoint | null;
  onSelectDay: (point: AnalyticsDayPoint) => void;
  mode: ChartMetricMode;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  } | null>(null);

  const [viewportWidth, setViewportWidth] = useState<number>(680);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const maxValue = useMemo(() => {
    if (mode === 'social') {
      return Math.max(1, ...daily.map((d) => d.socialClicks));
    }
    if (mode === 'applications') {
      return Math.max(1, ...daily.map((d) => d.applications));
    }
    return Math.max(1, ...daily.map((d) => Math.max(d.views, d.uniqueVisitors)));
  }, [daily, mode]);

  const minSlotPx = daily.length <= 14 ? 0 : 28;
  const chartWidth = Math.max(
    viewportWidth,
    daily.length > 0 ? daily.length * minSlotPx : viewportWidth,
  );
  const isScrollable = chartWidth > viewportWidth + 4;

  const chartHeight = 186;
  const padTop = 10;
  const padBottom = 26;
  const plotHeight = chartHeight - padTop - padBottom;
  const slotWidth = chartWidth / Math.max(daily.length, 1);
  const gap = slotWidth >= 28 ? 8 : slotWidth >= 18 ? 4 : 2;
  const barWidth = Math.max(6, Math.min(28, slotWidth - gap));
  const barOffset = (slotWidth - barWidth) / 2;

  const spansMultipleYears = useMemo(() => {
    if (daily.length < 2) return false;
    return daily[0].day.slice(0, 4) !== daily[daily.length - 1].day.slice(0, 4);
  }, [daily]);

  const labelStep = useMemo(() => {
    const minLabelPx = spansMultipleYears ? 56 : 44;
    return Math.max(1, Math.ceil(minLabelPx / Math.max(slotWidth, 1)));
  }, [slotWidth, spansMultipleYears]);

  const updateScrollBounds = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const measure = () => {
      setViewportWidth(Math.max(280, Math.floor(el.clientWidth)));
      updateScrollBounds();
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [updateScrollBounds]);

  // Auto-scroll to the latest days (right edge) when data range or chart mode changes
  const rangeKey = `${mode}:${daily.length}:${daily[0]?.day ?? ''}:${daily[daily.length - 1]?.day ?? ''}`;
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      el.scrollLeft = el.scrollWidth;
      updateScrollBounds();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [rangeKey, chartWidth, updateScrollBounds]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientWidth * 0.7));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const scrollToLatest = () => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrollable || e.button !== 0) return;
    const el = scrollerRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const el = scrollerRef.current;
    if (!drag || !drag.active || !el) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      setIsDragging(true);
      try {
        el.setPointerCapture(drag.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
    }
    if (drag.moved) {
      el.scrollLeft = drag.startScrollLeft - dx;
      updateScrollBounds();
    }
  };

  const endDrag = () => {
    const drag = dragStateRef.current;
    const el = scrollerRef.current;
    if (drag && drag.moved && el) {
      try {
        if (el.hasPointerCapture(drag.pointerId)) {
          el.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
    dragStateRef.current = null;
    setIsDragging(false);
  };

  const chartAriaLabel =
    mode === 'social'
      ? 'График уникальных переходов в соцсети по дням'
      : mode === 'applications'
        ? 'График заявок на набор по дням'
        : 'График посещений сайта по дням';

  return (
    <div className="space-y-2">
      {isScrollable && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A7269]">
          <span>Прокручивайте график влево/вправо или перетаскивайте мышью</span>
          <div className="flex items-center gap-1.5">
            {canScrollRight && (
              <button
                type="button"
                onClick={scrollToLatest}
                className="rounded-md border border-[#D8D0C5] bg-white px-2 py-1 text-[11px] font-medium text-[#5C554D] transition-colors hover:bg-[#F3EFE8] hover:text-[#1A1714]"
              >
                К сегодня
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              disabled={!canScrollLeft}
              aria-label="Прокрутить график к более ранним датам"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D8D0C5] bg-white text-[#5C554D] transition-colors hover:bg-[#F3EFE8] hover:text-[#1A1714] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              disabled={!canScrollRight}
              aria-label="Прокрутить график к более поздним датам"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D8D0C5] bg-white text-[#5C554D] transition-colors hover:bg-[#F3EFE8] hover:text-[#1A1714] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div
        ref={scrollerRef}
        data-testid={`analytics-chart-scroll-${mode}`}
        onScroll={updateScrollBounds}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={`w-full overflow-x-auto pb-1 ${
          isScrollable ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
        <svg
          width={chartWidth}
          height={chartHeight}
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="block select-none"
          role="img"
          aria-label={chartAriaLabel}
        >
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + plotHeight * (1 - ratio);
            return (
              <line
                key={ratio}
                x1="0"
                y1={y}
                x2={chartWidth}
                y2={y}
                className="stroke-[#EFECE6]"
                strokeWidth="1"
              />
            );
          })}

          {daily.map((point, index) => {
            const x = index * slotWidth + barOffset;
            const centerX = index * slotWidth + slotWidth / 2;
            const isSelected = selectedDay?.day === point.day;

            const viewsHeight =
              mode === 'visits' && point.views > 0
                ? Math.max(4, (point.views / maxValue) * plotHeight)
                : 0;
            const primaryValue =
              mode === 'social'
                ? point.socialClicks
                : mode === 'applications'
                  ? point.applications
                  : point.uniqueVisitors;
            const primaryHeight =
              primaryValue > 0 ? Math.max(4, (primaryValue / maxValue) * plotHeight) : 0;

            const isFirst = index === 0;
            const isLast = index === daily.length - 1;
            const isRegularTick =
              index % labelStep === 0 && daily.length - 1 - index >= Math.ceil(labelStep * 0.6);
            const showLabel = isFirst || isLast || isRegularTick;
            const showYear =
              spansMultipleYears &&
              (isFirst ||
                isLast ||
                (index > 0 && daily[index].day.slice(0, 4) !== daily[index - 1].day.slice(0, 4)));

            return (
              <g
                key={point.day}
                className="cursor-pointer"
                onMouseEnter={() => {
                  if (!dragStateRef.current?.moved) onSelectDay(point);
                }}
                onClick={() => {
                  if (!dragStateRef.current?.moved) onSelectDay(point);
                }}
              >
                <rect
                  x={index * slotWidth}
                  y={0}
                  width={slotWidth}
                  height={padTop + plotHeight}
                  className={isSelected ? 'fill-[#FAF8F4]' : 'fill-transparent'}
                />
                {mode === 'visits' && viewsHeight > 0 && (
                  <rect
                    x={x}
                    y={padTop + plotHeight - viewsHeight}
                    width={barWidth}
                    height={viewsHeight}
                    rx={Math.min(3, barWidth / 2)}
                    className={isSelected ? 'fill-[#D8CFC2]' : 'fill-[#E5DFD5]'}
                  />
                )}
                {primaryHeight > 0 && (
                  <rect
                    x={x}
                    y={padTop + plotHeight - primaryHeight}
                    width={barWidth}
                    height={primaryHeight}
                    rx={Math.min(3, barWidth / 2)}
                    className={isSelected ? 'fill-[#B86005]' : 'fill-[#E37A09]'}
                  />
                )}
                {viewsHeight === 0 && primaryHeight === 0 && (
                  <rect
                    x={x}
                    y={padTop + plotHeight - 2}
                    width={barWidth}
                    height={2}
                    rx="1"
                    className="fill-[#EFECE6]"
                  />
                )}
                {showLabel && (
                  <text
                    x={
                      isFirst
                        ? Math.max(2, centerX)
                        : isLast
                          ? Math.min(chartWidth - 2, centerX)
                          : centerX
                    }
                    y={chartHeight - 6}
                    textAnchor={isFirst ? 'start' : isLast ? 'end' : 'middle'}
                    className="fill-[#7A7269] font-mono text-[10px]"
                  >
                    {formatDayShort(point.day, showYear)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function UtmLinkBuilder() {
  const [source, setSource] = useState('vk');
  const [medium, setMedium] = useState('post');
  const [campaign, setCampaign] = useState('nabor');
  const [copied, setCopied] = useState(false);

  const generatedUrl = useMemo(() => {
    const base =
      typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://example.com/';
    const params = new URLSearchParams();
    const s = source.trim().toLowerCase().replace(/\s+/g, '_');
    const m = medium.trim().toLowerCase().replace(/\s+/g, '_');
    const c = campaign.trim().toLowerCase().replace(/\s+/g, '_');
    if (s) params.set('utm_source', s);
    if (m) params.set('utm_medium', m);
    if (c) params.set('utm_campaign', c);
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }, [source, medium, campaign]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-[#E5DFD5] bg-[#FAF8F4] p-3.5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#5C554D]">
            Площадка (utm_source)
          </label>
          <input
            type="text"
            maxLength={40}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="vk, tg, qr_afisha"
            className="w-full rounded-md border border-[#D8D0C5] bg-white px-2.5 py-1.5 text-xs text-[#1A1714] focus:border-[#E37A09] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#5C554D]">
            Формат (utm_medium)
          </label>
          <input
            type="text"
            maxLength={40}
            value={medium}
            onChange={(e) => setMedium(e.target.value)}
            placeholder="post, stories, qr"
            className="w-full rounded-md border border-[#D8D0C5] bg-white px-2.5 py-1.5 text-xs text-[#1A1714] focus:border-[#E37A09] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#5C554D]">
            Кампания / пост (utm_campaign)
          </label>
          <input
            type="text"
            maxLength={40}
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
            placeholder="nabor_vesna"
            className="w-full rounded-md border border-[#D8D0C5] bg-white px-2.5 py-1.5 text-xs text-[#1A1714] focus:border-[#E37A09] focus:outline-none"
          />
        </div>
      </div>

      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <code className="block flex-1 truncate rounded-md border border-[#E5DFD5] bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#3B342D]">
          {generatedUrl}
        </code>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#1A1714] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#332D28]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#F2A149]" />
              Скопировано
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Скопировать
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function AnalyticsTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { isOwner, fetchAnalytics, resetAnalytics } = useSiteContent();
  const [period, setPeriod] = useState<AnalyticsPeriod>(30);
  const [viewMode, setViewMode] = useState<AnalyticsViewMode>('visits');
  const [utmBuilderOpen, setUtmBuilderOpen] = useState(false);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [selectedDay, setSelectedDay] = useState<AnalyticsDayPoint | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    onFooterActionChange({
      label: 'Сохранить',
      disabled: true,
      hint: 'Статистика посещений, UTM-меток, разделов и уникальных переходов обновляется автоматически (боты и визиты админов не учитываются).',
    });
  }, [onFooterActionChange]);

  const loadAnalytics = useCallback(
    async (targetPeriod: AnalyticsPeriod) => {
      setLoading(true);
      try {
        const next = await fetchAnalytics(targetPeriod);
        setData(next);
        setSelectedDay(next.daily[next.daily.length - 1] ?? null);
      } catch (err) {
        onStatus(
          'error',
          err instanceof Error ? err.message : 'Не удалось загрузить статистику посещений.',
        );
      } finally {
        setLoading(false);
      }
    },
    [fetchAnalytics, onStatus],
  );

  useEffect(() => {
    void loadAnalytics(period);
  }, [period, loadAnalytics]);

  const handleReset = async () => {
    setResetting(true);
    try {
      const next = await resetAnalytics();
      setData(next);
      setPeriod(30);
      setSelectedDay(next.daily[next.daily.length - 1] ?? null);
      onStatus('success', 'Статистика посещений, UTM-меток и переходов сброшена.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось сбросить статистику.');
    } finally {
      setResetting(false);
    }
  };

  const totalDeviceViews = (data?.devices.mobileViews ?? 0) + (data?.devices.desktopViews ?? 0);
  const mobilePct =
    totalDeviceViews > 0 ? Math.round(((data?.devices.mobileViews ?? 0) / totalDeviceViews) * 100) : 0;
  const desktopPct = totalDeviceViews > 0 ? 100 - mobilePct : 0;

  const totalSourceViews = useMemo(
    () => (data?.topSources ?? []).reduce((sum, item) => sum + item.views, 0),
    [data],
  );

  const socialWindowTotal = data?.socialClicks.windowTotal ?? 0;
  const socialHeaderPct =
    socialWindowTotal > 0
      ? Math.round(((data?.socialClicks.byPlacement.header ?? 0) / socialWindowTotal) * 100)
      : 0;
  const socialFooterPct =
    socialWindowTotal > 0
      ? Math.round(((data?.socialClicks.byPlacement.footer ?? 0) / socialWindowTotal) * 100)
      : 0;
  const socialOtherPct =
    socialWindowTotal > 0 && (data?.socialClicks.byPlacement.other ?? 0) > 0
      ? Math.max(0, 100 - socialHeaderPct - socialFooterPct)
      : 0;

  const maxActionEvents = useMemo(
    () => Math.max(1, ...(data?.engagement.actions ?? []).map((a) => a.uniqueVisitors)),
    [data],
  );

  const periodHeadingLabel = data?.isAllTime
    ? 'за всё время'
    : `за последние ${data?.daysWindow ?? 30} дней`;
  const periodShortTag = data?.isAllTime ? 'всё время' : `${data?.daysWindow ?? 30} дн.`;

  return (
    <div className="space-y-5" data-testid="admin-analytics-tab">
      {/* Header + period controls */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5">
          <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-[#E37A09]" />
          <div>
            <h3 className="text-sm font-bold text-[#1A1714]">Статистика сайта</h3>
            <p className="text-xs text-[#5C554D]">
              Хранится в вашей базе SQLite (время по Перми, UTC+5). IP-адреса не сохраняются.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#D8D0C5] bg-white p-0.5">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={String(opt.value)}
                type="button"
                data-testid={`analytics-period-${opt.value}`}
                onClick={() => setPeriod(opt.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  period === opt.value
                    ? 'bg-[#1A1714] text-white'
                    : 'text-[#5C554D] hover:bg-[#F3EFE8] hover:text-[#1A1714]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics(period)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-medium text-[#5C554D] hover:bg-[#F3EFE8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Обновить
          </button>
        </div>
      </div>

      {/* 4-tab view switcher */}
      <div
        role="tablist"
        aria-label="Раздел статистики"
        className="flex flex-wrap items-center gap-x-1 gap-y-0 border-b border-[#E5DFD5]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'visits'}
          data-testid="analytics-view-visits"
          onClick={() => setViewMode('visits')}
          className={`relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-colors ${
            viewMode === 'visits' ? 'text-[#1A1714]' : 'text-[#6E655B] hover:text-[#1A1714]'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5 text-[#E37A09]" />
          <span>Заходы</span>
          {data && (
            <span className="font-mono text-[11px] font-normal text-[#7A7269]">
              {formatNum(data.allTime.views)}
            </span>
          )}
          {viewMode === 'visits' && (
            <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#E37A09]" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'social'}
          data-testid="analytics-view-social"
          onClick={() => setViewMode('social')}
          className={`relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-colors ${
            viewMode === 'social' ? 'text-[#1A1714]' : 'text-[#6E655B] hover:text-[#1A1714]'
          }`}
        >
          <ArrowUpRight className="h-3.5 w-3.5 text-[#E37A09]" />
          <span>Соцсети</span>
          {data && (
            <span className="font-mono text-[11px] font-normal text-[#7A7269]">
              {formatNum(data.socialClicks.allTime)}
            </span>
          )}
          {viewMode === 'social' && (
            <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#E37A09]" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'funnel'}
          data-testid="analytics-view-funnel"
          onClick={() => setViewMode('funnel')}
          className={`relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-colors ${
            viewMode === 'funnel' ? 'text-[#1A1714]' : 'text-[#6E655B] hover:text-[#1A1714]'
          }`}
        >
          <Filter className="h-3.5 w-3.5 text-[#E37A09]" />
          <span>Воронка и заявки</span>
          {data && (
            <span className="font-mono text-[11px] font-normal text-[#7A7269]">
              {formatNum(data.applications.allTime)}
            </span>
          )}
          {viewMode === 'funnel' && (
            <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#E37A09]" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'engagement'}
          data-testid="analytics-view-engagement"
          onClick={() => setViewMode('engagement')}
          className={`relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-colors ${
            viewMode === 'engagement' ? 'text-[#1A1714]' : 'text-[#6E655B] hover:text-[#1A1714]'
          }`}
        >
          <Eye className="h-3.5 w-3.5 text-[#E37A09]" />
          <span>Разделы и действия</span>
          {viewMode === 'engagement' && (
            <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#E37A09]" />
          )}
        </button>
      </div>

      {loading && !data ? (
        <div className="rounded-xl border border-[#E5DFD5] bg-white p-8 text-center text-sm text-[#7A7269]">
          Загрузка статистики…
        </div>
      ) : data ? (
        <>
          {viewMode === 'visits' && (
            <>
              {/* Visits KPI summary cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">Сегодня</p>
                  <p
                    data-testid="analytics-today-unique"
                    className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]"
                  >
                    {formatNum(data.today.uniqueVisitors)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">
                    уник. · {formatNum(data.today.views)} просм.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">За 7 дней</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]">
                    {formatNum(data.last7Days.uniqueVisitors)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">
                    уник. · {formatNum(data.last7Days.views)} просм.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">За 30 дней</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]">
                    {formatNum(data.last30Days.uniqueVisitors)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">
                    уник. · {formatNum(data.last30Days.views)} просм.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-[#FFF9F1] p-4">
                  <p className="text-xs font-semibold text-[#9A4E04]">За всё время</p>
                  <p
                    data-testid="analytics-alltime-views"
                    className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]"
                  >
                    {formatNum(data.allTime.views)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">
                    просм.
                    {data.allTime.firstDay ? ` с ${formatDayShort(data.allTime.firstDay)}` : ''}
                  </p>
                </div>
              </div>

              {/* Visits scrollable daily chart */}
              <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
                <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h4 className="text-sm font-bold text-[#1A1714]">
                      Динамика заходов {periodHeadingLabel}
                    </h4>
                    {selectedDay && (
                      <p className="mt-0.5 text-xs text-[#5C554D]">
                        <span className="font-semibold text-[#1A1714]">
                          {formatDayFull(selectedDay.day)}
                        </span>
                        : {formatNum(selectedDay.uniqueVisitors)} уник.,{' '}
                        {formatNum(selectedDay.views)} просм.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-[#5C554D]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#E37A09]" />
                      Уникальные за день
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#E5DFD5]" />
                      Все просмотры
                    </span>
                  </div>
                </div>

                <ScrollableDailyChart
                  daily={data.daily}
                  selectedDay={selectedDay}
                  onSelectDay={setSelectedDay}
                  mode="visits"
                />
              </div>

              {/* Devices + Referrers breakdown */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
                  <h4 className="text-sm font-bold text-[#1A1714]">
                    Устройства ({periodShortTag})
                  </h4>
                  {totalDeviceViews === 0 ? (
                    <p className="mt-3 text-xs text-[#7A7269]">
                      Пока нет данных за выбранный период.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#1A1714]">
                            <Smartphone className="h-3.5 w-3.5 text-[#E37A09]" />
                            Телефоны и планшеты
                          </span>
                          <span className="font-mono text-[#5C554D]">
                            {mobilePct}% ({formatNum(data.devices.mobileViews)})
                          </span>
                        </div>
                        <PercentBar percent={mobilePct} tone="brand" />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#1A1714]">
                            <Monitor className="h-3.5 w-3.5 text-[#5C554D]" />
                            Компьютеры
                          </span>
                          <span className="font-mono text-[#5C554D]">
                            {desktopPct}% ({formatNum(data.devices.desktopViews)})
                          </span>
                        </div>
                        <PercentBar percent={desktopPct} tone="ink" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                    <Globe className="h-4 w-4 text-[#E37A09]" />
                    Откуда переходили ({periodShortTag})
                  </h4>
                  {data.topSources.length === 0 ? (
                    <p className="mt-3 text-xs text-[#7A7269]">
                      Пока нет данных за выбранный период.
                    </p>
                  ) : (
                    <div className="mt-3.5 space-y-2.5">
                      {data.topSources.map((item) => {
                        const pct =
                          totalSourceViews > 0
                            ? Math.round((item.views / totalSourceViews) * 100)
                            : 0;
                        return (
                          <div key={item.source} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-medium text-[#1A1714]">
                                {item.source}
                              </span>
                              <span className="shrink-0 font-mono text-[#5C554D]">
                                {formatNum(item.views)} ({pct}%)
                              </span>
                            </div>
                            <PercentBar percent={pct} tone="brand" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* UTM campaigns & QR-code attribution */}
              <div
                data-testid="analytics-utm-card"
                className="rounded-xl border border-[#E5DFD5] bg-white p-5"
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                      <Link2 className="h-4 w-4 text-[#E37A09]" />
                      UTM-метки: посты, анонсы и QR-коды ({periodShortTag})
                    </h4>
                    <p className="mt-0.5 text-xs text-[#5C554D]">
                      Отслеживает переходы и заявки по ссылкам с параметрами utm_source / utm_campaign
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUtmBuilderOpen((prev) => !prev)}
                    className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#F3EFE8]"
                  >
                    <Link2 className="h-3.5 w-3.5 text-[#E37A09]" />
                    {utmBuilderOpen ? 'Скрыть конструктор' : 'Собрать UTM-ссылку'}
                  </button>
                </div>

                {utmBuilderOpen && <UtmLinkBuilder />}

                {data.utmCampaigns.length === 0 ? (
                  <p className="mt-3 text-xs text-[#7A7269]">
                    Пока нет переходов с UTM-метками за выбранный период. Соберите ссылку для
                    поста в ВК, Telegram или QR-кода на афише — и здесь появятся переходы и заявки.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#EFECE6] text-[11px] text-[#7A7269]">
                          <th className="pb-2 pr-3 font-semibold">Кампания / источник</th>
                          <th className="pb-2 px-2 text-right font-semibold">Уник.</th>
                          <th className="pb-2 px-2 text-right font-semibold">Просм.</th>
                          <th className="pb-2 px-2 text-right font-semibold">Заявки</th>
                          <th className="pb-2 pl-2 text-right font-semibold">Конверсия</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3EFE8]">
                        {data.utmCampaigns.map((item) => {
                          const key = `${item.source}|${item.medium}|${item.campaign}`;
                          const title = item.campaign || item.source || 'без названия';
                          const meta = [item.source, item.medium].filter(Boolean).join(' · ');
                          return (
                            <tr key={key}>
                              <td className="py-2.5 pr-3">
                                <p className="font-medium text-[#1A1714]">{title}</p>
                                {meta && meta !== title && (
                                  <p className="text-[11px] text-[#7A7269]">{meta}</p>
                                )}
                              </td>
                              <td className="px-2 py-2.5 text-right font-mono text-[#1A1714]">
                                {formatNum(item.uniqueVisitors)}
                              </td>
                              <td className="px-2 py-2.5 text-right font-mono text-[#5C554D]">
                                {formatNum(item.views)}
                              </td>
                              <td className="px-2 py-2.5 text-right font-mono font-semibold text-[#A65206]">
                                {formatNum(item.applications)}
                              </td>
                              <td className="py-2.5 pl-2 text-right font-mono text-[#5C554D]">
                                {formatRate(item.conversionRatePct)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {viewMode === 'social' && (
            <div className="space-y-5" data-testid="analytics-social-clicks">
              {/* Social clicks KPI summary cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">Сегодня</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]">
                    {formatNum(data.socialClicks.today)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">уник. переходов</p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">За 7 дней</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]">
                    {formatNum(data.socialClicks.last7Days)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">уник. переходов</p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">За 30 дней</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]">
                    {formatNum(data.socialClicks.last30Days)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">уник. переходов</p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-[#FFF9F1] p-4">
                  <p className="text-xs font-semibold text-[#9A4E04]">За всё время</p>
                  <p
                    data-testid="analytics-social-total"
                    className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]"
                  >
                    {formatNum(data.socialClicks.allTime)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">
                    уник.
                    {data.socialClicks.firstDay
                      ? ` с ${formatDayShort(data.socialClicks.firstDay)}`
                      : ''}
                  </p>
                </div>
              </div>

              {/* Social clicks scrollable daily chart */}
              <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
                <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h4 className="text-sm font-bold text-[#1A1714]">
                      Динамика переходов в соцсети {periodHeadingLabel}
                    </h4>
                    {selectedDay && (
                      <p className="mt-0.5 text-xs text-[#5C554D]">
                        <span className="font-semibold text-[#1A1714]">
                          {formatDayFull(selectedDay.day)}
                        </span>
                        : {formatNum(selectedDay.socialClicks)} уник. перех.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-[#5C554D]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#E37A09]" />
                      Уникальные переходы (первый клик за всё время)
                    </span>
                  </div>
                </div>

                <ScrollableDailyChart
                  daily={data.daily}
                  selectedDay={selectedDay}
                  onSelectDay={setSelectedDay}
                  mode="social"
                />
              </div>

              {/* Placement + Per-network breakdowns */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                    <LayoutTemplate className="h-4 w-4 text-[#E37A09]" />
                    Места на сайте ({periodShortTag})
                  </h4>
                  {socialWindowTotal === 0 ? (
                    <p className="mt-3 text-xs text-[#7A7269]">
                      Пока нет переходов за выбранный период.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#1A1714]">Шапка сайта</span>
                          <span className="font-mono text-[#5C554D]">
                            {socialHeaderPct}% ({formatNum(data.socialClicks.byPlacement.header)})
                          </span>
                        </div>
                        <PercentBar percent={socialHeaderPct} tone="brand" />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#1A1714]">Подвал сайта</span>
                          <span className="font-mono text-[#5C554D]">
                            {socialFooterPct}% ({formatNum(data.socialClicks.byPlacement.footer)})
                          </span>
                        </div>
                        <PercentBar percent={socialFooterPct} tone="ink" />
                      </div>

                      {data.socialClicks.byPlacement.other > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#1A1714]">
                              Политика и прочие места
                            </span>
                            <span className="font-mono text-[#5C554D]">
                              {socialOtherPct}% ({formatNum(data.socialClicks.byPlacement.other)})
                            </span>
                          </div>
                          <PercentBar percent={socialOtherPct} tone="ink" />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                    <ArrowUpRight className="h-4 w-4 text-[#E37A09]" />
                    По соцсетям ({periodShortTag})
                  </h4>
                  {socialWindowTotal === 0 ? (
                    <p className="mt-3 text-xs text-[#7A7269]">
                      Пока нет переходов за выбранный период.
                    </p>
                  ) : (
                    <div className="mt-3.5 space-y-2.5">
                      {data.socialClicks.items.map((item) => {
                        const pct =
                          socialWindowTotal > 0
                            ? Math.round((item.clicks / socialWindowTotal) * 100)
                            : 0;
                        const placementParts: string[] = [];
                        if (item.headerClicks > 0) {
                          placementParts.push(`шапка: ${formatNum(item.headerClicks)}`);
                        }
                        if (item.footerClicks > 0) {
                          placementParts.push(`подвал: ${formatNum(item.footerClicks)}`);
                        }
                        if (item.otherClicks > 0) {
                          placementParts.push(`прочие: ${formatNum(item.otherClicks)}`);
                        }

                        return (
                          <div key={item.socialId} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                                <span className="truncate font-medium text-[#1A1714]">
                                  {item.name}
                                </span>
                                {placementParts.length > 0 && (
                                  <span className="text-[11px] text-[#7A7269]">
                                    ({placementParts.join(' · ')})
                                  </span>
                                )}
                              </div>
                              <span className="shrink-0 font-mono text-[#5C554D]">
                                {formatNum(item.clicks)} ({pct}%)
                              </span>
                            </div>
                            <PercentBar percent={pct} tone="brand" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {viewMode === 'funnel' && (
            <div className="space-y-5" data-testid="analytics-funnel-view">
              {/* Applications KPI summary cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">Заявки сегодня</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]">
                    {formatNum(data.applications.today)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">на новый набор</p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">За 7 дней</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]">
                    {formatNum(data.applications.last7Days)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">заявок</p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-white p-4">
                  <p className="text-xs font-semibold text-[#7A7269]">За 30 дней</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]">
                    {formatNum(data.applications.last30Days)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">заявок</p>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-[#FFF9F1] p-4">
                  <p className="text-xs font-semibold text-[#9A4E04]">За всё время</p>
                  <p
                    data-testid="analytics-applications-total"
                    className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1A1714]"
                  >
                    {formatNum(data.applications.allTime)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C554D]">
                    заявок
                    {data.applications.firstDay
                      ? ` с ${formatDayShort(data.applications.firstDay)}`
                      : ''}
                  </p>
                </div>
              </div>

              {/* Conversion funnel card */}
              <div
                data-testid="analytics-funnel-card"
                className="rounded-xl border border-[#E5DFD5] bg-white p-5"
              >
                <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                    <Filter className="h-4 w-4 text-[#E37A09]" />
                    Воронка конверсии ({periodShortTag})
                  </h4>
                  <span className="text-xs text-[#5C554D]">
                    Конверсия в заявку:{' '}
                    <strong className="font-mono text-[#A65206]">
                      {formatRate(data.applications.conversionRatePct)}
                    </strong>
                  </span>
                </div>

                <div className="mt-4 space-y-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1A1714]">1. Зашли на сайт (уник.)</span>
                      <span className="font-mono text-[#5C554D]">
                        {formatNum(data.applications.windowUniqueVisitors)} (100%)
                      </span>
                    </div>
                    <PercentBar
                      percent={data.applications.windowUniqueVisitors > 0 ? 100 : 0}
                      tone="ink"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1A1714]">2. Перешли в соцсети (уник.)</span>
                      <span className="font-mono text-[#5C554D]">
                        {formatNum(data.socialClicks.windowTotal)} (
                        {formatRate(data.applications.socialConversionRatePct)})
                      </span>
                    </div>
                    <PercentBar
                      percent={data.applications.socialConversionRatePct}
                      tone="brand"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1A1714]">3. Отправили заявку на набор</span>
                      <span className="font-mono text-[#A65206]">
                        {formatNum(data.applications.windowTotal)} (
                        {formatRate(data.applications.conversionRatePct)})
                      </span>
                    </div>
                    <PercentBar percent={data.applications.conversionRatePct} tone="brand" />
                  </div>
                </div>
              </div>

              {/* Applications scrollable daily chart */}
              <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
                <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h4 className="text-sm font-bold text-[#1A1714]">
                      Динамика заявок {periodHeadingLabel}
                    </h4>
                    {selectedDay && (
                      <p className="mt-0.5 text-xs text-[#5C554D]">
                        <span className="font-semibold text-[#1A1714]">
                          {formatDayFull(selectedDay.day)}
                        </span>
                        : {formatNum(selectedDay.applications)} заяв.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-[#5C554D]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#E37A09]" />
                      Заявки за день
                    </span>
                  </div>
                </div>

                <ScrollableDailyChart
                  daily={data.daily}
                  selectedDay={selectedDay}
                  onSelectDay={setSelectedDay}
                  mode="applications"
                />
              </div>
            </div>
          )}

          {viewMode === 'engagement' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" data-testid="analytics-engagement-view">
              {/* Section scroll reach */}
              <div
                data-testid="analytics-sections-card"
                className="rounded-xl border border-[#E5DFD5] bg-white p-5"
              >
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                  <Eye className="h-4 w-4 text-[#E37A09]" />
                  Дочитываемость разделов ({periodShortTag})
                </h4>
                <p className="mt-0.5 text-xs text-[#5C554D]">
                  Сколько посетителей доскроллили до каждого блока страницы
                </p>

                {data.engagement.sections.every((s) => s.uniqueVisitors === 0) ? (
                  <p className="mt-4 text-xs text-[#7A7269]">
                    Пока нет данных по просмотрам разделов за выбранный период.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {data.engagement.sections.map((item) => (
                      <div key={item.target} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-[#1A1714]">
                            {SECTION_LABELS[item.target] ?? item.target}
                          </span>
                          <span className="shrink-0 font-mono text-[#5C554D]">
                            {formatNum(item.uniqueVisitors)} ({item.reachPct}%)
                          </span>
                        </div>
                        <PercentBar percent={item.reachPct} tone="brand" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Key page actions */}
              <div
                data-testid="analytics-actions-card"
                className="rounded-xl border border-[#E5DFD5] bg-white p-5"
              >
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                  <MousePointerClick className="h-4 w-4 text-[#E37A09]" />
                  Ключевые действия ({periodShortTag})
                </h4>
                <p className="mt-0.5 text-xs text-[#5C554D]">
                  Взаимодействия посетителей с картами, фото, FAQ и анонсом
                </p>

                {data.engagement.actions.every((a) => a.totalEvents === 0) ? (
                  <p className="mt-4 text-xs text-[#7A7269]">
                    Пока нет зафиксированных действий за выбранный период.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3.5">
                    {data.engagement.actions.map((item) => {
                      const barPct =
                        item.uniqueVisitors > 0
                          ? Math.round((item.uniqueVisitors / maxActionEvents) * 100)
                          : 0;
                      return (
                        <div key={item.target} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#1A1714]">
                              <ActionIcon target={item.target} />
                              <span className="truncate">
                                {ACTION_LABELS[item.target] ?? item.target}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono text-[#5C554D]">
                              {formatNum(item.uniqueVisitors)} уник.
                              {item.totalEvents > item.uniqueVisitors
                                ? ` · ${formatNum(item.totalEvents)} всего`
                                : ''}
                            </span>
                          </div>
                          <PercentBar percent={barPct} tone="ink" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Owner-only reset */}
          {isOwner && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-4 sm:flex-row sm:items-center">
              <div className="text-xs text-[#5C554D]">
                <p className="font-semibold text-[#1A1714]">Сброс счётчика (только владелец)</p>
                <p className="mt-0.5">
                  Очищает тестовые заходы, UTM-метки, разделы и переходы (саму базу заявок не
                  затрагивает). Действие запишется в журнал.
                </p>
              </div>
              <div className="shrink-0">
                <ConfirmDeleteButton
                  label="Сбросить статистику"
                  disabled={resetting}
                  onConfirm={handleReset}
                />
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
