import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Plus } from 'lucide-react';
import { SCHEDULE_HOURS, type DayKey } from '../../data/clubData';
import {
  buildScheduleGrid,
  generateSafeId,
  SITE_SECTIONS,
  slotDocId,
  type DirectionRecord,
  type ScheduleSlotRecord,
  type SiteConfigData,
  type SiteSectionKey,
  type ValidHour,
} from '../../data/cmsSchema';
import { useSiteContent } from '../../context/SiteContentContext';
import {
  ConfirmDeleteButton,
  fieldClass,
  labelClass,
  MediaUrlField,
  moveItemInList,
  ReorderButtons,
  SectionIntroEditor,
  VisibilityToggleButton,
  type AdminTabProps,
} from './AdminSharedControls';

const GENERAL_FIELDS: Array<keyof SiteConfigData> = [
  'name',
  'shortName',
  'city',
  'heroEyebrow',
  'heroDescription',
  'heroImage',
  'logo',
  'entryPhrase',
  'partnerPhrase',
  'footerDescription',
  'footerSocialPrompt',
  'announcementEnabled',
  'announcementText',
  'announcementLinkLabel',
  'announcementLinkUrl',
];

export function GeneralTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { content, updateSiteConfig } = useSiteContent();
  const [form, setForm] = useState<SiteConfigData>(content.siteConfig);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(content.siteConfig);
  }, [content.siteConfig]);

  const formHeroImages = useMemo(() => {
    const list = form.heroImages && form.heroImages.length > 0 ? form.heroImages : [form.heroImage];
    return list;
  }, [form.heroImage, form.heroImages]);

  const dirty = useMemo(() => {
    const server = content.siteConfig;
    const fieldsChanged = GENERAL_FIELDS.some((key) => form[key] !== server[key]);
    if (fieldsChanged) return true;
    const serverHero =
      server.heroImages && server.heroImages.length > 0 ? server.heroImages : [server.heroImage];
    if (formHeroImages.join('|') !== serverHero.join('|')) return true;
    const a = [...form.hiddenSections].sort().join(',');
    const b = [...server.hiddenSections].sort().join(',');
    return a !== b;
  }, [form, formHeroImages, content.siteConfig]);

  useEffect(() => {
    onFooterActionChange({
      formId: 'admin-general-form',
      label: 'Сохранить',
      saving,
      disabled: !dirty,
      dirty,
      hint: dirty
        ? 'Есть несохранённые изменения в основных настройках.'
        : 'Все основные настройки сохранены.',
    });
  }, [dirty, saving, onFooterActionChange]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanedHeroImages = formHeroImages.map((u) => u.trim()).filter(Boolean);
      const primaryHero = cleanedHeroImages[0] ?? form.heroImage;
      await updateSiteConfig({
        ...content.siteConfig,
        name: form.name,
        shortName: form.shortName,
        city: form.city,
        heroEyebrow: form.heroEyebrow,
        heroDescription: form.heroDescription,
        heroImage: primaryHero,
        heroImages: cleanedHeroImages.length > 0 ? cleanedHeroImages : [primaryHero],
        logo: form.logo,
        entryPhrase: form.entryPhrase,
        partnerPhrase: form.partnerPhrase,
        footerDescription: form.footerDescription,
        footerSocialPrompt: form.footerSocialPrompt,
        announcementEnabled: form.announcementEnabled,
        announcementText: form.announcementText,
        announcementLinkLabel: form.announcementLinkLabel,
        announcementLinkUrl: form.announcementLinkUrl,
        hiddenSections: form.hiddenSections,
      });
      onStatus('success', 'Основные настройки и видимость разделов сохранены.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось сохранить изменения.');
    } finally {
      setSaving(false);
    }
  };

  const set = <K extends keyof SiteConfigData>(key: K, val: SiteConfigData[K]) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const updateHeroImageAt = (index: number, nextUrl: string) => {
    setForm((prev) => {
      const current =
        prev.heroImages && prev.heroImages.length > 0 ? [...prev.heroImages] : [prev.heroImage];
      current[index] = nextUrl;
      return {
        ...prev,
        heroImage: current[0] ?? prev.heroImage,
        heroImages: current,
      };
    });
  };

  const addHeroImage = () => {
    setForm((prev) => {
      const current =
        prev.heroImages && prev.heroImages.length > 0 ? [...prev.heroImages] : [prev.heroImage];
      if (current.length >= 10) return prev;
      return {
        ...prev,
        heroImages: [...current, prev.heroImage],
      };
    });
  };

  const removeHeroImageAt = (index: number) => {
    setForm((prev) => {
      const current =
        prev.heroImages && prev.heroImages.length > 0 ? [...prev.heroImages] : [prev.heroImage];
      if (current.length <= 1) return prev;
      const next = current.filter((_, i) => i !== index);
      return {
        ...prev,
        heroImage: next[0] ?? prev.heroImage,
        heroImages: next,
      };
    });
  };

  const moveHeroImage = (index: number, delta: -1 | 1) => {
    setForm((prev) => {
      const current =
        prev.heroImages && prev.heroImages.length > 0 ? [...prev.heroImages] : [prev.heroImage];
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= current.length) return prev;
      const next = [...current];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return {
        ...prev,
        heroImage: next[0] ?? prev.heroImage,
        heroImages: next,
      };
    });
  };

  const toggleSection = (key: SiteSectionKey) => {
    setForm((prev) => {
      const isCurrentlyHidden = prev.hiddenSections.includes(key);
      const nextHidden = isCurrentlyHidden
        ? prev.hiddenSections.filter((item) => item !== key)
        : [...prev.hiddenSections, key];
      return { ...prev, hiddenSections: nextHidden };
    });
  };

  return (
    <form id="admin-general-form" onSubmit={handleSave} className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className={labelClass}>Полное название клуба</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            maxLength={120}
            className={fieldClass}
          />
        </div>
        <div>
          <label className={labelClass}>Короткое название (в шапке)</label>
          <input
            type="text"
            value={form.shortName}
            onChange={(e) => set('shortName', e.target.value)}
            maxLength={60}
            className={fieldClass}
          />
        </div>
        <div>
          <label className={labelClass}>Город</label>
          <input
            type="text"
            value={form.city}
            onChange={(e) => set('city', e.target.value)}
            maxLength={60}
            className={fieldClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Подзаголовок первого экрана</label>
          <input
            type="text"
            value={form.heroEyebrow}
            onChange={(e) => set('heroEyebrow', e.target.value)}
            maxLength={100}
            className={fieldClass}
          />
        </div>
        <div>
          <label className={labelClass}>Формулировка входа</label>
          <input
            type="text"
            value={form.entryPhrase}
            onChange={(e) => set('entryPhrase', e.target.value)}
            maxLength={140}
            className={fieldClass}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Главное описание на первом экране</label>
        <textarea
          rows={3}
          data-testid="general-hero-description"
          value={form.heroDescription}
          onChange={(e) => set('heroDescription', e.target.value)}
          maxLength={600}
          className={fieldClass}
        />
      </div>

      <div>
        <label className={labelClass}>Участие без пары (факт на первом экране)</label>
        <input
          type="text"
          value={form.partnerPhrase}
          onChange={(e) => set('partnerPhrase', e.target.value)}
          maxLength={200}
          className={fieldClass}
        />
      </div>

      <div className="rounded-xl border border-[#E5DFD5] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1A1714]">Фотографии первого экрана (Hero)</h3>
            <p className="mt-0.5 text-xs text-[#5C554D]">
              Если добавить несколько фото, они будут плавно переключаться по клику на главную
              фотографию. Первое фото используется как основное.
            </p>
          </div>
          {formHeroImages.length < 10 && (
            <button
              type="button"
              onClick={addHeroImage}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D4C9B8] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:border-[#B86005] hover:bg-[#FFF4E6]"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить фото
            </button>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {formHeroImages.map((imgUrl, idx) => (
            <div
              key={`hero-img-${idx}`}
              className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1A1714]">
                  {idx === 0 ? 'Главное фото #1 (основное)' : `Фото #${idx + 1}`}
                </span>
                <div className="flex items-center gap-1.5">
                  {formHeroImages.length > 1 && (
                    <ReorderButtons
                      isFirst={idx === 0}
                      isLast={idx === formHeroImages.length - 1}
                      onMovePrev={() => moveHeroImage(idx, -1)}
                      onMoveNext={() => moveHeroImage(idx, 1)}
                      itemLabel={`фото #${idx + 1}`}
                    />
                  )}
                  {formHeroImages.length > 1 && (
                    <ConfirmDeleteButton
                      label="Убрать"
                      onConfirm={() => removeHeroImageAt(idx)}
                    />
                  )}
                </div>
              </div>
              <MediaUrlField
                label=""
                value={imgUrl}
                onChange={(val) => updateHeroImageAt(idx, val)}
              />
            </div>
          ))}
        </div>
      </div>

      <div>
        <MediaUrlField
          label="Логотип клуба"
          value={form.logo}
          onChange={(val) => set('logo', val)}
        />
      </div>

      {/* Section visibility controls — single source of truth */}
      <div
        data-testid="section-visibility-settings"
        className="rounded-xl border border-[#E5DFD5] bg-white p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1A1714]">Видимость разделов сайта</h3>
            <p className="mt-0.5 text-xs text-[#5C554D]">
              Скрытый раздел убирается со страницы, из верхнего меню и подвала. Данные внутри него
              сохраняются.
            </p>
          </div>
          {form.hiddenSections.length > 0 && (
            <span className="rounded-md bg-[#FFF4E6] px-2 py-0.5 text-xs font-semibold text-[#B86005]">
              Скрыто: {form.hiddenSections.length}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SITE_SECTIONS.map((sec) => {
            const isVisible = !form.hiddenSections.includes(sec.key);
            return (
              <label
                key={sec.key}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                  isVisible
                    ? 'border-[#E5DFD5] bg-[#FAF8F4] hover:border-[#C8BFB3]'
                    : 'border-dashed border-[#E37A09]/45 bg-[#FFF9F1]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A1714]">
                    {isVisible ? (
                      <Eye className="h-3.5 w-3.5 shrink-0 text-[#5C554D]" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#B86005]" />
                    )}
                    <span>{sec.label}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#7A7269]">{sec.description}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`text-[11px] font-semibold ${
                      isVisible ? 'text-[#5C554D]' : 'text-[#B86005]'
                    }`}
                  >
                    {isVisible ? 'Показан' : 'Скрыт'}
                  </span>
                  <input
                    type="checkbox"
                    data-testid={`toggle-section-${sec.key}`}
                    checked={isVisible}
                    onChange={() => toggleSection(sec.key)}
                    className="h-4 w-4 accent-[#E37A09]"
                  />
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* Announcement banner */}
      <div
        data-testid="announcement-settings"
        className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#1A1714]">Полоса анонса вверху сайта</h3>
            <p className="mt-0.5 text-xs text-[#5C554D]">
              Тонкая строка над шапкой для срочных новостей: переноса зала, вечеринки или старта
              набора.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1714]">
            <input
              type="checkbox"
              data-testid="announcement-enabled-checkbox"
              checked={form.announcementEnabled}
              onChange={(e) => set('announcementEnabled', e.target.checked)}
              className="h-4 w-4 accent-[#E37A09]"
            />
            Показывать на сайте
          </label>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className={labelClass}>Текст анонса</label>
            <input
              type="text"
              data-testid="announcement-text-input"
              value={form.announcementText}
              onChange={(e) => set('announcementText', e.target.value)}
              placeholder="Например: В субботу вечеринка пройдёт на ул. Куйбышева, 52 — начало в 20:00"
              maxLength={220}
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Подпись ссылки (необязательно)</label>
              <input
                type="text"
                data-testid="announcement-link-label-input"
                value={form.announcementLinkLabel}
                onChange={(e) => set('announcementLinkLabel', e.target.value)}
                placeholder="Подробнее / Смотреть расписание"
                maxLength={50}
                className={fieldClass}
              />
            </div>
            <div>
              <label className={labelClass}>Ссылка (https://... или #schedule)</label>
              <input
                type="text"
                data-testid="announcement-link-url-input"
                value={form.announcementLinkUrl}
                onChange={(e) => set('announcementLinkUrl', e.target.value)}
                placeholder="#schedule или https://vk.ru/..."
                maxLength={300}
                className={fieldClass}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Footer texts (links themselves live in SocialsTab; section intros live in each section tab) */}
      <div className="rounded-xl border border-[#E5DFD5] bg-white p-4 sm:p-5">
        <h3 className="text-sm font-bold text-[#1A1714]">Подвал сайта</h3>
        <p className="mt-0.5 text-xs text-[#7A7269]">
          Ссылки на ВКонтакте, Telegram и другие соцсети настраиваются во вкладке «Соцсети», а
          вступительные тексты каждого раздела — в соответствующих вкладках редактора.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Текст в подвале</label>
            <textarea
              rows={2}
              value={form.footerDescription}
              onChange={(e) => set('footerDescription', e.target.value)}
              maxLength={500}
              className={fieldClass}
            />
          </div>
          <div>
            <label className={labelClass}>Подпись над кнопками соцсетей</label>
            <input
              type="text"
              value={form.footerSocialPrompt}
              onChange={(e) => set('footerSocialPrompt', e.target.value)}
              maxLength={160}
              className={fieldClass}
            />
          </div>
        </div>
      </div>
    </form>
  );
}

export function DirectionsTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { content, upsertDirection, deleteDirection, reorderItems } = useSiteContent();
  const [editing, setEditing] = useState<DirectionRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleCancelEdit = useCallback(() => setEditing(null), []);

  useEffect(() => {
    if (!editing) return;
    onFooterActionChange({
      formId: 'admin-direction-form',
      label: 'Сохранить направление',
      saving,
      dirty: true,
      hint: `Редактирование направления «${editing.name.trim() || 'Новое направление'}».`,
      onCancel: handleCancelEdit,
    });
  }, [editing, saving, onFooterActionChange, handleCancelEdit]);

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIds = moveItemInList(content.directions, index, delta);
    if (!nextIds) return;
    setReordering(true);
    try {
      await reorderItems('directions', nextIds);
      onStatus('success', 'Порядок направлений обновлён.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить порядок.');
    } finally {
      setReordering(false);
    }
  };

  const handleToggleVisible = async (dir: DirectionRecord) => {
    setBusyId(dir.id);
    const nextVisible = dir.isVisible === false;
    try {
      await upsertDirection({ ...dir, isVisible: nextVisible });
      onStatus(
        'success',
        nextVisible
          ? `Направление «${dir.name}» снова отображается на сайте.`
          : `Направление «${dir.name}» скрыто в черновики.`,
      );
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить видимость.');
    } finally {
      setBusyId(null);
    }
  };

  const startNew = () => {
    setEditing({
      id: generateSafeId('dir'),
      name: '',
      startDate: '',
      description: '',
      teacherName: '',
      teacherRole: 'Преподаватель',
      teacherBio: '',
      teacherPhoto: '/assets/aistudio/Photo3_a0d8df2f.jpg',
      teacherPhotoPosition: 'object-center',
      isVisible: true,
      order: content.directions.length,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await upsertDirection(editing);
      setEditing(null);
      onStatus('success', `Направление «${editing.name}» сохранено.`);
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Ошибка сохранения направления.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-[#5C554D]">
          Редактируйте даты старта, описания направлений и преподавателей. Порядок и показ карточек
          переключаются прямо на карточках ниже.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#1A1714] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E29]"
        >
          <Plus className="h-4 w-4" />
          Добавить направление
        </button>
      </div>

      <SectionIntroEditor
        sectionKey="intake"
        descriptionKey="intakeDescription"
        descriptionLabel="Вступительный текст раздела «Танцы и набор»"
        active={!editing}
        onStatus={onStatus}
        onFooterActionChange={onFooterActionChange}
      />

      {editing && (
        <form
          id="admin-direction-form"
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border-2 border-[#E37A09]/40 bg-[#FFFDF9] p-5"
        >
          <h3 className="text-base font-bold text-[#1A1714]">
            {content.directions.some((d) => d.id === editing.id)
              ? `Редактирование: ${editing.name}`
              : 'Новое направление'}
          </h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Название направления</label>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className={fieldClass}
                maxLength={80}
              />
            </div>
            <div>
              <label className={labelClass}>
                Дата старта (оставьте пустым, если не назначена)
              </label>
              <input
                type="text"
                value={editing.startDate}
                onChange={(e) => setEditing({ ...editing, startDate: e.target.value })}
                placeholder="10 марта"
                className={fieldClass}
                maxLength={60}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Описание направления</label>
            <textarea
              rows={3}
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              className={fieldClass}
              maxLength={600}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Имя преподавателя</label>
              <input
                type="text"
                value={editing.teacherName}
                onChange={(e) => setEditing({ ...editing, teacherName: e.target.value })}
                className={fieldClass}
                maxLength={100}
              />
            </div>
            <div>
              <label className={labelClass}>Подпись роли</label>
              <input
                type="text"
                value={editing.teacherRole}
                onChange={(e) => setEditing({ ...editing, teacherRole: e.target.value })}
                className={fieldClass}
                maxLength={100}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>О преподавателе</label>
            <textarea
              rows={2}
              value={editing.teacherBio}
              onChange={(e) => setEditing({ ...editing, teacherBio: e.target.value })}
              className={fieldClass}
              maxLength={600}
            />
          </div>

          <MediaUrlField
            label="Фото преподавателя"
            value={editing.teacherPhoto}
            onChange={(val) => setEditing({ ...editing, teacherPhoto: val })}
          />
        </form>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {content.directions.map((dir, index) => {
          const isVisible = dir.isVisible !== false;
          return (
            <div
              key={dir.id}
              className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                isVisible
                  ? 'border-[#E5DFD5] bg-white'
                  : 'border-dashed border-[#D8D0C5] bg-[#FAF8F4]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-semibold text-[#B86005]">
                      {dir.startDate.trim()
                        ? `Старт ${dir.startDate.trim()}`
                        : 'Дата не назначена'}
                    </p>
                    {!isVisible && (
                      <span className="rounded bg-[#EDE7DD] px-1.5 py-0.5 text-[10px] font-semibold text-[#5C554D]">
                        Черновик
                      </span>
                    )}
                  </div>
                  <ReorderButtons
                    isFirst={index === 0}
                    isLast={index === content.directions.length - 1}
                    disabled={reordering}
                    itemLabel={`направление «${dir.name}»`}
                    onMovePrev={() => handleMove(index, -1)}
                    onMoveNext={() => handleMove(index, 1)}
                  />
                </div>
                <h4 className="mt-1.5 font-display text-lg font-bold text-[#1A1714]">{dir.name}</h4>
                <p className="mt-1 text-xs text-[#5C554D]">{dir.teacherName}</p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE6] pt-3">
                <div className="flex items-center gap-1.5">
                  <VisibilityToggleButton
                    isVisible={isVisible}
                    disabled={busyId === dir.id}
                    testId={`toggle-direction-visibility-${dir.id}`}
                    onToggle={() => handleToggleVisible(dir)}
                  />
                  <button
                    type="button"
                    onClick={() => setEditing(dir)}
                    className="rounded-lg border border-[#D8D0C5] px-2.5 py-1 text-xs font-semibold text-[#1A1714] hover:bg-[#F3EFE8]"
                  >
                    Изменить
                  </button>
                </div>
                <ConfirmDeleteButton
                  onConfirm={async () => {
                    try {
                      await deleteDirection(dir.id);
                      if (editing?.id === dir.id) setEditing(null);
                      onStatus('success', `Направление «${dir.name}» удалено.`);
                    } catch (err) {
                      onStatus('error', err instanceof Error ? err.message : 'Ошибка удаления.');
                    }
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ScheduleTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { content, upsertScheduleSlot, deleteScheduleSlot } = useSiteContent();
  const { grid, days } = buildScheduleGrid(content.scheduleSlots);
  const [selected, setSelected] = useState<ScheduleSlotRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const handleCancelEdit = useCallback(() => setSelected(null), []);

  useEffect(() => {
    if (!selected) return;
    const dayLabel = days.find((d) => d.key === selected.day)?.short ?? selected.day;
    onFooterActionChange({
      formId: 'admin-schedule-form',
      label: 'Сохранить слот',
      saving,
      dirty: true,
      hint: `Редактирование слота: ${dayLabel}, ${selected.hour}.`,
      onCancel: handleCancelEdit,
    });
  }, [selected, saving, days, onFooterActionChange, handleCancelEdit]);

  const openCell = (day: DayKey, hour: ValidHour) => {
    const existing = content.scheduleSlots.find((s) => s.day === day && s.hour === hour);
    if (existing) {
      setSelected({ ...existing });
      return;
    }
    setSelected({
      id: slotDocId(day, hour),
      day,
      hour,
      title: '',
      level: 'начинающие',
      teacher: '',
      rowSpan: 1,
      isParty: false,
      timeRange: '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await upsertScheduleSlot(selected);
      setSelected(null);
      onStatus('success', 'Ячейка расписания сохранена.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Ошибка сохранения расписания.');
    } finally {
      setSaving(false);
    }
  };

  const isExistingSelected = selected
    ? content.scheduleSlots.some((s) => s.id === selected.id)
    : false;

  return (
    <div className="space-y-5">
      <p className="text-sm text-[#5C554D]">
        Нажмите на любую ячейку таблицы, чтобы добавить, изменить или удалить занятие или вечеринку.
      </p>

      <SectionIntroEditor
        sectionKey="schedule"
        eyebrowKey="scheduleEyebrow"
        eyebrowLabel="Подзаголовок расписания"
        descriptionKey="scheduleDescription"
        descriptionLabel="Вступительный текст раздела «Расписание»"
        active={!selected}
        onStatus={onStatus}
        onFooterActionChange={onFooterActionChange}
      />

      <div className="overflow-x-auto rounded-xl border border-[#D8D6D0] bg-white">
        <table className="w-full min-w-[740px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E5DFD5] bg-[#F3EFE8] text-[#1A1714]">
              <th className="w-24 border-r border-[#E5DFD5] px-3 py-3 font-medium text-[#7A7269]">
                Время
              </th>
              {days.map((d) => (
                <th
                  key={d.key}
                  className="border-r border-[#E5DFD5] px-2 py-3 text-center last:border-r-0"
                >
                  <div className="font-semibold">{d.short}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5DFD5]">
            {SCHEDULE_HOURS.map((slot) => {
              const hour = slot.hour as ValidHour;
              return (
                <tr key={hour}>
                  <th className="whitespace-nowrap border-r border-[#E5DFD5] bg-[#FAF8F4] px-3 py-3 font-mono text-[11px] text-[#5C554D]">
                    {slot.rangeLabel}
                  </th>
                  {days.map((d) => {
                    const cell = grid[hour]?.[d.key];
                    if (cell === 'spanned') return null;
                    const isActive = selected?.day === d.key && selected?.hour === hour;

                    if (!cell) {
                      return (
                        <td
                          key={d.key}
                          className="border-r border-[#E5DFD5] p-1.5 text-center last:border-r-0"
                        >
                          <button
                            type="button"
                            onClick={() => openCell(d.key, hour)}
                            className={`w-full rounded-md py-3 text-xs transition-colors ${
                              isActive
                                ? 'border border-[#E37A09] bg-[#FFF4E6] font-semibold text-[#B86005]'
                                : 'text-[#A8A097] hover:bg-[#F3EFE8] hover:text-[#1A1714]'
                            }`}
                          >
                            + Добавить
                          </button>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={d.key}
                        rowSpan={cell.rowSpan}
                        className={`border-r border-[#E5DFD5] p-1.5 align-top last:border-r-0 ${
                          cell.isParty ? 'bg-[#FFF4E6]' : 'bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openCell(d.key, hour)}
                          className={`flex h-full w-full flex-col rounded-md border p-2 text-left transition-colors ${
                            isActive
                              ? 'border-[#E37A09] ring-2 ring-[#E37A09]/30'
                              : 'border-transparent hover:border-[#D8D0C5] hover:bg-[#FAF8F4]'
                          }`}
                        >
                          <span className="font-bold text-[#1A1714]">{cell.title}</span>
                          <span className="text-[11px] font-medium text-[#B86005]">
                            {cell.level}
                          </span>
                          {cell.teacher && (
                            <span className="mt-0.5 text-[11px] text-[#5C554D]">
                              {cell.teacher}
                            </span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selected && (
        <form
          id="admin-schedule-form"
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border-2 border-[#E37A09]/40 bg-[#FFFDF9] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#1A1714]">
              Слот: {days.find((d) => d.key === selected.day)?.full}, {selected.hour}
            </h3>
            {isExistingSelected && (
              <ConfirmDeleteButton
                label="Очистить слот"
                onConfirm={async () => {
                  setSaving(true);
                  try {
                    await deleteScheduleSlot(selected.id);
                    setSelected(null);
                    onStatus('success', 'Слот удалён из расписания.');
                  } catch (err) {
                    onStatus('error', err instanceof Error ? err.message : 'Ошибка удаления.');
                  } finally {
                    setSaving(false);
                  }
                }}
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={labelClass}>Название занятия / события</label>
              <input
                type="text"
                value={selected.title}
                onChange={(e) => setSelected({ ...selected, title: e.target.value })}
                placeholder="Линди-хоп / Вечеринка"
                className={fieldClass}
                maxLength={80}
              />
            </div>
            <div>
              <label className={labelClass}>Уровень / периодичность</label>
              <input
                type="text"
                value={selected.level}
                onChange={(e) => setSelected({ ...selected, level: e.target.value })}
                placeholder="начинающие / продолжающие"
                className={fieldClass}
                maxLength={80}
              />
            </div>
            <div>
              <label className={labelClass}>Преподаватель (необязательно)</label>
              <input
                type="text"
                value={selected.teacher}
                onChange={(e) => setSelected({ ...selected, teacher: e.target.value })}
                placeholder="Евгений Кобзев"
                className={fieldClass}
                maxLength={100}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={labelClass}>Длительность (в часах)</label>
              <select
                value={selected.rowSpan}
                onChange={(e) => setSelected({ ...selected, rowSpan: Number(e.target.value) })}
                className={fieldClass}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} ч.
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Интервал (для вечеринки)</label>
              <input
                type="text"
                value={selected.timeRange}
                onChange={(e) => setSelected({ ...selected, timeRange: e.target.value })}
                placeholder="20:00–23:00"
                className={fieldClass}
                maxLength={40}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#1A1714]">
                <input
                  type="checkbox"
                  checked={selected.isParty}
                  onChange={(e) => setSelected({ ...selected, isParty: e.target.checked })}
                  className="h-4 w-4 accent-[#E37A09]"
                />
                Выделить как вечеринку
              </label>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
