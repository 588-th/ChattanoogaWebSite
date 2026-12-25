import { useMemo, useState } from 'react';
import { SCHEDULE_HOURS, type DayKey } from '../../data/clubData';
import { buildScheduleGrid, type ScheduleSlotRecord, type ValidHour } from '../../data/cmsSchema';
import { useSiteContent } from '../../context/SiteContentContext';
import { DecoDivider } from '../common/DecoDivider';
import { Reveal } from '../common/Reveal';

function formatSlotTimeRange(slot: ScheduleSlotRecord): string {
  if (slot.timeRange.trim()) return slot.timeRange.trim();
  const hourIndex = SCHEDULE_HOURS.findIndex((h) => h.hour === slot.hour);
  if (hourIndex < 0) return slot.hour;
  const startLabel = slot.hour;
  const span = Math.max(1, Math.round(slot.rowSpan || 1));
  const endHour = Number(startLabel.split(':')[0]) + span;
  const paddedEnd = String(endHour).padStart(2, '0');
  return `${startLabel}–${paddedEnd}:00`;
}

export function ScheduleSection() {
  const { content } = useSiteContent();
  const { siteConfig, scheduleSlots } = content;
  const { grid, days } = useMemo(() => buildScheduleGrid(scheduleSlots), [scheduleSlots]);
  const [selectedDay, setSelectedDay] = useState<'all' | DayKey>('all');

  const activeDays = useMemo(() => days.filter((d) => !d.noClasses), [days]);
  const offDays = useMemo(() => days.filter((d) => d.noClasses), [days]);

  const slotsByDay = useMemo(() => {
    const hourOrder = new Map<string, number>(SCHEDULE_HOURS.map((h, idx) => [h.hour, idx]));
    const grouped = new Map<DayKey, ScheduleSlotRecord[]>();
    for (const day of days) {
      grouped.set(day.key, []);
    }
    for (const slot of scheduleSlots) {
      const list = grouped.get(slot.day);
      if (list) list.push(slot);
    }
    for (const list of grouped.values()) {
      list.sort(
        (a, b) =>
          (hourOrder.get(a.hour) ?? 99) - (hourOrder.get(b.hour) ?? 99) ||
          a.hour.localeCompare(b.hour),
      );
    }
    return grouped;
  }, [days, scheduleSlots]);

  const effectiveSelectedDay: 'all' | DayKey =
    selectedDay === 'all' || activeDays.some((d) => d.key === selectedDay) ? selectedDay : 'all';

  const visibleMobileDays =
    effectiveSelectedDay === 'all'
      ? activeDays
      : activeDays.filter((d) => d.key === effectiveSelectedDay);

  return (
    <section id="schedule" className="border-b border-[#DFD3C1] bg-[#EDE4D4]/65 py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-medium text-[#A65206]">{siteConfig.scheduleEyebrow}</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#231B15] sm:text-4xl">
                Когда мы собираемся
              </h2>
              <DecoDivider className="mt-4 max-w-[180px]" />
            </div>

            <p className="max-w-md text-sm leading-relaxed text-[#52463B] sm:text-[15px] lg:text-right">
              {siteConfig.scheduleDescription}
            </p>
          </div>

        {/* Mobile & tablet responsive day-by-day layout (no horizontal scrolling) */}
        <div className="mt-7 lg:hidden" data-testid="schedule-mobile">
          {activeDays.length > 1 && (
            <div
              role="tablist"
              aria-label="Фильтр расписания по дням недели"
              className="flex flex-wrap gap-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveSelectedDay === 'all'}
                onClick={() => setSelectedDay('all')}
                className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  effectiveSelectedDay === 'all'
                    ? 'bg-[#201813] text-[#FAF4E8]'
                    : 'border border-[#DFD3C1] bg-[#FBF7F0] text-[#52463B] hover:border-[#B55A07]'
                }`}
              >
                Вся неделя
              </button>
              {activeDays.map((day) => {
                const isSelected = effectiveSelectedDay === day.key;
                return (
                  <button
                    key={day.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedDay(day.key)}
                    className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#B85A06] text-white'
                        : 'border border-[#DFD3C1] bg-[#FBF7F0] text-[#231B15] hover:border-[#B55A07]'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-4 space-y-3.5">
            {visibleMobileDays.map((day) => {
              const daySlots = slotsByDay.get(day.key) ?? [];
              return (
                <div
                  key={day.key}
                  className="overflow-hidden rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0]"
                >
                  <div className="flex items-center justify-between border-b border-[#DFD3C1] bg-[#EDE4D4]/85 px-4 py-2.5">
                    <h3 className="text-sm font-bold text-[#231B15]">{day.full}</h3>
                    <span className="text-xs font-medium text-[#76685B]">{day.short}</span>
                  </div>

                  <div className="divide-y divide-[#E7DDD0]">
                    {daySlots.map((slot) => (
                      <div
                        key={slot.id}
                        className={`flex flex-col gap-1 px-4 py-3.5 sm:flex-row sm:items-baseline sm:gap-4 ${
                          slot.isParty ? 'bg-[#FCEBD3]/80' : 'bg-[#FBF7F0]'
                        }`}
                      >
                        <div className="shrink-0 text-xs font-semibold tabular-nums text-[#A65206] sm:w-28">
                          {formatSlotTimeRange(slot)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span
                              className={
                                slot.isParty
                                  ? 'text-base font-bold text-[#231B15]'
                                  : 'text-sm font-bold text-[#231B15]'
                              }
                            >
                              {slot.title}
                            </span>
                            {slot.level && (
                              <span className="text-xs font-semibold text-[#A65206]">
                                {slot.level}
                              </span>
                            )}
                          </div>
                          {slot.teacher && (
                            <div className="mt-0.5 text-xs text-[#5F5347]">{slot.teacher}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {effectiveSelectedDay === 'all' && offDays.length > 0 && (
            <p className="mt-4 text-xs text-[#6B5D50]">
              Выходные дни (без регулярных занятий):{' '}
              <span className="font-medium text-[#231B15]">
                {offDays.map((d) => d.full.toLowerCase()).join(', ')}
              </span>
              .
            </p>
          )}
        </div>

        {/* Desktop full weekly grid */}
        <div className="mt-8 hidden overflow-x-auto rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] lg:block">
          <table
            data-testid="schedule-table"
            className="w-full min-w-[840px] border-collapse text-left"
          >
            <thead>
              <tr className="border-b border-[#DFD3C1] bg-[#EDE4D4]">
                <th
                  scope="col"
                  className="w-28 border-r border-[#DFD3C1] px-4 py-4 text-center text-xs font-semibold text-[#5F5347]"
                >
                  Время
                </th>
                {days.map((day) => (
                  <th
                    key={day.key}
                    scope="col"
                    className="border-r border-[#DFD3C1] px-3 py-4 text-center last:border-r-0"
                  >
                    <div
                      className={`text-sm font-bold ${
                        day.noClasses ? 'text-[#8C7D6E]' : 'text-[#231B15]'
                      }`}
                    >
                      {day.short}
                    </div>
                    <div className="mt-0.5 text-[11px] font-normal text-[#76685B]">
                      {day.noClasses ? 'выходной' : day.full}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#DFD3C1]">
              {SCHEDULE_HOURS.map((slot) => {
                const hour = slot.hour as ValidHour;
                return (
                  <tr key={hour}>
                    <th
                      scope="row"
                      className="whitespace-nowrap border-r border-[#DFD3C1] bg-[#F5EFE4] px-4 py-4 text-center align-middle text-xs font-semibold tabular-nums text-[#5F5347]"
                    >
                      {slot.rangeLabel}
                    </th>

                    {days.map((day) => {
                      const cell = grid[hour]?.[day.key];

                      if (cell === 'spanned') {
                        return null;
                      }

                      if (!cell) {
                        return (
                          <td
                            key={day.key}
                            className="border-r border-[#DFD3C1] px-3 py-4 text-center align-middle text-sm text-[#C4B7A5] last:border-r-0"
                          >
                            —
                          </td>
                        );
                      }

                      if (cell.isParty) {
                        return (
                          <td
                            key={day.key}
                            rowSpan={cell.rowSpan}
                            className="border-r border-[#DFD3C1] bg-[#FCEBD3] px-3.5 py-4 text-center align-middle last:border-r-0"
                          >
                            {cell.timeRange && (
                              <div className="text-xs font-semibold tabular-nums text-[#A65206]">
                                {cell.timeRange}
                              </div>
                            )}
                            <div className="mt-1.5 font-display text-lg font-bold text-[#231B15]">
                              {cell.title}
                            </div>
                            <div className="mt-1 text-xs font-medium leading-snug text-[#5F5347]">
                              {cell.level}
                            </div>
                          </td>
                        );
                      }

                      return (
                        <td
                          key={day.key}
                          rowSpan={cell.rowSpan}
                          className="border-r border-[#DFD3C1] bg-[#FBF7F0] px-3.5 py-3.5 align-top last:border-r-0"
                        >
                          <div className="text-sm font-bold text-[#231B15]">{cell.title}</div>
                          <div className="mt-0.5 text-xs font-semibold text-[#A65206]">
                            {cell.level}
                          </div>
                          {cell.teacher && (
                            <div className="mt-1.5 text-xs text-[#5F5347]">{cell.teacher}</div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </Reveal>
      </div>
    </section>
  );
}
