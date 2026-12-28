import { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { recordSocialClickApi } from '../../services/publicApi';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  const { content, isAdmin } = useSiteContent();
  const { siteConfig, socialLinks } = content;

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
      data-testid="privacy-policy-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110E]/75 p-4 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] text-[#231B15] shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#DFD3C1] bg-[#F5EFE4] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF4E6] text-[#B85A06]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="privacy-policy-title"
                className="font-display text-lg font-bold text-[#231B15] sm:text-xl"
              >
                Политика обработки персональных данных
              </h2>
              <p className="text-xs text-[#6E6053]">
                {siteConfig.name} · г. {siteConfig.city}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть политику конфиденциальности"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#D4C7B4] bg-white text-[#231B15] transition-colors hover:bg-[#F3EBD9]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-sm leading-relaxed text-[#43382F] sm:px-6 sm:py-6">
          <p>
            Настоящая политика разработана в соответствии с Федеральным законом от 27.07.2006
            № 152-ФЗ «О персональных данных» и описывает порядок обработки данных, которые вы
            добровольно передаёте через форму записи на сайте клуба{' '}
            <strong className="font-semibold text-[#231B15]">{siteConfig.name}</strong> (г.{' '}
            {siteConfig.city}).
          </p>

          <div>
            <h3 className="font-semibold text-[#231B15]">1. Какие данные мы собираем</h3>
            <p className="mt-1">
              Только те сведения, которые вы сами указываете в заявке на новый набор: имя, контакт
              для связи (ник в Telegram или ссылка на страницу ВКонтакте), выбранные танцевальные
              направления, формат участия (соло или с парой) и необязательный комментарий.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-[#231B15]">2. Цель обработки</h3>
            <p className="mt-1">
              Данные используются исключительно для обратной связи по вашей заявке: чтобы сообщить
              дату и место первого занятия, ответить на вопросы и сформировать учебную группу. Мы не
              делаем рекламных рассылок и не передаём ваши данные третьим лицам.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-[#231B15]">3. Хранение и защита</h3>
            <p className="mt-1">
              Заявки хранятся на сервере сайта в защищённой базе данных; доступ к ним имеют только
              авторизованные организаторы клуба. Статистика посещаемости сайта ведётся обезличенно и
              не позволяет установить личность посетителя.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-[#231B15]">4. Срок хранения и отзыв согласия</h3>
            <p className="mt-1">
              Данные хранятся до завершения набора или до момента вашего обращения об удалении. Вы
              вправе в любой момент уточнить свои данные или отозвать согласие и потребовать их
              удаления, написав организаторам клуба:
            </p>
            {socialLinks.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {socialLinks.map((social) => (
                  <a
                    key={social.id}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      if (!isAdmin) recordSocialClickApi(social.id, 'privacy');
                    }}
                    onAuxClick={(event) => {
                      if (event.button === 1 && !isAdmin) {
                        recordSocialClickApi(social.id, 'privacy');
                      }
                    }}
                    className="inline-flex items-center rounded-lg border border-[#D4C7B4] bg-white px-3 py-1.5 text-xs font-semibold text-[#231B15] transition-colors hover:border-[#B85A06] hover:text-[#B85A06]"
                  >
                    {social.name}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-[#DFD3C1] bg-[#F5EFE4] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#231B15] px-5 py-2 text-xs font-semibold text-[#FAF4E8] transition-colors hover:bg-[#3A2E25]"
          >
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
}
