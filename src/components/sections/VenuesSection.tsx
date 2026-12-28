import { ArrowUpRight, MapPin } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { recordEngagementApi } from '../../services/publicApi';
import { DecoDivider } from '../common/DecoDivider';
import { Reveal } from '../common/Reveal';

export function VenuesSection() {
  const { content, isAdmin } = useSiteContent();
  const { siteConfig, venues } = content;

  return (
    <section
      id="venues"
      className="border-b border-[#DFD3C1] bg-[#F5EFE4] py-12 sm:py-16 md:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end lg:gap-6">
            <div className="lg:col-span-7">
              <p className="text-sm font-medium text-[#A65206]">
                {siteConfig.city} · Уютные залы по вечерам
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#231B15] sm:text-4xl">
                Где мы встречаемся
              </h2>
              <DecoDivider className="mt-4 max-w-[180px]" />
            </div>

            <div className="lg:col-span-5">
              <p className="text-sm leading-relaxed text-[#52463B] sm:text-[15px]">
                {siteConfig.venuesDescription}
              </p>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-y-3 md:mt-10 md:grid-cols-3 md:gap-x-6 md:gap-y-0">
            {venues.map((venue) => {
              const mapUrl = (venue.mapUrl ?? '').trim();
              return (
                <article
                  key={venue.id}
                  data-testid={`venue-card-${venue.id}`}
                  className="grid grid-rows-[auto_1fr] overflow-hidden rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] transition-all duration-200 ease-out hover:-translate-y-1 hover:border-[#C5A783] hover:shadow-[0_14px_32px_rgba(35,27,21,0.08)] md:row-span-2 md:grid-rows-subgrid"
                >
                  <div className="px-4 pb-3 pt-3.5 md:px-6 md:pb-5 md:pt-6">
                    <p className="text-xs font-semibold text-[#A65206] md:text-sm">
                      {venue.days}
                    </p>

                    <h3 className="mt-1 font-display text-lg font-bold leading-snug tracking-tight text-[#231B15] md:mt-2.5 md:text-2xl">
                      {venue.address}
                    </h3>

                    {venue.studio && (
                      <p className="mt-0.5 text-xs font-medium text-[#5F5347] md:mt-1 md:text-sm">
                        {venue.studio}
                      </p>
                    )}
                  </div>

                  <div
                    data-testid="venue-description"
                    className="flex flex-col justify-between gap-2 border-t border-[#DFD3C1] bg-[#F3EBD9]/70 px-4 py-3 text-xs leading-relaxed text-[#52463B] md:gap-3 md:px-6 md:py-4 md:text-sm"
                  >
                    <p>{venue.scheduleSummary}</p>
                    {mapUrl && (
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="venue-map-link"
                        onClick={() => {
                          if (!isAdmin) recordEngagementApi('action', 'venue_map');
                        }}
                        onAuxClick={(event) => {
                          if (event.button === 1 && !isAdmin) {
                            recordEngagementApi('action', 'venue_map');
                          }
                        }}
                        className="group/link inline-flex min-h-8 w-fit items-center gap-1.5 text-xs font-semibold text-[#A65206] transition-colors duration-150 hover:text-[#231B15] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97214] md:min-h-0 md:text-sm"
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4" aria-hidden="true" />
                        <span>Открыть на карте</span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </a>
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
