import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { getStoredUtmParams, submitIntakeApplicationApi } from '../../services/publicApi';
import type { ApplicationPartnerMode } from '../../data/cmsSchema';
import { DecoDivider } from '../common/DecoDivider';
import { Reveal } from '../common/Reveal';

const PrivacyPolicyModal = lazy(() =>
  import('../common/PrivacyPolicyModal').then((mod) => ({ default: mod.PrivacyPolicyModal })),
);

const UNDECIDED_DIRECTION = 'Пока не решил(а) — помогите выбрать';

interface SignupSectionProps {
  preselectedDirection?: { name: string; token: number } | null;
}

export function SignupSection({ preselectedDirection }: SignupSectionProps) {
  const { content } = useSiteContent();
  const { siteConfig, directions } = content;

  const visibleDirections = useMemo(
    () => directions.filter((d) => d.isVisible !== false),
    [directions],
  );

  const directionOptions = useMemo(
    () => [...visibleDirections.map((d) => d.name), UNDECIDED_DIRECTION],
    [visibleDirections],
  );

  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [selectedDirections, setSelectedDirections] = useState<string[]>(() => [
    visibleDirections[0]?.name ?? UNDECIDED_DIRECTION,
  ]);
  const [partnerMode, setPartnerMode] = useState<ApplicationPartnerMode>('solo');
  const [comment, setComment] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [website, setWebsite] = useState(''); // Anti-spam honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedName, setSubmittedName] = useState<string | null>(null);
  const [submittedDirections, setSubmittedDirections] = useState<string[]>([]);

  useEffect(() => {
    setSelectedDirections((prev) => {
      const valid = prev.filter((item) => directionOptions.includes(item));
      if (valid.length === prev.length) return prev;
      return valid.length > 0 ? valid : [directionOptions[0] ?? UNDECIDED_DIRECTION];
    });
  }, [directionOptions]);

  // Apply preselected direction when user clicks "Записаться" on a direction card
  useEffect(() => {
    if (!preselectedDirection) return;
    if (!directionOptions.includes(preselectedDirection.name)) return;
    setSelectedDirections([preselectedDirection.name]);
    setSubmittedName(null);
    setError(null);
  }, [preselectedDirection, directionOptions]);

  const toggleDirection = (option: string) => {
    setSelectedDirections((prev) => {
      if (option === UNDECIDED_DIRECTION) {
        return prev.includes(UNDECIDED_DIRECTION) ? [] : [UNDECIDED_DIRECTION];
      }
      const withoutUndecided = prev.filter((item) => item !== UNDECIDED_DIRECTION);
      if (withoutUndecided.includes(option)) {
        return withoutUndecided.filter((item) => item !== option);
      }
      const nextSet = new Set([...withoutUndecided, option]);
      return directionOptions.filter((item) => nextSet.has(item));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedContact = contact.trim();
    if (trimmedName.length < 2) {
      setError('Пожалуйста, укажите ваше имя (минимум 2 символа).');
      return;
    }
    if (trimmedContact.replace(/[\s()\-+.,]/g, '').length < 3) {
      setError('Укажите Telegram (@ник) или ссылку на VK, чтобы мы могли ответить.');
      return;
    }
    if (selectedDirections.length === 0) {
      setError('Пожалуйста, выберите хотя бы одно направление или вариант «Пока не решил(а)».');
      return;
    }
    if (!consentAccepted) {
      setError('Пожалуйста, подтвердите согласие на обработку персональных данных.');
      return;
    }

    const joinedDirections = selectedDirections.join(', ');

    setSubmitting(true);
    try {
      const utm = getStoredUtmParams();
      await submitIntakeApplicationApi({
        name: trimmedName,
        contact: trimmedContact,
        direction: joinedDirections,
        partnerMode,
        comment: comment.trim(),
        consentAccepted: true,
        website,
        utmSource: utm.utmSource,
        utmMedium: utm.utmMedium,
        utmCampaign: utm.utmCampaign,
      });
      setSubmittedName(trimmedName);
      setSubmittedDirections(selectedDirections);
      setName('');
      setContact('');
      setComment('');
      setPartnerMode('solo');
      setConsentAccepted(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось отправить заявку. Попробуйте ещё раз или напишите нам в соцсетях.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="signup"
      data-testid="signup-section"
      className="border-t border-[#DFD3C1] bg-[#F5EFE4] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start lg:gap-12">
            {/* Left column: editorial context & upcoming start dates */}
            <div className="lg:col-span-5">
              <p className="text-sm font-medium text-[#A65206]">
                Новый набор · {siteConfig.entryPhrase}
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#231B15] [text-wrap:balance] sm:text-4xl">
                Записаться на новый набор
              </h2>
              <DecoDivider className="mt-4 max-w-[180px]" />
              <p className="mt-4 text-sm leading-relaxed text-[#52463B] sm:text-[15px]">
                {siteConfig.signupDescription}
              </p>

              {visibleDirections.length > 0 && (
                <dl className="mt-8 divide-y divide-[#DFD3C1] border-y border-[#DFD3C1]">
                  {visibleDirections.map((item) => {
                    const hasDate = Boolean(item.startDate.trim());
                    return (
                      <div
                        key={item.id}
                        className="flex items-baseline justify-between gap-4 py-3.5 text-sm"
                      >
                        <dt className="font-semibold text-[#231B15]">{item.name}</dt>
                        <dd
                          className={`shrink-0 text-right ${
                            hasDate ? 'font-semibold text-[#A65206]' : 'text-[#6E6053]'
                          }`}
                        >
                          {hasDate ? `Старт — ${item.startDate.trim()}` : 'Дата не назначена'}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              )}

              <p className="mt-5 text-xs leading-relaxed text-[#6E6053]">
                {siteConfig.partnerPhrase}. Опыт в танцах не нужен — начинаем с базового шага.
              </p>
            </div>

            {/* Right column: clean application form */}
            <div className="rounded-2xl border border-[#DFD3C1] bg-[#FBF7F0] p-6 shadow-[0_12px_32px_rgba(35,27,21,0.06)] sm:p-8 lg:col-span-7">
              {submittedName ? (
                <div
                  data-testid="signup-success"
                  role="status"
                  className="flex flex-col items-start py-4"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAF6EC] text-[#1D6F37]">
                    <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-bold text-[#231B15]">
                    Заявка отправлена, {submittedName}!
                  </h3>
                  <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[#52463B] sm:text-[15px]">
                    {submittedDirections.length > 1
                      ? `Мы получили вашу заявку на направления: ${submittedDirections.join(', ')}. `
                      : `Мы получили вашу заявку на направление «${submittedDirections[0] ?? ''}». `}
                    Организаторы клуба свяжутся с вами по указанному контакту, подскажут дату первого
                    занятия и что взять с собой.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmittedName(null)}
                    className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg border border-[#D4C7B4] bg-white px-5 py-2.5 text-sm font-semibold text-[#231B15] transition-colors duration-150 hover:border-[#231B15] hover:bg-[#F3EBD9]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85A06]"
                  >
                    Отправить ещё одну заявку
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  data-testid="signup-form"
                  noValidate
                  className="space-y-5"
                >
                  {/* Invisible anti-spam honeypot */}
                  <div aria-hidden="true" className="hidden">
                    <label htmlFor="signup-website">Website</label>
                    <input
                      id="signup-website"
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="signup-name"
                        className="mb-1.5 block text-xs font-semibold text-[#52463B]"
                      >
                        Ваше имя <span className="text-[#B85A06]">*</span>
                      </label>
                      <input
                        id="signup-name"
                        type="text"
                        required
                        autoComplete="name"
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Например, Алексей"
                        className="min-h-11 w-full rounded-lg border border-[#D4C7B4] bg-white px-3.5 py-2.5 text-sm text-[#231B15] transition-colors placeholder:text-[#9A8E80] focus:border-[#B85A06] focus:outline-none focus:ring-2 focus:ring-[#B85A06]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="signup-contact"
                        className="mb-1.5 block text-xs font-semibold text-[#52463B]"
                      >
                        Telegram или VK <span className="text-[#B85A06]">*</span>
                      </label>
                      <input
                        id="signup-contact"
                        type="text"
                        required
                        autoComplete="username"
                        maxLength={120}
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="@username или ссылка на VK"
                        className="min-h-11 w-full rounded-lg border border-[#D4C7B4] bg-white px-3.5 py-2.5 text-sm text-[#231B15] transition-colors placeholder:text-[#9A8E80] focus:border-[#B85A06] focus:outline-none focus:ring-2 focus:ring-[#B85A06]/20"
                      />
                    </div>
                  </div>

                  <fieldset>
                    <legend className="mb-2 block text-xs font-semibold text-[#52463B]">
                      Интересующие направления (можно выбрать несколько)
                    </legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {directionOptions.map((option) => {
                        const active = selectedDirections.includes(option);
                        return (
                          <button
                            key={option}
                            type="button"
                            role="checkbox"
                            aria-checked={active}
                            onClick={() => toggleDirection(option)}
                            className={`flex min-h-11 items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85A06] ${
                              active
                                ? 'border-[#B85A06] bg-[#FFF4E6] font-semibold text-[#231B15]'
                                : 'border-[#D4C7B4] bg-white text-[#52463B] hover:border-[#A89A87] hover:text-[#231B15]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                                active
                                  ? 'border-[#B85A06] bg-[#B85A06] text-white'
                                  : 'border-[#C8BBA7] bg-white'
                              }`}
                            >
                              {active && <Check className="h-3 w-3 stroke-[3]" />}
                            </span>
                            <span>{option}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <fieldset>
                    <legend className="mb-2 block text-xs font-semibold text-[#52463B]">
                      Как планируете прийти
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={partnerMode === 'solo'}
                        onClick={() => setPartnerMode('solo')}
                        className={`min-h-11 rounded-lg border px-3.5 py-2 text-center text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85A06] ${
                          partnerMode === 'solo'
                            ? 'border-[#B85A06] bg-[#FFF4E6] font-semibold text-[#231B15]'
                            : 'border-[#D4C7B4] bg-white text-[#52463B] hover:border-[#A89A87] hover:text-[#231B15]'
                        }`}
                      >
                        Один / одна
                      </button>
                      <button
                        type="button"
                        aria-pressed={partnerMode === 'pair'}
                        onClick={() => setPartnerMode('pair')}
                        className={`min-h-11 rounded-lg border px-3.5 py-2 text-center text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85A06] ${
                          partnerMode === 'pair'
                            ? 'border-[#B85A06] bg-[#FFF4E6] font-semibold text-[#231B15]'
                            : 'border-[#D4C7B4] bg-white text-[#52463B] hover:border-[#A89A87] hover:text-[#231B15]'
                        }`}
                      >
                        С парой
                      </button>
                    </div>
                  </fieldset>

                  <div>
                    <label
                      htmlFor="signup-comment"
                      className="mb-1.5 block text-xs font-semibold text-[#52463B]"
                    >
                      Комментарий или вопрос (необязательно)
                    </label>
                    <textarea
                      id="signup-comment"
                      rows={3}
                      maxLength={600}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Пожелания или любой вопрос о занятиях"
                      className="w-full rounded-lg border border-[#D4C7B4] bg-white px-3.5 py-2.5 text-sm text-[#231B15] transition-colors placeholder:text-[#9A8E80] focus:border-[#B85A06] focus:outline-none focus:ring-2 focus:ring-[#B85A06]/20"
                    />
                  </div>

                  <div>
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#52463B]">
                      <input
                        type="checkbox"
                        checked={consentAccepted}
                        onChange={(e) => setConsentAccepted(e.target.checked)}
                        data-testid="signup-consent-checkbox"
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#C8BBA7] accent-[#B85A06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85A06]"
                      />
                      <span>
                        Я соглашаюсь на обработку персональных данных в соответствии с{' '}
                        <button
                          type="button"
                          onClick={() => setPolicyOpen(true)}
                          data-testid="signup-privacy-link"
                          className="font-semibold text-[#A65206] underline decoration-[#A65206]/45 underline-offset-2 transition-colors hover:text-[#231B15]"
                        >
                          Политикой конфиденциальности
                        </button>{' '}
                        (152-ФЗ).
                      </span>
                    </label>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-[#F5C2C0] bg-[#FEF3F2] px-3.5 py-2.5 text-xs font-medium text-[#B42318]"
                    >
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="submit"
                      disabled={submitting}
                      data-testid="signup-submit-btn"
                      className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#B85A06] px-6 py-3 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#9E4C05] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85A06] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Отправляем…</span>
                        </>
                      ) : (
                        <>
                          <span>Отправить заявку</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>

                    <p className="text-xs leading-snug text-[#76685B]">
                      Ответим лично — без спама и автоматических рассылок.
                    </p>
                  </div>
                </form>
              )}
            </div>
          </div>
        </Reveal>
      </div>

      {policyOpen && (
        <Suspense fallback={null}>
          <PrivacyPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
        </Suspense>
      )}
    </section>
  );
}
