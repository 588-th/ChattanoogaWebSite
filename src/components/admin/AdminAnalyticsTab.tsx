import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, BarChart3, Globe, Monitor, RefreshCw, Smartphone } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { AnalyticsDayPoint, AnalyticsSummary } from '../../services/apiService';
import { ConfirmDeleteButton, type AdminTabProps } from './AdminSharedControls';

const PERIOD_OPTIONS = [
  { days: 7, label: '7 дней' },
  { days: 30, label: '30 дней' },
  { days: 90, label: '90 дней' },
] as const;

const DAY_SHORT_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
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

function formatDayShort(day: string): string {
  const dt = parseUtcDay(day);
  return dt ? DAY_SHORT_FORMATTER.format(dt) : day;
}

function formatDayFull(day: string): string {
  const dt = parseUtcDay(day);
  return dt ? DAY_FULL_FORMATTER.format(dt) : day;
}

function formatNum(value: number): string {
  return NUMBER_FORMATTER.format(value);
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

function DailyVisitsChart({
  daily,
  selectedDay,
  onSelectDay,
}: {
  daily: AnalyticsDayPoint[];
  selectedDay: AnalyticsDayPoint | null;
  onSelectDay: (point: AnalyticsDayPoint) => void;
}) {
  const maxViews = useMemo(
    () => Math.max(1, ...daily.map((d) => Math.max(d.views, d.uniqueVisitors))),
    [daily],
  );

  const chartWidth = 720;
  const chartHeight = 160;
  const padTop = 10;
  const padBottom = 6;
  const plotHeight = chartHeight - padTop - padBottom;
  const slotWidth = chartWidth / Math.max(daily.length, 1);
  const gap = daily.length > 45 ? 1.5 : daily.length > 14 ? 3 : 10;
  const barWidth = Math.max(3, slotWidth - gap);

  const labelStep = daily.length <= 7 ? 1 : daily.length <= 30 ? 5 : 15;

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="h-44 w-full select-none"
        role="img"
        aria-label="График посещений сайта по дням"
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
          const x = index * slotWidth + gap / 2;
          const viewsHeight = point.views > 0 ? Math.max(4, (point.views / maxViews) * plotHeight) : 0;
          const uniqueHeight =
            point.uniqueVisitors > 0
              ? Math.max(4, (point.uniqueVisitors / maxViews) * plotHeight)
              : 0;
          const isSelected = selectedDay?.day === point.day;

          return (
            <g
              key={point.day}
              className="cursor-pointer"
              onMouseEnter={() => onSelectDay(point)}
              onClick={() => onSelectDay(point)}
            >
              <rect
                x={index * slotWidth}
                y={0}
                width={slotWidth}
                height={chartHeight}
                className={isSelected ? 'fill-[#FAF8F4]' : 'fill-transparent'}
              />
              {viewsHeight > 0 && (
                <rect
                  x={x}
                  y={padTop + plotHeight - viewsHeight}
                  width={barWidth}
                  height={viewsHeight}
                  rx={Math.min(3, barWidth / 2)}
                  className={isSelected ? 'fill-[#D8CFC2]' : 'fill-[#E5DFD5]'}
                />
              )}
              {uniqueHeight > 0 && (
                <rect
                  x={x}
                  y={padTop + plotHeight - uniqueHeight}
                  width={barWidth}
                  height={uniqueHeight}
                  rx={Math.min(3, barWidth / 2)}
                  className={isSelected ? 'fill-[#B86005]' : 'fill-[#E37A09]'}
                />
              )}
              {viewsHeight === 0 && (
                <rect
                  x={x}
                  y={padTop + plotHeight - 2}
                  width={barWidth}
                  height={2}
                  rx="1"
                  className="fill-[#EFECE6]"
                />
              )}
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-between text-[11px] font-mono text-[#7A7269]">
        {daily.map((point, idx) => {
          const show = idx === 0 || idx === daily.length - 1 || idx % labelStep === 0;
          if (!show) return null;
          return <span key={point.day}>{formatDayShort(point.day)}</span>;
        })}
      </div>
    </div>
  );
}

export function AnalyticsTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { isOwner, fetchAnalytics, resetAnalytics } = useSiteContent();
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [selectedDay, setSelectedDay] = useState<AnalyticsDayPoint | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    onFooterActionChange({
      label: 'Сохранить',
      disabled: true,
      hint: 'Статистика посещений и переходов в соцсети обновляется автоматически (боты и визиты админов не учитываются).',
    });
  }, [onFooterActionChange]);

  const loadAnalytics = useCallback(
    async (periodDays: number) => {
      setLoading(true);
      try {
        const next = await fetchAnalytics(periodDays);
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
    void loadAnalytics(days);
  }, [days, loadAnalytics]);

  const handleReset = async () => {
    setResetting(true);
    try {
      const next = await resetAnalytics();
      setData(next);
      setDays(30);
      setSelectedDay(next.daily[next.daily.length - 1] ?? null);
      onStatus('success', 'Статистика посещений и переходов сброшена.');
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

  return (
    <div className="space-y-5" data-testid="admin-analytics-tab">
      {/* Header + controls */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5">
          <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-[#E37A09]" />
          <div>
            <h3 className="text-sm font-bold text-[#1A1714]">Посещаемость сайта</h3>
            <p className="text-xs text-[#5C554D]">
              Хранится в вашей базе SQLite (время по Перми, UTC+5). IP-адреса не сохраняются.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#D8D0C5] bg-white p-0.5">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setDays(opt.days)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  days === opt.days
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
            onClick={() => void loadAnalytics(days)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-medium text-[#5C554D] hover:bg-[#F3EFE8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Обновить
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="rounded-xl border border-[#E5DFD5] bg-white p-8 text-center text-sm text-[#7A7269]">
          Загрузка статистики…
        </div>
      ) : data ? (
        <>
          {/* KPI summary cards */}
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

          {/* Daily chart card */}
          <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
            <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h4 className="text-sm font-bold text-[#1A1714]">
                  Динамика за последние {data.daysWindow} дней
                </h4>
                {selectedDay && (
                  <p className="mt-0.5 text-xs text-[#5C554D]">
                    <span className="font-semibold text-[#1A1714]">
                      {formatDayFull(selectedDay.day)}
                    </span>
                    : {formatNum(selectedDay.uniqueVisitors)} уник.,{' '}
                    {formatNum(selectedDay.views)} просм.,{' '}
                    {formatNum(selectedDay.socialClicks)} перех. в соцсети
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

            <DailyVisitsChart
              daily={data.daily}
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
            />
          </div>

          {/* Social clicks breakdown */}
          <div
            data-testid="analytics-social-clicks"
            className="rounded-xl border border-[#E5DFD5] bg-white p-5"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                  <ArrowUpRight className="h-4 w-4 text-[#E37A09]" />
                  Переходы в соцсети ({data.daysWindow} дн.)
                </h4>
                <p className="mt-0.5 text-xs text-[#5C554D]">
                  Клики по ссылкам соцсетей в шапке, подвале и окне политики
                </p>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 sm:text-right">
                <div>
                  <span
                    data-testid="analytics-social-total"
                    className="font-display text-xl font-bold tabular-nums text-[#1A1714]"
                  >
                    {formatNum(data.socialClicks.totalWindow)}
                  </span>
                  <span className="ml-1.5 text-xs text-[#5C554D]">за {data.daysWindow} дн.</span>
                </div>
                <span className="text-xs text-[#7A7269]">
                  сегодня: <strong className="font-mono text-[#1A1714]">{formatNum(data.socialClicks.today)}</strong>
                  {' · '}
                  всего: <strong className="font-mono text-[#1A1714]">{formatNum(data.socialClicks.allTime)}</strong>
                </span>
              </div>
            </div>

            {data.socialClicks.totalWindow === 0 ? (
              <p className="mt-3 text-xs text-[#7A7269]">
                Пока нет переходов в соцсети за выбранный период.
              </p>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#EFECE6] pb-3 text-[11px] text-[#5C554D]">
                  <span>
                    Из шапки:{' '}
                    <strong className="font-mono text-[#1A1714]">
                      {formatNum(data.socialClicks.byPlacement.header)}
                    </strong>
                  </span>
                  <span>
                    Из подвала:{' '}
                    <strong className="font-mono text-[#1A1714]">
                      {formatNum(data.socialClicks.byPlacement.footer)}
                    </strong>
                  </span>
                  {data.socialClicks.byPlacement.other > 0 && (
                    <span>
                      Другие места:{' '}
                      <strong className="font-mono text-[#1A1714]">
                        {formatNum(data.socialClicks.byPlacement.other)}
                      </strong>
                    </span>
                  )}
                </div>

                <div className="mt-3.5 space-y-3">
                  {data.socialClicks.items.map((item) => {
                    const pct =
                      data.socialClicks.totalWindow > 0
                        ? Math.round((item.clicks / data.socialClicks.totalWindow) * 100)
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
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="truncate font-medium text-[#1A1714]">{item.name}</span>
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
              </>
            )}
          </div>

          {/* Devices + Referrers breakdown */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Devices */}
            <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
              <h4 className="text-sm font-bold text-[#1A1714]">Устройства ({data.daysWindow} дн.)</h4>
              {totalDeviceViews === 0 ? (
                <p className="mt-3 text-xs text-[#7A7269]">Пока нет данных за выбранный период.</p>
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

            {/* Sources */}
            <div className="rounded-xl border border-[#E5DFD5] bg-white p-5">
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1714]">
                <Globe className="h-4 w-4 text-[#E37A09]" />
                Откуда переходили ({data.daysWindow} дн.)
              </h4>
              {data.topSources.length === 0 ? (
                <p className="mt-3 text-xs text-[#7A7269]">Пока нет данных за выбранный период.</p>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {data.topSources.map((item) => {
                    const pct =
                      totalSourceViews > 0 ? Math.round((item.views / totalSourceViews) * 100) : 0;
                    return (
                      <div key={item.source} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-[#1A1714]">{item.source}</span>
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

          {/* Owner-only reset */}
          {isOwner && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-4 sm:flex-row sm:items-center">
              <div className="text-xs text-[#5C554D]">
                <p className="font-semibold text-[#1A1714]">Сброс счётчика (только владелец)</p>
                <p className="mt-0.5">
                  Удобно очистить тестовые заходы перед открытием сайта. Действие запишется в журнал.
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
