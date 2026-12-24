import { SCHEDULE_HOURS } from '../data/clubData';
import { buildScheduleGrid, type ValidHour } from '../data/cmsSchema';
import { useSiteContent } from '../context/SiteContentContext';

export function ScheduleSection() {
  const { content } = useSiteContent();
  const { siteConfig, scheduleSlots } = content;
  const { grid, days } = buildScheduleGrid(scheduleSlots);

  return (
    <section id="schedule" className="border-b border-[#DFD3C1] bg-[#EDE4D4]/65 py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-[#A65206]">
            {siteConfig.scheduleEyebrow}
          </p>
          <h2 className="mt-2 font-display text-3xl font-normal tracking-tight text-[#231B15] sm:text-4xl">
            Когда мы собираемся
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#52463B] sm:text-[15px]">
            {siteConfig.scheduleDescription}
          </p>
        </div>

        <div className="mt-8 overflow-x-auto rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0]">
          <table
            data-testid="schedule-table"
            className="w-full min-w-[840px] border-collapse text-left"
          >
            <thead>
              <tr className="border-b border-[#DFD3C1] bg-[#EDE4D4]">
                <th
                  scope="col"
                  className="w-28 border-r border-[#DFD3C1] px-4 py-4 text-xs font-semibold text-[#5F5347]"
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
                      className="border-r border-[#DFD3C1] bg-[#F5EFE4] px-4 py-4 align-middle text-xs font-semibold tabular-nums text-[#5F5347] whitespace-nowrap"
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
                            <div className="mt-1.5 font-display text-lg font-normal text-[#231B15]">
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
                          <div className="text-sm font-bold text-[#231B15]">
                            {cell.title}
                          </div>
                          <div className="mt-0.5 text-xs font-semibold text-[#A65206]">
                            {cell.level}
                          </div>
                          {cell.teacher && (
                            <div className="mt-1.5 text-xs text-[#5F5347]">
                              {cell.teacher}
                            </div>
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
      </div>
    </section>
  );
}
