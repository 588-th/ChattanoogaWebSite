import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { toggleFaqItem } from '../../data/clubData';
import { useSiteContent } from '../../context/SiteContentContext';
import { recordEngagementApi } from '../../services/publicApi';
import { DecoDivider } from '../common/DecoDivider';
import { Reveal } from '../common/Reveal';

export function FaqSection() {
  const { content, isAdmin } = useSiteContent();
  const { siteConfig, faqItems } = content;
  const visibleFaqItems = faqItems.filter((item) => item.isVisible !== false);
  const [openId, setOpenId] = useState<string | null>(visibleFaqItems[0]?.id ?? null);

  useEffect(() => {
    if (openId && !visibleFaqItems.some((item) => item.id === openId)) {
      setOpenId(visibleFaqItems[0]?.id ?? null);
    }
  }, [visibleFaqItems, openId]);

  return (
    <section id="faq" className="bg-[#EDE4D4]/70 py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-4">
              <p className="text-sm font-medium text-[#A65206]">
                Для тех, кто только присматривается
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#231B15] sm:text-4xl">
                Если вы идёте к нам впервые
              </h2>
              <DecoDivider className="mt-4 max-w-[160px]" />
              <p className="mt-4 text-sm leading-relaxed text-[#52463B] sm:text-[15px]">
                {siteConfig.faqDescription}
              </p>
            </div>

            <div
              data-testid="faq-list"
              className="divide-y divide-[#DFD3C1] overflow-hidden rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] shadow-[0_8px_24px_rgba(35,27,21,0.04)] lg:col-span-8"
            >
              {visibleFaqItems.map((item) => {
                const isOpen = openId === item.id;
                const panelId = `faq-panel-${item.id}`;
                const buttonId = `faq-trigger-${item.id}`;

                return (
                  <div
                    key={item.id}
                    className={`transition-colors duration-200 ${
                      isOpen ? 'bg-[#FDFBF6]' : 'bg-[#FBF7F0]'
                    }`}
                  >
                    <h3>
                      <button
                        id={buttonId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => {
                          if (!isOpen && !isAdmin) {
                            recordEngagementApi('action', 'faq_open');
                          }
                          setOpenId((prev) => toggleFaqItem(prev, item.id));
                        }}
                        className="flex min-h-14 w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors duration-150 hover:bg-[#F3EBD9]/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D97214]"
                      >
                        <span className="text-[15px] font-semibold leading-snug text-[#231B15] sm:text-base">
                          {item.question}
                        </span>

                        <span
                          aria-hidden="true"
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${
                            isOpen
                              ? 'rotate-180 bg-[#FCEBD3] text-[#A65206]'
                              : 'rotate-0 text-[#76685B]'
                          }`}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </span>
                      </button>
                    </h3>

                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      aria-hidden={!isOpen}
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="px-6 pb-5 pt-0 text-sm leading-relaxed text-[#52463B] sm:text-[15px]">
                          {item.answer}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
