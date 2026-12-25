import { useSiteContent } from '../../context/SiteContentContext';

export function DirectionsSection() {
  const { content } = useSiteContent();
  const { siteConfig, directions } = content;
  const visibleDirections = directions.filter((direction) => direction.isVisible !== false);

  return (
    <section id="intake" className="border-b border-[#DFD3C1] bg-[#F5EFE4] py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-sm font-medium text-[#A65206]">
              Три свинговых танца · {siteConfig.entryPhrase}
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#231B15] sm:text-4xl">
              Что мы танцуем и кто помогает освоиться
            </h2>
          </div>

          <div className="lg:col-span-5">
            <p className="text-sm leading-relaxed text-[#52463B] sm:text-[15px]">
              {siteConfig.intakeDescription}
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-y-6 lg:grid-cols-3 lg:gap-x-7 lg:gap-y-0">
          {visibleDirections.map((direction) => (
            <article
              key={direction.id}
              data-testid={`direction-card-${direction.id}`}
              className="grid grid-rows-[1fr_auto] overflow-hidden rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] lg:row-span-2 lg:grid-rows-subgrid"
            >
              <div className="p-6 sm:p-7">
                <div>
                  {direction.startDate.trim() ? (
                    <p className="text-sm font-semibold text-[#A65206]">
                      Ближайший старт — {direction.startDate.trim()}
                    </p>
                  ) : (
                    <p className="text-sm font-medium text-[#76685B]">Дата старта не назначена</p>
                  )}

                  <h3 className="mt-3 font-display text-2xl font-bold text-[#231B15] sm:text-[1.75rem]">
                    {direction.name}
                  </h3>

                  <p className="mt-3 text-[15px] leading-relaxed text-[#52463B]">
                    {direction.description}
                  </p>
                </div>
              </div>

              <div
                data-testid="teacher-block"
                className="flex flex-col border-t border-[#DFD3C1] bg-[#F3EBD9]/70 p-6 sm:p-7"
              >
                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#DFD3C1] bg-[#E8DEC9]">
                  <img
                    src={direction.teacherPhoto}
                    alt={`${direction.teacherName} — ${direction.teacherRole}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className={`h-full w-full object-cover ${direction.teacherPhotoPosition || 'object-center'}`}
                  />
                </div>

                <div className="mt-5 flex flex-1 flex-col">
                  <p className="text-xs font-medium text-[#76685B]">
                    {direction.teacherRole}
                  </p>
                  <h4 className="mt-1 text-lg font-bold text-[#231B15]">
                    {direction.teacherName}
                  </h4>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#52463B]">
                    {direction.teacherBio}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
