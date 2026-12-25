import { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { DecoDivider } from '../common/DecoDivider';
import { Reveal } from '../common/Reveal';

interface DirectionsSectionProps {
  onSelectDirection?: (directionName: string) => void;
}

export function DirectionsSection({ onSelectDirection }: DirectionsSectionProps) {
  const { content } = useSiteContent();
  const { siteConfig, directions } = content;
  const visibleDirections = directions.filter((direction) => direction.isVisible !== false);
  const hiddenSections = new Set(siteConfig.hiddenSections ?? []);
  const showSignupAction = !hiddenSections.has('signup') && Boolean(onSelectDirection);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section id="intake" className="border-b border-[#DFD3C1] bg-[#F5EFE4] py-12 sm:py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end lg:gap-5">
            <div className="lg:col-span-7">
              <p className="text-sm font-medium text-[#A65206]">
                Три свинговых танца · {siteConfig.entryPhrase}
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#231B15] sm:text-4xl">
                Что мы танцуем и кто помогает освоиться
              </h2>
              <DecoDivider className="mt-3.5 max-w-[180px]" />
            </div>

            <div className="lg:col-span-5">
              <p className="text-sm leading-relaxed text-[#52463B] sm:text-[15px]">
                {siteConfig.intakeDescription}
              </p>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-y-4 lg:mt-8 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-0">
            {visibleDirections.map((direction) => {
              const hasStartDate = Boolean(direction.startDate.trim());
              const isExpanded = Boolean(expandedIds[direction.id]);
              const detailsId = `direction-details-${direction.id}`;

              return (
                <article
                  key={direction.id}
                  data-testid={`direction-card-${direction.id}`}
                  className="group grid grid-rows-[1fr_auto] overflow-hidden rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] transition-all duration-200 ease-out hover:-translate-y-1 hover:border-[#C5A783] hover:shadow-[0_14px_30px_rgba(35,27,21,0.08)] lg:row-span-2 lg:grid-rows-subgrid"
                >
                  <div className="p-4 lg:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        {hasStartDate ? (
                          <p className="flex items-center gap-2 text-xs font-semibold text-[#A65206]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rotate-45 bg-[#B85A06]"
                            />
                            <span>Ближайший старт — {direction.startDate.trim()}</span>
                          </p>
                        ) : (
                          <p className="text-xs font-medium text-[#76685B]">
                            Дата старта не назначена
                          </p>
                        )}

                        <h3 className="mt-1.5 font-display text-xl font-bold text-[#231B15] lg:mt-2 lg:text-2xl">
                          {direction.name}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleExpanded(direction.id)}
                        aria-expanded={isExpanded}
                        aria-controls={detailsId}
                        className="inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#DFD3C1] bg-[#F5EFE4] px-2.5 py-1.5 text-xs font-semibold text-[#52463B] transition-colors hover:border-[#B85A06] hover:text-[#231B15] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85A06] lg:hidden"
                      >
                        <span>{isExpanded ? 'Свернуть' : 'Подробнее'}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-200 ${
                            isExpanded ? 'rotate-180' : 'rotate-0'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    {/* Description: collapsed by default on mobile, always visible on desktop */}
                    <div
                      id={detailsId}
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out lg:grid-rows-[1fr] lg:opacity-100 ${
                        isExpanded
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="pt-2.5 text-sm leading-relaxed text-[#52463B]">
                          {direction.description}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div
                    data-testid="teacher-block"
                    className="flex flex-col border-t border-[#DFD3C1] bg-[#F3EBD9]/70 p-4 lg:p-5"
                  >
                    <div className="flex items-center gap-3 lg:gap-3.5">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#DFD3C1] bg-[#E8DEC9] lg:h-20 lg:w-20">
                        <img
                          src={direction.teacherPhoto}
                          alt={`${direction.teacherName} — ${direction.teacherRole}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          className={`h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.05] ${direction.teacherPhotoPosition || 'object-top'}`}
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#76685B]">
                          {direction.teacherRole}
                        </p>
                        <h4 className="mt-0.5 text-sm font-bold leading-snug text-[#231B15] lg:text-base">
                          {direction.teacherName}
                        </h4>
                      </div>
                    </div>

                    {/* Teacher bio: follows mobile expand toggle, always visible on desktop */}
                    <div
                      className={`grid flex-1 transition-[grid-template-rows,opacity] duration-200 ease-out lg:grid-rows-[1fr] lg:opacity-100 ${
                        isExpanded
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="pt-3 text-[13px] leading-relaxed text-[#52463B] lg:text-sm">
                          {direction.teacherBio}
                        </p>
                      </div>
                    </div>

                    {showSignupAction && (
                      <div className="mt-3 border-t border-[#DFD3C1]/85 pt-2.5 lg:mt-3.5 lg:pt-3">
                        <button
                          type="button"
                          onClick={() => onSelectDirection?.(direction.name)}
                          className="group/cta inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[#A65206] transition-colors duration-150 hover:text-[#231B15] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85A06] lg:text-sm"
                        >
                          <span>Записаться на {direction.name}</span>
                          <ArrowRight
                            className="h-4 w-4 transition-transform duration-150 group-hover/cta:translate-x-1"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
